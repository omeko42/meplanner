import { NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/lib/apiGuard';
import { verifyAdminRequest } from '@/lib/auth';
import { serverStore } from '@/lib/serverStore';
import {
  buildWorkspaceArchiveBundle,
  deliverArchiveToGoogleDriveWebhook,
  normalizeAutoArchiveConfig,
} from '@/lib/archiveBundle';
import { normalizeEmailRoutingConfig, sendEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

interface CronWorkspaceOutcome {
  clientId: string;
  eventTitle: string;
  expiresAt: string;
  recipientEmail?: string;
  action: 'DRY_RUN_CANDIDATE' | 'ARCHIVED' | 'ARCHIVED_AND_PURGED' | 'SKIPPED' | 'FAILED';
  emailSent?: boolean;
  driveSent?: boolean;
  driveFolderUrl?: string;
  reason?: string;
}

async function runExpireWorkspacesSweep(req: NextRequest, dryRun: boolean) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization')?.trim() || '';
  const isCronAuthorized =
    Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;
  const adminSession = verifyAdminRequest(req);
  const isSuperadminSession = adminSession?.role === 'SUPERADMIN';

  if (!isCronAuthorized && !isSuperadminSession) {
    return apiError(
      'Akses ditolak (401). Endpoint ini hanya untuk Cron Vercel atau Superadmin.',
      401,
      { code: 'UNAUTHENTICATED' }
    );
  }

  await serverStore.reconcileWithSupabase();
  const fullState = serverStore.getFullState(false);
  const globalSettings = serverStore.getSettings();
  const globalCfg = normalizeAutoArchiveConfig(globalSettings?.autoArchiveConfig);

  if (!globalCfg.enabled && !isSuperadminSession) {
    return NextResponse.json({
      success: true,
      dryRun,
      skipped: true,
      message: 'Auto-Arsip Expired sedang dinonaktifkan di pengaturan Superadmin.',
      processed: [],
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const graceMs = globalCfg.gracePeriodDays * 24 * 60 * 60 * 1000;
  const workspaces = fullState.settings.clientWorkspaces || {};
  const adminUsers = fullState.adminUsers || [];

  const outcomes: CronWorkspaceOutcome[] = [];

  for (const [clientId, ws] of Object.entries(workspaces)) {
    if (!ws || clientId === 'client-utama' || clientId === 'client-demo') {
      continue;
    }

    const expiresAtRaw = ws.settings?.subscriptionExpiresAt;
    if (!expiresAtRaw) continue;
    const expiresMs = Date.parse(expiresAtRaw);
    if (!Number.isFinite(expiresMs) || expiresMs > nowMs) continue;

    // Skip if already archived & either not set to purge or grace period hasn't elapsed
    const alreadyArchived = Boolean(ws.settings?.archiveExportedAt);
    const pastGrace = nowMs >= expiresMs + graceMs;
    if (alreadyArchived && (!globalCfg.autoPurgeAfterDelivery || !pastGrace)) {
      continue;
    }

    const wsCfg = normalizeAutoArchiveConfig(ws.settings?.autoArchiveConfig);
    const assignedUser = adminUsers.find(
      (u) =>
        u.clientId === clientId &&
        u.email &&
        !u.email.endsWith('@meplanner.local')
    );
    const recipientEmail = String(
      ws.settings?.archiveExportedToEmail ||
        assignedUser?.email ||
        globalCfg.ccAdminEmail ||
        ''
    ).trim();

    const driveWebhook = String(
      wsCfg.googleDriveWebhookUrl || globalCfg.googleDriveWebhookUrl || ''
    ).trim();
    const wantEmail =
      (wsCfg.sendViaEmail || globalCfg.sendViaEmail) &&
      Boolean(recipientEmail) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail);
    const wantDrive =
      (wsCfg.sendViaGoogleDrive || globalCfg.sendViaGoogleDrive) &&
      Boolean(driveWebhook);

    const bundle = buildWorkspaceArchiveBundle({
      settings: ws.settings,
      guests: ws.guests || [],
      wishes: ws.wishes || [],
      tasks: ws.tasks || [],
      budgetItems: ws.budgetItems || [],
    });

    if (dryRun) {
      outcomes.push({
        clientId,
        eventTitle: bundle.eventTitle,
        expiresAt: expiresAtRaw,
        recipientEmail: recipientEmail || undefined,
        action: 'DRY_RUN_CANDIDATE',
        reason: !wantEmail && !wantDrive
          ? 'Belum ada email/webhook Google Drive tujuan'
          : `${wantEmail ? 'Email' : ''}${wantEmail && wantDrive ? ' + ' : ''}${wantDrive ? 'Google Drive' : ''}${globalCfg.autoPurgeAfterDelivery && pastGrace ? ' + Hapus Server' : ''}`,
      });
      continue;
    }

    if (!wantEmail && !wantDrive) {
      outcomes.push({
        clientId,
        eventTitle: bundle.eventTitle,
        expiresAt: expiresAtRaw,
        action: 'SKIPPED',
        reason: 'Tidak ada alamat email klien maupun URL Webhook Google Drive.',
      });
      continue;
    }

    let driveSent = false;
    let driveFolderUrl: string | undefined;
    let driveError: string | undefined;
    if (wantDrive) {
      const driveRes = await deliverArchiveToGoogleDriveWebhook({
        webhookUrl: driveWebhook,
        folderLabel:
          wsCfg.googleDriveFolderLabel ||
          globalCfg.googleDriveFolderLabel ||
          'Arsip MEPlan',
        clientId,
        recipientEmail: recipientEmail || undefined,
        bundle,
      });
      driveSent = driveRes.ok;
      driveFolderUrl = driveRes.folderUrl;
      driveError = driveRes.error;
    }

    let emailSent = false;
    let emailError: string | undefined;
    if (wantEmail) {
      const emailRoutingCfg = normalizeEmailRoutingConfig(
        globalSettings?.emailRoutingConfig
      );
      const driveNote = driveFolderUrl
        ? `<p style="margin:0 0 14px;padding:12px 14px;border-radius:10px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12px;"><strong>Salinan Google Drive tersedia:</strong> <a href="${driveFolderUrl}" style="color:#047857;">Buka Folder Arsip Google Drive &rarr;</a></p>`
        : '';
      const mailRes = await sendEmail({
        to: recipientEmail,
        senderKind: 'no-reply',
        from: emailRoutingCfg.noReplyFrom,
        subject: `[Auto-Arsip Masa Aktif Berakhir] ${bundle.eventTitle} — MEPlan.biz.id`,
        html: `<!DOCTYPE html><html lang="id"><body style="margin:0;padding:24px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e7dcc8;border-radius:16px;padding:24px;"><p style="font-size:11px;font-weight:700;color:#8B6914;letter-spacing:0.15em;text-transform:uppercase;margin:0;">MEPlan.biz.id • Auto-Arsip</p><h2 style="margin:8px 0;color:#1C1917;">Arsip Otomatis: ${bundle.eventTitle}</h2><p style="font-size:13px;color:#57534E;line-height:1.6;">Masa aktif acara Anda telah berakhir. Sistem MEPlan otomatis mengirimkan 4 file arsip lengkap (Daftar Tamu CSV, Buku Kas Kado CSV, Buku Ucapan HTML offline, dan Backup JSON) agar seluruh kenangan &amp; data Anda tetap aman.</p>${driveNote}</div></body></html>`,
        text: `Masa aktif acara ${bundle.eventTitle} telah berakhir. Berikut 4 file arsip lengkap dari MEPlan.biz.id.${driveFolderUrl ? `\nGoogle Drive: ${driveFolderUrl}` : ''}`,
        attachments: bundle.files.map((f) => ({
          filename: f.filename,
          content: f.contentBase64,
        })),
      });
      emailSent = mailRes.ok;
      emailError = mailRes.error;
    }

    const delivered = emailSent || driveSent;
    if (!delivered) {
      outcomes.push({
        clientId,
        eventTitle: bundle.eventTitle,
        expiresAt: expiresAtRaw,
        recipientEmail: recipientEmail || undefined,
        action: 'FAILED',
        emailSent,
        driveSent,
        reason: emailError || driveError || 'Pengiriman Email & Drive gagal.',
      });
      continue;
    }

    const shouldPurge = Boolean(globalCfg.autoPurgeAfterDelivery && pastGrace);
    const archived = serverStore.markWorkspaceArchived({
      clientId,
      exportedToEmail: recipientEmail || driveFolderUrl || 'Google Drive',
      purgeClientWorkspace: shouldPurge,
    });

    outcomes.push({
      clientId,
      eventTitle: bundle.eventTitle,
      expiresAt: expiresAtRaw,
      recipientEmail: recipientEmail || undefined,
      action: archived.purged ? 'ARCHIVED_AND_PURGED' : 'ARCHIVED',
      emailSent,
      driveSent,
      driveFolderUrl,
    });
  }

  const summaryText = dryRun
    ? `Dry run: ditemukan ${outcomes.length} workspace expired.`
    : `Diproses ${outcomes.length} workspace expired (${outcomes.filter((o) => o.action === 'ARCHIVED' || o.action === 'ARCHIVED_AND_PURGED').length} terkirim).`;

  if (!dryRun) {
    serverStore.updateSettings({
      ...globalSettings,
      autoArchiveConfig: {
        ...globalCfg,
        lastCronRunAt: nowIso,
        lastCronSummary: summaryText,
      },
      updatedBy: isSuperadminSession
        ? adminSession?.username || 'superadmin'
        : 'system-cron',
    });
    await serverStore.persistStateToSupabaseDirect();
  }

  return NextResponse.json({
    success: true,
    dryRun,
    checkedAt: nowIso,
    summary: summaryText,
    processed: outcomes,
  });
}

export async function GET(req: NextRequest) {
  try {
    const dryRun = req.nextUrl.searchParams.get('dryRun') === '1';
    return await runExpireWorkspacesSweep(req, dryRun);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal menjalankan pengecekan arsip expired.',
      500
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
    return await runExpireWorkspacesSweep(req, Boolean(body?.dryRun));
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal menjalankan pengecekan arsip expired.',
      500
    );
  }
}
