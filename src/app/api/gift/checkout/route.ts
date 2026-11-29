import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { SITE_URL } from '@/lib/env';
import { serverStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/gift/checkout
 *
 * Creates a real hosted checkout session for "Amplop Digital & Tanda Kasih"
 * via Midtrans Snap API, Xendit Invoice API, or Mayar Headless API using
 * server-held credentials.
 *
 * Required Vercel env vars (server-only, never NEXT_PUBLIC_*):
 *  - Midtrans: MIDTRANS_SERVER_KEY (+ optional MIDTRANS_IS_PRODUCTION=true)
 *  - Xendit:   XENDIT_SECRET_KEY
 *  - Mayar:    MAYAR_API_KEY (+ optional MAYAR_IS_SANDBOX=true)
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'gift:checkout', {
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak permintaan pembayaran. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      clientId?: string;
      invitationCode?: string;
      provider?: string;
      amount?: number;
      guestName?: string;
      guestEmail?: string;
      guestPhone?: string;
      message?: string;
      coupleLabel?: string;
      returnUrl?: string;
    } | null;

    const clientId = String(body?.clientId || 'client-utama').trim().slice(0, 80);
    const invitationCode = body?.invitationCode
      ? String(body.invitationCode).trim().slice(0, 64)
      : undefined;
    const provider = String(body?.provider || 'MIDTRANS').trim().toUpperCase();
    const amount = Math.round(Number(body?.amount) || 0);
    const guestName = String(body?.guestName || 'Tamu Undangan')
      .trim()
      .slice(0, 80);
    const coupleLabel = String(body?.coupleLabel || 'Mempelai')
      .trim()
      .slice(0, 80);
    const note = String(body?.message || '').trim().slice(0, 200);

    if (!Number.isFinite(amount) || amount < 10_000 || amount > 100_000_000) {
      return apiError(
        'Nominal tanda kasih minimal Rp 10.000 dan maksimal Rp 100.000.000.',
        400,
        { code: 'INVALID_AMOUNT' }
      );
    }

    const orderId = `GIFT-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const rawReturnUrl =
      body?.returnUrl && body.returnUrl.startsWith(SITE_URL)
        ? body.returnUrl
        : SITE_URL;
    let safeReturnUrl = rawReturnUrl;
    try {
      const parsedReturn = new URL(rawReturnUrl);
      parsedReturn.searchParams.set('giftRef', orderId);
      parsedReturn.hash = 'gift';
      safeReturnUrl = parsedReturn.toString();
    } catch {
      safeReturnUrl = rawReturnUrl;
    }

    if (provider === 'MIDTRANS') {
      const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
      if (!serverKey) {
        return apiError(
          'Midtrans API belum aktif di server. Tambahkan MIDTRANS_SERVER_KEY di Vercel atau gunakan mode Tautan Pembayaran (Payment Link).',
          503,
          { code: 'GATEWAY_NOT_CONFIGURED' }
        );
      }
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
      const endpoint = isProd
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
      const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: orderId,
            gross_amount: amount,
          },
          item_details: [
            {
              id: 'AMPLOP_DIGITAL',
              price: amount,
              quantity: 1,
              name: `Tanda Kasih untuk ${coupleLabel}`.slice(0, 50),
            },
          ],
          customer_details: {
            first_name: guestName,
            notes: note || undefined,
          },
          callbacks: {
            finish: safeReturnUrl,
          },
        }),
        cache: 'no-store',
      });

      const data = (await res.json().catch(() => null)) as {
        redirect_url?: string;
        token?: string;
        error_messages?: string[];
      } | null;

      if (!res.ok || !data?.redirect_url) {
        return apiError(
          data?.error_messages?.join(', ') ||
            'Gagal membuat tautan pembayaran Midtrans.',
          502,
          { code: 'MIDTRANS_ERROR' }
        );
      }

      await serverStore.reconcileWithSupabase();
      serverStore.recordGiftTransaction({
        clientId,
        orderRef: orderId,
        guestName,
        invitationCode,
        channel: 'MIDTRANS',
        providerLabel: 'Midtrans Checkout',
        amount,
        amountDisplay: `Rp ${amount.toLocaleString('id-ID')}`,
        currency: 'IDR',
        note: note || undefined,
        status: 'PENDING',
        gatewayOrderId: orderId,
      });
      await serverStore.persistStateToSupabaseDirect();

      return NextResponse.json({
        success: true,
        provider: 'MIDTRANS',
        orderId,
        redirectUrl: data.redirect_url,
        token: data.token,
      });
    }

    if (provider === 'XENDIT') {
      const secretKey = process.env.XENDIT_SECRET_KEY?.trim();
      if (!secretKey) {
        return apiError(
          'Xendit API belum aktif di server. Tambahkan XENDIT_SECRET_KEY di Vercel atau gunakan mode Tautan Pembayaran (Payment Link).',
          503,
          { code: 'GATEWAY_NOT_CONFIGURED' }
        );
      }
      const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
      const res = await fetch('https://api.xendit.co/v2/invoices', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          external_id: orderId,
          amount,
          currency: 'IDR',
          description: `Tanda Kasih dari ${guestName} untuk ${coupleLabel}${
            note ? ` — ${note}` : ''
          }`.slice(0, 250),
          success_redirect_url: safeReturnUrl,
          failure_redirect_url: safeReturnUrl,
        }),
        cache: 'no-store',
      });

      const data = (await res.json().catch(() => null)) as {
        invoice_url?: string;
        message?: string;
      } | null;

      if (!res.ok || !data?.invoice_url) {
        return apiError(
          data?.message || 'Gagal membuat tautan pembayaran Xendit.',
          502,
          { code: 'XENDIT_ERROR' }
        );
      }

      await serverStore.reconcileWithSupabase();
      serverStore.recordGiftTransaction({
        clientId,
        orderRef: orderId,
        guestName,
        invitationCode,
        channel: 'XENDIT',
        providerLabel: 'Xendit Invoice',
        amount,
        amountDisplay: `Rp ${amount.toLocaleString('id-ID')}`,
        currency: 'IDR',
        note: note || undefined,
        status: 'PENDING',
        gatewayOrderId: orderId,
      });
      await serverStore.persistStateToSupabaseDirect();

      return NextResponse.json({
        success: true,
        provider: 'XENDIT',
        orderId,
        redirectUrl: data.invoice_url,
      });
    }

    if (provider === 'MAYAR') {
      const apiKey = process.env.MAYAR_API_KEY?.trim();
      if (!apiKey) {
        return apiError(
          'Mayar API belum aktif di server. Tambahkan MAYAR_API_KEY di Vercel atau gunakan mode Tautan Pembayaran (PayMe Link).',
          503,
          { code: 'GATEWAY_NOT_CONFIGURED' }
        );
      }

      const isSandbox = process.env.MAYAR_IS_SANDBOX === 'true';
      const endpoint = isSandbox
        ? 'https://api.mayar.io/hl/v1/payment/create'
        : 'https://api.mayar.id/hl/v1/payment/create';

      const rawEmail = String(body?.guestEmail || '').trim();
      const safeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail
        : 'tamu@meplan.biz.id';
      const rawPhone = String(body?.guestPhone || '').replace(/[^\d+]/g, '');
      const safeMobile = rawPhone.length >= 9 ? rawPhone : '081200000000';
      const expiredAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const description = `[${orderId}] Tanda Kasih untuk ${coupleLabel}${
        note ? ` — ${note}` : ''
      }`.slice(0, 240);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          name: guestName,
          email: safeEmail,
          amount,
          mobile: safeMobile,
          redirectURL: safeReturnUrl,
          description,
          expiredAt,
        }),
        cache: 'no-store',
      });

      const raw = (await res.json().catch(() => null)) as {
        statusCode?: number;
        messages?: string;
        message?: string;
        data?: {
          id?: string;
          transactionId?: string;
          transaction_id?: string;
          link?: string;
        };
      } | null;

      const payLink = raw?.data?.link?.trim();
      const mayarTxId =
        raw?.data?.transactionId?.trim() ||
        raw?.data?.transaction_id?.trim() ||
        raw?.data?.id?.trim() ||
        orderId;

      if (!res.ok || !payLink) {
        return apiError(
          raw?.messages ||
            raw?.message ||
            'Gagal membuat tautan pembayaran Mayar.',
          502,
          { code: 'MAYAR_ERROR' }
        );
      }

      await serverStore.reconcileWithSupabase();
      serverStore.recordGiftTransaction({
        clientId,
        orderRef: orderId,
        guestName,
        invitationCode,
        channel: 'MAYAR',
        providerLabel: 'Mayar Checkout',
        amount,
        amountDisplay: `Rp ${amount.toLocaleString('id-ID')}`,
        currency: 'IDR',
        note: note || undefined,
        status: 'PENDING',
        gatewayOrderId: mayarTxId,
      });
      await serverStore.persistStateToSupabaseDirect();

      return NextResponse.json({
        success: true,
        provider: 'MAYAR',
        orderId,
        redirectUrl: payLink,
      });
    }

    return apiError(
      'Provider API checkout langsung mendukung Midtrans, Xendit, atau Mayar. Untuk Konvert.id / Levelwise / Saweria gunakan mode Tautan Pembayaran.',
      400,
      { code: 'UNSUPPORTED_API_PROVIDER' }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal memproses pembayaran.',
      500
    );
  }
}
