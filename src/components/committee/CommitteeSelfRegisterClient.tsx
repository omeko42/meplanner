'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { CommitteeBrandShell } from '@/components/committee/CommitteeBrandShell';
import TurnstileWidget from '@/components/TurnstileWidget';
import { TURNSTILE_PUBLIC_SITE_KEY } from '@/lib/turnstileClient';

interface CommitteeSelfRegisterClientProps {
  inviteToken: string;
}

function suggestUsernameFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 24);
}

export const CommitteeSelfRegisterClient: React.FC<
  CommitteeSelfRegisterClientProps
> = ({ inviteToken }) => {
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [metaFound, setMetaFound] = useState(false);
  const [metaEnabled, setMetaEnabled] = useState(false);
  const [eventLabel, setEventLabel] = useState('');
  const [eventDateLabel, setEventDateLabel] = useState('');
  const [eventVenue, setEventVenue] = useState('');
  const [welcomeNote, setWelcomeNote] = useState('');

  // Form fields
  const [nama, setNama] = useState('');
  const [requestedRole, setRequestedRole] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState<{
    nama: string;
    requestedRole: string;
    username: string;
    email?: string;
  } | null>(null);

  useEffect(() => {
    const clean = inviteToken.trim();
    if (!clean) {
      setIsLoadingMeta(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/committee/join?token=${encodeURIComponent(clean)}`,
          { cache: 'no-store' }
        );
        const json = (await res.json().catch(() => ({}))) as {
          found?: boolean;
          enabled?: boolean;
          eventLabel?: string;
          eventDateLabel?: string;
          eventVenue?: string;
          welcomeNote?: string;
        };
        if (cancelled) return;
        setMetaFound(Boolean(json.found));
        setMetaEnabled(Boolean(json.enabled));
        setEventLabel(json.eventLabel || '');
        setEventDateLabel(json.eventDateLabel || '');
        setEventVenue(json.eventVenue || '');
        setWelcomeNote(json.welcomeNote || '');
      } catch {
        if (!cancelled) setErrorMsg('Gagal memeriksa tautan pendaftaran.');
      } finally {
        if (!cancelled) setIsLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (TURNSTILE_PUBLIC_SITE_KEY && !turnstileToken) {
      setErrorMsg('Selesaikan verifikasi Cloudflare Turnstile terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/committee/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken.trim(),
          nama,
          requestedRole,
          username,
          password,
          email,
          phone,
          note,
          turnstileToken,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        request?: {
          nama: string;
          requestedRole: string;
          username: string;
          email?: string;
        };
      };
      if (!res.ok || !json.success || !json.request) {
        setErrorMsg(json.error || 'Gagal mengirim pendaftaran.');
        setTurnstileToken('');
        setTurnstileResetKey((k) => k + 1);
        return;
      }
      setSubmittedInfo(json.request);
    } catch {
      setErrorMsg('Koneksi bermasalah. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CommitteeBrandShell
      subtitle={
        eventLabel
          ? `Pendaftaran Tim • ${eventLabel}`
          : 'Pendaftaran Akun Tim Panitia'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Branded Event Overview Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-stone-950 text-white p-6 shadow-xl border border-[#D4AF37]/40 space-y-4 relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[#D4AF37]/15 blur-2xl pointer-events-none" />
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#E8C77B] text-[10px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              <span>MEPlan • Pendaftaran Tim Resmi</span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.2em] text-stone-400 font-bold">
                Bergabung sebagai Panitia / Tim
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#FAF6EE] leading-snug">
                {eventLabel || 'Acara Resmi MEPlan'}
              </h1>
            </div>

            {(eventDateLabel || eventVenue) && (
              <div className="space-y-1.5 pt-1 text-xs text-stone-300">
                {eventDateLabel && (
                  <p className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>{eventDateLabel}</span>
                  </p>
                )}
                {eventVenue && (
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>{eventVenue}</span>
                  </p>
                )}
              </div>
            )}

            {welcomeNote && (
              <div className="p-3.5 rounded-2xl bg-white/8 border border-white/15 text-xs text-stone-200 leading-relaxed">
                &ldquo;{welcomeNote}&rdquo;
              </div>
            )}

            <div className="pt-3 border-t border-white/10 space-y-2 text-[11px] text-stone-300">
              <p className="font-bold text-[#F3D77D]">Cara Kerja:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Isi nama, tugas/seksi, username, dan buat PIN/sandi Anda sendiri.</li>
                <li>Pemilik acara akan memeriksa dan mencentang menu sesuai tugas Anda.</li>
                <li>Setelah disetujui, langsung login di <strong>meplan.biz.id/login</strong>.</li>
              </ol>
            </div>
          </div>
        </div>

        {/* Right: Self-Registration Form or Pending Confirmation */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl bg-white border border-[#D4AF37]/40 shadow-[0_20px_60px_rgba(140,108,44,0.12)] p-6 sm:p-8 space-y-5">
            {isLoadingMeta ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
                <span>Memeriksa tautan pendaftaran panitia...</span>
              </div>
            ) : !metaFound || !metaEnabled ? (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center space-y-2.5">
                <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                <h2 className="text-base font-extrabold text-rose-900">
                  {!metaFound
                    ? 'Link Pendaftaran Tidak Ditemukan'
                    : 'Pendaftaran Panitia Sedang Ditutup'}
                </h2>
                <p className="text-xs text-rose-700 leading-relaxed">
                  Hubungi pemilik acara atau koordinator untuk mendapatkan tautan pendaftaran panitia yang aktif.
                </p>
                <div className="pt-2">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Sudah punya akun? Login di sini
                  </Link>
                </div>
              </div>
            ) : submittedInfo ? (
              <div className="py-4 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
                    Menunggu Persetujuan Pemilik Acara
                  </span>
                  <h2 className="font-serif text-2xl font-bold text-[#1C1610]">
                    Pendaftaran Berhasil Dikirim!
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-md mx-auto">
                    Terima kasih, <strong>{submittedInfo.nama}</strong>. Pengajuan akses Anda untuk peran{' '}
                    <strong>{submittedInfo.requestedRole}</strong> sudah masuk ke dashboard pemilik acara{' '}
                    <strong>{eventLabel}</strong>.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/35 p-4 text-left text-xs space-y-1.5 max-w-sm mx-auto">
                  <p className="font-extrabold text-[#8B6914] uppercase tracking-wider text-[10px]">
                    Simpan Info Login Anda
                  </p>
                  <p className="text-stone-700">
                    Username:{' '}
                    <strong className="font-mono text-stone-900">
                      @{submittedInfo.username}
                    </strong>
                  </p>
                  {submittedInfo.email && (
                    <p className="text-stone-700">
                      Email Google:{' '}
                      <strong className="text-stone-900">{submittedInfo.email}</strong>
                    </p>
                  )}
                  <p className="text-[11px] text-stone-500 pt-1">
                    Begitu pemilik acara menyetujui dan mencentang menu tugas Anda, langsung login memakai username + PIN/sandi yang baru Anda buat (atau Masuk dengan Google).
                  </p>
                </div>

                <div className="pt-2">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-[#FAF6EE] text-xs font-extrabold"
                  >
                    <span>Buka Halaman Login MEPlan</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#8B6914] inline-flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Formulir Pendaftaran Panitia</span>
                  </div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#1C1610]">
                    Daftarkan Akun Tim Anda
                  </h2>
                  <p className="text-xs text-stone-500">
                    Akun akan aktif setelah disetujui oleh pemilik acara.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Nama Lengkap*
                    </label>
                    <input
                      type="text"
                      required
                      value={nama}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNama(v);
                        if (!usernameEdited) {
                          setUsername(suggestUsernameFromName(v));
                        }
                      }}
                      placeholder="Contoh: Mbak Anik"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Peran / Seksi Tugas (Custom)*
                    </label>
                    <input
                      type="text"
                      required
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value)}
                      placeholder="Cth: Seksi Tamu, Sie Konsumsi, IT"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Username Login*
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={username}
                      onChange={(e) => {
                        setUsernameEdited(true);
                        setUsername(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9._-]/g, '')
                        );
                      }}
                      placeholder="Contoh: mbak_anik"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Buat Password / PIN Pribadi*
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#C5A059] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 4 karakter (PIN / Sandi)"
                        className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan' : 'Tampilkan'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      No. WhatsApp (Opsional)
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Email Google (Opsional — Login 1 Klik)
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@gmail.com"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Catatan untuk Pemilik Acara (Opsional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Bantu catat daftar tamu keluarga & scan QR di pintu masuk"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
                  />
                </div>

                {TURNSTILE_PUBLIC_SITE_KEY && (
                  <div className="pt-1">
                    <TurnstileWidget
                      siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                      action="team_join"
                      onToken={setTurnstileToken}
                      onError={(msg) => setErrorMsg(msg)}
                      resetKey={turnstileResetKey}
                    />
                  </div>
                )}

                {errorMsg && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (Boolean(TURNSTILE_PUBLIC_SITE_KEY) && !turnstileToken)
                  }
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengirim Pendaftaran...</span>
                    </>
                  ) : (
                    <>
                      <span>Ajukan Akses Panitia</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-[11px] text-stone-500">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Sandi dienkripsi scrypt • Wajib persetujuan Pemilik Acara
                  </span>
                  <Link href="/login" className="font-bold text-[#8B6914] hover:underline">
                    Login &rarr;
                  </Link>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </CommitteeBrandShell>
  );
};
