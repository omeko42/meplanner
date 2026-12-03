import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { verifyAdminRequest } from '@/lib/auth';
import { serverStore } from '@/lib/serverStore';
import {
  buildWorkspaceArchiveBundle,
  deliverArchiveToGoogleDriveWebhook,
  normalizeAutoArchiveConfig,
} from '@/lib/archiveBundle';
import { normalizeEmailRoutingConfig, sendEmail } from '@/lib/email';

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
      recipientEmail?: string;
      googleDriveWebhookUrl?: string;
      sendViaEmail?: boolean;
      sendViaGoogleDrive?: boolean;
      purgeAfterEmail?: boolean;
    } | null;

    const clientId = String(body?.clientId || 'client-utama').trim();
    const toEmail = String(
      body?.toEmail || body?.recipientEmail || adminSession?.email || ''
    ).trim();
    const purgeAfterEmail = Boolean(body?.purgeAfterEmail);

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
    const globalAutoCfg = normalizeAutoArchiveConfig(
      serverStore.getSettings()?.autoArchiveConfig
    );
    const ws = serverStore.getWorkspaceDataForArchive(clientId);
    const wsAutoCfg = normalizeAutoArchiveConfig(ws.settings?.autoArchiveConfig);

    const effectiveDriveWebhook = String(
      body?.googleDriveWebhookUrl ||
        wsAutoCfg.googleDriveWebhookUrl ||
        globalAutoCfg.googleDriveWebhookUrl ||
        ''
    ).trim();
    const wantEmail =
      body?.sendViaEmail !== undefined
        ? Boolean(body.sendViaEmail)
        : globalAutoCfg.sendViaEmail || Boolean(toEmail);
    const wantDrive =
      body?.sendViaGoogleDrive !== undefined
        ? Boolean(body.sendViaGoogleDrive)
        : Boolean(effectiveDriveWebhook) &&
          (wsAutoCfg.sendViaGoogleDrive || globalAutoCfg.sendViaGoogleDrive);

    if (wantEmail && (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail))) {
      if (!wantDrive) {
        return apiError('Alamat email penerima arsip tidak valid.', 400, {
          code: 'INVALID_EMAIL',
        });
      }
    }

    const bundle = buildWorkspaceArchiveBundle({
      settings: ws.settings,
      guests: ws.guests,
      wishes: ws.wishes,
      tasks: ws.tasks,
      budgetItems: ws.budgetItems,
    });

    let driveSent = false;
    let driveFolderUrl: string | undefined;
    let driveError: string | undefined;

    if (wantDrive && effectiveDriveWebhook) {
      const driveRes = await deliverArchiveToGoogleDriveWebhook({
        webhookUrl: effectiveDriveWebhook,
        folderLabel:
          wsAutoCfg.googleDriveFolderLabel ||
          globalAutoCfg.googleDriveFolderLabel ||
          'Arsip MEPlan',
        clientId: ws.clientId,
        recipientEmail: toEmail || undefined,
        bundle,
      });
      driveSent = driveRes.ok;
      driveFolderUrl = driveRes.folderUrl;
      driveError = driveRes.error;
    }

    let emailResult: { ok: boolean; error?: string } = {
      ok: false,
      error: wantEmail ? undefined : 'Pengiriman email tidak diaktifkan.',
    };

    if (wantEmail && toEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      const emailRoutingCfg = normalizeEmailRoutingConfig(
        serverStore.getSettings()?.emailRoutingConfig
      );
      const driveBannerHtml = driveFolderUrl
        ? `<p style="margin:0 0 14px;padding:12px 14px;border-radius:10px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12px;"><strong>Salinan Google Drive tersedia:</strong> <a href="${driveFolderUrl}" style="color:#047857;">Buka Folder Arsip Google Drive &rarr;</a></p>`
        : '';

      emailResult = await sendEmail({
        to: toEmail,
        senderKind: 'no-reply',
        from: emailRoutingCfg.noReplyFrom,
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
        ${driveBannerHtml}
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
        text: `Arsip Data Acara ${bundle.eventTitle} dari MEPlan.biz.id.${driveFolderUrl ? `\nFolder Google Drive: ${driveFolderUrl}` : ''}\n\nLampiran mencakup: Daftar Tamu (${bundle.guestCount}), Buku Kas Kado (${bundle.giftCount}), Buku Ucapan (${bundle.wishCount}), dan Arsip JSON lengkap.`,
        attachments: bundle.files.map((f) => ({
          filename: f.filename,
          content: f.contentBase64,
        })),
      });

      // Optional CC copy to Superadmin / EO admin email
      if (
        emailResult.ok &&
        globalAutoCfg.ccAdminEmail &&
        globalAutoCfg.ccAdminEmail !== toEmail.toLowerCase() &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(globalAutoCfg.ccAdminEmail)
      ) {
        await sendEmail({
          to: globalAutoCfg.ccAdminEmail,
          subject: `[Salinan Admin] Arsip Acara ${bundle.eventTitle} (${ws.clientId})`,
          text: `Salinan otomatis arsip acara ${bundle.eventTitle} yang dikirim ke ${toEmail}.${driveFolderUrl ? `\nFolder Google Drive: ${driveFolderUrl}` : ''}`,
          html: `<p>Salinan otomatis arsip acara <strong>${bundle.eventTitle}</strong> (<code>${ws.clientId}</code>) yang dikirim ke <strong>${toEmail}</strong>.</p>${driveBannerHtml}`,
          attachments: bundle.files.map((f) => ({
            filename: f.filename,
            content: f.contentBase64,
          })),
        }).catch(() => undefined);
      }
    }

    // Only purge expired/closed client workspace if Email OR Google Drive delivery succeeded
    const deliveredAtLeastOnce = emailResult.ok || driveSent;
    const shouldPurgeNow =
      purgeAfterEmail && !ws.isPrimary && deliveredAtLeastOnce;
    const archiveOutcome = serverStore.markWorkspaceArchived({
      clientId: ws.clientId,
      exportedToEmail: toEmail || driveFolderUrl || 'Google Drive',
      purgeClientWorkspace: shouldPurgeNow,
    });
    await serverStore.persistStateToSupabaseDirect();

    return NextResponse.json({
      success: true,
      emailSent: emailResult.ok,
      emailError: emailResult.ok ? undefined : emailResult.error,
      driveSent,
      driveFolderUrl,
      driveError: driveSent ? undefined : driveError,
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
