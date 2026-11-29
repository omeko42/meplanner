import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { apiError } from '@/lib/apiGuard';
import { serverStore } from '@/lib/serverStore';
import type { GiftTransactionStatus } from '@/types';

export const dynamic = 'force-dynamic';

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.trim().toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * POST /api/gift/webhook
 *
 * Official Payment Gateway Notification / Webhook receiver for:
 *  - Midtrans HTTP Notification (SHA-512 signature_key verification)
 *  - Xendit Invoice Callback (x-callback-token verification)
 *
 * Configure this URL in Midtrans / Xendit Dashboard:
 *   https://meplan.biz.id/api/gift/webhook
 *
 * Required server env vars:
 *  - Midtrans: MIDTRANS_SERVER_KEY
 *  - Xendit:   XENDIT_WEBHOOK_TOKEN
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return apiError('Payload webhook tidak valid.', 400, {
        code: 'INVALID_WEBHOOK_PAYLOAD',
      });
    }

    const payload = rawBody as Record<string, unknown>;
    const xenditTokenHeader = req.headers.get('x-callback-token')?.trim();

    // -------------------------------------------------------------------------
    // 1. XENDIT INVOICE CALLBACK
    // -------------------------------------------------------------------------
    if (xenditTokenHeader !== undefined || typeof payload.external_id === 'string') {
      const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN?.trim();
      if (!expectedToken) {
        return apiError(
          'XENDIT_WEBHOOK_TOKEN belum dikonfigurasi di server.',
          503,
          { code: 'WEBHOOK_NOT_CONFIGURED' }
        );
      }
      if (!xenditTokenHeader || !timingSafeHexEqual(xenditTokenHeader, expectedToken)) {
        return apiError('Token callback Xendit tidak valid.', 401, {
          code: 'INVALID_WEBHOOK_SIGNATURE',
        });
      }

      const externalId = String(payload.external_id || '').trim();
      const rawStatus = String(payload.status || '').trim().toUpperCase();
      const paymentChannel = String(
        payload.payment_channel || payload.payment_method || 'Xendit'
      ).trim();
      const xenditId = String(payload.id || '').trim();

      if (!externalId) {
        return apiError('external_id tidak ditemukan.', 400, {
          code: 'MISSING_ORDER_ID',
        });
      }

      let nextStatus: GiftTransactionStatus | null = null;
      if (rawStatus === 'PAID' || rawStatus === 'SETTLED') {
        nextStatus = 'PAID_VERIFIED';
      } else if (rawStatus === 'EXPIRED' || rawStatus === 'FAILED') {
        nextStatus = 'CANCELLED';
      }

      if (nextStatus) {
        await serverStore.reconcileWithSupabase();
        const updated = serverStore.updateGiftTransactionStatus({
          orderRef: externalId,
          status: nextStatus,
          verifiedBy: 'Xendit Webhook',
          referenceNo: xenditId || externalId,
          gatewayPaymentType: paymentChannel,
        });
        if (updated) {
          await serverStore.persistStateToSupabaseDirect();
        }
      }

      return NextResponse.json({
        success: true,
        provider: 'XENDIT',
        orderRef: externalId,
        processedStatus: nextStatus || 'IGNORED',
      });
    }

    // -------------------------------------------------------------------------
    // 2. MIDTRANS HTTP NOTIFICATION
    // -------------------------------------------------------------------------
    if (typeof payload.order_id === 'string' && typeof payload.signature_key === 'string') {
      const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
      if (!serverKey) {
        return apiError(
          'MIDTRANS_SERVER_KEY belum dikonfigurasi di server.',
          503,
          { code: 'WEBHOOK_NOT_CONFIGURED' }
        );
      }

      const orderId = String(payload.order_id || '').trim();
      const statusCode = String(payload.status_code || '').trim();
      const grossAmount = String(payload.gross_amount || '').trim();
      const receivedSignature = String(payload.signature_key || '').trim();

      const expectedSignature = crypto
        .createHash('sha512')
        .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
        .digest('hex');

      if (!timingSafeHexEqual(receivedSignature, expectedSignature)) {
        return apiError('Signature Midtrans tidak valid.', 401, {
          code: 'INVALID_WEBHOOK_SIGNATURE',
        });
      }

      const txStatus = String(payload.transaction_status || '')
        .trim()
        .toLowerCase();
      const fraudStatus = String(payload.fraud_status || '')
        .trim()
        .toLowerCase();
      const paymentType = String(payload.payment_type || 'midtrans').trim();
      const transactionId = String(payload.transaction_id || '').trim();

      let nextStatus: GiftTransactionStatus | null = null;
      if (
        txStatus === 'settlement' ||
        (txStatus === 'capture' && fraudStatus !== 'challenge')
      ) {
        nextStatus = 'PAID_VERIFIED';
      } else if (
        txStatus === 'cancel' ||
        txStatus === 'deny' ||
        txStatus === 'expire' ||
        txStatus === 'failure'
      ) {
        nextStatus = 'CANCELLED';
      }

      if (nextStatus) {
        await serverStore.reconcileWithSupabase();
        const updated = serverStore.updateGiftTransactionStatus({
          orderRef: orderId,
          status: nextStatus,
          verifiedBy: 'Midtrans Webhook',
          referenceNo: transactionId || orderId,
          gatewayPaymentType: paymentType,
        });
        if (updated) {
          await serverStore.persistStateToSupabaseDirect();
        }
      }

      return NextResponse.json({
        success: true,
        provider: 'MIDTRANS',
        orderRef: orderId,
        processedStatus: nextStatus || 'IGNORED',
      });
    }

    return apiError('Format webhook payment gateway tidak dikenali.', 400, {
      code: 'UNRECOGNIZED_WEBHOOK',
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memproses webhook pembayaran.',
      500
    );
  }
}
