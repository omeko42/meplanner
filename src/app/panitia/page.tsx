import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  FileText,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { CommitteeBrandShell } from '@/components/committee/CommitteeBrandShell';

export const metadata: Metadata = {
  title: 'Portal Panitia & Kolaborasi Acara — MEPlan',
  description:
    'Portal kolaborasi panitia & Event Organizer MEPlan: rundown live Hari-H, susunan tim, denah lokasi interaktif, dan naskah MC terenkripsi.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function CommitteePortalBrandedIndexPage() {
  return (
    <CommitteeBrandShell subtitle="Portal Kolaborasi Panitia & Event Organizer">
      <div className="space-y-8">
        {/* Editorial Hero Card */}
        <section className="rounded-3xl bg-white/95 border border-[#D4AF37]/40 shadow-[0_24px_64px_rgba(140,108,44,0.12)] overflow-hidden">
          <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[11px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>MEPlan • Ruang Kerja Panitia &amp; EO</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#1C1610] leading-tight">
                Koordinasi Acara Lebih Rapi, Real-Time &amp; Anti Saling Timpa
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed">
                Seluruh susunan acara, pembagian divisi panitia, denah gedung interaktif, hingga skrip MC tersinkronisasi langsung di HP tiap kru — sementara data anggaran &amp; privasi acara tetap terjaga ketat.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white font-extrabold text-sm shadow-sm transition-opacity"
                >
                  <span>Login Akun Tim Terdaftar</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-[#FAF8F5] hover:bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] font-bold text-xs sm:text-sm transition-colors"
                >
                  <span>Lihat Platform MEPlan</span>
                </Link>
              </div>
            </div>

            {/* Right: 2 Clear Entry Pathways (Zero token search form!) */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/35 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#1C1610]">
                  <span className="w-7 h-7 rounded-lg bg-stone-900 text-[#D4AF37] flex items-center justify-center shrink-0">
                    <KeyRound className="w-3.5 h-3.5" />
                  </span>
                  <span>1. Buka dari Link WhatsApp Panitia</span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Klik langsung <strong>link terenkripsi 21 karakter</strong> yang dibagikan pemilik acara atau EO di grup WA. Cukup verifikasi 1× (otomatis tersimpan 7 hari di perangkat Anda).
                </p>
              </div>

              <div className="rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/35 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#1C1610]">
                  <span className="w-7 h-7 rounded-lg bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] flex items-center justify-center shrink-0">
                    <UserPlus className="w-3.5 h-3.5" />
                  </span>
                  <span>2. Daftar Mandiri atau Login Akun Tim</span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Jika menerima <strong>Link Pendaftaran Panitia Global</strong>, isi data &amp; tugas Anda lalu tunggu persetujuan pemilik acara. Setelah disetujui, login langsung lewat tombol di atas.
                </p>
              </div>

              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center gap-2 text-[11px] text-emerald-800 font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Demi privasi klien, pencarian kode ruang secara publik dinonaktifkan.
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Highlight Feature Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              icon: CalendarClock,
              title: 'Rundown Live Hari-H',
              desc: 'Pantau sesi yang sedang berjalan, geser jadwal otomatis, dan cek kelengkapan prosesi dari HP.',
            },
            {
              icon: Users,
              title: 'Susunan Tim & WA Cepat',
              desc: 'Daftar divisi panitia lengkap dengan jobdesk jelas & tombol hubungi WhatsApp 1 ketuk.',
            },
            {
              icon: MapPin,
              title: 'Denah Gedung & Pin',
              desc: 'Unggah denah lokasi & tandai titik penting (panggung, meja VIP, parkir, sound) secara visual.',
            },
            {
              icon: FileText,
              title: 'Naskah MC & Anti-Timpa',
              desc: 'Draft sambutan, daftar pelafalan nama tokoh, serta penguncian modul otomatis saat banyak kru aktif.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl bg-white/90 border border-[#D4AF37]/30 p-4 shadow-2xs space-y-2"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h2 className="font-extrabold text-sm text-[#1C1610]">
                  {feat.title}
                </h2>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </section>

        {/* Bottom Trust Strip */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-stone-200 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Enkripsi AES-256-GCM + Cloudflare Turnstile
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-stone-200 font-semibold">
            <Users className="w-3.5 h-3.5 text-[#8B6914]" />
            Hak Akses Custom Per Menu
          </span>
        </div>
      </div>
    </CommitteeBrandShell>
  );
}
