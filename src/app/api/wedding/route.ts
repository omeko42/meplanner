import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { isPrivilegedDefaultOrSuperUser, verifyAdminRequest } from '@/lib/auth';
import { resolveUserPermissions } from '@/lib/adminPermissions';
import { apiError, rateLimitByIp, rejectDisallowedOrigin } from '@/lib/apiGuard';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { resolveClientIp } from '@/lib/env';
import { resolvePackageCapabilities } from '@/lib/packageCatalog';
import type { AdminUserPermissions, WeddingDatabaseSchema } from '@/types';

export const dynamic = 'force-dynamic';

function maskStateForPermissions(
  state: WeddingDatabaseSchema,
  perms: AdminUserPermissions
): WeddingDatabaseSchema {
  let out = state;
  if (perms.guests === 'NONE') {
    out = { ...out, guests: [] };
  }
  if (!perms.finance) {
    out = {
      ...out,
      budgetItems: [],
      settings: {
        ...out.settings,
        totalBudgetCap: 0,
        giftTransactions: [],
      },
    };
  }
  return out;
}

export async function GET(req: NextRequest) {
  try {
    // The full database (guest PII, wishes, settings) must never be readable
    // without a verified session.
    const sessionUser = verifyAdminRequest(req);
    if (!sessionUser) {
      return apiError(
        'Akses ditolak (401 Unauthorized). Silakan login terlebih dahulu.',
        401,
        { code: 'UNAUTHENTICATED' }
      );
    }

    await serverStore.reconcileWithSupabase();
    const perms = resolveUserPermissions(sessionUser);
    const state = maskStateForPermissions(
      serverStore.getFullState(!perms.finance, !perms.workspaceAdmin),
      perms
    );
    return NextResponse.json({
      success: true,
      data: state,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Gagal memuat data pernikahan',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const originGuard = rejectDisallowedOrigin(req);
    if (originGuard) return originGuard;

    const body = await req.json();
    const { action, payload } = body;

    if (action === 'SUBMIT_RSVP' || action === 'PUBLIC_CHECKIN_QR') {
      await serverStore.reconcileWithSupabase();
    }

    const adminSession = verifyAdminRequest(req);

    // SUBMIT_RSVP and PUBLIC_CHECKIN_QR are public; all other actions require a verified Admin Session
    if (action !== 'SUBMIT_RSVP' && action !== 'PUBLIC_CHECKIN_QR') {
      if (!adminSession) {
        return apiError(
          'Akses ditolak (401 Unauthorized). Silakan login terlebih dahulu.',
          401,
          { code: 'UNAUTHENTICATED' }
        );
      }
    }

    // Public write endpoints are abuse-prone: gate them with Turnstile and a
    // per-IP rate limit. Without a captcha a bot can fill the guest book.
    if (action === 'SUBMIT_RSVP' || action === 'PUBLIC_CHECKIN_QR') {
      const ip = resolveClientIp(req.headers);
      const limit = rateLimitByIp(req, `wedding:${action}`, {
        limit: 20,
        windowMs: 10 * 60 * 1000,
      });
      if (!limit.allowed) {
        return apiError(
          `Terlalu banyak permintaan. Silakan coba lagi dalam ${limit.retryAfterSeconds} detik.`,
          429,
          {
            code: 'RATE_LIMITED',
            headers: { 'Retry-After': String(limit.retryAfterSeconds) },
          }
        );
      }

      const captcha = await verifyTurnstileToken(
        (payload as Record<string, unknown> | undefined)?.turnstileToken as
          | string
          | undefined,
        { expectedAction: 'public_form', remoteIp: ip }
      );
      if (!captcha.success) {
        return apiError(
          captcha.skipped
            ? 'Verifikasi keamanan tidak tersedia.'
            : 'Verifikasi keamanan gagal. Silakan coba lagi.',
          403,
          { code: 'CAPTCHA_FAILED' }
        );
      }
    }

    const perms = resolveUserPermissions(adminSession);
    const hideBudget = !perms.finance;
    const hideCommitteePins = !perms.workspaceAdmin;
    const getSafeState = () =>
      maskStateForPermissions(
        serverStore.getFullState(hideBudget, hideCommitteePins),
        perms
      );

    // Granular server-side RBAC enforcement per module
    if (
      action === 'UPSERT_BUDGET' ||
      action === 'DELETE_BUDGET' ||
      action === 'UPDATE_GIFT_TRANSACTION_STATUS' ||
      action === 'DELETE_GIFT_TRANSACTION'
    ) {
      if (!perms.finance) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin pada modul Keuangan & Anggaran.',
          },
          { status: 403 }
        );
      }
    }

    if (action === 'RESET_DEFAULT' || action === 'IMPORT_BACKUP') {
      if (!isPrivilegedDefaultOrSuperUser(adminSession)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Akses ditolak (403 Forbidden). Reset & Import Backup hanya tersedia untuk Pemegang Key Utama.',
          },
          { status: 403 }
        );
      }
    }

    if ((action === 'UPSERT_TASK' || action === 'DELETE_TASK') && !perms.checklist) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin pada modul Checklist Persiapan.',
        },
        { status: 403 }
      );
    }

    if (action === 'DELETE_GUEST' && perms.guests !== 'MANAGE') {
      return NextResponse.json(
        {
          success: false,
          error:
            'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin menghapus data tamu.',
        },
        { status: 403 }
      );
    }

    if (
      (action === 'TOGGLE_PIN_WISH' ||
        action === 'REPLY_WISH' ||
        action === 'MODERATE_WISH' ||
        action === 'DELETE_WISH') &&
      perms.guests !== 'MANAGE' &&
      !perms.invitationSettings &&
      !perms.workspaceAdmin
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin mengelola Buku Tamu & Ucapan.',
        },
        { status: 403 }
      );
    }

    // Always reconcile from cloud before mutating so concurrent multi-role edits never clobber fresh state
    await serverStore.reconcileWithSupabase();

    switch (action) {
      case 'UPSERT_TASK': {
        const task = serverStore.upsertTask(payload);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          task,
          data: getSafeState(),
        });
      }

      case 'DELETE_TASK': {
        serverStore.deleteTask(payload.id);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'UPSERT_GUEST': {
        if (perms.guests === 'NONE') {
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki akses ke daftar tamu.',
            },
            { status: 403 }
          );
        }

        if (perms.guests === 'CHECKIN_ONLY') {
          const existingId = String(payload?.id || '').trim();
          const currentState = serverStore.getFullState(true, true);
          const existingGuest = existingId
            ? currentState.guests.find((g) => g.id === existingId)
            : undefined;
          if (!existingGuest) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Akses ditolak (403 Forbidden). Akun Penerima Tamu (QR Only) hanya boleh mencatat Check-In tamu yang sudah terdaftar.',
              },
              { status: 403 }
            );
          }
          const guest = serverStore.upsertGuest({
            ...existingGuest,
            ...(payload?.rsvpStatus !== undefined
              ? { rsvpStatus: payload.rsvpStatus }
              : {}),
            ...(payload?.attendanceStatus !== undefined
              ? { attendanceStatus: payload.attendanceStatus }
              : {}),
            ...(payload?.deliveryStatus !== undefined
              ? { deliveryStatus: payload.deliveryStatus }
              : {}),
            ...(typeof payload?.pax === 'number' ? { pax: payload.pax } : {}),
            ...(payload?.notes !== undefined ? { notes: payload.notes } : {}),
            updatedBy:
              payload?.updatedBy ||
              adminSession?.nama ||
              adminSession?.username ||
              'Penerima Tamu QR',
          });
          await serverStore.persistStateToSupabaseDirect();
          return NextResponse.json({
            success: true,
            guest,
            data: getSafeState(),
          });
        }

        // Server-side quota enforcement: Paket Gratis is strictly capped at 30 guests
        const isCreatingNewGuest = !payload?.id;
        const isSuperadminCaller = adminSession?.role === 'SUPERADMIN';
        if (isCreatingNewGuest && !isSuperadminCaller) {
          const currentState = serverStore.getFullState(true, true);
          const rawTier =
            currentState.settings.subscriptionPackageId ||
            (currentState.settings as { wevPackageId?: string }).wevPackageId ||
            'GRATIS';
          const caps = resolvePackageCapabilities(rawTier);
          if (
            Number.isFinite(caps.maxGuests) &&
            currentState.guests.length >= caps.maxGuests
          ) {
            return apiError(
              `Kuota ${caps.packageName} dibatasi maksimal ${caps.maxGuests} tamu undangan. Silakan upgrade ke Paket Premium untuk kuota tamu tak terbatas.`,
              403,
              { code: 'GUEST_QUOTA_EXCEEDED' }
            );
          }
        }
        const guest = serverStore.upsertGuest(payload);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          guest,
          data: getSafeState(),
        });
      }

      case 'PUBLIC_CHECKIN_QR': {
        const guest = serverStore.upsertGuest({
          ...payload,
          rsvpStatus: 'Hadir',
          attendanceStatus: 'Hadir di Lokasi',
          deliveryStatus: 'Sudah Diterima',
          updatedBy: 'QR Scan Check-In',
        });
        const cloudSaved = await serverStore.persistStateToSupabaseDirect();
        await serverStore.syncPublicRsvpToStructuredTables(
          String(payload?.clientId || 'client-utama'),
          guest
        );
        // Public endpoint: return only the affected record. Returning the whole
        // database would expose every guest (name, phone, address) and the
        // admin account list to an unauthenticated caller.
        return NextResponse.json({
          success: true,
          guest,
          cloudSaved,
        });
      }

      case 'DELETE_GUEST': {
        serverStore.deleteGuest(payload.id);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'SUBMIT_RSVP': {
        const ipAddress = resolveClientIp(req.headers);
        const userAgent =
          req.headers.get('user-agent') || payload?.userAgent || '';
        const targetClientId =
          String(payload?.clientId || 'client-utama').trim() || 'client-utama';
        const result = serverStore.submitPublicRsvp({
          ...payload,
          clientId: targetClientId,
          ipAddress,
          userAgent,
        });
        const cloudSaved = await serverStore.persistStateToSupabaseDirect();
        await serverStore.syncPublicRsvpToStructuredTables(
          targetClientId,
          result.guest,
          result.wish
        );
        // Public endpoint: minimal response only. The caller already updates
        // its local state; echoing the full database leaks PII and account data.
        return NextResponse.json({
          success: true,
          guest: result.guest,
          wish: result.wish,
          cloudSaved,
        });
      }

      case 'TOGGLE_PIN_WISH': {
        serverStore.togglePinWish(payload.id);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'REPLY_WISH': {
        serverStore.replyToWish(payload.id, payload.replyFromCouple);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'MODERATE_WISH': {
        serverStore.moderateWish(
          payload.id,
          payload.moderationStatus,
          payload.flaggedReason
        );
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'DELETE_WISH': {
        serverStore.deleteWish(payload.id);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'UPSERT_BUDGET': {
        const budgetItem = serverStore.upsertBudgetItem(payload);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          budgetItem,
          data: getSafeState(),
        });
      }

      case 'DELETE_BUDGET': {
        serverStore.deleteBudgetItem(payload.id);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: getSafeState(),
        });
      }

      case 'UPDATE_SETTINGS': {
        if (!perms.invitationSettings && !perms.workspaceAdmin) {
          if (perms.finance && payload && 'totalBudgetCap' in payload) {
            const settings = serverStore.updateSettings({
              totalBudgetCap: payload.totalBudgetCap,
            });
            await serverStore.persistStateToSupabaseDirect();
            return NextResponse.json({
              success: true,
              settings,
              data: getSafeState(),
            });
          }
          return NextResponse.json(
            {
              success: false,
              error:
                'Akses ditolak (403 Forbidden). Akun Anda tidak memiliki izin mengubah Pengaturan & Konten Undangan.',
            },
            { status: 403 }
          );
        }
        const safePayload = !perms.finance
          ? (() => {
              const copy = { ...payload };
              delete copy.totalBudgetCap;
              delete copy.giftTransactions;
              return copy;
            })()
          : payload;
        const settings = serverStore.updateSettings(safePayload);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          settings,
          data: getSafeState(),
        });
      }

      case 'IMPORT_BACKUP': {
        const state = serverStore.importFullBackup(payload);
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: state,
        });
      }

      case 'UPDATE_GIFT_TRANSACTION_STATUS': {
        await serverStore.reconcileWithSupabase();
        const updated = serverStore.updateGiftTransactionStatus({
          id: payload?.id,
          orderRef: payload?.orderRef,
          clientId: payload?.clientId,
          status: payload?.status,
          verifiedBy:
            payload?.verifiedBy ||
            adminSession?.nama ||
            adminSession?.username ||
            'Admin',
          referenceNo: payload?.referenceNo,
        });
        if (!updated) {
          return apiError('Transaksi amplop digital tidak ditemukan.', 404, {
            code: 'TRANSACTION_NOT_FOUND',
          });
        }
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          transaction: updated,
          data: getSafeState(),
        });
      }

      case 'DELETE_GIFT_TRANSACTION': {
        await serverStore.reconcileWithSupabase();
        const deleted = serverStore.deleteGiftTransaction({
          id: String(payload?.id || payload?.orderRef || ''),
          clientId: payload?.clientId,
        });
        if (deleted) {
          await serverStore.persistStateToSupabaseDirect();
        }
        return NextResponse.json({
          success: true,
          deleted,
          data: getSafeState(),
        });
      }

      case 'RESET_DEFAULT': {
        const state = serverStore.resetToDefault();
        await serverStore.persistStateToSupabaseDirect();
        return NextResponse.json({
          success: true,
          data: state,
        });
      }

      default:
        return NextResponse.json(
          { success: false, error: `Action tidak dikenali: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Terjadi kesalahan server',
      },
      { status: 500 }
    );
  }
}
