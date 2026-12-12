import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Akses Ruang Panitia — MEPlan',
  description:
    'Ruang Panitia MEPlan hanya dapat diakses melalui tautan terenkripsi khusus dari pemilik acara.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function CommitteePortalLockedIndexPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#FAF6EE] via-white to-[#F5EBD6]/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#D4AF37]/40 shadow-[0_20px_60px_rgba(140,108,44,0.12)] p-6 sm:p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#C5A059] to-[#8B6914] text-white flex items-center justify-center mx-auto shadow-md">
          <Lock className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#8B6914]">
            MEPlan • Akses Terenkripsi
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#1C1610]">
            Buka Lewat Link Ruang Panitia
          </h1>
          <p className="text-xs text-stone-600 leading-relaxed">
            Demi privasi acara, halaman ini tidak menyediakan pencarian kode ruang. Silakan klik langsung <strong>link terenkripsi Ruang Panitia</strong> yang dibagikan pemilik acara di grup WhatsApp, lalu masukkan PIN Anda.
          </p>
        </div>

        <div className="pt-1 flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white font-extrabold text-sm text-center shadow-sm"
          >
            Login Akun Admin / Panitia Terdaftar
          </Link>
          <Link
            href="/"
            className="w-full py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs text-center"
          >
            Kembali ke Beranda MEPlan
          </Link>
        </div>

        <div className="pt-3 border-t border-stone-100 inline-flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Link acak 21 karakter • PIN terenkripsi AES-256-GCM</span>
        </div>
      </div>
    </main>
  );
}
