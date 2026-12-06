import { NextRequest, NextResponse } from 'next/server';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { serverStore } from '@/lib/serverStore';
import type { GiftTransactionChannel, RsvpStatus } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_CHANNELS = new Set<GiftTransactionChannel>([
  'QRIS',
  'BANK_TRANSFER',
  'EWALLET',
  'CRYPTO',
  'PAYPAL',
  'PHYSICAL_GIFT',
  'MIDTRANS',
  'XENDIT',
  'MAYAR',
  'PAYMENT_LINK',
]);

/**
 * POST /api/gift/record
 *
 * Public rate-limited endpoint called BEFORE displaying QRIS/rekening or when
 * a guest confirms they have completed their transfer. Persists directly to
 * Supabase Cloud so every gift intent & confirmation appears in the couple's
 * Admin Dashboard immediately.
 */
export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const limit = rateLimitByIp(req, 'gift:record', {
      limit: 25,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return apiError(
        `Terlalu banyak permintaan pencatatan kado. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        429,
        {
          code: 'RATE_LIMITED',
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      action?: 'CREATE' | 'CONFIRM_TRANSFER';
      clientId?: string;
      orderRef?: string;
      guestName?: string;
      invitationCode?: string;
      channel?: string;
      providerLabel?: string;
      accountNumber?: string;
      amount?: number;
      amountDisplay?: string;
      currency?: string;
      note?: string;
      rsvpStatus?: string;
      pax?: number;
      sessionChoice?: string;
      referenceNo?: string;
    } | null;

    if (!body) {
      return apiError('Payload tidak valid.', 400, { code: 'INVALID_BODY' });
    }

    const action = body.action === 'CONFIRM_TRANSFER' ? 'CONFIRM_TRANSFER' : 'CREATE';
    const clientId = String(body.clientId || 'client-utama').trim().slice(0, 80);

    await serverStore.reconcileWithSupabase();

    if (action === 'CONFIRM_TRANSFER') {
      const orderRef = String(body.orderRef || '').trim().slice(0, 80);
      if (!orderRef) {
        return apiError('Nomor referensi transaksi tidak ditemukan.', 400, {
          code: 'MISSING_ORDER_REF',
        });
      }
      const updated = serverStore.confirmGiftTransactionByGuest({
        orderRef,
        clientId,
        referenceNo: String(body.referenceNo || '').trim().slice(0, 80),
        note: String(body.note || '').trim().slice(0, 240),
      });
      if (!updated) {
        return apiError('Transaksi tidak ditemukan.', 404, {
          code: 'TRANSACTION_NOT_FOUND',
        });
      }
      const cloudSaved = await serverStore.persistStateToSupabaseDirect();
      return NextResponse.json({
        success: true,
        orderRef: updated.orderRef,
        status: updated.status,
        cloudSaved,
      });
    }

    // CREATE new gift record before displaying QRIS / copying bank details
    const guestName = String(body.guestName || '').trim().slice(0, 100);
    if (!guestName) {
      return apiError('Nama pengirim wajib diisi.', 400, {
        code: 'MISSING_GUEST_NAME',
      });
    }

    const rawChannel = String(body.channel || 'QRIS')
      .trim()
      .toUpperCase() as GiftTransactionChannel;
    const channel: GiftTransactionChannel = ALLOWED_CHANNELS.has(rawChannel)
      ? rawChannel
      : 'QRIS';

    const amountDisplay = String(body.amountDisplay || '').trim().slice(0, 80);
    if (!amountDisplay) {
      return apiError('Nominal atau keterangan kado wajib diisi.', 400, {
        code: 'MISSING_AMOUNT',
      });
    }

    const numericAmount = Math.max(
      0,
      Math.min(
        1_000_000_000,
        Math.round(
          Number(body.amount) ||
            Number(amountDisplay.replace(/\D/g, '')) ||
            0
        )
      )
    );

    const validRsvpStatus: RsvpStatus | undefined =
      body.rsvpStatus === 'Hadir' ||
      body.rsvpStatus === 'Tidak Hadir' ||
      body.rsvpStatus === 'Masih Ragu'
        ? body.rsvpStatus
        : undefined;

    const record = serverStore.recordGiftTransaction({
      clientId,
      guestName,
      invitationCode: body.invitationCode
        ? String(body.invitationCode).trim().slice(0, 64)
        : undefined,
      channel,
      providerLabel:
        String(body.providerLabel || channel).trim().slice(0, 80) || channel,
      accountNumber: body.accountNumber
        ? String(body.accountNumber).trim().slice(0, 120)
        : undefined,
      amount: channel === 'PHYSICAL_GIFT' ? 0 : numericAmount,
      amountDisplay,
      currency:
        channel === 'PHYSICAL_GIFT'
          ? 'ITEM'
          : channel === 'CRYPTO'
            ? 'USDT'
            : channel === 'PAYPAL'
              ? 'USD'
              : String(body.currency || 'IDR').trim().toUpperCase().slice(0, 12),
      note: body.note ? String(body.note).trim().slice(0, 240) : undefined,
      rsvpStatus: validRsvpStatus,
      pax:
        validRsvpStatus === 'Hadir' && body.pax
          ? Math.max(1, Math.min(30, Math.round(Number(body.pax) || 1)))
          : undefined,
      sessionChoice:
        validRsvpStatus === 'Hadir' && body.sessionChoice
          ? String(body.sessionChoice).trim().slice(0, 80)
          : undefined,
      status: 'PENDING',
    });

    const cloudSaved = await serverStore.persistStateToSupabaseDirect();
    const mirroredWish = serverStore
      .getWishes()
      .find((w) => w.id === `wish_gift_${record.id}`);
    const matchedGuest = serverStore
      .getFullState(true)
      .guests.find(
        (g) =>
          (record.invitationCode &&
            g.invitationCode?.toLowerCase() === record.invitationCode.toLowerCase()) ||
          g.guestName.trim().toLowerCase() === record.guestName.trim().toLowerCase()
      );
    if (matchedGuest) {
      await serverStore.syncPublicRsvpToStructuredTables(
        clientId,
        matchedGuest,
        mirroredWish
      );
    } else if (mirroredWish) {
      await serverStore.syncSingleWishToStructuredTable(clientId, mirroredWish);
    }

    return NextResponse.json({
      success: true,
      orderRef: record.orderRef,
      status: record.status,
      createdAt: record.createdAt,
      cloudSaved,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : 'Gagal mencatat transaksi kado.',
      500
    );
  }
}
