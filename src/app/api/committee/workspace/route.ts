import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { verifyAdminRequest } from '@/lib/auth';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import {
  ensureCommitteeHubConfig,
  isValidCommitteeToken,
  makeCommitteeId,
} from '@/lib/committeeHub';
import {
  findWorkspaceByCommitteeToken,
  isCommitteeSessionValidForWorkspace,
  readCommitteeSession,
  sanitizeHubForPanitia,
} from '@/lib/committeeSession';
import { decryptCommitteePin, encryptCommitteePin } from '@/lib/committeeCrypto';
import type { CommitteeCommentTarget, CommitteeHubConfig } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_COMMENT_TARGETS = new Set<CommitteeCommentTarget>([
  'RUNDOWN',
  'SCRIPT',
  'VENUE',
  'DIVISION',
  'GENERAL',
]);

async function resolveAuthorizedContext(req: NextRequest, rawToken: string) {
  const token = String(rawToken || '').trim();
  if (!isValidCommitteeToken(token)) return null;

  const state = await serverStore.reconcileWithSupabase();
  const ws = findWorkspaceByCommitteeToken(state, token);
  if (!ws) return null;

  const adminSession = verifyAdminRequest(req);
  const isAdmin = Boolean(
    adminSession &&
      (adminSession.role === 'SUPERADMIN' ||
        (adminSession.clientId || 'client-utama') === ws.clientId)
  );
  const pinSession = readCommitteeSession(req);
  const isPinValid = isCommitteeSessionValidForWorkspace(pinSession, ws);

  if (!isAdmin && !isPinValid) return null;

  const actorName = isAdmin
    ? adminSession?.nama || adminSession?.username || 'Pemilik Acara'
    : pinSession?.actorName || 'Panitia';

  return {
    ws,
    isAdmin,
    actorName,
    canEdit: isAdmin || ws.hub.access.allowPanitiaEdit,
    canUpload: isAdmin || ws.hub.access.allowPanitiaUpload,
  };
}

/**
 * GET /api/committee/workspace?token=<shareToken>
 * Returns the Committee Hub data + non-financial vendor directory for an
 * authenticated PIN panitia session or logged-in Admin user.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = rateLimitByIp(req, 'committee:ws:get', {
      limit: 90,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak permintaan. Coba sebentar lagi.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const rawToken = req.nextUrl.searchParams.get('token') || '';
    const ctx = await resolveAuthorizedContext(req, rawToken);
    if (!ctx) {
      return apiError(
        'Sesi Ruang Panitia tidak valid atau sudah berakhir. Silakan masukkan PIN kembali.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    return NextResponse.json(
      {
        success: true,
        clientId: ctx.ws.clientId,
        eventLabel: ctx.ws.eventLabel,
        actorName: ctx.actorName,
        isAdmin: ctx.isAdmin,
        canEdit: ctx.canEdit,
        canUpload: ctx.canUpload,
        hub: ctx.isAdmin
          ? {
              ...ctx.ws.hub,
              access: {
                ...ctx.ws.hub.access,
                pinCode: decryptCommitteePin(ctx.ws.hub.access.pinCode),
              },
            }
          : sanitizeHubForPanitia(ctx.ws.hub),
        vendorContacts: ctx.ws.vendorContacts,
        schedules: ctx.ws.schedules,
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
 * Persists collaborative edits from PIN-authenticated panitia or Admin directly to Supabase Cloud.
 * Actions:
 *  - SAVE_HUB: replaces hub content (for PIN panitia, `hub.access` is strictly locked to existing server value!)
 *  - ADD_COMMENT: always allowed for authenticated panitia even in read-only/comment mode
 *  - ACK_ANNOUNCEMENT: marks an announcement as read by the current panitia actor
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'committee:ws:post', {
      limit: 45,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak perubahan dalam waktu singkat. Tunggu sebentar.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const body = (await req.json().catch(() => null)) as {
      token?: string;
      action?: 'SAVE_HUB' | 'ADD_COMMENT' | 'ACK_ANNOUNCEMENT';
      hub?: Partial<CommitteeHubConfig>;
      comment?: {
        targetType?: string;
        targetId?: string;
        message?: string;
      };
      announcementId?: string;
    } | null;

    if (!body?.token) {
      return apiError('Token Ruang Panitia wajib disertakan.', 400, {
        code: 'MISSING_TOKEN',
      });
    }

    const ctx = await resolveAuthorizedContext(req, body.token);
    if (!ctx) {
      return apiError(
        'Sesi Ruang Panitia tidak valid atau PIN telah diubah oleh pemilik acara.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    const action = body.action || 'SAVE_HUB';
    const existingHub = ctx.ws.hub;
    let nextHub: CommitteeHubConfig;

    if (action === 'ADD_COMMENT') {
      const msg = String(body.comment?.message || '')
        .trim()
        .slice(0, 600);
      if (!msg) {
        return apiError('Isi komentar tidak boleh kosong.', 400, {
          code: 'EMPTY_COMMENT',
        });
      }
      const rawTarget = String(body.comment?.targetType || 'GENERAL')
        .trim()
        .toUpperCase() as CommitteeCommentTarget;
      const targetType: CommitteeCommentTarget = ALLOWED_COMMENT_TARGETS.has(rawTarget)
        ? rawTarget
        : 'GENERAL';

      nextHub = {
        ...existingHub,
        comments: [
          {
            id: makeCommitteeId('cmt'),
            targetType,
            targetId: body.comment?.targetId
              ? String(body.comment.targetId).trim().slice(0, 80)
              : undefined,
            author: ctx.actorName,
            message: msg,
            status: 'OPEN' as const,
            createdAt: new Date().toISOString(),
          },
          ...(existingHub.comments || []),
        ].slice(0, 200),
        updatedBy: ctx.actorName,
      };
    } else if (action === 'ACK_ANNOUNCEMENT') {
      const annId = String(body.announcementId || '').trim();
      if (!annId) {
        return apiError('ID pengumuman tidak valid.', 400);
      }
      nextHub = {
        ...existingHub,
        announcements: (existingHub.announcements || []).map((a) => {
          if (a.id !== annId) return a;
          const prevAck = Array.isArray(a.ackBy) ? a.ackBy : [];
          if (prevAck.some((n) => n.toLowerCase() === ctx.actorName.toLowerCase())) {
            return a;
          }
          return {
            ...a,
            ackBy: [...prevAck, ctx.actorName].slice(0, 100),
          };
        }),
        updatedBy: ctx.actorName,
      };
    } else {
      if (!ctx.canEdit) {
        return apiError(
          'Mode Ruang Panitia saat ini hanya baca & komentar. Hubungi pemilik acara untuk mengaktifkan izin edit.',
          403,
          { code: 'READ_ONLY_MODE' }
        );
      }
      if (!body.hub || typeof body.hub !== 'object') {
        return apiError('Payload data Ruang Panitia tidak valid.', 400);
      }
      const normalized = ensureCommitteeHubConfig(body.hub, ctx.ws.settings);
      // Security invariant: PIN-only panitia can NEVER overwrite access control, PIN, or shareToken!
      // Always encrypt PIN at rest before persisting.
      const nextAccess = ctx.isAdmin
        ? {
            ...normalized.access,
            pinCode: encryptCommitteePin(
              normalized.access.pinCode || existingHub.access.pinCode
            ),
          }
        : {
            ...existingHub.access,
            pinCode: encryptCommitteePin(existingHub.access.pinCode),
          };
      nextHub = {
        ...normalized,
        access: nextAccess,
        updatedBy: ctx.actorName,
      };
    }

    const saved = serverStore.updateCommitteeHubForWorkspace(ctx.ws.clientId, nextHub);
    if (!saved) {
      return apiError('Workspace tidak ditemukan.', 404);
    }

    const cloudSaved = await serverStore.persistStateToSupabaseDirect();

    return NextResponse.json(
      {
        success: true,
        cloudSaved,
        updatedAt: saved.updatedAt,
        hub: ctx.isAdmin
          ? {
              ...saved,
              access: {
                ...saved.access,
                pinCode: decryptCommitteePin(saved.access.pinCode),
              },
            }
          : sanitizeHubForPanitia(saved),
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
