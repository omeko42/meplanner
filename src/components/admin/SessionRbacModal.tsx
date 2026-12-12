'use client';

import React from 'react';
import {
  Layers,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { AdminUser } from '@/types';
import {
  formatPermissionBadges,
  resolveUserPermissions,
} from '@/lib/adminPermissions';

export interface SessionRbacModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminUser: AdminUser;
  isSuperadmin: boolean;
  isPanitia: boolean;
  onRefreshSession: () => void;
  onLogout: () => void;
}

export const SessionRbacModal: React.FC<SessionRbacModalProps> = ({
  isOpen,
  onClose,
  adminUser,
  isSuperadmin,
  isPanitia,
  onRefreshSession,
  onLogout,
}) => {
  if (!isOpen) return null;

  const perms = resolveUserPermissions(adminUser);
  const permBadges = formatPermissionBadges(perms);
  const guestAccessLabel =
    perms.guests === 'MANAGE'
      ? 'Kelola Penuh & WA'
      : perms.guests === 'CHECKIN_ONLY'
        ? 'Check-In QR Saja'
        : 'Tidak Diizinkan';
  const committeeAccessLabel = !perms.committee
    ? 'Tidak Diizinkan'
    : (perms.committeeScopes?.length || 0) >= 5
      ? 'Akses Penuh (5 Modul)'
      : (perms.committeeScopes?.length || 0) === 0
        ? 'Baca & Komentar'
        : `${perms.committeeScopes?.length || 0} Modul Aktif`;

  return (
    <div className="fixed inset-0 z-[75] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-[#D4AF37]/50 overflow-hidden text-xs sm:text-sm my-auto">
        <div className="px-5 py-4 border-b border-[#D4AF37]/25 bg-gradient-to-r from-[#FAF3E3] via-[#FFFDF9] to-[#FAF3E3] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#C5A059] to-[#8B6914] text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-stone-900 flex items-center gap-2">
                <span>Status Akun &amp; Hak Akses</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Aktif
                </span>
              </h3>
              <p className="text-[11px] text-stone-500">
                Ringkasan profil pengelola dan batasan akses ruang kerja Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-[#8B6914] uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                Identitas Akun &amp; Peran Sesi
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-stone-900 text-[#D4AF37] text-[10px] font-mono font-bold">
                {adminUser.role}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] text-stone-500">Nama Lengkap</p>
                <p className="font-bold text-stone-900">{adminUser.nama}</p>
              </div>
              <div>
                <p className="text-[10px] text-stone-500">Username Login</p>
                <p className="font-mono font-bold text-[#8B6914]">@{adminUser.username}</p>
              </div>
              <div>
                <p className="text-[10px] text-stone-500">Email Terverifikasi</p>
                <p className="font-medium text-stone-800">
                  {adminUser.email || '(Login Sandi Bawaan)'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-stone-500">Ruang Kerja Aktif</p>
                <p className="font-bold text-emerald-700 truncate">
                  {isSuperadmin
                    ? 'Semua Klien (Multi-Tenant Master)'
                    : adminUser.clientName || adminUser.clientId || 'Klien Utama'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#8B6914]" />
                Hak Akses Fitur
              </span>
              {permBadges.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {permBadges.map((b) => (
                    <span
                      key={b.label}
                      className="px-2 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-bold"
                    >
                      {b.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="divide-y divide-stone-100 text-[11px]">
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Beralih Ruang Kerja Klien
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    isSuperadmin
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {isSuperadmin ? 'Diizinkan' : 'Khusus Superadmin'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Pengelolaan Anggaran, Vendor &amp; Amplop
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.finance
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {perms.finance ? 'Diizinkan' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Daftar Tamu, Kuota Pax &amp; RSVP
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.guests === 'MANAGE'
                      ? 'bg-emerald-50 text-emerald-700'
                      : perms.guests === 'CHECKIN_ONLY'
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {guestAccessLabel}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">Checklist Persiapan Acara</span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.checklist
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.checklist ? 'Diizinkan' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Ruang Panitia (Rundown, Denah &amp; Skrip MC)
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.committee
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {committeeAccessLabel}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Konten Undangan (Profil, Galeri &amp; Amplop)
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.settingsContent
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.settingsContent ? 'Dicentang (Aktif)' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Tema, Latar Foto/Video &amp; Musik
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.settingsTheme
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.settingsTheme ? 'Dicentang (Aktif)' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Jadwal Acara, Maps &amp; Countdown
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.settingsSchedule
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.settingsSchedule ? 'Dicentang (Aktif)' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Database, Cloud Sync &amp; Export
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.settingsDatabase
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.settingsDatabase ? 'Dicentang (Aktif)' : 'Terkunci'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-stone-700">
                  Kelola Akun Tim &amp; Akses Panitia (Klien Ini)
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-md ${
                    perms.workspaceAdmin
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {perms.workspaceAdmin
                    ? isPanitia
                      ? 'Delegasi Klien Ini Saja'
                      : 'Pemegang Key Utama'
                    : 'Terkunci'}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-stone-200 flex items-start gap-2.5 text-xs text-stone-600">
            <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Sesi login Anda dilindungi secara terenkripsi dan otomatis diperpanjang selama aktif.
              Setiap akun hanya dapat mengakses data acara pada ruang kerjanya masing-masing.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-stone-200/80 bg-stone-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onRefreshSession}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 font-bold text-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#8B6914]" />
            <span>Perpanjang Sesi Sekarang</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
