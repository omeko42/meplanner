import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { serverStore } from '@/lib/serverStore';
import {
  buildSupportAutoReplyEmail,
  normalizeEmailRoutingConfig,
  sendEmail,
} from '@/lib/email';

export const dynamic = 'force-dynamic';

/**
 * POST /api/support/ticket
 *
 * Allows any user/client encountering an issue to open a support ticket.
 * 1. Forwards the full report to the configured support desk inbox.
 * 2. Sends an instant auto-reply from `support@meplan.biz.id` with a Ticket ID.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'support:ticket', {
      limit: 8,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak pengiriman tiket. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      name?: string;
      email?: string;
      category?: string;
      subject?: string;
      message?: string;
      clientId?: string;
    } | null;

    const name = String(body?.name || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 160);
    const category = String(body?.category || 'Kendala Teknis').trim().slice(0, 80);
    const subject = String(body?.subject || '').trim().slice(0, 180);
    const message = String(body?.message || '').trim().slice(0, 3000);
    const clientId = String(body?.clientId || '').trim().slice(0, 80);

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
      return apiError(
        'Nama, alamat email yang valid, dan detail kendala wajib diisi.',
        400,
        { code: 'MISSING_FIELDS' }
      );
    }

    await serverStore.reconcileWithSupabase();
    const emailCfg = normalizeEmailRoutingConfig(
      serverStore.getSettings()?.emailRoutingConfig
    );

    const ticketId = `TKT-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const forwardTo =
      emailCfg.supportForwardToEmail ||
      process.env.ENTERPRISE_NOTIFY_EMAIL?.trim() ||
      'support@meplan.biz.id';

    const topicLabel = subject ? `${category}: ${subject}` : category;

    // 1. Forward ticket to support desk / admin private inbox
    const forwardRes = await sendEmail({
      to: forwardTo,
      senderKind: 'support',
      from: emailCfg.supportFrom,
      replyTo: email,
      subject: `[${ticketId}] ${topicLabel} — ${name}`,
      html: `<div style="font-family:sans-serif;font-size:13px;line-height:1.6;color:#1C1917;">
        <h3 style="margin:0 0 10px;">Tiket Bantuan Baru — ${ticketId}</h3>
        <ul>
          <li><strong>Nama:</strong> ${name}</li>
          <li><strong>Email Klien:</strong> ${email}</li>
          <li><strong>Kategori:</strong> ${category}</li>
          ${clientId ? `<li><strong>Workspace ID:</strong> ${clientId}</li>` : ''}
          <li><strong>Subjek:</strong> ${subject || '-'}</li>
        </ul>
        <p style="padding:12px;background:#FAF8F5;border:1px solid #E7DCC8;border-radius:10px;white-space:pre-line;">${message}</p>
        <p style="font-size:11px;color:#78716C;">Balas langsung email ini untuk membalas ke ${email}.</p>
      </div>`,
      text: `Tiket Bantuan ${ticketId}\nNama: ${name}\nEmail: ${email}\nKategori: ${category}\nWorkspace: ${clientId || '-'}\nSubjek: ${subject || '-'}\n\nPesan:\n${message}`,
    });

    // 2. Instant Auto-Reply from support@meplan.biz.id to the user
    let autoReplySent = false;
    if (emailCfg.enableSupportAutoReply) {
      const autoReply = buildSupportAutoReplyEmail({
        ticketId,
        senderName: name,
        topic: topicLabel,
        summary: message,
        customSubject: emailCfg.supportAutoReplySubject,
        customMessage: emailCfg.supportAutoReplyMessage,
      });
      const replyRes = await sendEmail({
        to: email,
        senderKind: 'support',
        from: emailCfg.supportFrom,
        subject: autoReply.subject,
        html: autoReply.html,
        text: autoReply.text,
      });
      autoReplySent = replyRes.ok;
    }

    return NextResponse.json({
      success: true,
      ticketId,
      forwarded: forwardRes.ok,
      autoReplySent,
      emailError: !forwardRes.ok ? forwardRes.error : undefined,
      message: autoReplySent
        ? `Tiket ${ticketId} berhasil dikirim. Konfirmasi otomatis telah dikirim dari support@meplan.biz.id ke ${email}.`
        : `Tiket ${ticketId} tercatat. Silakan pastikan RESEND_API_KEY aktif agar auto-reply terkirim ke ${email}.`,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mengirim tiket bantuan.',
      500
    );
  }
}
