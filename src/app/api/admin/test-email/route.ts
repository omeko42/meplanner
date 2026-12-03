import { NextRequest, NextResponse } from 'next/server';
import { apiError, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { verifyAdminRequest } from '@/lib/auth';
import { serverStore } from '@/lib/serverStore';
import {
  buildOtpCodeEmail,
  buildPaymentReceiptEmail,
  buildSupportAutoReplyEmail,
  normalizeEmailRoutingConfig,
  sendEmail,
} from '@/lib/email';
import { SITE_URL } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/test-email
 *
 * Superadmin-only live email tester for verifying Resend + DNS configuration
 * across `no-reply@meplan.biz.id` (OTP / Payment Receipt) and `support@meplan.biz.id` (Auto-Reply).
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const session = verifyAdminRequest(req);
    if (!session || session.role !== 'SUPERADMIN') {
      return apiError('Khusus Superadmin.', 403, { code: 'FORBIDDEN' });
    }

    const body = (await req.json().catch(() => null)) as {
      to?: string;
      kind?: 'no-reply-otp' | 'no-reply-receipt' | 'support-autoreply';
    } | null;

    const to = String(body?.to || session.email || '').trim().toLowerCase();
    const kind = body?.kind || 'no-reply-otp';
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return apiError('Masukkan alamat email tujuan uji coba yang valid.', 400, {
        code: 'INVALID_EMAIL',
      });
    }

    await serverStore.reconcileWithSupabase();
    const emailCfg = normalizeEmailRoutingConfig(
      serverStore.getSettings()?.emailRoutingConfig
    );

    if (kind === 'support-autoreply') {
      const mail = buildSupportAutoReplyEmail({
        ticketId: 'TKT-TEST-001',
        senderName: session.nama || 'Admin MEPlan',
        topic: 'Uji Coba Auto-Reply Support',
        summary: 'Ini adalah email uji coba dari MEPlan Support Desk untuk memastikan pengiriman support@meplan.biz.id berjalan lancar.',
        customSubject: emailCfg.supportAutoReplySubject,
        customMessage: emailCfg.supportAutoReplyMessage,
      });
      const res = await sendEmail({
        to,
        senderKind: 'support',
        from: emailCfg.supportFrom,
        subject: `[TEST] ${mail.subject}`,
        html: mail.html,
        text: mail.text,
      });
      return NextResponse.json({
        success: res.ok,
        from: emailCfg.supportFrom,
        to,
        id: res.id,
        error: res.error,
      });
    }

    if (kind === 'no-reply-receipt') {
      const mail = buildPaymentReceiptEmail({
        orderId: 'ORD-TEST-001',
        buyerName: session.nama || 'Admin MEPlan',
        buyerEmail: to,
        packageName: 'Paket Personal (Bulanan)',
        amountDisplay: 'Rp 49.000',
        paymentMethod: 'QRIS / Mayar (Uji Coba)',
        paidAtIso: new Date().toISOString(),
        dashboardUrl: SITE_URL,
      });
      const res = await sendEmail({
        to,
        senderKind: 'no-reply',
        from: emailCfg.noReplyFrom,
        subject: `[TEST] ${mail.subject}`,
        html: mail.html,
        text: mail.text,
      });
      return NextResponse.json({
        success: res.ok,
        from: emailCfg.noReplyFrom,
        to,
        id: res.id,
        error: res.error,
      });
    }

    const otpMail = buildOtpCodeEmail({
      email: to,
      otpCode: '482910',
      expiresMinutes: 10,
    });
    const res = await sendEmail({
      to,
      senderKind: 'no-reply',
      from: emailCfg.noReplyFrom,
      subject: `[TEST] ${otpMail.subject}`,
      html: otpMail.html,
      text: otpMail.text,
    });
    return NextResponse.json({
      success: res.ok,
      from: emailCfg.noReplyFrom,
      to,
      id: res.id,
      error: res.error,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mengirim email uji coba.',
      500
    );
  }
}
