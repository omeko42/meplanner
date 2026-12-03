import type {
  AutoArchiveConfig,
  BudgetVendorItem,
  GuestWish,
  WeddingGuest,
  WeddingSettings,
  WeddingTask,
} from '@/types';

export interface WorkspaceArchiveFile {
  filename: string;
  mimeType: string;
  contentUtf8: string;
  contentBase64: string;
}

export interface WorkspaceArchiveBundle {
  eventTitle: string;
  exportedAt: string;
  guestCount: number;
  wishCount: number;
  giftCount: number;
  files: WorkspaceArchiveFile[];
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeFile(
  filename: string,
  mimeType: string,
  contentUtf8: string
): WorkspaceArchiveFile {
  return {
    filename,
    mimeType,
    contentUtf8,
    contentBase64: Buffer.from(contentUtf8, 'utf-8').toString('base64'),
  };
}

/**
 * Generates a self-contained offline archive bundle for a client workspace
 * before offboarding / expiry cleanup:
 *  1. daftar-tamu-rsvp.csv
 *  2. buku-kas-kado.csv
 *  3. buku-ucapan-kenangan.html (standalone readable keepsake)
 *  4. arsip-acara-lengkap.json
 */
export function buildWorkspaceArchiveBundle(input: {
  settings: WeddingSettings;
  guests: WeddingGuest[];
  wishes: GuestWish[];
  tasks: WeddingTask[];
  budgetItems: BudgetVendorItem[];
}): WorkspaceArchiveBundle {
  const exportedAt = new Date().toISOString();
  const dateSlug = exportedAt.slice(0, 10);
  const eventTitle =
    `${input.settings.groomNickname || ''} & ${input.settings.brideNickname || ''}`
      .replace(/^\s*&\s*|\s*&\s*$/g, '')
      .trim() ||
    input.settings.siteTitle ||
    'Acara MEPlan';

  const safeSlug = eventTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'acara';

  // 1. Guest & RSVP CSV
  const guestHeader = [
    'Kode',
    'Nama Tamu',
    'Instansi / Keterangan',
    'Kategori',
    'Pihak',
    'Pax',
    'Status RSVP',
    'Status Kehadiran',
    'No. Telepon',
    'Catatan',
  ];
  const guestRows = input.guests.map((g) => [
    g.invitationCode || '',
    g.guestName,
    g.institution || '',
    g.guestType || '',
    g.side || '',
    g.pax || 1,
    g.rsvpStatus || '',
    g.attendanceStatus || '',
    g.phone || '',
    g.notes || '',
  ]);
  const guestsCsv =
    '\uFEFF' +
    [guestHeader, ...guestRows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

  // 2. Gift Ledger CSV
  const giftTx = Array.isArray(input.settings.giftTransactions)
    ? input.settings.giftTransactions
    : [];
  const giftHeader = [
    'Tanggal',
    'Kode Ref',
    'Nama Pengirim',
    'Saluran',
    'Nominal (Angka)',
    'Nominal / Keterangan',
    'Status',
    'No. Referensi',
    'Catatan',
    'Diverifikasi Oleh',
  ];
  const giftRows = giftTx.map((tx) => [
    tx.createdAt,
    tx.orderRef,
    tx.guestName,
    `${tx.providerLabel} (${tx.channel})`,
    tx.amount,
    tx.amountDisplay,
    tx.status,
    tx.referenceNo || '',
    tx.note || '',
    tx.verifiedBy || '',
  ]);
  const giftsCsv =
    '\uFEFF' +
    [giftHeader, ...giftRows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

  // 3. Offline Keepsake HTML Book (Ucapan & Doa)
  const wishCards = input.wishes
    .map(
      (w) => `
      <div style="border:1px solid #e7dcc8;border-radius:14px;padding:16px 18px;margin-bottom:12px;background:#fffdf9;">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <strong style="color:#1c1917;font-size:14px;">${escapeHtml(w.guestName)}</strong>
          <span style="font-size:11px;color:#8b6914;font-weight:600;">${escapeHtml(w.rsvpStatus || '')} &bull; ${escapeHtml(w.createdAt?.slice(0, 10) || '')}</span>
        </div>
        ${w.institution ? `<div style="font-size:12px;color:#78716c;margin-bottom:6px;">${escapeHtml(w.institution)}</div>` : ''}
        <p style="margin:0;color:#292524;font-size:13px;line-height:1.6;">&ldquo;${escapeHtml(w.message)}&rdquo;</p>
      </div>`
    )
    .join('');

  const keepsakeHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Arsip Ucapan &amp; Kenangan — ${escapeHtml(eventTitle)}</title>
</head>
<body style="margin:0;padding:28px 16px;background:#faf8f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1c1917;">
  <div style="max-width:720px;margin:0 auto;">
    <div style="text-align:center;padding:28px 20px;border-radius:20px;background:#fffdf9;border:1px solid #e7dcc8;margin-bottom:20px;">
      <div style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#8b6914;font-weight:700;">Arsip Kenangan MEPlan.biz.id</div>
      <h1 style="margin:10px 0 6px;font-family:Georgia,serif;font-size:30px;color:#1c1917;">${escapeHtml(eventTitle)}</h1>
      <p style="margin:0;font-size:13px;color:#57534e;">Diekspor pada ${escapeHtml(dateSlug)} &bull; ${input.guests.length} Tamu &bull; ${input.wishes.length} Ucapan &bull; ${giftTx.length} Catatan Kado</p>
    </div>
    ${wishCards || '<p style="text-align:center;color:#78716c;font-size:13px;">Belum ada ucapan tersimpan.</p>'}
  </div>
</body>
</html>`;

  // 4. Clean JSON Snapshot (excluding cross-tenant workspaces & secrets)
  const cleanSettings = { ...input.settings };
  delete cleanSettings.clientWorkspaces;
  delete cleanSettings.clientGroups;
  delete cleanSettings.commercialPayments;
  delete cleanSettings.commercialPaymentChannels;
  delete cleanSettings.enterpriseInquiries;
  const fullJson = JSON.stringify(
    {
      exportedAt,
      eventTitle,
      settings: cleanSettings,
      guests: input.guests,
      wishes: input.wishes,
      tasks: input.tasks,
      budgetItems: input.budgetItems,
    },
    null,
    2
  );

  return {
    eventTitle,
    exportedAt,
    guestCount: input.guests.length,
    wishCount: input.wishes.length,
    giftCount: giftTx.length,
    files: [
      makeFile(`daftar-tamu-${safeSlug}-${dateSlug}.csv`, 'text/csv;charset=utf-8', guestsCsv),
      makeFile(`buku-kas-kado-${safeSlug}-${dateSlug}.csv`, 'text/csv;charset=utf-8', giftsCsv),
      makeFile(`buku-ucapan-${safeSlug}-${dateSlug}.html`, 'text/html;charset=utf-8', keepsakeHtml),
      makeFile(`arsip-lengkap-${safeSlug}-${dateSlug}.json`, 'application/json;charset=utf-8', fullJson),
    ],
  };
}

export const DEFAULT_AUTO_ARCHIVE_CONFIG: AutoArchiveConfig = {
  enabled: true,
  sendViaEmail: true,
  sendViaGoogleDrive: false,
  googleDriveWebhookUrl: '',
  googleDriveFolderLabel: 'Arsip MEPlan',
  ccAdminEmail: '',
  gracePeriodDays: 7,
  remindBeforeDays: 3,
  autoPurgeAfterDelivery: false,
};

export function normalizeAutoArchiveConfig(
  raw?: Partial<AutoArchiveConfig> | null
): AutoArchiveConfig {
  const src = raw || {};
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_AUTO_ARCHIVE_CONFIG.enabled,
    sendViaEmail:
      src.sendViaEmail !== undefined
        ? Boolean(src.sendViaEmail)
        : DEFAULT_AUTO_ARCHIVE_CONFIG.sendViaEmail,
    sendViaGoogleDrive:
      src.sendViaGoogleDrive !== undefined
        ? Boolean(src.sendViaGoogleDrive)
        : DEFAULT_AUTO_ARCHIVE_CONFIG.sendViaGoogleDrive,
    googleDriveWebhookUrl:
      typeof src.googleDriveWebhookUrl === 'string'
        ? src.googleDriveWebhookUrl.trim().slice(0, 500)
        : '',
    googleDriveFolderLabel:
      typeof src.googleDriveFolderLabel === 'string' && src.googleDriveFolderLabel.trim()
        ? src.googleDriveFolderLabel.trim().slice(0, 80)
        : DEFAULT_AUTO_ARCHIVE_CONFIG.googleDriveFolderLabel,
    ccAdminEmail:
      typeof src.ccAdminEmail === 'string'
        ? src.ccAdminEmail.trim().toLowerCase().slice(0, 160)
        : '',
    gracePeriodDays: clamp(src.gracePeriodDays, DEFAULT_AUTO_ARCHIVE_CONFIG.gracePeriodDays, 0, 90),
    remindBeforeDays: clamp(
      src.remindBeforeDays,
      DEFAULT_AUTO_ARCHIVE_CONFIG.remindBeforeDays,
      1,
      30
    ),
    autoPurgeAfterDelivery: Boolean(src.autoPurgeAfterDelivery),
    lastCronRunAt: typeof src.lastCronRunAt === 'string' ? src.lastCronRunAt : undefined,
    lastCronSummary: typeof src.lastCronSummary === 'string' ? src.lastCronSummary : undefined,
  };
}

/**
 * SSRF guard for Google Drive / Apps Script webhook URLs.
 * Only permits public HTTPS Google Apps Script endpoints or HTTPS Make/Zapier/n8n webhooks.
 */
export function isSafeGoogleDriveWebhookUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|0\.0\.0\.0|::1)/.test(
        host
      )
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface DriveDeliveryResult {
  ok: boolean;
  folderUrl?: string;
  error?: string;
}

export async function deliverArchiveToGoogleDriveWebhook(input: {
  webhookUrl: string;
  folderLabel?: string;
  clientId: string;
  recipientEmail?: string;
  bundle: WorkspaceArchiveBundle;
}): Promise<DriveDeliveryResult> {
  const cleanUrl = input.webhookUrl.trim();
  if (!isSafeGoogleDriveWebhookUrl(cleanUrl)) {
    return {
      ok: false,
      error: 'URL Webhook Google Drive harus menggunakan HTTPS publik yang valid.',
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'MEPlan.biz.id',
        clientId: input.clientId,
        eventTitle: input.bundle.eventTitle,
        folderLabel: input.folderLabel || 'Arsip MEPlan',
        recipientEmail: input.recipientEmail || '',
        exportedAt: input.bundle.exportedAt,
        summary: {
          guestCount: input.bundle.guestCount,
          wishCount: input.bundle.wishCount,
          giftCount: input.bundle.giftCount,
        },
        files: input.bundle.files.map((f) => ({
          filename: f.filename,
          mimeType: f.mimeType,
          contentBase64: f.contentBase64,
        })),
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      folderUrl?: string;
      url?: string;
      error?: string;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || `Webhook Google Drive merespons HTTP ${res.status}.`,
      };
    }

    return {
      ok: true,
      folderUrl: data?.folderUrl || data?.url,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal mengirim arsip ke Webhook Google Drive.',
    };
  }
}

export const GOOGLE_DRIVE_APPS_SCRIPT_TEMPLATE = `// Paste di https://script.google.com -> Deploy -> Web App (Execute as: Me, Who has access: Anyone)
function doPost(e) {
  var payload = JSON.parse(e.postData.contents);
  var rootName = payload.folderLabel || 'Arsip MEPlan';
  var roots = DriveApp.getFoldersByName(rootName);
  var rootFolder = roots.hasNext() ? roots.next() : DriveApp.createFolder(rootName);
  var subName = (payload.eventTitle || payload.clientId) + ' - ' + String(payload.exportedAt || '').slice(0, 10);
  var folder = rootFolder.createFolder(subName);

  (payload.files || []).forEach(function (f) {
    var bytes = Utilities.base64Decode(f.contentBase64);
    var blob = Utilities.newBlob(bytes, f.mimeType || 'application/octet-stream', f.filename);
    folder.createFile(blob);
  });

  if (payload.recipientEmail) {
    try { folder.addViewer(payload.recipientEmail); } catch (err) {}
  }

  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    folderUrl: folder.getUrl()
  })).setMimeType(ContentService.MimeType.JSON);
}`;
