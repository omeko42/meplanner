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
 * POST /api/enterprise/inquiry
 *
 * Public rate-limited endpoint for the Enterprise ("Hubungi Kami") request form,
 * modeled cleanly after StashinMe's EnterpriseInquiry flow.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'enterprise:inquiry', {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak permintaan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      name?: string;
      contact?: string;
      company?: string;
      eventEstimate?: string;
      requirements?: string;
    } | null;

    const name = String(body?.name || '').trim();
    const contact = String(body?.contact || '').trim();
    const company = String(body?.company || '').trim();
    const eventEstimate = String(body?.eventEstimate || '10+ Acara / Bulan').trim();
    const requirements = String(body?.requirements || '').trim();

    if (!name || !contact || !company) {
      return apiError(
        'Nama lengkap, kontak (Email/WhatsApp), dan nama EO/perusahaan wajib diisi.',
        400,
        { code: 'MISSING_FIELDS' }
      );
    }

    await serverStore.reconcileWithSupabase();
    const record = serverStore.recordEnterpriseInquiry({
      name,
      contact,
      company,
      eventEstimate,
      requirements,
    });
    await serverStore.persistStateToSupabaseDirect();

    const emailCfg = normalizeEmailRoutingConfig(
      serverStore.getSettings()?.emailRoutingConfig
    );
    const notifyTo =
      emailCfg.supportForwardToEmail ||
      process.env.ENTERPRISE_NOTIFY_EMAIL?.trim() ||
      'support@meplan.biz.id';
    void sendEmail({
      to: notifyTo,
      senderKind: 'support',
      from: emailCfg.supportFrom,
      replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : undefined,
      subject: `[MEPlan Enterprise] Permintaan baru dari ${company} (${name})`,
      html: `<p><strong>Permintaan Paket Enterprise MEPlan</strong></p>
        <ul>
          <li><strong>ID Tiket:</strong> ${record.id}</li>
          <li><strong>Nama:</strong> ${name}</li>
          <li><strong>EO / Perusahaan:</strong> ${company}</li>
          <li><strong>Kontak:</strong> ${contact}</li>
          <li><strong>Estimasi Klien/Acara:</strong> ${eventEstimate}</li>
          <li><strong>Kebutuhan:</strong> ${requirements || '-'}</li>
        </ul>`,
      text: `Permintaan Enterprise MEPlan\nID: ${record.id}\nNama: ${name}\nPerusahaan: ${company}\nKontak: ${contact}\nEstimasi: ${eventEstimate}\nKebutuhan: ${requirements || '-'}`,
    });

    // Auto-reply from support@meplan.biz.id if requester entered an email address
    if (
      emailCfg.enableSupportAutoReply &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
    ) {
      const autoReply = buildSupportAutoReplyEmail({
        ticketId: record.id.toUpperCase(),
        senderName: name,
        topic: `Konsultasi Paket Enterprise (${company})`,
        summary: `Estimasi: ${eventEstimate}. ${requirements || 'Permintaan penawaran paket EO/Agensi.'}`,
        customSubject: emailCfg.supportAutoReplySubject,
        customMessage: emailCfg.supportAutoReplyMessage,
      });
      void sendEmail({
        to: contact,
        senderKind: 'support',
        from: emailCfg.supportFrom,
        subject: autoReply.subject,
        html: autoReply.html,
        text: autoReply.text,
      });
    }

    return NextResponse.json({
      success: true,
      inquiryId: record.id,
      message:
        'Permintaan Enterprise Anda telah tercatat. Tim MEPlan akan segera menghubungi Anda.',
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mengirim permintaan Enterprise.',
      500
    );
  }
}
