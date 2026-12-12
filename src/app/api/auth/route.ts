import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import {
  authenticateAdminCredentials,
  checkRateLimit,
  clearFailedAttempts,
  createSessionToken,
  hashPassword,
  isPrivilegedDefaultOrSuperUser,
  recordFailedAttempt,
  type SessionUser,
  verifyAdminRequest,
  verifySuperadminIdentity,
  verifySuperadminPassword,
} from '@/lib/auth';
import { serverStore, setPendingRegistration } from '@/lib/serverStore';
import { apiError, rateLimitByIp } from '@/lib/apiGuard';
import type { AdminUser, EventCategoryType } from '@/types';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { buildVerificationEmail, sendEmail } from '@/lib/email';
import { SITE_URL, resolveClientIp } from '@/lib/env';
import {
  clearSessionCookie,
  readSessionToken,
  setSessionCookie,
} from '@/lib/authSession';
import {
  extractCleanEventLabel,
  extractCustomSubRole,
  formatHumanAccountRole,
} from '@/lib/humanLabels';
import {
  canManageWorkspaceTeam,
  resolveUserPermissions,
  sanitizeAdminUserPermissions,
} from '@/lib/adminPermissions';
import {
  ensureTeamJoinConfig,
  generateCommitteeShareToken,
} from '@/lib/committeeHub';
import {
  ensureDefaultTenant,
  findWorkspaceSlugForUser,
} from '@/lib/tenantResolver';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = verifyAdminRequest(request);
  if (!user) {
    const response = NextResponse.json(
      { authenticated: false, user: null },
      { status: 401 }
    );
    if (readSessionToken(request)) {
      clearSessionCookie(response);
    }
    return response;
  }
  const latestRecord =
    user.role === 'PANITIA'
      ? serverStore.getAdminUsers().find((u) => u.id === user.id)
      : undefined;
  const effectiveUser: SessionUser = latestRecord?.permissions
    ? { ...user, permissions: latestRecord.permissions }
    : user;
  const renewedToken = createSessionToken(effectiveUser);
  const response = NextResponse.json({
    authenticated: true,
    user: effectiveUser,
  });
  setSessionCookie(response, renewedToken);
  return response;
}

export async function POST(request: NextRequest) {
  try {
    await serverStore.reconcileWithSupabase();
    const body = await request.json();
    const action = String(body.action || 'LOGIN').toUpperCase();

    if (action === 'LOGOUT') {
      const response = NextResponse.json({
        success: true,
        message: 'Berhasil keluar dari sesi Admin.',
      });
      clearSessionCookie(response);
      return response;
    }

    if (action === 'GOOGLE_OAUTH_LOGIN' && body.accessToken) {
      const accessToken = String(body.accessToken).trim();
      let verifiedEmail = '';
      let verifiedGoogleName = '';
      let verifiedPicture = '';

      try {
        const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        });
        if (gRes.ok) {
          const gData = await gRes.json();
          if (gData?.email && gData?.email_verified !== false) {
            verifiedEmail = String(gData.email).trim().toLowerCase();
            verifiedGoogleName = String(gData.name || gData.given_name || '').trim();
            verifiedPicture = String(gData.picture || '').trim();
          }
        }
      } catch {
        // Ignore and check fallback
      }

      if (!verifiedEmail) {
        return NextResponse.json(
          { success: false, error: 'Token Google OAuth tidak valid atau telah kedaluwarsa.' },
          { status: 401 }
        );
      }

      const classifyAccountKind = (
        u: Pick<AdminUser, 'role' | 'jabatan'>
      ): 'SUPERADMIN' | 'PLANNER' | 'CLIENT' => {
        if (u.role === 'SUPERADMIN') return 'SUPERADMIN';
        const jab = (u.jabatan || '').toLowerCase();
        if (
          u.role === 'PANITIA' ||
          jab.includes('planner') ||
          jab.includes('panitia') ||
          jab.includes('wo')
        ) {
          return 'PLANNER';
        }
        return 'CLIENT';
      };

      const dbAdmins = serverStore.getAdminUsers();
      const matchedAdmins = dbAdmins.filter(
        (u) =>
          (u.email && u.email.trim().toLowerCase() === verifiedEmail) ||
          u.username.trim().toLowerCase() === verifiedEmail
      );

      const isOwnerSuperadmin = verifySuperadminIdentity(verifiedEmail);
      const requestedClientId = String(body.clientId || 'client-utama').trim();
      const requestedClientName = String(
        body.clientName ||
          (requestedClientId === 'client-demo'
            ? 'Klien Demo • Rayhan & Clarissa'
            : 'Klien Utama • Agung & Selo')
      ).trim();

      const fullStoreState = serverStore.getFullState(false);
      const clientGroups = Array.isArray(fullStoreState.settings?.clientGroups)
        ? fullStoreState.settings.clientGroups
        : [];
      const resolveEventLabelForClient = (
        cid: string,
        fallbackClientName?: string
      ): string => {
        if (cid === 'client-utama') {
          const g = fullStoreState.settings?.groomNickname || 'Agung';
          const b = fullStoreState.settings?.brideNickname || 'Selo';
          return `${g} & ${b}`;
        }
        if (cid === 'client-demo') {
          return 'Rayhan & Clarissa (Demo)';
        }
        const matched = clientGroups.find((grp) => grp.id === cid);
        if (matched?.coupleLabel) return extractCleanEventLabel(matched.coupleLabel);
        return extractCleanEventLabel(fallbackClientName, cid);
      };

      // Build unified list of authorized accounts for this verified Google email
      const candidateAccounts: AdminUser[] = [];
      if (isOwnerSuperadmin) {
        candidateAccounts.push({
          id: 'superadmin-owner',
          username: 'superadmin',
          nama: 'Eko Agung Krisdianto',
          role: 'SUPERADMIN',
          jabatan: 'Superadmin • Kelola Semua Ruang Kerja',
          email: verifiedEmail,
          isDefaultUser: true,
          clientId: requestedClientId,
          clientName: requestedClientName,
        });
      }
      for (const acc of matchedAdmins) {
        if (acc.id === 'superadmin-owner') continue;
        if (!candidateAccounts.some((c) => c.id === acc.id)) {
          candidateAccounts.push(acc);
        }
      }

      // Build list of invitations the user can preview/check directly
      const accessibleInvitationsMap = new Map<
        string,
        { clientId: string; eventLabel: string; subtitle: string; urlPath: string }
      >();
      const addInvitationOption = (cid: string, fallbackName?: string) => {
        if (!cid || accessibleInvitationsMap.has(cid)) return;
        const label = resolveEventLabelForClient(cid, fallbackName);
        accessibleInvitationsMap.set(cid, {
          clientId: cid,
          eventLabel: label,
          subtitle:
            cid === 'client-demo'
              ? 'Pratinjau Undangan Demo'
              : cid === 'client-utama'
                ? 'Undangan Utama'
                : 'Undangan Klien',
          urlPath: `/?client=${encodeURIComponent(cid)}`,
        });
      };

      if (isOwnerSuperadmin) {
        addInvitationOption('client-utama');
        for (const grp of clientGroups) {
          if (grp?.id) addInvitationOption(grp.id, grp.coupleLabel || grp.clientName);
        }
        addInvitationOption('client-demo');
      } else {
        for (const acc of candidateAccounts) {
          if (acc.clientId) addInvitationOption(acc.clientId, acc.clientName);
        }
      }

      const selectedAccountId = String(body.selectedAccountId || '').trim();
      const promptChoice = Boolean(body.promptChoice);
      let chosenAccount: AdminUser | undefined;

      // Always pause on the Post-Google Entry Hub when `promptChoice` is requested
      // (or when multiple accounts match) so the user explicitly chooses:
      // 1) Check/view an invitation only, 2) Enter as Client/Family/EO/Committee in a specific event,
      // 3) Link another registered account, or 4) Create a brand-new event/studio workspace.
      if (
        !selectedAccountId &&
        !body.allowAutoRegister &&
        (promptChoice || candidateAccounts.length > 1)
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'ENTRY_HUB_REQUIRED',
            googleProfile: {
              email: verifiedEmail,
              name: verifiedGoogleName || verifiedEmail.split('@')[0],
              picture: verifiedPicture,
            },
            accounts: candidateAccounts.map((u) => {
              const cid = u.clientId || 'client-utama';
              const eventLabel = resolveEventLabelForClient(cid, u.clientName);
              const subRole = extractCustomSubRole(u);
              return {
                id: u.id,
                username: u.username,
                nama: u.nama,
                role: u.role,
                jabatan: subRole,
                clientId: cid,
                clientName: eventLabel,
                humanLabel: formatHumanAccountRole(u, eventLabel),
                accountKind: classifyAccountKind(u),
              };
            }),
            invitations: Array.from(accessibleInvitationsMap.values()),
          },
          { status: 200 }
        );
      }

      if (selectedAccountId) {
        chosenAccount = candidateAccounts.find((c) => c.id === selectedAccountId);
        if (!chosenAccount) {
          return NextResponse.json(
            {
              success: false,
              error: 'Akun pilihan tidak cocok dengan email Google yang terverifikasi.',
              code: 'ACCOUNT_MISMATCH',
            },
            { status: 403 }
          );
        }
        if (
          chosenAccount.role === 'SUPERADMIN' &&
          body.selectedClientId &&
          typeof body.selectedClientId === 'string'
        ) {
          const nextCid = body.selectedClientId.trim();
          chosenAccount = {
            ...chosenAccount,
            clientId: nextCid,
            clientName: resolveEventLabelForClient(nextCid),
          };
        }
      } else if (candidateAccounts.length === 1) {
        chosenAccount = candidateAccounts[0];
      }

      // An unknown Google account only receives a strictly isolated FREE
      // workspace when explicitly signing up (`allowAutoRegister: true`) after
      // Google has server-side verified the email address. Never escalates to
      // SUPERADMIN or grants access to `client-utama`.
      if (!chosenAccount) {
        if (!body.allowAutoRegister) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Email Google ini belum tertaut ke ruang kerja mana pun. Pilih Tautkan Akun Klien atau Buat Ruang Kerja Baru.',
              code: 'ACCOUNT_NOT_REGISTERED',
              googleProfile: {
                email: verifiedEmail,
                name: verifiedGoogleName || verifiedEmail.split('@')[0],
                picture: verifiedPicture,
              },
            },
            { status: 403 }
          );
        }

        const slug = verifiedEmail.replace(/[^a-z0-9]/g, '').slice(0, 14) || 'planner';
        const newClientId = `client-gmail-${slug}`;
        const displayName =
          String(body.displayName || '').trim() ||
          verifiedGoogleName ||
          verifiedEmail.split('@')[0];
        const rawEventType = String(body.eventType || 'WEDDING').trim().toUpperCase();
        const eventType: EventCategoryType = (
          ['WEDDING', 'BIRTHDAY', 'GRADUATION', 'MEETING', 'GALA_DINNER'].includes(
            rawEventType
          )
            ? rawEventType
            : 'WEDDING'
        ) as EventCategoryType;
        const accountMode: 'CLIENT' | 'PLANNER' =
          String(body.accountMode || '').trim().toUpperCase() === 'PLANNER'
            ? 'PLANNER'
            : 'CLIENT';

        const clientDisplayLabel =
          accountMode === 'PLANNER'
            ? `Planner / WO • ${displayName}`
            : `Klien • ${displayName}`;

        chosenAccount = serverStore.updateAdminUser(`usr-gmail-${slug}`, {
          id: `usr-gmail-${slug}`,
          username: verifiedEmail,
          nama: displayName,
          role: 'MEMPELAI_PRIA',
          jabatan:
            accountMode === 'PLANNER'
              ? `Event Planner / WO • Paket GRATIS (${eventType})`
              : `Pemilik Acara (Klien) • Paket GRATIS (${eventType})`,
          email: verifiedEmail,
          isDefaultUser: true,
          clientId: newClientId,
          clientName: clientDisplayLabel,
        });

        serverStore.ensureCleanClientWorkspace({
          clientId: newClientId,
          clientCode: slug.toUpperCase(),
          clientName: clientDisplayLabel,
          coupleLabel: displayName,
          ownerEmail: verifiedEmail,
          eventType,
          accountMode,
        });

        await serverStore.persistStateToSupabaseDirect();
      }

      const resolvedClientId = chosenAccount.clientId || 'client-utama';
      const resolvedClientName =
        chosenAccount.clientName || 'Klien Utama • Agung & Selo';
      const resolvedTenantId = await ensureDefaultTenant(
        resolvedClientId,
        resolvedClientName
      );

      const sessionUser: SessionUser = {
        id: chosenAccount.id,
        username: chosenAccount.username,
        nama: chosenAccount.nama,
        role: chosenAccount.role,
        jabatan: chosenAccount.jabatan,
        email: chosenAccount.email || verifiedEmail,
        isDefaultUser: Boolean(chosenAccount.isDefaultUser),
        clientId: resolvedClientId,
        clientName: resolvedClientName,
        ...(chosenAccount.permissions ? { permissions: chosenAccount.permissions } : {}),
        ...(resolvedTenantId ? { tenantId: resolvedTenantId } : {}),
      };

      const token = createSessionToken(sessionUser);
      const response = NextResponse.json({
        success: true,
        user: sessionUser,
      });
      setSessionCookie(response, token);
      return response;
    }

    if (action === 'LINK_GOOGLE_ACCOUNT' && body.accessToken) {
      const accessToken = String(body.accessToken).trim();
      const identifier = String(
        body.identifier || body.username || ''
      ).trim();
      const password = String(body.password || '');
      const ip =
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'local-client';
      const rateKey = `link:${ip}:${identifier.toLowerCase()}`;

      const rateStatus = checkRateLimit(rateKey);
      if (!rateStatus.allowed) {
        return NextResponse.json(
          {
            success: false,
            error: `Terlalu banyak percobaan tautkan akun gagal. Coba lagi dalam ${rateStatus.retryAfterSeconds} detik.`,
          },
          { status: 429 }
        );
      }

      if (!identifier || !password) {
        return NextResponse.json(
          {
            success: false,
            error: 'Username dan kata sandi akun klien wajib diisi untuk menautkan Google.',
          },
          { status: 400 }
        );
      }

      let verifiedEmail = '';
      try {
        const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        });
        if (gRes.ok) {
          const gData = await gRes.json();
          if (gData?.email && gData?.email_verified !== false) {
            verifiedEmail = String(gData.email).trim().toLowerCase();
          }
        }
      } catch {
        // Ignore
      }

      if (!verifiedEmail) {
        return NextResponse.json(
          {
            success: false,
            error: 'Sesi Google telah kedaluwarsa. Silakan klik Masuk dengan Google ulang.',
          },
          { status: 401 }
        );
      }

      const authenticatedUser = authenticateAdminCredentials(identifier, password);
      if (!authenticatedUser) {
        recordFailedAttempt(rateKey);
        return NextResponse.json(
          {
            success: false,
            error: 'Username atau kata sandi akun tidak sesuai.',
          },
          { status: 401 }
        );
      }

      if (
        authenticatedUser.id === 'superadmin-owner' ||
        authenticatedUser.role === 'SUPERADMIN'
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Akun Superadmin dilindungi dan tidak dapat ditautkan melalui alur ini.',
          },
          { status: 403 }
        );
      }

      clearFailedAttempts(rateKey);

      const updatedAdmin = serverStore.updateAdminUser(authenticatedUser.id, {
        email: verifiedEmail,
      });
      if (updatedAdmin.passwordHash) {
        await serverStore.persistUserCredentialToVault(updatedAdmin);
      }
      await serverStore.persistStateToSupabaseDirect();

      const resolvedClientId = updatedAdmin.clientId || 'client-utama';
      const resolvedClientName =
        updatedAdmin.clientName || 'Klien Utama • Agung & Selo';
      const resolvedTenantId = await ensureDefaultTenant(
        resolvedClientId,
        resolvedClientName
      );

      const sessionUser: SessionUser = {
        id: updatedAdmin.id,
        username: updatedAdmin.username,
        nama: updatedAdmin.nama,
        role: updatedAdmin.role,
        jabatan: updatedAdmin.jabatan,
        email: verifiedEmail,
        isDefaultUser: Boolean(updatedAdmin.isDefaultUser),
        clientId: resolvedClientId,
        clientName: resolvedClientName,
        ...(updatedAdmin.permissions ? { permissions: updatedAdmin.permissions } : {}),
        ...(resolvedTenantId ? { tenantId: resolvedTenantId } : {}),
      };

      const token = createSessionToken(sessionUser);
      const response = NextResponse.json({
        success: true,
        user: sessionUser,
        linkedEmail: verifiedEmail,
        message: `Akun Google ${verifiedEmail} berhasil ditautkan ke @${updatedAdmin.username}!`,
      });
      setSessionCookie(response, token);
      return response;
    }

    if (action === 'SYNC_SESSION' && body.user && typeof body.user === 'object') {
      const existingSession = verifyAdminRequest(request);
      if (!existingSession) {
        return NextResponse.json(
          {
            success: false,
            error: 'Sesi JWT tidak valid atau telah kedaluwarsa. Silakan login kembali.',
          },
          { status: 401 }
        );
      }

      const u = body.user;
      const requestedClientId = String(u.clientId || existingSession.clientId || 'client-utama').trim();
      const requestedClientName = String(u.clientName || existingSession.clientName || '').trim();

      const updatedSessionUser =
        existingSession.role === 'SUPERADMIN'
          ? {
              ...existingSession,
              clientId: requestedClientId,
              clientName: requestedClientName || existingSession.clientName,
            }
          : existingSession;

      const token = createSessionToken(updatedSessionUser);
      const response = NextResponse.json({
        success: true,
        user: updatedSessionUser,
      });
      setSessionCookie(response, token);
      return response;
    }

    if (action === 'REGISTER_WORKSPACE' && body.email) {
      const email = String(body.email).trim().toLowerCase();
      const displayName = String(body.displayName || '').trim();
      const eventType = String(body.eventType || 'WEDDING').trim();
      const packageId = String(body.packageId || 'GRATIS').trim();
      const catalogThemeId = String(body.catalogThemeId || '').trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return apiError('Alamat email tidak valid.', 400, {
          code: 'INVALID_EMAIL',
        });
      }

      if (verifySuperadminIdentity(email)) {
        return apiError('Gunakan alur login untuk akun admin.', 403, {
          code: 'RESERVED_EMAIL',
        });
      }

      // Anti-abuse: captcha + per-IP rate limit before anything is created.
      const captcha = await verifyTurnstileToken(body.turnstileToken, {
        expectedAction: 'register',
        remoteIp: resolveClientIp(request.headers),
      });
      if (!captcha.success) {
        return apiError(
          captcha.skipped
            ? 'Verifikasi keamanan sedang tidak tersedia. Coba lagi nanti.'
            : 'Verifikasi keamanan gagal. Silakan coba lagi.',
          403,
          { code: 'CAPTCHA_FAILED' }
        );
      }

      const limit = rateLimitByIp(request, 'auth:register', {
        limit: 5,
        windowMs: 60 * 60 * 1000,
      });
      if (!limit.allowed) {
        return apiError(
          `Terlalu banyak percobaan pendaftaran. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
          429,
          {
            code: 'RATE_LIMITED',
            headers: { 'Retry-After': String(limit.retryAfterSeconds) },
          }
        );
      }

      const existingAdmins = serverStore.getAdminUsers();
      const alreadyRegistered = existingAdmins.some(
        (u) =>
          (u.email && u.email.trim().toLowerCase() === email) ||
          u.username.trim().toLowerCase() === email
      );
      if (alreadyRegistered) {
        // Do not leak whether the account exists beyond a generic message.
        return apiError(
          'Jika email ini terdaftar, gunakan tautan verifikasi atau hubungi admin.',
          409,
          { code: 'ACCOUNT_EXISTS' }
        );
      }

      // A session is NOT issued here. The user receives a verification link by
      // email and can only sign in once the address is confirmed.
      const slug = email.replace(/[^a-z0-9]/g, '').slice(0, 14) || 'planner';
      const clientId = `client-gmail-${slug}`;

      const verifyToken = randomBytes(32).toString('hex');
      const verifyUrl = `${SITE_URL}/auth/verify?token=${encodeURIComponent(
        verifyToken
      )}&email=${encodeURIComponent(email)}`;

      const emailResult = await sendEmail({
        to: email,
        ...buildVerificationEmail({ email, verifyUrl }),
      });

      if (!emailResult.ok) {
        // Without a delivered verification email the account cannot be
        // activated, so do not create it.
        return apiError(
          'Email verifikasi gagal terkirim. Silakan coba lagi atau hubungi admin.',
          503,
          { code: 'EMAIL_SEND_FAILED' }
        );
      }

      // Pending registration record: the account is only activated after the
      // emailed link is opened.
      setPendingRegistration(email, {
        id: `usr-gmail-${slug}`,
        username: email,
        nama: displayName || email.split('@')[0],
        role: 'MEMPELAI_PRIA' as const,
        jabatan: `Paket ${packageId} • ${eventType}`,
        clientId,
        clientName: `Client • ${displayName || email.split('@')[0]}`,
        packageId,
        eventType,
        catalogThemeId,
        verifyToken,
      });

      return NextResponse.json({
        success: true,
        message: 'Link verifikasi telah dikirim ke email Anda.',
        email,
        clientId,
      });
    }

    if (action === 'REGISTER_GMAIL_WORKSPACE' && body.user && typeof body.user === 'object') {
      // This action used to mint a session straight from an unverified
      // request body: any caller could POST {email, clientId} and receive a
      // valid cookie, without proving they own the mailbox.
      //
      // A session is now only issued after the emailed verification link is
      // opened (see /api/auth/verify). This branch exists purely to reject
      // the old bypass, whatever it carries.
      return NextResponse.json(
        {
          success: false,
          error:
            'Pendaftaran langsung tidak lagi diizinkan. Gunakan alur verifikasi email.',
          code: 'LEGACY_REGISTER_DISABLED',
        },
        { status: 403 }
      );
    }

    const identifier = String(
      body.identifier || body.username || body.email || ''
    ).trim();
    const password = String(body.password || '');
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'local-client';
    const rateKey = `${ip}:${identifier.toLowerCase()}`;

    const rateStatus = checkRateLimit(rateKey);
    if (!rateStatus.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Terlalu banyak percobaan login gagal. Silakan coba lagi dalam ${rateStatus.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    if (!identifier || !password) {
      return NextResponse.json(
        {
          success: false,
          error: 'Username dan Kata Sandi wajib diisi.',
        },
        { status: 400 }
      );
    }

    // Verify Cloudflare Turnstile on credential logins when configured
    const loginCaptcha = await verifyTurnstileToken(body.turnstileToken, {
      expectedAction: 'login',
      remoteIp: resolveClientIp(request.headers),
    });
    if (!loginCaptcha.success) {
      return apiError(
        loginCaptcha.skipped
          ? 'Verifikasi keamanan sedang tidak tersedia. Coba lagi nanti.'
          : 'Verifikasi keamanan Cloudflare Turnstile gagal. Silakan centang ulang lalu coba lagi.',
        403,
        { code: 'CAPTCHA_FAILED' }
      );
    }

    const authenticatedUser = authenticateAdminCredentials(identifier, password);
    if (!authenticatedUser) {
      recordFailedAttempt(rateKey);
      return NextResponse.json(
        {
          success: false,
          error: 'Username atau Kata Sandi tidak valid.',
        },
        { status: 401 }
      );
    }

    clearFailedAttempts(rateKey);

    // Bind the session to a tenant. The tenant comes from server-side data,
    // never from the request, so every later query can be scoped to exactly
    // one workspace.
    const workspaceSlug =
      authenticatedUser.clientId?.trim() ||
      findWorkspaceSlugForUser(authenticatedUser) ||
      'client-utama';
    const tenantId = await ensureDefaultTenant(
      workspaceSlug,
      authenticatedUser.clientName || authenticatedUser.nama || workspaceSlug
    );

    const sessionUser: SessionUser = tenantId
      ? { ...authenticatedUser, tenantId }
      : { ...authenticatedUser };

    const token = createSessionToken(sessionUser);

    const response = NextResponse.json({
      success: true,
      user: authenticatedUser,
    });

    setSessionCookie(response, token);

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: 'Terjadi kesalahan pada server otentikasi.',
        detail: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  await serverStore.reconcileWithSupabase();
  try {
    const body = await request.json();
    const sessionUser = verifyAdminRequest(request);

    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: 'Sesi JWT tidak valid atau telah berakhir. Silakan login kembali.' },
        { status: 401 }
      );
    }

    const action = String(body.action || 'UPDATE_DEFAULT_USER').toUpperCase();
    const callerPerms = resolveUserPermissions(sessionUser);

    // 1. Tambah / Edit Akun Tim & Panitia (Pemilik Acara, Superadmin, atau Admin Klien / IT terdelegasi)
    if (action === 'UPSERT_PANITIA') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin mengelola akun tim / panitia.',
          },
          { status: 403 }
        );
      }

      const id = body.id ? String(body.id).trim() : undefined;
      const username = String(body.username || '').trim().toLowerCase();
      const nama = String(body.nama || '').trim();
      const email =
        body.email !== undefined
          ? String(body.email).trim().toLowerCase()
          : undefined;
      const jabatan = String(body.jabatan || 'Panitia / WO').trim();
      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const requestedClientId = String(body.clientId || callerClientId).trim();

      if (
        sessionUser.role !== 'SUPERADMIN' &&
        requestedClientId !== callerClientId
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Anda hanya dapat mengelola akun tim di dalam ruang kerja klien Anda sendiri.',
          },
          { status: 403 }
        );
      }

      const clientId =
        sessionUser.role === 'SUPERADMIN' ? requestedClientId : callerClientId;
      const clientName = String(
        body.clientName || sessionUser.clientName || 'Client Utama • Eko & Selo'
      ).trim();
      const newPassword = String(body.password || '').trim();

      if (!username || !nama) {
        return NextResponse.json(
          { success: false, error: 'Username dan Nama Anggota Tim wajib diisi.' },
          { status: 400 }
        );
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { success: false, error: 'Format email Google tertaut tidak valid.' },
          { status: 400 }
        );
      }

      if (!id && (!newPassword || newPassword.length < 4)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Password atau PIN untuk akun tim baru minimal 4 karakter.',
          },
          { status: 400 }
        );
      }

      if (newPassword && newPassword.length < 4) {
        return NextResponse.json(
          {
            success: false,
            error: 'Password atau PIN baru minimal 4 karakter.',
          },
          { status: 400 }
        );
      }

      const dbAdmins = serverStore.getAdminUsers();
      if (id) {
        const existingTarget = dbAdmins.find((u) => u.id === id);
        if (existingTarget) {
          if (
            existingTarget.isDefaultUser ||
            existingTarget.role === 'SUPERADMIN'
          ) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Akun Pemegang Key Utama / Superadmin dilindungi dan tidak dapat diubah lewat menu akun tim.',
              },
              { status: 403 }
            );
          }
          if (
            sessionUser.role !== 'SUPERADMIN' &&
            (existingTarget.clientId || 'client-utama').trim() !== callerClientId
          ) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Anda tidak memiliki izin mengubah akun tim milik ruang kerja klien lain.',
              },
              { status: 403 }
            );
          }
        }
      }

      const collidingUser = dbAdmins.find(
        (u) => u.id !== id && u.username.toLowerCase() === username
      );
      if (collidingUser) {
        return NextResponse.json(
          {
            success: false,
            error: collidingUser.isDefaultUser
              ? 'Username tersebut sudah digunakan oleh akun utama sistem.'
              : 'Username tersebut sudah digunakan oleh akun tim lain.',
          },
          { status: 400 }
        );
      }

      const nextPermissions =
        body.permissions && typeof body.permissions === 'object'
          ? sanitizeAdminUserPermissions(body.permissions)
          : undefined;

      // Prevent privilege escalation by delegated workspace admins: cannot grant rights they don't hold
      if (nextPermissions && !isPrivilegedDefaultOrSuperUser(sessionUser)) {
        if (nextPermissions.finance && !callerPerms.finance) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Anda tidak dapat mencentang menu Anggaran karena akun Anda sendiri tidak memegangnya.',
            },
            { status: 403 }
          );
        }
        if (
          (nextPermissions.settingsContent && !callerPerms.settingsContent) ||
          (nextPermissions.settingsTheme && !callerPerms.settingsTheme) ||
          (nextPermissions.settingsSchedule && !callerPerms.settingsSchedule) ||
          (nextPermissions.settingsDatabase && !callerPerms.settingsDatabase)
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Anda tidak dapat memberikan akses sub-menu Pengaturan yang tidak Anda miliki.',
            },
            { status: 403 }
          );
        }
      }

      const panitiaUser = serverStore.upsertPanitiaUser({
        id,
        username,
        nama,
        ...(email !== undefined ? { email } : {}),
        jabatan,
        clientId,
        clientName,
        ...(nextPermissions ? { permissions: nextPermissions } : {}),
        ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
      });

      if (panitiaUser.passwordHash) {
        await serverStore.persistUserCredentialToVault(panitiaUser);
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );

      return NextResponse.json({
        success: true,
        message: id
          ? `Akun tim "${panitiaUser.username}" berhasil diperbarui.`
          : `Akun tim "${panitiaUser.username}" berhasil ditambahkan.`,
        panitiaUser: {
          id: panitiaUser.id,
          username: panitiaUser.username,
          nama: panitiaUser.nama,
          email: panitiaUser.email,
          role: panitiaUser.role,
          jabatan: panitiaUser.jabatan,
          clientId: panitiaUser.clientId,
          clientName: panitiaUser.clientName,
          permissions: panitiaUser.permissions,
          isDefaultUser: false,
        },
        data: fullState,
      });
    }

    // 1B. Simpan Matriks Centang Cepat (Batch Update Hak Akses Per-Menu untuk Beberapa Anggota Tim Sekaligus)
    if (action === 'BATCH_UPDATE_TEAM_PERMISSIONS') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin mengatur matriks akses tim.',
          },
          { status: 403 }
        );
      }

      const rawUpdates = Array.isArray(body.updates) ? body.updates : [];
      if (rawUpdates.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Tidak ada perubahan izin yang dikirim.' },
          { status: 400 }
        );
      }

      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const dbAdmins = serverStore.getAdminUsers();
      let updatedCount = 0;

      for (const item of rawUpdates) {
        const targetId = String(item?.id || '').trim();
        if (!targetId || !item?.permissions || typeof item.permissions !== 'object') {
          continue;
        }
        const target = dbAdmins.find((u) => u.id === targetId);
        if (!target) continue;
        if (target.isDefaultUser || target.role === 'SUPERADMIN') {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akun Pemegang Key Utama / Superadmin dilindungi dan tidak dapat diubah lewat matriks tim.',
            },
            { status: 403 }
          );
        }
        if (
          sessionUser.role !== 'SUPERADMIN' &&
          (target.clientId || 'client-utama').trim() !== callerClientId
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Anda hanya dapat mengubah izin akun tim di ruang kerja klien Anda sendiri.',
            },
            { status: 403 }
          );
        }

        const sanitized = sanitizeAdminUserPermissions(item.permissions);
        if (!isPrivilegedDefaultOrSuperUser(sessionUser)) {
          if (sanitized.finance && !callerPerms.finance) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Akses ditolak (403 Forbidden). Anda tidak dapat mencentang menu Anggaran karena akun Anda tidak memegangnya.',
              },
              { status: 403 }
            );
          }
          if (
            (sanitized.settingsContent && !callerPerms.settingsContent) ||
            (sanitized.settingsTheme && !callerPerms.settingsTheme) ||
            (sanitized.settingsSchedule && !callerPerms.settingsSchedule) ||
            (sanitized.settingsDatabase && !callerPerms.settingsDatabase)
          ) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Akses ditolak (403 Forbidden). Anda tidak dapat memberikan akses sub-menu Pengaturan yang tidak Anda miliki.',
              },
              { status: 403 }
            );
          }
        }

        serverStore.upsertPanitiaUser({
          id: target.id,
          username: target.username,
          nama: target.nama,
          jabatan: target.jabatan,
          clientId: target.clientId,
          clientName: target.clientName,
          permissions: sanitized,
        });
        updatedCount += 1;
      }

      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );
      return NextResponse.json({
        success: true,
        updatedCount,
        message: `Matriks hak akses untuk ${updatedCount} akun tim berhasil disimpan!`,
        data: fullState,
      });
    }

    // 1C. Atur Link Pendaftaran Panitia Global (Aktifkan / Matikan / Reset Link 21-Kar / Pesan Sambutan)
    if (action === 'UPDATE_TEAM_JOIN_CONFIG') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin mengatur link pendaftaran panitia.',
          },
          { status: 403 }
        );
      }
      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const requestedClientId = String(body.clientId || callerClientId).trim();
      if (
        sessionUser.role !== 'SUPERADMIN' &&
        requestedClientId !== callerClientId
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Anda hanya dapat mengatur link di ruang kerja klien Anda sendiri.',
          },
          { status: 403 }
        );
      }
      const targetCid =
        sessionUser.role === 'SUPERADMIN' ? requestedClientId : callerClientId;
      const currentState = serverStore.getFullState(false, false);
      const existingRaw =
        targetCid === 'client-utama'
          ? currentState.settings.teamJoinConfig
          : currentState.settings.clientWorkspaces?.[targetCid]?.settings
              ?.teamJoinConfig;
      const baseCfg = ensureTeamJoinConfig(existingRaw);
      const nextCfg = serverStore.updateTeamJoinConfigForWorkspace(targetCid, {
        enabled:
          typeof body.enabled === 'boolean' ? body.enabled : baseCfg.enabled,
        inviteToken: body.rotateToken
          ? generateCommitteeShareToken(21)
          : baseCfg.inviteToken,
        welcomeNote:
          body.welcomeNote !== undefined
            ? String(body.welcomeNote || '').trim().slice(0, 320)
            : baseCfg.welcomeNote,
      });
      if (!nextCfg) {
        return NextResponse.json(
          { success: false, error: 'Ruang kerja klien tidak ditemukan.' },
          { status: 404 }
        );
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );
      return NextResponse.json({
        success: true,
        teamJoinConfig: nextCfg,
        message: body.rotateToken
          ? 'Link pendaftaran panitia global berhasil direset dengan kode terenkripsi baru.'
          : nextCfg.enabled
            ? 'Link pendaftaran panitia global aktif.'
            : 'Link pendaftaran panitia global dinonaktifkan.',
        data: fullState,
      });
    }

    // 1D. Setujui (ACC) Pendaftar Panitia Global + Terapkan Centang Menu Custom
    if (action === 'APPROVE_TEAM_JOIN') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin menyetujui pendaftar panitia.',
          },
          { status: 403 }
        );
      }
      const requestId = String(body.requestId || '').trim();
      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const requestedClientId = String(body.clientId || callerClientId).trim();
      if (
        sessionUser.role !== 'SUPERADMIN' &&
        requestedClientId !== callerClientId
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Anda hanya dapat menyetujui pendaftar di ruang kerja klien Anda sendiri.',
          },
          { status: 403 }
        );
      }
      const targetCid =
        sessionUser.role === 'SUPERADMIN' ? requestedClientId : callerClientId;
      if (!requestId) {
        return NextResponse.json(
          { success: false, error: 'ID permintaan pendaftaran wajib disertakan.' },
          { status: 400 }
        );
      }

      const pendingList = serverStore.getPendingTeamJoinRequests(targetCid);
      const pending = pendingList.find((r) => r.id === requestId);
      if (!pending) {
        return NextResponse.json(
          {
            success: false,
            error: 'Permintaan pendaftaran tidak ditemukan atau sudah diproses.',
          },
          { status: 404 }
        );
      }

      const sanitizedPermissions = sanitizeAdminUserPermissions(body.permissions);
      if (!isPrivilegedDefaultOrSuperUser(sessionUser)) {
        if (sanitizedPermissions.finance && !callerPerms.finance) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Anda tidak dapat mencentang menu Anggaran karena akun Anda sendiri tidak memegangnya.',
            },
            { status: 403 }
          );
        }
        if (
          (sanitizedPermissions.settingsContent && !callerPerms.settingsContent) ||
          (sanitizedPermissions.settingsTheme && !callerPerms.settingsTheme) ||
          (sanitizedPermissions.settingsSchedule && !callerPerms.settingsSchedule) ||
          (sanitizedPermissions.settingsDatabase && !callerPerms.settingsDatabase)
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Anda tidak dapat memberikan akses sub-menu Pengaturan yang tidak Anda miliki.',
            },
            { status: 403 }
          );
        }
      }

      const dbAdmins = serverStore.getAdminUsers();
      const cleanUsername = String(body.username || pending.username)
        .trim()
        .toLowerCase();
      if (
        dbAdmins.some((u) => u.username.trim().toLowerCase() === cleanUsername)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Username "@${cleanUsername}" sudah digunakan oleh akun lain.`,
          },
          { status: 400 }
        );
      }

      // Retrieve scrypt password hash from server-only vault (or local pending record)
      const vaultHash = await serverStore.fetchVaultCredentialByUserId(pending.id);
      const effectiveHash =
        vaultHash ||
        pending.passwordHash ||
        (body.password && String(body.password).trim().length >= 4
          ? hashPassword(String(body.password).trim())
          : undefined);

      const approvedJabatan =
        String(body.jabatan || pending.requestedRole || 'Panitia Acara').trim() ||
        'Panitia Acara';
      const approvedNama = String(body.nama || pending.nama).trim() || pending.nama;
      const approvedEmail =
        body.email !== undefined
          ? String(body.email).trim().toLowerCase()
          : pending.email;

      const panitiaUser = serverStore.upsertPanitiaUser({
        id: pending.id,
        username: cleanUsername,
        nama: approvedNama,
        ...(approvedEmail ? { email: approvedEmail } : {}),
        jabatan: approvedJabatan,
        clientId: targetCid,
        clientName: String(
          body.clientName || sessionUser.clientName || 'Klien Utama • Agung & Selo'
        ).trim(),
        permissions: sanitizedPermissions,
        ...(effectiveHash ? { passwordHash: effectiveHash } : {}),
      });

      if (panitiaUser.passwordHash) {
        await serverStore.persistUserCredentialToVault(panitiaUser);
      }
      serverStore.removePendingTeamJoinRequest(targetCid, pending.id);
      await serverStore.persistStateToSupabaseDirect();

      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );
      return NextResponse.json({
        success: true,
        message: `Akun "${panitiaUser.nama}" (@${panitiaUser.username}) disetujui dan langsung aktif!`,
        panitiaUser: {
          id: panitiaUser.id,
          username: panitiaUser.username,
          nama: panitiaUser.nama,
          email: panitiaUser.email,
          role: panitiaUser.role,
          jabatan: panitiaUser.jabatan,
          clientId: panitiaUser.clientId,
          clientName: panitiaUser.clientName,
          permissions: panitiaUser.permissions,
          isDefaultUser: false,
        },
        applicantPhone: pending.phone || '',
        data: fullState,
      });
    }

    // 1E. Tolak / Hapus Permintaan Gabung Panitia Global
    if (action === 'REJECT_TEAM_JOIN') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin menolak pendaftaran panitia.',
          },
          { status: 403 }
        );
      }
      const requestId = String(body.requestId || '').trim();
      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const requestedClientId = String(body.clientId || callerClientId).trim();
      if (
        sessionUser.role !== 'SUPERADMIN' &&
        requestedClientId !== callerClientId
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Anda hanya dapat mengelola antrean klien Anda sendiri.',
          },
          { status: 403 }
        );
      }
      const targetCid =
        sessionUser.role === 'SUPERADMIN' ? requestedClientId : callerClientId;
      const removed = serverStore.removePendingTeamJoinRequest(
        targetCid,
        requestId
      );
      if (!removed) {
        return NextResponse.json(
          { success: false, error: 'Permintaan tidak ditemukan.' },
          { status: 404 }
        );
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );
      return NextResponse.json({
        success: true,
        message: `Permintaan dari "${removed.nama}" ditolak dan dihapus dari antrean.`,
        data: fullState,
      });
    }

    // 2. Hapus / Cabut Akun Tim & Panitia (Pemilik Acara, Superadmin, atau Admin Klien / IT terdelegasi)
    if (action === 'DELETE_PANITIA') {
      if (!canManageWorkspaceTeam(sessionUser)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin menghapus akun tim / panitia.',
          },
          { status: 403 }
        );
      }

      const targetId = String(body.id || '').trim();
      if (!targetId) {
        return NextResponse.json(
          { success: false, error: 'ID akun tim wajib disertakan.' },
          { status: 400 }
        );
      }
      if (targetId === sessionUser.id) {
        return NextResponse.json(
          { success: false, error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' },
          { status: 400 }
        );
      }

      const callerClientId = (sessionUser.clientId || 'client-utama').trim();
      const targetUser = serverStore.getAdminUsers().find((u) => u.id === targetId);
      if (
        targetUser &&
        sessionUser.role !== 'SUPERADMIN' &&
        (targetUser.clientId || 'client-utama').trim() !== callerClientId
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Anda tidak dapat menghapus akun tim dari ruang kerja klien lain.',
          },
          { status: 403 }
        );
      }

      const deleted = serverStore.deletePanitiaUser(
        targetId,
        sessionUser.role === 'SUPERADMIN' ? undefined : callerClientId
      );
      if (!deleted) {
        return NextResponse.json(
          {
            success: false,
            error: 'Akun tidak ditemukan atau merupakan akun utama yang dilindungi.',
          },
          { status: 400 }
        );
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(
        !callerPerms.finance,
        !callerPerms.workspaceAdmin
      );
      return NextResponse.json({
        success: true,
        message: 'Akun tim berhasil dihapus.',
        data: fullState,
      });
    }

    if (!isPrivilegedDefaultOrSuperUser(sessionUser)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Akses ditolak (403 Forbidden). Hanya Pemegang Key Utama (Pemilik Acara / EO / Superadmin) yang dapat mengubah akun inti atau manajemen klien.',
        },
        { status: 403 }
      );
    }

    // 2A-SUPER. Tambah / Edit Akun Co-Superadmin / Partner Developer (Hanya oleh SUPERADMIN)
    if (action === 'UPSERT_SUPERADMIN') {
      if (sessionUser.role !== 'SUPERADMIN') {
        return NextResponse.json(
          {
            success: false,
            error: 'Hanya Superadmin yang dapat menambahkan atau mengubah akun Co-Superadmin / Developer.',
          },
          { status: 403 }
        );
      }

      const id = body.id ? String(body.id).trim() : undefined;
      const username = String(body.username || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_');
      const email = String(body.email || '').trim().toLowerCase();
      const nama = String(body.nama || '').trim();
      const jabatan = String(body.jabatan || 'Co-Developer & Superadmin').trim();
      const newPassword = String(body.password || '').trim();

      if (!username || !nama) {
        return NextResponse.json(
          {
            success: false,
            error: 'Username dan Nama Lengkap Developer wajib diisi.',
          },
          { status: 400 }
        );
      }

      if (!id && (!newPassword || newPassword.length < 6)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Kata sandi untuk akun Co-Superadmin / Developer baru minimal 6 karakter.',
          },
          { status: 400 }
        );
      }

      const dbAdmins = serverStore.getAdminUsers();
      const collidingOther = dbAdmins.find(
        (u) =>
          u.id !== id &&
          (u.username.toLowerCase() === username ||
            (email && u.email && u.email.toLowerCase() === email))
      );
      if (collidingOther && collidingOther.role !== 'SUPERADMIN') {
        return NextResponse.json(
          {
            success: false,
            error: 'Username atau Email tersebut sudah dipakai oleh akun klien/panitia lain.',
          },
          { status: 400 }
        );
      }

      const superUser = serverStore.upsertSuperadminUser({
        id,
        username,
        email: email || `${username}@meplanner.id`,
        nama,
        jabatan,
        ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
      });

      if (superUser.passwordHash) {
        await serverStore.persistUserCredentialToVault(superUser);
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(false);

      return NextResponse.json({
        success: true,
        message: id
          ? `Akun Co-Superadmin "${superUser.nama}" (@${superUser.username}) berhasil diperbarui.`
          : `Akun Co-Superadmin "${superUser.nama}" (@${superUser.username}) berhasil ditambahkan!`,
        superadminUser: superUser,
        data: fullState,
      });
    }

    // 2B-SUPER. Hapus Akun Co-Superadmin / Partner Developer (Hanya oleh SUPERADMIN)
    if (action === 'DELETE_SUPERADMIN') {
      if (sessionUser.role !== 'SUPERADMIN') {
        return NextResponse.json(
          {
            success: false,
            error: 'Hanya Superadmin yang dapat menghapus akun Co-Superadmin.',
          },
          { status: 403 }
        );
      }
      const targetId = String(body.id || '').trim();
      if (!targetId) {
        return NextResponse.json(
          { success: false, error: 'ID akun Co-Superadmin wajib disertakan.' },
          { status: 400 }
        );
      }
      const deleted = serverStore.deleteSuperadminUser(targetId);
      if (!deleted) {
        return NextResponse.json(
          {
            success: false,
            error: 'Akun tidak ditemukan atau merupakan akun Owner Utama yang dilindungi.',
          },
          { status: 400 }
        );
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(false);
      return NextResponse.json({
        success: true,
        message: 'Akun Co-Superadmin berhasil dihapus.',
        data: fullState,
      });
    }

    // 2B. Buat Grup Client Baru + 4 User Default Khusus Client (Superadmin / Komersialisasi)
    if (action === 'CREATE_CLIENT_GROUP_USERS') {
      const clientCode = String(body.clientCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const coupleLabel = String(body.coupleLabel || '').trim();
      const clientName =
        String(body.clientName || '').trim() ||
        `Client ${clientCode} • ${coupleLabel}`;
      const packageTier = (
        ['STARTER', 'EXCLUSIVE', 'ROYAL_VIP'].includes(String(body.packageTier))
          ? body.packageTier
          : 'EXCLUSIVE'
      ) as 'STARTER' | 'EXCLUSIVE' | 'ROYAL_VIP';
      const eventDate = String(body.eventDate || '2026-12-19').trim();
      const notes = String(body.notes || '').trim();
      const initialPassword = String(body.initialPassword || '').trim();

      if (!clientCode || !coupleLabel) {
        return NextResponse.json(
          {
            success: false,
            error: 'Kode Client dan Nama Pasangan Client wajib diisi.',
          },
          { status: 400 }
        );
      }

      if (!initialPassword || initialPassword.length < 6) {
        return NextResponse.json(
          {
            success: false,
            error: 'Password awal untuk 4 User Default Client minimal 6 karakter.',
          },
          { status: 400 }
        );
      }

      const clientId = `client-${clientCode.toLowerCase()}`;
      const createdUsers = serverStore.createClientDefaultUsersGroup({
        clientId,
        clientCode,
        clientName,
        coupleLabel,
        packageTier,
        eventDate,
        notes,
        passwordHash: hashPassword(initialPassword),
      });

      await Promise.all(
        createdUsers.map((u) =>
          u.passwordHash
            ? serverStore.persistUserCredentialToVault(u)
            : Promise.resolve(false)
        )
      );
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(false);

      return NextResponse.json({
        success: true,
        message: `Grup "${clientName}" beserta ${createdUsers.length} User Default berhasil dibuat!`,
        createdUsers,
        data: fullState,
      });
    }

    // 2C. Hapus Grup Client Sekunder & Seluruh User-nya (Hard Delete)
    if (action === 'DELETE_CLIENT_GROUP') {
      const clientId = String(body.clientId || '').trim();
      if (!clientId || clientId === 'client-utama') {
        return NextResponse.json(
          {
            success: false,
            error: 'Grup Client Utama sistem tidak dapat dihapus.',
          },
          { status: 400 }
        );
      }
      const ok = serverStore.deleteClientGroupAndUsers(clientId);
      if (!ok) {
        return NextResponse.json(
          { success: false, error: 'Gagal menghapus grup client.' },
          { status: 400 }
        );
      }
      await serverStore.persistStateToSupabaseDirect();
      const fullState = serverStore.getFullState(false);
      return NextResponse.json({
        success: true,
        message: 'Grup Client beserta seluruh akun di dalamnya berhasil dihapus bersih.',
        data: fullState,
      });
    }

    // 3. Ubah Username / Password Akun Inti
    // - SUPERADMIN: otomatis terotorisasi lintas workspace
    // - Klien / Mempelai / Keluarga: cukup verifikasi dengan Password Akun Sendiri Saat Ini (isolasi tenant ketat)
    const superadminConfirmation = String(body.superadminConfirmation || '').trim();
    const superadminPassword = String(body.superadminPassword || '').trim();
    const currentPassword = String(body.currentPassword || '').trim();
    const isAlreadySuperadminSession = sessionUser.role === 'SUPERADMIN';
    const isValidSuperadminOverride =
      Boolean(superadminConfirmation && superadminPassword) &&
      verifySuperadminIdentity(superadminConfirmation) &&
      verifySuperadminPassword(superadminPassword);

    const dbAdmins = serverStore.getAdminUsers();
    const targetUserId = String(body.targetUserId || sessionUser.id).trim();
    const targetAdmin =
      dbAdmins.find(
        (u) =>
          u.id === targetUserId ||
          u.username.toLowerCase() === targetUserId.toLowerCase()
      ) ||
      dbAdmins.find(
        (u) =>
          u.id === sessionUser.id ||
          u.username.toLowerCase() === sessionUser.username.toLowerCase()
      );

    if (!targetAdmin) {
      return NextResponse.json(
        { success: false, error: 'Akun target tidak ditemukan.' },
        { status: 404 }
      );
    }

    if (!isAlreadySuperadminSession && !isValidSuperadminOverride) {
      const actorClientId = (sessionUser.clientId || 'client-utama').trim();
      const targetClientId = (targetAdmin.clientId || 'client-utama').trim();

      // Strict tenant isolation & role boundary
      if (targetAdmin.role === 'SUPERADMIN' || targetClientId !== actorClientId) {
        return NextResponse.json(
          {
            success: false,
            error: 'Anda tidak memiliki izin mengubah akun pada ruang kerja lain.',
          },
          { status: 403 }
        );
      }
      if (
        sessionUser.role === 'PANITIA' &&
        targetAdmin.id !== sessionUser.id &&
        targetAdmin.username.toLowerCase() !== sessionUser.username.toLowerCase()
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Akun Panitia hanya dapat mengubah kredensial akunnya sendiri.',
          },
          { status: 403 }
        );
      }

      const actorRecord = dbAdmins.find(
        (u) =>
          u.id === sessionUser.id ||
          u.username.toLowerCase() === sessionUser.username.toLowerCase()
      );
      const actorHasPassword = Boolean(
        actorRecord && (actorRecord.passwordHash || actorRecord.password)
      );

      if (actorHasPassword) {
        const verifiedSelf =
          Boolean(currentPassword) &&
          Boolean(
            authenticateAdminCredentials(sessionUser.username, currentPassword) ||
              (sessionUser.email &&
                authenticateAdminCredentials(sessionUser.email, currentPassword))
          );
        if (!verifiedSelf) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Password akun Anda saat ini tidak cocok. Masukkan password akun yang sedang login untuk menyimpan perubahan.',
            },
            { status: 403 }
          );
        }
      }
    }

    const newUsername = String(body.newUsername || targetAdmin.username)
      .trim()
      .toLowerCase();
    const newName = String(body.newName || targetAdmin.nama).trim();
    const newPassword = String(body.newPassword || '').trim();

    if (!newUsername) {
      return NextResponse.json(
        { success: false, error: 'Username tidak boleh kosong.' },
        { status: 400 }
      );
    }

    const duplicateOther = dbAdmins.find(
      (u) => u.id !== targetAdmin.id && u.username.toLowerCase() === newUsername
    );
    if (duplicateOther) {
      return NextResponse.json(
        { success: false, error: 'Username sudah dipakai oleh akun lain.' },
        { status: 400 }
      );
    }

    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        {
          success: false,
          error: 'Kata sandi baru minimal harus 6 karakter.',
        },
        { status: 400 }
      );
    }

    const newEmail =
      body.newEmail !== undefined
        ? String(body.newEmail).trim().toLowerCase()
        : undefined;
    const newJabatan =
      body.newJabatan !== undefined
        ? String(body.newJabatan).trim()
        : undefined;

    if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return NextResponse.json(
        { success: false, error: 'Format email Google tertaut tidak valid.' },
        { status: 400 }
      );
    }

    const updatedAdmin = serverStore.updateAdminUser(targetAdmin.id, {
      nama: newName,
      username: newUsername,
      ...(newJabatan ? { jabatan: newJabatan } : {}),
      ...(newEmail !== undefined
        ? { email: newEmail || `${newUsername}@wedding.local` }
        : {}),
      ...(isAlreadySuperadminSession && body.clientId
        ? { clientId: String(body.clientId).trim() }
        : {}),
      ...(isAlreadySuperadminSession && body.clientName
        ? { clientName: String(body.clientName).trim() }
        : {}),
      ...(newPassword
        ? {
            passwordHash: hashPassword(newPassword),
            password: '',
          }
        : {}),
    });

    if (updatedAdmin.passwordHash) {
      await serverStore.persistUserCredentialToVault(updatedAdmin);
    }
    await serverStore.persistStateToSupabaseDirect();
    const fullState = serverStore.getFullState(false);

    const isSelfUpdate =
      targetAdmin.id === sessionUser.id ||
      targetAdmin.username.toLowerCase() === sessionUser.username.toLowerCase();

    const responseUser = isSelfUpdate
      ? {
          id: updatedAdmin.id,
          username: updatedAdmin.username,
          nama: updatedAdmin.nama,
          role: updatedAdmin.role,
          jabatan: updatedAdmin.jabatan,
          email: updatedAdmin.email,
          isDefaultUser: updatedAdmin.isDefaultUser,
          clientId: updatedAdmin.clientId,
          clientName: updatedAdmin.clientName,
        }
      : sessionUser;

    const response = NextResponse.json({
      success: true,
      message: `Kredensial akun "${updatedAdmin.username}" berhasil diperbarui dengan verifikasi Superadmin.`,
      user: responseUser,
      data: fullState,
    });

    if (isSelfUpdate) {
      const refreshedToken = createSessionToken(updatedAdmin);
      setSessionCookie(response, refreshedToken);
    }

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: 'Gagal memperbarui kredensial akun.',
        detail: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
