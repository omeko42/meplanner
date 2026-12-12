import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { verifyAdminRequest } from '@/lib/auth';
import { apiError, rateLimit, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { isValidCommitteePin, isValidCommitteeToken, normalizeCommitteePin } from '@/lib/committeeHub';
import { decryptCommitteePin } from '@/lib/committeeCrypto';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { resolveClientIp } from '@/lib/env';
import {
  clearCommitteeSessionCookie,
  createCommitteeSessionToken,
  findWorkspaceByCommitteeToken,
  isCommitteeSessionValidForWorkspace,
  readCommitteeSession,
  setCommitteeSessionCookie,
  timingSafeStringEqual,
} from '@/lib/committeeSession';

export const dynamic = 'force-dynamic';

function extractTokenInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/\/panitia\/([0-9A-Za-z]{21})(?:[/?#]|$)/i);
  if (match?.[1]) return match[1];
  return trimmed;
}

/**
 * GET /api/committee/auth?token=<21-char-Base62>
 * Checks if a Master or Scoped EO Pass link is active and whether the current
 * browser already holds a valid session cookie. Never leaks PINs or committee data.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = rateLimitByIp(req, 'committee:meta', {
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak permintaan. Coba sebentar lagi.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const rawToken = extractTokenInput(req.nextUrl.searchParams.get('token') || '');
    if (!isValidCommitteeToken(rawToken)) {
      return NextResponse.json(
        {
          success: true,
          found: false,
          enabled: false,
          alreadyAuthenticated: false,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const state = await serverStore.reconcileWithSupabase();
    const ws = findWorkspaceByCommitteeToken(state, rawToken);
    if (!ws) {
      return NextResponse.json(
        {
          success: true,
          found: false,
          enabled: false,
          alreadyAuthenticated: false,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const adminSession = verifyAdminRequest(req);
    const isAdminForWs = Boolean(
      adminSession &&
        (adminSession.role === 'SUPERADMIN' ||
          (adminSession.clientId || 'client-utama') === ws.clientId)
    );
    const committeeSession = readCommitteeSession(req);
    const hasValidPinSession = isCommitteeSessionValidForWorkspace(committeeSession, ws);

    return NextResponse.json(
      {
        success: true,
        found: true,
        enabled: ws.passEnabled,
        requirePin: ws.requirePin,
        eventLabel: ws.eventLabel,
        eventDateLabel: ws.eventDateLabel,
        eventVenue: ws.eventVenue,
        teamJoinInviteToken: ws.teamJoinInviteToken,
        passLabel: ws.passLabel,
        passDivisionHint: ws.passDivisionHint || '',
        allowedScopes: ws.allowedScopes,
        alreadyAuthenticated: isAdminForWs || hasValidPinSession,
        actorName: isAdminForWs
          ? adminSession?.nama || adminSession?.username || 'Admin'
          : hasValidPinSession
            ? committeeSession?.actorName || 'Panitia'
            : '',
        isAdmin: isAdminForWs,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memeriksa akses Ruang Panitia.',
      500
    );
  }
}

/**
 * POST /api/committee/auth
 * Verifies a 21-char Base62 Master or Scoped Team Pass token + AES-256-GCM PIN
 * and issues a signed HttpOnly cookie bound to that specific pass.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const ipLimit = rateLimitByIp(req, 'committee:pin:ip', {
      limit: 12,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return apiError(
        `Terlalu banyak percobaan PIN. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      token?: string;
      pin?: string;
      actorName?: string;
      turnstileToken?: string;
    } | null;

    const token = extractTokenInput(body?.token || '');
    const pin = normalizeCommitteePin(body?.pin || '');
    const actorName = String(body?.actorName || '')
      .trim()
      .slice(0, 60);

    if (!isValidCommitteeToken(token)) {
      return apiError('Tautan Ruang Panitia tidak valid.', 400, {
        code: 'INVALID_TOKEN',
      });
    }

    // Cloudflare Turnstile verification (active when configured in production)
    const captcha = await verifyTurnstileToken(body?.turnstileToken, {
      expectedAction: 'committee_pin',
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

    const tokenLimit = rateLimit(`committee:pin:token:${token}`, {
      limit: 25,
      windowMs: 10 * 60 * 1000,
    });
    if (!tokenLimit.allowed) {
      return apiError(
        'Terlalu banyak percobaan gagal pada tautan ini. Minta koordinator cek/ganti PIN.',
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(tokenLimit.retryAfterSeconds) },
        }
      );
    }

    const state = await serverStore.reconcileWithSupabase();
    const ws = findWorkspaceByCommitteeToken(state, token);
    if (!ws || !ws.passEnabled) {
      return apiError(
        'Tautan Ruang Panitia tidak ditemukan atau sedang dinonaktifkan.',
        404,
        { code: 'COMMITTEE_NOT_FOUND' }
      );
    }

    const expectedPin = decryptCommitteePin(ws.matchedEncryptedPin);
    if (ws.requirePin) {
      if (!isValidCommitteePin(pin)) {
        return apiError('Masukkan PIN panitia (4–8 karakter).', 400, {
          code: 'INVALID_PIN_FORMAT',
        });
      }
      if (!expectedPin || !timingSafeStringEqual(pin, expectedPin)) {
        return apiError('PIN salah. Periksa kembali PIN khusus tim Anda.', 401, {
          code: 'WRONG_PIN',
        });
      }
    }

    const safeActor = actorName || ws.passDivisionHint || 'Panitia';
    const sessionJwt = createCommitteeSessionToken({
      clientId: ws.clientId,
      passId: ws.passId,
      passLabel: ws.passLabel,
      shareToken: ws.matchedShareToken,
      actorName: safeActor,
      pinCode: expectedPin,
    });

    const response = NextResponse.json(
      {
        success: true,
        token: ws.matchedShareToken,
        clientId: ws.clientId,
        eventLabel: ws.eventLabel,
        passId: ws.passId,
        passLabel: ws.passLabel,
        allowedScopes: ws.allowedScopes,
        canUpload: ws.canUpload,
        actorName: safeActor,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
    return setCommitteeSessionCookie(response, sessionJwt);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memverifikasi PIN panitia.',
      500
    );
  }
}

/**
 * DELETE /api/committee/auth
 * Clears the PIN-based committee session cookie.
 */
export async function DELETE(req: NextRequest) {
  const originGuard = rejectDisallowedOrigin(req);
  if (originGuard) return originGuard;
  const response = NextResponse.json({ success: true });
  return clearCommitteeSessionCookie(response);
}
