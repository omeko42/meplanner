import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { hashPassword } from '@/lib/auth';
import { apiError, rateLimit, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { isValidCommitteeToken } from '@/lib/committeeHub';
import { findWorkspaceByTeamJoinToken } from '@/lib/committeeSession';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { resolveClientIp } from '@/lib/env';
import type { PendingTeamJoinRequest } from '@/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/committee/join?token=<21-char-Base62>
 * Public metadata check for the Global Team Self-Registration link (`/panitia/daftar/[token]`).
 * Never leaks guest data, budgets, PINs, or other applicants.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = rateLimitByIp(req, 'committee:join:meta', {
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak permintaan. Coba sebentar lagi.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const token = String(req.nextUrl.searchParams.get('token') || '').trim();
    if (!isValidCommitteeToken(token)) {
      return NextResponse.json(
        { success: true, found: false, enabled: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const state = await serverStore.reconcileWithSupabase();
    const ws = findWorkspaceByTeamJoinToken(state, token);
    if (!ws) {
      return NextResponse.json(
        { success: true, found: false, enabled: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json(
      {
        success: true,
        found: true,
        enabled: ws.enabled,
        eventLabel: ws.eventLabel,
        eventDateLabel: ws.eventDateLabel,
        eventVenue: ws.eventVenue,
        welcomeNote: ws.welcomeNote,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return apiError(
      err instanceof Error
        ? err.message
        : 'Gagal memeriksa tautan pendaftaran panitia.',
      500
    );
  }
}

/**
 * POST /api/committee/join
 * Public self-registration endpoint for prospective committee members via the
 * encrypted 21-char Global Team Join link. Protected by Cloudflare Turnstile
 * and rate limits; accounts remain PENDING until explicitly approved by the
 * Event Owner / delegated Workspace Admin with custom menu permissions.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const ipLimit = rateLimitByIp(req, 'committee:join:submit', {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return apiError(
        `Terlalu banyak pendaftaran dari perangkat ini. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      token?: string;
      nama?: string;
      requestedRole?: string;
      username?: string;
      password?: string;
      email?: string;
      phone?: string;
      note?: string;
      turnstileToken?: string;
    } | null;

    const token = String(body?.token || '').trim();
    const nama = String(body?.nama || '').trim().slice(0, 80);
    const requestedRole = String(body?.requestedRole || '').trim().slice(0, 80);
    const username = String(body?.username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 40);
    const password = String(body?.password || '').trim();
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 120);
    const phone = String(body?.phone || '').trim().slice(0, 30);
    const note = String(body?.note || '').trim().slice(0, 240);

    if (!isValidCommitteeToken(token)) {
      return apiError('Tautan pendaftaran panitia tidak valid.', 400, {
        code: 'INVALID_TOKEN',
      });
    }

    const captcha = await verifyTurnstileToken(body?.turnstileToken, {
      expectedAction: 'team_join',
      remoteIp: resolveClientIp(req.headers),
    });
    if (!captcha.success) {
      return apiError(
        captcha.skipped
          ? 'Verifikasi keamanan Cloudflare sedang tidak tersedia. Coba lagi nanti.'
          : 'Verifikasi Cloudflare Turnstile gagal. Silakan centang ulang lalu coba lagi.',
        403,
        { code: 'CAPTCHA_FAILED' }
      );
    }

    if (!nama || !requestedRole || !username) {
      return apiError(
        'Nama lengkap, peran/seksi yang diajukan, dan username login wajib diisi.',
        400
      );
    }
    if (username.length < 3) {
      return apiError('Username minimal 3 karakter (huruf/angka).', 400);
    }
    if (!password || password.length < 4) {
      return apiError('Password atau PIN pribadi minimal 4 karakter.', 400);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return apiError('Format alamat email Google tidak valid.', 400);
    }

    const tokLimit = rateLimit(`committee:join:tok:${token}`, {
      limit: 40,
      windowMs: 60 * 60 * 1000,
    });
    if (!tokLimit.allowed) {
      return apiError(
        'Batas antrean pendaftaran sementara tercapai. Hubungi pemilik acara.',
        429,
        { code: 'RATE_LIMITED' }
      );
    }

    const state = await serverStore.reconcileWithSupabase();
    const ws = findWorkspaceByTeamJoinToken(state, token);
    if (!ws || !ws.enabled) {
      return apiError(
        'Link pendaftaran panitia tidak ditemukan atau sedang ditutup oleh pemilik acara.',
        404,
        { code: 'JOIN_LINK_CLOSED' }
      );
    }

    // Check username collision against existing adminUsers & pending requests
    const existingAdmin = serverStore
      .getAdminUsers()
      .find((u) => u.username.trim().toLowerCase() === username);
    if (existingAdmin) {
      return apiError(
        `Username "@${username}" sudah terpakai. Silakan pilih username lain (mis. tambah angka).`,
        409,
        { code: 'USERNAME_TAKEN' }
      );
    }

    const pendingList = serverStore.getPendingTeamJoinRequests(ws.clientId);
    const duplicatePending = pendingList.find(
      (p) => p.status === 'PENDING' && p.username.toLowerCase() === username
    );
    if (duplicatePending) {
      return apiError(
        `Pendaftaran dengan username "@${username}" sudah masuk antrean dan sedang menunggu persetujuan pemilik acara.`,
        409,
        { code: 'ALREADY_PENDING' }
      );
    }

    const requestId = `panitia_join_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const pwHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    const pendingReq: PendingTeamJoinRequest = {
      id: requestId,
      clientId: ws.clientId,
      nama,
      requestedRole,
      username,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      ...(note ? { note } : {}),
      status: 'PENDING',
      createdAt,
      passwordHash: pwHash,
    };

    // Persist scrypt credential hash to server-only Supabase vault (never stored in wedding_state JSON!)
    await serverStore.persistUserCredentialToVault({
      id: requestId,
      username,
      nama,
      role: 'PANITIA',
      jabatan: requestedRole,
      email: email || `${username}@wedding.local`,
      isDefaultUser: false,
      clientId: ws.clientId,
      clientName: ws.clientName,
      passwordHash: pwHash,
    });

    serverStore.addPendingTeamJoinRequest(ws.clientId, pendingReq);
    await serverStore.persistStateToSupabaseDirect();

    return NextResponse.json(
      {
        success: true,
        message:
          'Pendaftaran panitia berhasil dikirim! Menunggu persetujuan Pemilik Acara.',
        request: {
          id: pendingReq.id,
          nama: pendingReq.nama,
          requestedRole: pendingReq.requestedRole,
          username: pendingReq.username,
          email: pendingReq.email,
          status: pendingReq.status,
          createdAt: pendingReq.createdAt,
        },
        eventLabel: ws.eventLabel,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mengirim pendaftaran panitia.',
      500
    );
  }
}
