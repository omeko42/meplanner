import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { verifyAdminRequest } from '@/lib/auth';
import { serverStore } from '@/lib/serverStore';
import { buildWorkspaceArchiveBundle } from '@/lib/archiveBundle';
import { sendEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

/**
 * POST /api/workspace/archive
 *
 * Packages a workspace's complete event data (Guests/RSVP CSV, Gift Ledger CSV,
 * Offline Wishes Keepsake HTML, Full JSON) and emails it as attachments to the
 * client's registered email address.
 *
 * When `purgeAfterEmail: true` is requested for a non-primary client workspace
 * (e.g. expired Personal pass or closed EO client slot), and email delivery
 * succeeds (or caller explicitly confirms local download), the workspace data
 * and its client-scoped credentials are removed from MEPlan servers.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = req.headers.get('authorization')?.trim() || '';
    const isCronAuthorized =
      Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;
    const adminSession = verifyAdminRequest(req);

    if (!adminSession && !isCronAuthorized) {
      return apiError(
        'Akses ditolak (401 Unauthorized). Silakan masuk terlebih dahulu.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    const limit = rateLimitByIp(req, 'workspace:archive', {
      limit: 12,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak permintaan arsip. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        { code: 'RATE_LIMITED' }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      clientId?: string;
      toEmail?: string;
      purgeAfterEmail?: boolean;
    } | null;

    const clientId = String(body?.clientId || 'client-utama').trim();
    const toEmail = String(
      body?.toEmail || adminSession?.email || ''
    ).trim();
    const purgeAfterEmail = Boolean(body?.purgeAfterEmail);

    if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      return apiError('Alamat email penerima arsip tidak valid.', 400, {
        code: 'INVALID_EMAIL',
      });
    }

    // Non-superadmins may only archive their own assigned client workspace
    if (
      adminSession &&
      adminSession.role !== 'SUPERADMIN' &&
      adminSession.clientId &&
      adminSession.clientId !== clientId
    ) {
      return apiError('Anda tidak memiliki izin untuk mengarsipkan workspace ini.', 403, {
        code: 'FORBIDDEN',
      });
    }

    await serverStore.reconcileWithSupabase();
    const ws = serverStore.getWorkspaceDataForArchive(clientId);
    const bundle = buildWorkspaceArchiveBundle({
      settings: ws.settings,
      guests: ws.guests,
      wishes: ws.wishes,
      tasks: ws.tasks,
      budgetItems: ws.budgetItems,
    });

    const emailResult = await sendEmail({
      to: toEmail,
      subject: `Arsip Data Acara Anda — ${bundle.eventTitle} (MEPlan.biz.id)`,
      html: `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:28px 18px;">
    <div style="background:#ffffff;border:1px solid #e7dcc8;border-radius:18px;overflow:hidden;">
      <div style="background:#FFFDF9;padding:24px 26px;border-bottom:1px solid #e7dcc8;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#8B6914;">MEPlan.biz.id</div>
        <h1 style="margin:8px 0 4px;font-size:20px;color:#1C1917;">Arsip Data Acara: ${bundle.eventTitle}</h1>
        <p style="margin:0;font-size:13px;color:#57534E;">Seluruh data acara Anda telah dikemas aman dalam lampiran email ini.</p>
      </div>
      <div style="padding:24px 26px;font-size:13px;line-height:1.7;color:#3F3A33;">
        <p style="margin:0 0 12px;">Ringkasan data yang dilampirkan:</p>
        <ul style="margin:0 0 16px;padding-left:18px;">
          <li><strong>Daftar Tamu &amp; RSVP (.csv):</strong> ${bundle.guestCount} tamu</li>
          <li><strong>Buku Kas Amplop Digital &amp; Kado (.csv):</strong> ${bundle.giftCount} catatan</li>
          <li><strong>Buku Ucapan &amp; Doa (.html):</strong> ${bundle.wishCount} ucapan (dapat dibuka offline di HP/laptop)</li>
          <li><strong>Cadangan Lengkap (.json):</strong> seluruh pengaturan, checklist, &amp; anggaran</li>
        </ul>
        <p style="margin:0;font-size:12px;color:#78716C;">Simpan email ini di arsip pribadi atau Google Drive Anda. Terima kasih telah menggunakan MEPlan.biz.id.</p>
      </div>
    </div>
  </div>
</body>
</html>`,
      text: `Arsip Data Acara ${bundle.eventTitle} dari MEPlan.biz.id.\n\nLampiran mencakup: Daftar Tamu (${bundle.guestCount}), Buku Kas Kado (${bundle.giftCount}), Buku Ucapan (${bundle.wishCount}), dan Arsip JSON lengkap.`,
      attachments: bundle.files.map((f) => ({
        filename: f.filename,
        content: f.contentBase64,
      })),
    });

    // Only purge expired/closed client workspace if email succeeded (never delete without delivering!)
    const shouldPurgeNow =
      purgeAfterEmail && !ws.isPrimary && emailResult.ok;
    const archiveOutcome = serverStore.markWorkspaceArchived({
      clientId: ws.clientId,
      exportedToEmail: toEmail,
      purgeClientWorkspace: shouldPurgeNow,
    });
    await serverStore.persistStateToSupabaseDirect();

    return NextResponse.json({
      success: true,
      emailSent: emailResult.ok,
      emailError: emailResult.ok ? undefined : emailResult.error,
      purged: archiveOutcome.purged,
      summary: {
        eventTitle: bundle.eventTitle,
        guestCount: bundle.guestCount,
        wishCount: bundle.wishCount,
        giftCount: bundle.giftCount,
        exportedAt: bundle.exportedAt,
      },
      // Return lightweight downloadable files so even if Resend isn't configured, user can download immediately
      files: bundle.files.map((f) => ({
        filename: f.filename,
        mimeType: f.mimeType,
        content: f.contentUtf8,
      })),
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal membuat atau mengirim arsip acara.',
      500
    );
  }
}
