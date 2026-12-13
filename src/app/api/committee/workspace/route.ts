import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { verifyAdminRequest } from '@/lib/auth';
import { resolveUserPermissions } from '@/lib/adminPermissions';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import {
  ALL_COMMITTEE_SCOPES,
  buildCoupleOrEventLabel,
  ensureCommitteeHubConfig,
  isValidCommitteeToken,
} from '@/lib/committeeHub';
import { decryptCommitteePin, encryptCommitteePin } from '@/lib/committeeCrypto';
import {
  findWorkspaceByCommitteeToken,
  getCommitteePresence,
  isCommitteeSessionValidForWorkspace,
  readCommitteeSession,
  sanitizeCommitteeVendorContacts,
  sanitizeHubForPanitia,
  touchCommitteePresence,
} from '@/lib/committeeSession';
import {
  applyAtomicCommitteeOp,
  CommitteeAtomicOp,
} from '@/lib/committeeOps';
import type {
  CommitteeHubConfig,
  CommitteePermissionScope,
  WeddingSettings,
} from '@/types';

export const dynamic = 'force-dynamic';

function projectHubForOwner(hub: CommitteeHubConfig): CommitteeHubConfig {
  return {
    ...hub,
    access: {
      ...hub.access,
      pinCode: decryptCommitteePin(hub.access.pinCode),
    },
    accessPasses: (hub.accessPasses || []).map((p) => ({
      ...p,
      pinCode: decryptCommitteePin(p.pinCode),
    })),
  };
}

function encryptAllHubPins(
  hub: CommitteeHubConfig,
  fallback?: CommitteeHubConfig
): CommitteeHubConfig {
  const fbPassMap = new Map(
    (fallback?.accessPasses || []).map((p) => [p.id, p.pinCode])
  );
  return {
    ...hub,
    access: {
      ...hub.access,
      pinCode: encryptCommitteePin(
        hub.access.pinCode || fallback?.access?.pinCode || ''
      ),
    },
    accessPasses: (hub.accessPasses || []).map((p) => ({
      ...p,
      pinCode: encryptCommitteePin(p.pinCode || fbPassMap.get(p.id) || ''),
    })),
  };
}

async function resolveAuthorizedContext(
  req: NextRequest,
  rawToken?: string,
  requestedClientId?: string
) {
  const state = await serverStore.reconcileWithSupabase();
  const adminSession = verifyAdminRequest(req);
  const token = String(rawToken || '').trim();

  // Path 1: Token-based access (Master Pass or Scoped Crew Pass via /panitia/[token])
  if (isValidCommitteeToken(token)) {
    const ws = findWorkspaceByCommitteeToken(state, token);
    if (!ws) return null;

    const pinSession = readCommitteeSession(req);
    const isPinValid = isCommitteeSessionValidForWorkspace(pinSession, ws);

    // Always prioritize an active panitia pass session on /panitia/[token] so that
    // even if the same browser also holds an /admin cookie (e.g. owner testing a crew link),
    // edits are attributed to the crew member's entered name & pass role — never overwritten by Admin.
    if (isPinValid && pinSession) {
      return {
        ws,
        isAdmin: false,
        isOwnerAdmin: false,
        actorName: pinSession.actorName || 'Panitia',
        passId: ws.passId,
        passLabel: ws.passLabel,
        allowedScopes: ws.allowedScopes,
        canEdit: ws.allowedScopes.length > 0,
        canUpload: ws.canUpload,
      };
    }

    const adminPerms = adminSession ? resolveUserPermissions(adminSession) : null;
    const isAdmin = Boolean(
      adminSession &&
        (adminSession.role === 'SUPERADMIN' ||
          (adminSession.clientId || 'client-utama') === ws.clientId) &&
        (adminPerms?.committee || adminPerms?.workspaceAdmin)
    );
    const isOwnerAdmin = Boolean(isAdmin && adminPerms?.workspaceAdmin);

    if (!isAdmin) return null;

    const actorName = adminSession?.nama || adminSession?.username || 'Pemilik Acara';
    const passLabel =
      adminSession?.jabatan || (isOwnerAdmin ? 'Pemilik Acara' : 'Akun Panitia');
    const allowedScopes: CommitteePermissionScope[] = isOwnerAdmin
      ? [...ALL_COMMITTEE_SCOPES]
      : adminPerms?.committeeScopes ?? [...ALL_COMMITTEE_SCOPES];
    const canUpload = isOwnerAdmin
      ? true
      : allowedScopes.includes('venue') || allowedScopes.includes('scripts');

    return {
      ws,
      isAdmin: true,
      isOwnerAdmin,
      actorName,
      passId: 'admin',
      passLabel,
      allowedScopes,
      canEdit: allowedScopes.length > 0,
      canUpload,
    };
  }

  // Path 2: Authenticated Admin calling directly by clientId (from Admin Dashboard tab)
  if (adminSession) {
    const adminPerms = resolveUserPermissions(adminSession);
    if (!adminPerms.committee && !adminPerms.workspaceAdmin) {
      return null;
    }
    const cid =
      adminSession.role === 'SUPERADMIN'
        ? String(requestedClientId || adminSession.clientId || 'client-utama').trim()
        : (adminSession.clientId || 'client-utama').trim();
    const isPrimary = cid === 'client-utama' || !state.settings.clientWorkspaces?.[cid];
    const effectiveCid = isPrimary ? 'client-utama' : cid;
    const settings: WeddingSettings = isPrimary
      ? state.settings
      : { ...state.settings, ...(state.settings.clientWorkspaces?.[effectiveCid]?.settings || {}) };
    const budgetItems = isPrimary
      ? state.budgetItems || []
      : state.settings.clientWorkspaces?.[effectiveCid]?.budgetItems || [];
    const hub = ensureCommitteeHubConfig(settings.committeeHub, settings);
    const isOwnerAdmin = adminPerms.workspaceAdmin;
    const resolvedScopes: CommitteePermissionScope[] = isOwnerAdmin
      ? [...ALL_COMMITTEE_SCOPES]
      : adminPerms.committeeScopes ?? [...ALL_COMMITTEE_SCOPES];
    const resolvedCanUpload =
      isOwnerAdmin ||
      resolvedScopes.includes('venue') ||
      resolvedScopes.includes('scripts');

    return {
      ws: {
        clientId: effectiveCid,
        eventLabel: buildCoupleOrEventLabel(settings),
        settings,
        hub,
        vendorContacts: sanitizeCommitteeVendorContacts(budgetItems),
        schedules: Array.isArray(settings.scheduleEvents) ? settings.scheduleEvents : [],
        passId: 'admin',
        passLabel: adminSession.jabatan || (isOwnerAdmin ? 'Pemilik Acara' : 'Akun Panitia'),
        isMasterPass: isOwnerAdmin,
        passEnabled: true,
        matchedShareToken: hub.access.shareToken,
        matchedEncryptedPin: hub.access.pinCode,
        allowedScopes: resolvedScopes,
        canUpload: resolvedCanUpload,
      },
      isAdmin: true,
      isOwnerAdmin,
      actorName: adminSession.nama || adminSession.username || 'Admin',
      passId: 'admin',
      passLabel: adminSession.jabatan || (isOwnerAdmin ? 'Pemilik Acara' : 'Akun Panitia'),
      allowedScopes: resolvedScopes,
      canEdit: resolvedScopes.length > 0,
      canUpload: resolvedCanUpload,
    };
  }

  return null;
}

/**
 * GET /api/committee/workspace?token=<21-char>[&clientId=...][&tab=...]
 * Returns the latest merged Committee Hub, active crew presence & soft locks,
 * revision number, and scoped permissions.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = rateLimitByIp(req, 'committee:ws:get', {
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak permintaan. Coba sebentar lagi.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const rawToken = req.nextUrl.searchParams.get('token') || '';
    const clientIdParam = req.nextUrl.searchParams.get('clientId') || '';
    const activeTab = req.nextUrl.searchParams.get('tab') || 'overview';
    const editingTargetKey = req.nextUrl.searchParams.get('editing') || undefined;

    const ctx = await resolveAuthorizedContext(req, rawToken, clientIdParam);
    if (!ctx) {
      return apiError(
        'Sesi Ruang Panitia tidak valid atau sudah berakhir. Silakan masukkan PIN kembali.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    const presence = touchCommitteePresence(ctx.ws.clientId, {
      actorName: ctx.actorName,
      passLabel: ctx.passLabel,
      activeTab,
      editingTargetKey,
    });

    return NextResponse.json(
      {
        success: true,
        clientId: ctx.ws.clientId,
        eventLabel: ctx.ws.eventLabel,
        actorName: ctx.actorName,
        isAdmin: ctx.isAdmin,
        isOwnerAdmin: ctx.isOwnerAdmin,
        passId: ctx.passId,
        passLabel: ctx.passLabel,
        allowedScopes: ctx.allowedScopes,
        canEdit: ctx.canEdit,
        canUpload: ctx.canUpload,
        revision: ctx.ws.hub.revision || 1,
        hub: ctx.isOwnerAdmin
          ? projectHubForOwner(ctx.ws.hub)
          : sanitizeHubForPanitia(ctx.ws.hub),
        vendorContacts: ctx.ws.vendorContacts,
        schedules: ctx.ws.schedules,
        presence,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memuat Ruang Panitia.',
      500
    );
  }
}

/**
 * POST /api/committee/workspace
 * Supports:
 *  - HEARTBEAT: updates live crew online presence & soft-lock target (zero DB writes)
 *  - OP: atomic per-item mutation merged on top of freshly-reconciled Supabase state (zero crew overwrite!)
 *  - SAVE_HUB: Owner-Admin only (for template switching & Master/Team Pass management)
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'committee:ws:post', {
      limit: 80,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const body = (await req.json().catch(() => null)) as {
      token?: string;
      clientId?: string;
      action?: 'OP' | 'HEARTBEAT' | 'SAVE_HUB' | 'ADD_COMMENT' | 'ACK_ANNOUNCEMENT';
      op?: CommitteeAtomicOp;
      activeTab?: string;
      editingTargetKey?: string;
      hub?: Partial<CommitteeHubConfig>;
      comment?: { targetType?: string; targetId?: string; message?: string };
      announcementId?: string;
    } | null;

    if (!body) {
      return apiError('Payload tidak valid.', 400);
    }

    const ctx = await resolveAuthorizedContext(req, body.token, body.clientId);
    if (!ctx) {
      return apiError(
        'Sesi Ruang Panitia tidak valid atau PIN telah diubah oleh pemilik acara.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    // 1. Lightweight Presence & Soft-Lock Heartbeat (in-memory, fast!)
    if (body.action === 'HEARTBEAT') {
      const presence = touchCommitteePresence(ctx.ws.clientId, {
        actorName: ctx.actorName,
        passLabel: ctx.passLabel,
        activeTab: body.activeTab || 'overview',
        editingTargetKey: body.editingTargetKey || undefined,
      });
      return NextResponse.json(
        {
          success: true,
          revision: ctx.ws.hub.revision || 1,
          presence,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const existingHub = ctx.ws.hub;
    let nextHub: CommitteeHubConfig;
    let summary = 'Perubahan disimpan';

    // 2. Atomic Operation (Zero-Overwrite Multi-Crew Architecture!)
    let atomicOp: CommitteeAtomicOp | undefined = body.op;
    if (!atomicOp && body.action === 'ADD_COMMENT') {
      atomicOp = {
        type: 'ADD_COMMENT',
        targetType: (String(body.comment?.targetType || 'GENERAL').toUpperCase() as
          | 'RUNDOWN'
          | 'SCRIPT'
          | 'VENUE'
          | 'DIVISION'
          | 'GENERAL'),
        targetId: body.comment?.targetId,
        message: String(body.comment?.message || ''),
      };
    } else if (!atomicOp && body.action === 'ACK_ANNOUNCEMENT') {
      atomicOp = {
        type: 'ACK_ANNOUNCEMENT',
        announcementId: String(body.announcementId || ''),
      };
    }

    if (atomicOp) {
      const result = applyAtomicCommitteeOp(existingHub, atomicOp, {
        actorName: ctx.actorName,
        roleBadge: ctx.passLabel,
        isAdmin: ctx.isOwnerAdmin,
        allowedScopes: ctx.allowedScopes,
        canUpload: ctx.canUpload,
      });
      if (!result.ok) {
        return apiError(result.error, result.status, { code: result.code });
      }
      nextHub = encryptAllHubPins(result.hub, existingHub);
      summary = result.summary;
    } else if (body.action === 'SAVE_HUB') {
      // Full hub replacement is strictly reserved for Owner Admins (templates, access passes, PINs).
      // Concurrent PIN crew MUST use atomic `OP` so they can never clobber another team's work!
      if (!ctx.isOwnerAdmin) {
        return apiError(
          'Pembaruan penuh hanya tersedia untuk Pemilik Acara. Gunakan aksi per-item agar data kru lain tidak tertimpa.',
          403,
          { code: 'ATOMIC_OP_REQUIRED' }
        );
      }
      if (!body.hub || typeof body.hub !== 'object') {
        return apiError('Payload data Ruang Panitia tidak valid.', 400);
      }
      const normalized = ensureCommitteeHubConfig(body.hub, ctx.ws.settings);
      nextHub = encryptAllHubPins(
        {
          ...normalized,
          revision: (existingHub.revision || 1) + 1,
          updatedBy: ctx.actorName,
        },
        existingHub
      );
      summary = 'Pengaturan Ruang Panitia diperbarui';
    } else {
      return apiError('Aksi Ruang Panitia tidak dikenali.', 400);
    }

    const saved = serverStore.updateCommitteeHubForWorkspace(ctx.ws.clientId, nextHub);
    if (!saved) {
      return apiError('Workspace tidak ditemukan.', 404);
    }

    const cloudSaved = await serverStore.persistStateToSupabaseDirect();
    const presence = getCommitteePresence(ctx.ws.clientId);

    return NextResponse.json(
      {
        success: true,
        cloudSaved,
        summary,
        revision: saved.revision || 1,
        updatedAt: saved.updatedAt,
        hub: ctx.isOwnerAdmin
          ? projectHubForOwner(saved)
          : sanitizeHubForPanitia(saved),
        presence,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal menyimpan perubahan Ruang Panitia.',
      500
    );
  }
}
