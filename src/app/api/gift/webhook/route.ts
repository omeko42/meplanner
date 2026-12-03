import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { apiError } from '@/lib/apiGuard';
import { serverStore } from '@/lib/serverStore';
import {
  buildPaymentReceiptEmail,
  normalizeEmailRoutingConfig,
  sendEmail,
} from '@/lib/email';
import { SITE_URL } from '@/lib/env';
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
 *  - Mayar Webhook (payment.received / testing with MAYAR_WEBHOOK_TOKEN)
 *
 * Configure this URL in Dashboard:
 *  - Midtrans / Xendit: https://meplan.biz.id/api/gift/webhook
 *  - Mayar:             https://meplan.biz.id/api/gift/webhook?provider=mayar&token=<MAYAR_WEBHOOK_TOKEN>
 *
 * Required server env vars:
 *  - Midtrans: MIDTRANS_SERVER_KEY
 *  - Xendit:   XENDIT_WEBHOOK_TOKEN
 *  - Mayar:    MAYAR_WEBHOOK_TOKEN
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
    const providerQuery = req.nextUrl.searchParams.get('provider')?.trim().toLowerCase();
    const mayarTokenParam =
      req.nextUrl.searchParams.get('token')?.trim() ||
      req.headers.get('x-mayar-token')?.trim() ||
      '';
    const xenditTokenHeader = req.headers.get('x-callback-token')?.trim();

    // -------------------------------------------------------------------------
    // 0. MAYAR WEBHOOK (payment.received / testing)
    // -------------------------------------------------------------------------
    const isMayarPayload =
      providerQuery === 'mayar' ||
      (typeof payload.event === 'string' &&
        (payload.event.startsWith('payment.') || payload.event === 'testing'));

    if (isMayarPayload) {
      const expectedMayarToken = process.env.MAYAR_WEBHOOK_TOKEN?.trim();
      if (!expectedMayarToken) {
        return apiError(
          'MAYAR_WEBHOOK_TOKEN belum dikonfigurasi di server.',
          503,
          { code: 'WEBHOOK_NOT_CONFIGURED' }
        );
      }

      const providedToken = mayarTokenParam || xenditTokenHeader || '';
      if (!providedToken || !timingSafeHexEqual(providedToken, expectedMayarToken)) {
        return apiError('Token webhook Mayar tidak valid.', 401, {
          code: 'INVALID_WEBHOOK_SIGNATURE',
        });
      }

      const eventName = String(payload.event || '').trim().toLowerCase();
      if (eventName === 'testing') {
        return NextResponse.json({
          success: true,
          provider: 'MAYAR',
          processedStatus: 'TEST_OK',
        });
      }

      const data =
        payload.data && typeof payload.data === 'object'
          ? (payload.data as Record<string, unknown>)
          : {};
      const statusStr = String(data.status || '').trim().toLowerCase();
      const txId = String(
        data.transactionId || data.transaction_id || data.id || ''
      ).trim();
      const description = String(data.description || data.productDescription || '').trim();
      const saasOrderMatch = description.match(/\[(ORD-[A-Z0-9-]+)\]/i);
      const saasOrderId = saasOrderMatch ? saasOrderMatch[1].toUpperCase() : '';
      const embeddedRefMatch = description.match(/\[(GIFT-[A-Z0-9-]+)\]/i);
      const embeddedOrderRef = embeddedRefMatch ? embeddedRefMatch[1].toUpperCase() : '';
      const lookupRef = embeddedOrderRef || txId;
      const clientParam =
        req.nextUrl.searchParams.get('client')?.trim() || 'client-utama';
      const customerName =
        String(data.customerName || data.name || 'Tamu Mayar').trim() || 'Tamu Mayar';
      const amountNum = Math.max(0, Math.round(Number(data.amount) || 0));
      const paymentMethod = String(
        data.paymentMethod || data.payment_method || 'Mayar'
      ).trim();

      const isPaid =
        eventName === 'payment.received' &&
        (statusStr === '' ||
          statusStr === 'success' ||
          statusStr === 'paid' ||
          statusStr === 'settled');

      if (isPaid) {
        await serverStore.reconcileWithSupabase();

        // 1. Check SaaS Subscription Upgrade Order ([ORD-...]) first — separate from Guest Gifts!
        const upgradedSaasOrder = serverStore.markCommercialOrderPaidByWebhook({
          orderId: saasOrderId || undefined,
          referenceNo: txId || undefined,
          verifiedBy: 'Mayar Webhook',
        });
        if (upgradedSaasOrder) {
          await serverStore.persistStateToSupabaseDirect();
          const emailCfg = normalizeEmailRoutingConfig(
            serverStore.getSettings()?.emailRoutingConfig
          );
          if (emailCfg.enablePaymentReceipts && upgradedSaasOrder.buyerEmail) {
            const receipt = buildPaymentReceiptEmail({
              orderId: upgradedSaasOrder.orderId,
              buyerName: upgradedSaasOrder.buyerCoupleName || upgradedSaasOrder.buyerEmail,
              buyerEmail: upgradedSaasOrder.buyerEmail,
              packageName: upgradedSaasOrder.packageName || upgradedSaasOrder.packageTier,
              amountDisplay:
                upgradedSaasOrder.amountDisplay ||
                `Rp ${(upgradedSaasOrder.amountNumeric || amountNum).toLocaleString('id-ID')}`,
              paymentMethod: paymentMethod || 'Mayar',
              paidAtIso: upgradedSaasOrder.verifiedAt || new Date().toISOString(),
              dashboardUrl: SITE_URL,
            });
            void sendEmail({
              to: upgradedSaasOrder.buyerEmail,
              senderKind: 'no-reply',
              from: emailCfg.noReplyFrom,
              subject: receipt.subject,
              html: receipt.html,
              text: receipt.text,
            });
          }
          return NextResponse.json({
            success: true,
            provider: 'MAYAR',
            kind: 'SAAS_SUBSCRIPTION',
            orderRef: upgradedSaasOrder.orderId,
            processedStatus: 'PAID_VERIFIED',
          });
        }

        // 2. Otherwise process as Guest Digital Envelope / Gift Transaction
        const updated = lookupRef
          ? serverStore.updateGiftTransactionStatus({
              orderRef: lookupRef,
              clientId: clientParam,
              status: 'PAID_VERIFIED',
              verifiedBy: 'Mayar Webhook',
              referenceNo: txId || lookupRef,
              gatewayPaymentType: paymentMethod,
            })
          : null;

        // If paid directly via PayMe Link (e.g. mayar.to/omeko42) with no prior PENDING checkout row, auto-record as PAID_VERIFIED!
        if (!updated && amountNum > 0) {
          const created = serverStore.recordGiftTransaction({
            clientId: clientParam,
            orderRef:
              embeddedOrderRef ||
              (txId ? `MAYAR-${txId.slice(0, 10).toUpperCase()}` : undefined),
            guestName: customerName,
            channel: 'MAYAR',
            providerLabel: 'Mayar (PayMe / Checkout)',
            amount: amountNum,
            amountDisplay: `Rp ${amountNum.toLocaleString('id-ID')}`,
            currency: 'IDR',
            note: description || undefined,
            referenceNo: txId || undefined,
            status: 'PAID_VERIFIED',
            gatewayOrderId: txId || undefined,
            gatewayPaymentType: paymentMethod,
          });
          serverStore.updateGiftTransactionStatus({
            id: created.id,
            clientId: clientParam,
            status: 'PAID_VERIFIED',
            verifiedBy: 'Mayar Webhook',
            referenceNo: txId || created.orderRef,
            gatewayPaymentType: paymentMethod,
          });
        }

        await serverStore.persistStateToSupabaseDirect();
      }

      return NextResponse.json({
        success: true,
        provider: 'MAYAR',
        orderRef: lookupRef || 'DIRECT_PAYME',
        processedStatus: isPaid ? 'PAID_VERIFIED' : 'IGNORED',
      });
    }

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
