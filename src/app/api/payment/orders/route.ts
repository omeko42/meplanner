import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import {
  buildEffectivePackageCatalog,
  normalizePlanCatalogConfig,
} from '@/lib/packageCatalog';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { verifyRequestSession } from '@/lib/sessionResolver';
import { resolveClientIp, SITE_URL } from '@/lib/env';
import { serverStore } from '@/lib/serverStore';
import type { CommercialPaymentCategory, CommercialPaymentTransaction } from '@/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/payment/orders
 *
 * Public read of the server-authoritative package catalogue (respecting
 * owner-configured pricing from `settings.planCatalogConfig`).
 */
export async function GET() {
  try {
    await serverStore.reconcileWithSupabase();
  } catch {
    // Fallback to in-memory catalog defaults
  }
  const planCatalogConfig = normalizePlanCatalogConfig(
    serverStore.getSettings()?.planCatalogConfig
  );
  const packages = buildEffectivePackageCatalog(planCatalogConfig);
  return NextResponse.json(
    {
      success: true,
      planCatalogConfig,
      packages,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}

/**
 * POST /api/payment/orders
 *
 * Creates a payment order server-side.
 *
 * The client sends only the package it wants and its contact details; the
 * amount, currency and tier are resolved from the server catalogue. A client
 * that asks for a different amount is rejected outright.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'payment:orders', {
      limit: 12,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak permintaan checkout. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json().catch(() => null);

    // Authenticated dashboard users already passed login + session verification;
    // require Cloudflare Turnstile only for unauthenticated public checkout requests.
    const verifiedSession = await verifyRequestSession(req);
    if (!verifiedSession) {
      const captcha = await verifyTurnstileToken(body?.turnstileToken, {
        expectedAction: 'checkout',
        remoteIp: resolveClientIp(req.headers),
      });
      if (!captcha.success) {
        return apiError(
          captcha.skipped
            ? 'Verifikasi keamanan sedang tidak tersedia. Coba lagi nanti.'
            : 'Verifikasi keamanan Cloudflare Turnstile gagal. Silakan centang verifikasi lalu coba lagi.',
          403,
          { code: 'CAPTCHA_FAILED' }
        );
      }
    }
    const packageId = String(body?.packageId || '').trim().toUpperCase();
    const rawCycle = String(body?.billingCycle || 'monthly').trim().toLowerCase();
    const billingCycle: 'daily' | 'monthly' | 'yearly' =
      rawCycle === 'yearly'
        ? 'yearly'
        : rawCycle === 'daily'
          ? 'daily'
          : 'monthly';
    const buyerEmail = String(body?.buyerEmail || '').trim().toLowerCase();
    const buyerCoupleName = String(body?.buyerCoupleName || '').trim();
    const channelCategory = String(body?.channelCategory || '').trim().toUpperCase();
    const currency = String(body?.currency || 'IDR').trim().toUpperCase();

    try {
      await serverStore.reconcileWithSupabase();
    } catch {
      // Fallback to in-memory config
    }
    const planCatalogConfig = normalizePlanCatalogConfig(
      serverStore.getSettings()?.planCatalogConfig
    );
    const effectiveCatalog = buildEffectivePackageCatalog(planCatalogConfig);
    const pkg = effectiveCatalog.find((p) => p.id === packageId);
    if (!pkg || pkg.billingMode === 'CUSTOM') {
      return apiError(
        pkg?.billingMode === 'CUSTOM'
          ? 'Paket Enterprise menggunakan penawaran khusus. Silakan kirim Form Permintaan Enterprise.'
          : 'Paket tidak dikenal.',
        400,
        { code: 'UNKNOWN_PACKAGE' }
      );
    }

    const minDailyDays = Math.max(1, pkg.dailyMinDays || 5);
    const rawExtraDays = Number(body?.extraDays);
    const extraDays =
      billingCycle === 'daily'
        ? Math.min(
            365,
            Math.max(
              minDailyDays,
              Number.isFinite(rawExtraDays) ? Math.round(rawExtraDays) : minDailyDays
            )
          )
        : 0;

    const effectiveAmount =
      billingCycle === 'yearly' && pkg.yearlyAmount
        ? pkg.yearlyAmount
        : billingCycle === 'daily' && pkg.dailyAmount
          ? pkg.dailyAmount * extraDays
          : pkg.amount;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      return apiError('Email pembeli tidak valid.', 400, {
        code: 'INVALID_EMAIL',
      });
    }

    // The client may send an amount; if it disagrees with the catalogue the
    // request is rejected rather than silently corrected.
    if (body?.amount !== undefined && body?.amount !== null) {
      const requested = Number(body.amount);
      if (Number.isFinite(requested) && requested !== effectiveAmount) {
        return apiError(
          'Nominal tidak sesuai dengan katalog paket.',
          400,
          { code: 'AMOUNT_MISMATCH' }
        );
      }
    }

    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;
    const idempotencyKey = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const clientId = String(body?.clientId || '').trim().slice(0, 80) || undefined;
    const affiliateCode =
      String(body?.affiliateCode || '').trim().slice(0, 48) || undefined;
    const safeReturnUrl =
      typeof body?.returnUrl === 'string' && body.returnUrl.startsWith(SITE_URL)
        ? body.returnUrl
        : SITE_URL;

    let redirectUrl: string | undefined;
    let gatewayPaymentRef: string | undefined;

    // Optional instant hosted SaaS subscription checkout via Mayar Headless API
    if (channelCategory === 'MAYAR' || String(body?.provider || '').toUpperCase() === 'MAYAR') {
      const apiKey = process.env.MAYAR_API_KEY?.trim();
      if (!apiKey) {
        return apiError(
          'Pembayaran instan Mayar belum aktif di server. Silakan tambahkan MAYAR_API_KEY di Vercel atau pilih QRIS / Transfer Bank.',
          503,
          { code: 'GATEWAY_NOT_CONFIGURED' }
        );
      }

      const isSandbox = process.env.MAYAR_IS_SANDBOX === 'true';
      const endpoint = isSandbox
        ? 'https://api.mayar.io/hl/v1/payment/create'
        : 'https://api.mayar.id/hl/v1/payment/create';
      const rawPhone = String(body?.buyerWhatsapp || '').replace(/[^\d+]/g, '');
      const safeMobile = rawPhone.length >= 9 ? rawPhone : '081200000000';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          name: buyerCoupleName || buyerEmail.split('@')[0] || 'Klien MEPlan',
          email: buyerEmail,
          amount: effectiveAmount,
          mobile: safeMobile,
          redirectURL: safeReturnUrl,
          description: `[${orderId}] Langganan MEPlan — Paket ${pkg.name}${
            pkg.billingMode === 'SUBSCRIPTION'
              ? billingCycle === 'yearly'
                ? ' (Tahunan)'
                : billingCycle === 'daily'
                  ? ` (+${extraDays} Hari setelah ${planCatalogConfig.freeTrialDays} Hari Gratis)`
                  : ' (Bulanan)'
              : ''
          }${buyerCoupleName ? ` (${buyerCoupleName})` : ''}`.slice(0, 240),
          expiredAt: expiresAt,
        }),
        cache: 'no-store',
      });

      const raw = (await res.json().catch(() => null)) as {
        messages?: string;
        message?: string;
        data?: {
          id?: string;
          transactionId?: string;
          transaction_id?: string;
          link?: string;
        };
      } | null;

      redirectUrl = raw?.data?.link?.trim();
      gatewayPaymentRef =
        raw?.data?.transactionId?.trim() ||
        raw?.data?.transaction_id?.trim() ||
        raw?.data?.id?.trim();

      if (!res.ok || !redirectUrl) {
        return apiError(
          raw?.messages || raw?.message || 'Gagal membuat tautan pembayaran Mayar.',
          502,
          { code: 'MAYAR_ERROR' }
        );
      }
    }

    const mappedCategory: CommercialPaymentCategory =
      channelCategory === 'CRYPTO' ||
      channelCategory === 'PAYPAL' ||
      channelCategory === 'CARD' ||
      channelCategory === 'BANK_TRANSFER'
        ? (channelCategory as CommercialPaymentCategory)
        : 'QRIS';

    const txRecord: CommercialPaymentTransaction = {
      id: `pay_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
      orderId,
      idempotencyKey,
      packageTier: (pkg.tier === 'ROYAL VIP'
        ? 'ROYAL VIP'
        : pkg.tier === 'EXCLUSIVE'
          ? 'EXCLUSIVE'
          : 'STARTER') as 'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP',
      packageId: pkg.id,
      packageName: pkg.name,
      affiliateCode,
      marketLang: currency === 'USD' ? 'EN' : 'ID',
      currency: pkg.currency === 'USD' ? 'USD' : currency === 'USD' ? 'USD' : 'IDR',
      amountNumeric: effectiveAmount,
      amountDisplay: `Rp ${effectiveAmount.toLocaleString('id-ID')}`,
      channelId: channelCategory === 'MAYAR' ? 'mayar-saas-auto' : mappedCategory.toLowerCase(),
      channelCategory: mappedCategory,
      channelProviderName:
        channelCategory === 'MAYAR' ? 'Mayar (QRIS / VA / E-Wallet)' : mappedCategory,
      channelTargetAccount: channelCategory === 'MAYAR' ? 'Mayar API Checkout' : 'MEPlan Billing',
      buyerEmail,
      buyerCoupleName: buyerCoupleName || buyerEmail,
      buyerWhatsapp: String(body?.buyerWhatsapp || '').trim() || undefined,
      paymentReference: gatewayPaymentRef,
      provisionedClientId: clientId,
      status: 'PENDING_VERIFICATION',
      retryCount: 0,
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await serverStore.reconcileWithSupabase();
      serverStore.recordCommercialOrder(txRecord);
      await serverStore.persistStateToSupabaseDirect();
    } catch {
      // Do not block checkout response if background persistence retries
    }

    return NextResponse.json({
      success: true,
      redirectUrl,
      order: {
        orderId,
        idempotencyKey,
        packageId: pkg.id,
        packageTier: pkg.tier,
        billingCycle,
        extraDays: billingCycle === 'daily' ? extraDays : undefined,
        freeTrialDays: planCatalogConfig.freeTrialDays,
        amount: effectiveAmount,
        cryptoAmount: pkg.cryptoAmount,
        currency: pkg.currency === 'USD' ? 'USD' : currency === 'USD' ? 'USD' : 'IDR',
        channelCategory,
        buyerEmail,
        buyerCoupleName,
        status: 'PENDING_VERIFICATION',
        createdAt: nowIso,
        expiresAt,
      },
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal membuat pesanan.',
      500
    );
  }
}
