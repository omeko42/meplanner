import {
  RESEND_API_KEY,
  EMAIL_FROM,
  EMAIL_SUPPORT_FROM,
  EMAIL_REPLY_TO,
} from '@/lib/env';
import type { EmailRoutingConfig } from '@/types';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export const DEFAULT_EMAIL_ROUTING_CONFIG: EmailRoutingConfig = {
  noReplyFrom: EMAIL_FROM,
  supportFrom: EMAIL_SUPPORT_FROM,
  supportForwardToEmail: '',
  enableOtpEmails: true,
  enablePaymentReceipts: true,
  enableArchiveEmails: true,
  enableSupportAutoReply: true,
  supportAutoReplySubject: 'Tiket Bantuan Anda Diterima — MEPlan Support',
  supportAutoReplyMessage:
    'Terima kasih telah menghubungi MEPlan Support. Pesan / kendala Anda sudah kami terima dan tercatat dengan nomor tiket di bawah ini. Tim kami akan membalas maksimal dalam 1x24 jam kerja. Anda juga dapat langsung membalas email ini untuk menambahkan lampiran atau detail tambahan.',
};

export function normalizeEmailRoutingConfig(
  raw?: Partial<EmailRoutingConfig> | null
): EmailRoutingConfig {
  const src = raw || {};
  return {
    noReplyFrom:
      typeof src.noReplyFrom === 'string' && src.noReplyFrom.trim()
        ? src.noReplyFrom.trim().slice(0, 160)
        : DEFAULT_EMAIL_ROUTING_CONFIG.noReplyFrom,
    supportFrom:
      typeof src.supportFrom === 'string' && src.supportFrom.trim()
        ? src.supportFrom.trim().slice(0, 160)
        : DEFAULT_EMAIL_ROUTING_CONFIG.supportFrom,
    supportForwardToEmail:
      typeof src.supportForwardToEmail === 'string'
        ? src.supportForwardToEmail.trim().toLowerCase().slice(0, 160)
        : '',
    enableOtpEmails:
      src.enableOtpEmails !== undefined ? Boolean(src.enableOtpEmails) : true,
    enablePaymentReceipts:
      src.enablePaymentReceipts !== undefined
        ? Boolean(src.enablePaymentReceipts)
        : true,
    enableArchiveEmails:
      src.enableArchiveEmails !== undefined
        ? Boolean(src.enableArchiveEmails)
        : true,
    enableSupportAutoReply:
      src.enableSupportAutoReply !== undefined
        ? Boolean(src.enableSupportAutoReply)
        : true,
    supportAutoReplySubject:
      typeof src.supportAutoReplySubject === 'string' &&
      src.supportAutoReplySubject.trim()
        ? src.supportAutoReplySubject.trim().slice(0, 180)
        : DEFAULT_EMAIL_ROUTING_CONFIG.supportAutoReplySubject,
    supportAutoReplyMessage:
      typeof src.supportAutoReplyMessage === 'string' &&
      src.supportAutoReplyMessage.trim()
        ? src.supportAutoReplyMessage.trim().slice(0, 1500)
        : DEFAULT_EMAIL_ROUTING_CONFIG.supportAutoReplyMessage,
  };
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export interface EmailAttachment {
  filename: string;
  /** Base64-encoded file content (Resend REST API format). */
  content: string;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  /** Selects default sender identity: 'no-reply' (OTP, receipts, archives) or 'support' (helpdesk & auto-replies). */
  senderKind?: 'no-reply' | 'support';
  /** Optional explicit From header override (takes precedence over senderKind). */
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/**
 * Sends a transactional email through Resend.
 *
 * The API key lives only in the server environment. When Resend is not
 * configured the caller gets `ok: false` instead of a thrown error, so a
 * missing key never turns into a 500 that leaks internals.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  if (!RESEND_API_KEY) {
    return {
      ok: false,
      error:
        'Resend belum dikonfigurasi (RESEND_API_KEY kosong di Environment Variables). Email tidak terkirim.',
    };
  }

  const recipients = (Array.isArray(options.to) ? options.to : [options.to])
    .map((v) => v.trim())
    .filter((v) => v && isValidEmail(v));

  if (recipients.length === 0) {
    return { ok: false, error: 'Alamat email penerima tidak valid.' };
  }

  const resolvedFrom =
    options.from?.trim() ||
    (options.senderKind === 'support' ? EMAIL_SUPPORT_FROM : EMAIL_FROM);
  const resolvedReplyTo =
    options.replyTo?.trim() ||
    (options.senderKind === 'support' ? EMAIL_REPLY_TO : EMAIL_REPLY_TO) ||
    undefined;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resolvedFrom,
        to: recipients,
        subject: options.subject,
        html: options.html,
        text: options.text,
        reply_to: resolvedReplyTo,
        attachments:
          options.attachments && options.attachments.length > 0
            ? options.attachments
            : undefined,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return {
        ok: false,
        error: `Resend HTTP ${res.status}: ${detail.slice(0, 300)}`,
      };
    }

    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: data?.id };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `Gagal mengirim email: ${error.message}`
          : 'Gagal mengirim email.',
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Verification email sent after sign-up. The link points at the app's
 * `/auth/verify` route which exchanges the token server-side.
 */
export function buildVerificationEmail(params: {
  email: string;
  verifyUrl: string;
  appName?: string;
}): { subject: string; html: string; text: string } {
  const appName = params.appName || 'MEPlan';
  const safeUrl = escapeHtml(params.verifyUrl);

  const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF6EE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#ffffff;border:1px solid rgba(0,0,0,0.05);border-radius:18px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#FFFDF9,#F3E9D8);padding:26px 28px;border-bottom:1px solid rgba(197,160,89,0.25);">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#9A7B38;">${escapeHtml(appName)}</div>
        <h1 style="margin:8px 0 0;font-size:20px;line-height:1.35;color:#1C1610;">Verifikasi alamat email Anda</h1>
      </div>
      <div style="padding:26px 28px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#3f3a33;">
          Halo <strong>${escapeHtml(params.email)}</strong>, konfirmasi email ini untuk mengaktifkan akun dan workspace Anda.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${safeUrl}" style="display:inline-block;background:#1C1610;color:#FAF6EE;text-decoration:none;padding:13px 22px;border-radius:12px;font-size:14px;font-weight:700;">Verifikasi Email Sekarang</a>
        </p>
        <p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#8b8378;">Jika tombol tidak bekerja, salin tautan ini ke browser Anda:</p>
        <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;color:#9A7B38;">${safeUrl}</p>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#8b8378;">Tautan ini berlaku singkat. Abaikan email ini bila Anda tidak mendaftar.</p>
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = `Verifikasi alamat email Anda di ${appName}.\n\nBuka tautan berikut untuk mengaktifkan akun:\n${params.verifyUrl}\n\nTautan ini berlaku singkat.`;
  return { subject: `${appName} — Verifikasi Email Anda`, html, text };
}

/** Password reset email. */
export function buildPasswordResetEmail(params: {
  email: string;
  resetUrl: string;
  appName?: string;
}): { subject: string; html: string; text: string } {
  const appName = params.appName || 'MEPlan';
  const safeUrl = escapeHtml(params.resetUrl);

  const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF6EE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#ffffff;border:1px solid rgba(0,0,0,0.05);border-radius:18px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#FFFDF9,#F3E9D8);padding:26px 28px;border-bottom:1px solid rgba(197,160,89,0.25);">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#9A7B38;">${escapeHtml(appName)}</div>
        <h1 style="margin:8px 0 0;font-size:20px;line-height:1.35;color:#1C1610;">Atur ulang kata sandi</h1>
      </div>
      <div style="padding:26px 28px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#3f3a33;">
          Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>${escapeHtml(params.email)}</strong>.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${safeUrl}" style="display:inline-block;background:#1C1610;color:#FAF6EE;text-decoration:none;padding:13px 22px;border-radius:12px;font-size:14px;font-weight:700;">Buat Kata Sandi Baru</a>
        </p>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#8b8378;">Bila Anda tidak meminta ini, abaikan email tersebut — kata sandi Anda tidak berubah.</p>
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = `Atur ulang kata sandi akun ${params.email} di ${appName}.\n\n${params.resetUrl}\n\nBila Anda tidak meminta ini, abaikan email ini.`;
  return { subject: `${appName} — Atur Ulang Kata Sandi`, html, text };
}

/** 6-digit OTP verification email sent from no-reply@meplan.biz.id. */
export function buildOtpCodeEmail(params: {
  email: string;
  otpCode: string;
  expiresMinutes?: number;
  appName?: string;
}): { subject: string; html: string; text: string } {
  const appName = params.appName || 'MEPlan';
  const mins = params.expiresMinutes || 10;
  const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF6EE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#ffffff;border:1px solid #e7dcc8;border-radius:18px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#FFFDF9,#F3E9D8);padding:24px 28px;border-bottom:1px solid rgba(197,160,89,0.25);">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#9A7B38;">${escapeHtml(appName)} • OTP Keamanan</div>
        <h1 style="margin:8px 0 0;font-size:20px;color:#1C1610;">Kode Verifikasi (OTP) Anda</h1>
      </div>
      <div style="padding:26px 28px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#3f3a33;">
          Halo <strong>${escapeHtml(params.email)}</strong>, gunakan kode OTP berikut untuk melanjutkan verifikasi akun Anda:
        </p>
        <div style="margin:0 0 20px;padding:18px;border-radius:14px;background:#FAF8F5;border:1px dashed #C5A059;text-align:center;font-size:30px;font-weight:800;letter-spacing:0.28em;color:#1C1610;font-family:monospace;">
          ${escapeHtml(params.otpCode)}
        </div>
        <p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#78716C;">Kode berlaku selama <strong>${mins} menit</strong>. Jangan bagikan kode ini kepada siapa pun.</p>
        <p style="margin:0;font-size:11px;line-height:1.6;color:#A8A29E;">Email ini dikirim otomatis dari no-reply. Jika mengalami kendala, hubungi <a href="mailto:support@meplan.biz.id" style="color:#8B6914;">support@meplan.biz.id</a>.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
  const text = `Kode OTP ${appName} Anda: ${params.otpCode} (berlaku ${mins} menit). Jangan bagikan kode ini kepada siapa pun. Bantuan: support@meplan.biz.id`;
  return { subject: `${appName} — Kode OTP Verifikasi: ${params.otpCode}`, html, text };
}

/** Automated payment receipt email sent from no-reply@meplan.biz.id after package settlement. */
export function buildPaymentReceiptEmail(params: {
  orderId: string;
  buyerName: string;
  buyerEmail: string;
  packageName: string;
  amountDisplay: string;
  paymentMethod: string;
  paidAtIso: string;
  dashboardUrl?: string;
}): { subject: string; html: string; text: string } {
  const paidDateStr = new Date(params.paidAtIso).toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const dashUrl = escapeHtml(params.dashboardUrl || 'https://meplan.biz.id');
  const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:28px 18px;">
    <div style="background:#ffffff;border:1px solid #e7dcc8;border-radius:18px;overflow:hidden;">
      <div style="background:#1C1917;padding:24px 26px;color:#FAF6EE;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#D4AF37;">MEPlan.biz.id • Struk Pembayaran Resmi</div>
        <h1 style="margin:8px 0 4px;font-size:20px;color:#ffffff;">Pembayaran Berhasil Diterima</h1>
        <p style="margin:0;font-size:12px;color:#D6D3D1;">No. Pesanan: <strong>${escapeHtml(params.orderId)}</strong></p>
      </div>
      <div style="padding:24px 26px;font-size:13px;line-height:1.7;color:#3F3A33;">
        <p style="margin:0 0 14px;">Halo <strong>${escapeHtml(params.buyerName)}</strong>, terima kasih! Pembayaran lisensi paket MEPlan Anda telah terverifikasi otomatis.</p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 18px;background:#FAF8F5;border:1px solid #E7DCC8;border-radius:12px;">
          <tr><td style="padding:10px 14px;color:#78716C;border-bottom:1px solid #EFE7D8;">Paket Aktif</td><td style="padding:10px 14px;font-weight:700;text-align:right;border-bottom:1px solid #EFE7D8;">${escapeHtml(params.packageName)}</td></tr>
          <tr><td style="padding:10px 14px;color:#78716C;border-bottom:1px solid #EFE7D8;">Nominal Bayar</td><td style="padding:10px 14px;font-weight:800;color:#8B6914;text-align:right;border-bottom:1px solid #EFE7D8;">${escapeHtml(params.amountDisplay)}</td></tr>
          <tr><td style="padding:10px 14px;color:#78716C;border-bottom:1px solid #EFE7D8;">Metode</td><td style="padding:10px 14px;font-weight:600;text-align:right;border-bottom:1px solid #EFE7D8;">${escapeHtml(params.paymentMethod)}</td></tr>
          <tr><td style="padding:10px 14px;color:#78716C;">Waktu Lunas</td><td style="padding:10px 14px;font-weight:600;text-align:right;">${escapeHtml(paidDateStr)}</td></tr>
        </table>
        <p style="margin:0 0 18px;">
          <a href="${dashUrl}" style="display:inline-block;background:#1C1917;color:#FAF6EE;text-decoration:none;padding:12px 20px;border-radius:12px;font-size:13px;font-weight:700;">Buka Dashboard MEPlan &rarr;</a>
        </p>
        <p style="margin:0;font-size:11px;color:#78716C;">Struk ini dikirim otomatis dari no-reply. Butuh bantuan atau faktur khusus EO? Hubungi <a href="mailto:support@meplan.biz.id" style="color:#8B6914;">support@meplan.biz.id</a>.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
  const text = `Struk Pembayaran MEPlan\nOrder ID: ${params.orderId}\nPaket: ${params.packageName}\nNominal: ${params.amountDisplay}\nMetode: ${params.paymentMethod}\nWaktu: ${paidDateStr}\nDashboard: ${params.dashboardUrl || 'https://meplan.biz.id'}\n\nBantuan: support@meplan.biz.id`;
  return {
    subject: `Struk Pembayaran MEPlan [${params.orderId}] — ${params.packageName}`,
    html,
    text,
  };
}

/** Support desk auto-reply sent from support@meplan.biz.id when a client opens a ticket or inquiry. */
export function buildSupportAutoReplyEmail(params: {
  ticketId: string;
  senderName: string;
  topic: string;
  summary: string;
  customSubject?: string;
  customMessage?: string;
}): { subject: string; html: string; text: string } {
  const subjectBase =
    params.customSubject?.trim() ||
    DEFAULT_EMAIL_ROUTING_CONFIG.supportAutoReplySubject ||
    'Tiket Bantuan Anda Diterima — MEPlan Support';
  const bodyMsg =
    params.customMessage?.trim() ||
    DEFAULT_EMAIL_ROUTING_CONFIG.supportAutoReplyMessage ||
    'Terima kasih telah menghubungi MEPlan Support. Pesan Anda telah kami terima.';
  const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:0;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:28px 18px;">
    <div style="background:#ffffff;border:1px solid #e7dcc8;border-radius:18px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#FFFDF9,#F3E9D8);padding:24px 26px;border-bottom:1px solid #e7dcc8;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#8B6914;">MEPlan Support • Tiket ${escapeHtml(params.ticketId)}</div>
        <h1 style="margin:8px 0 0;font-size:19px;color:#1C1917;">Halo ${escapeHtml(params.senderName)}, pesan Anda sudah kami terima</h1>
      </div>
      <div style="padding:24px 26px;font-size:13px;line-height:1.7;color:#3F3A33;">
        <p style="margin:0 0 16px;white-space:pre-line;">${escapeHtml(bodyMsg)}</p>
        <div style="padding:14px 16px;border-radius:12px;background:#FAF8F5;border:1px solid #E7DCC8;margin:0 0 16px;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;text-transform:uppercase;color:#8B6914;">Ringkasan Tiket</p>
          <p style="margin:0 0 4px;"><strong>No. Tiket:</strong> ${escapeHtml(params.ticketId)}</p>
          <p style="margin:0 0 4px;"><strong>Topik:</strong> ${escapeHtml(params.topic)}</p>
          <p style="margin:0;color:#57534E;"><strong>Detail:</strong> ${escapeHtml(params.summary.slice(0, 400))}</p>
        </div>
        <p style="margin:0;font-size:12px;color:#78716C;">Anda dapat langsung membalas email ini (<strong>support@meplan.biz.id</strong>) untuk menambahkan screenshot atau informasi lanjutan.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
  const text = `Halo ${params.senderName},\n\n${bodyMsg}\n\nNo. Tiket: ${params.ticketId}\nTopik: ${params.topic}\nDetail: ${params.summary}\n\nBalas email ini langsung ke support@meplan.biz.id bila ada tambahan.`;
  return {
    subject: `[${params.ticketId}] ${subjectBase}`,
    html,
    text,
  };
}
