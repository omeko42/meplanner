import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp } from '@/lib/apiGuard';
import { serverStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

/**
 * GET /api/gift/status?orderRef=GIFT-...&clientId=...
 *
 * Public rate-limited status endpoint polled by the invitation page while
 * waiting for a Mayar / Midtrans / Xendit gift checkout to complete.
 *
 * - Reads the latest state from Supabase Cloud (updated immediately by
 *   POST /api/gift/webhook when Mayar sends `payment.received`).
 * - When a Mayar transaction is still PENDING and MAYAR_API_KEY is configured,
 *   also performs a lightweight server-side fallback check against Mayar's API
 *   so status updates even if a webhook is delayed.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = rateLimitByIp(req, 'gift:status', {
      limit: 120,
      windowMs: 5 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak pengecekan status. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const orderRef = req.nextUrl.searchParams.get('orderRef')?.trim().slice(0, 80) || '';
    const clientId = req.nextUrl.searchParams.get('clientId')?.trim().slice(0, 80) || 'client-utama';

    if (!orderRef || orderRef.length < 6) {
      return apiError('Parameter orderRef tidak valid.', 400, {
        code: 'INVALID_ORDER_REF',
      });
    }

    await serverStore.reconcileWithSupabase();
    let record = serverStore.getGiftTransactionByRef(orderRef, clientId);

    if (!record) {
      return apiError('Transaksi tidak ditemukan.', 404, {
        code: 'TRANSACTION_NOT_FOUND',
      });
    }

    // Fallback live verification against Mayar API if still PENDING
    if (
      record.status === 'PENDING' &&
      record.channel === 'MAYAR' &&
      record.gatewayOrderId &&
      process.env.MAYAR_API_KEY?.trim()
    ) {
      const apiKey = process.env.MAYAR_API_KEY.trim();
      const isSandbox = process.env.MAYAR_IS_SANDBOX === 'true';
      const base = isSandbox ? 'https://api.mayar.io' : 'https://api.mayar.id';
      try {
        const res = await fetch(
          `${base}/hl/v1/payment/${encodeURIComponent(record.gatewayOrderId)}`,
          {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            cache: 'no-store',
          }
        );
        if (res.ok) {
          const raw = (await res.json().catch(() => null)) as {
            data?: {
              status?: string;
              paymentMethod?: string;
              payment_method?: string;
              transactionId?: string;
              id?: string;
            };
          } | null;
          const remoteStatus = String(raw?.data?.status || '').trim().toLowerCase();
          if (
            remoteStatus === 'paid' ||
            remoteStatus === 'settled' ||
            remoteStatus === 'success' ||
            remoteStatus === 'closed'
          ) {
            const updated = serverStore.updateGiftTransactionStatus({
              orderRef: record.orderRef,
              clientId: record.clientId,
              status: 'PAID_VERIFIED',
              verifiedBy: 'Mayar Status API',
              referenceNo:
                raw?.data?.transactionId || raw?.data?.id || record.gatewayOrderId,
              gatewayPaymentType:
                raw?.data?.paymentMethod || raw?.data?.payment_method || 'Mayar',
            });
            if (updated) {
              record = updated;
              await serverStore.persistStateToSupabaseDirect();
            }
          } else if (remoteStatus === 'expired' || remoteStatus === 'failed') {
            const updated = serverStore.updateGiftTransactionStatus({
              orderRef: record.orderRef,
              clientId: record.clientId,
              status: 'CANCELLED',
              verifiedBy: 'Mayar Status API',
            });
            if (updated) {
              record = updated;
              await serverStore.persistStateToSupabaseDirect();
            }
          }
        }
      } catch {
        // Ignore transient Mayar API lookup errors and return current status
      }
    }

    return NextResponse.json({
      success: true,
      transaction: {
        orderRef: record.orderRef,
        status: record.status,
        guestName: record.guestName,
        amount: record.amount,
        amountDisplay: record.amountDisplay,
        channel: record.channel,
        providerLabel: record.providerLabel,
        gatewayPaymentType: record.gatewayPaymentType || null,
        verifiedAt: record.verifiedAt || null,
        updatedAt: record.updatedAt,
      },
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memeriksa status transaksi.',
      500
    );
  }
}
