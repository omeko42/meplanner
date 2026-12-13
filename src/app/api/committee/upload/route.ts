import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { verifyAdminRequest } from '@/lib/auth';
import { resolveUserPermissions } from '@/lib/adminPermissions';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { isValidCommitteeToken } from '@/lib/committeeHub';
import {
  findWorkspaceByCommitteeToken,
  isCommitteeSessionValidForWorkspace,
  readCommitteeSession,
} from '@/lib/committeeSession';
import { SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from '@/lib/env';
import { SUPABASE_ANON_KEY } from '@/lib/supabaseCloud';

export const dynamic = 'force-dynamic';

const BUCKET = 'wedding-media';
const MAX_COMMITTEE_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/**
 * POST /api/committee/upload?token=<shareToken>
 * Uploads a venue floor plan, committee org chart, or location photo to Supabase Storage.
 * Accessible to logged-in Admin users OR PIN-authenticated panitia when `allowPanitiaUpload` is enabled.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'committee:upload', {
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError('Terlalu banyak upload gambar. Tunggu beberapa menit.', 429, {
        code: 'RATE_LIMITED',
      });
    }

    const token = String(req.nextUrl.searchParams.get('token') || '').trim();
    let clientId = 'client-utama';
    let authorized = false;

    if (isValidCommitteeToken(token)) {
      const state = await serverStore.reconcileWithSupabase();
      const ws = findWorkspaceByCommitteeToken(state, token);
      if (ws) {
        const pinSession = readCommitteeSession(req);
        if (isCommitteeSessionValidForWorkspace(pinSession, ws)) {
          authorized = Boolean(ws.canUpload);
          clientId = ws.clientId;
        } else {
          const adminSession = verifyAdminRequest(req);
          const adminPerms = adminSession ? resolveUserPermissions(adminSession) : null;
          if (
            adminSession &&
            adminPerms &&
            (adminSession.role === 'SUPERADMIN' ||
              (adminSession.clientId || 'client-utama') === ws.clientId) &&
            (adminPerms.workspaceAdmin ||
              (adminPerms.committee &&
                ((adminPerms.committeeScopes || []).includes('venue') ||
                  (adminPerms.committeeScopes || []).includes('scripts'))))
          ) {
            authorized = true;
            clientId = ws.clientId;
          }
        }
      }
    } else {
      const adminSession = verifyAdminRequest(req);
      const adminPerms = adminSession ? resolveUserPermissions(adminSession) : null;
      clientId = adminSession?.clientId || 'client-utama';
      authorized = Boolean(
        adminSession &&
          adminPerms &&
          (adminPerms.workspaceAdmin ||
            (adminPerms.committee &&
              ((adminPerms.committeeScopes || []).includes('venue') ||
                (adminPerms.committeeScopes || []).includes('scripts'))))
      );
    }

    if (!authorized) {
      return apiError(
        'Izin upload tidak tersedia. Login atau aktifkan izin upload panitia terlebih dahulu.',
        401,
        { code: 'UPLOAD_UNAUTHORIZED' }
      );
    }

    const key = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
    if (!key || !SUPABASE_URL) {
      return apiError('Konfigurasi storage cloud belum tersedia.', 500);
    }

    let fileBytes: ArrayBuffer;
    let contentType = '';

    const reqContentType = (req.headers.get('content-type') || '').toLowerCase();
    if (reqContentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return apiError('File gambar tidak ditemukan.', 400);
      }
      contentType = (file.type || '').toLowerCase();
      fileBytes = await file.arrayBuffer();
    } else {
      contentType = reqContentType.split(';')[0]?.trim() || '';
      fileBytes = await req.arrayBuffer();
    }

    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      return apiError(
        'Format file harus berupa gambar (JPG, PNG, WEBP, GIF, atau AVIF).',
        400,
        { code: 'INVALID_MIME' }
      );
    }

    if (fileBytes.byteLength === 0) {
      return apiError('File gambar kosong.', 400);
    }
    if (fileBytes.byteLength > MAX_COMMITTEE_IMAGE_BYTES) {
      return apiError('Ukuran gambar maksimal 8 MB.', 413, {
        code: 'FILE_TOO_LARGE',
      });
    }

    const safeClient = clientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
    const rand = Math.random().toString(36).slice(2, 8);
    const objectPath = `photos/panitia-${safeClient}-${Date.now()}-${rand}.${ext}`;

    const uploadRes = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${objectPath}`,
      {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': contentType,
          'cache-control': 'max-age=31536000, immutable',
          'x-upsert': 'true',
        },
        body: fileBytes,
        cache: 'no-store',
      }
    );

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => '');
      return apiError(
        `Gagal mengunggah gambar ke cloud (${uploadRes.status}): ${errText.slice(0, 160)}`,
        502
      );
    }

    return NextResponse.json({
      success: true,
      path: objectPath,
      publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${objectPath}`,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mengunggah gambar panitia.',
      500
    );
  }
}
