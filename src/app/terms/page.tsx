import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan — MEPlan',
  description:
    'Syarat dan ketentuan penggunaan platform manajemen acara dan undangan digital MEPlan sesuai hukum Indonesia termasuk UU PDP & PP No. 33/2026.',
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#FAF8F5] text-stone-800 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-[#8B6914] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke MEPlan</span>
          </Link>
          <Link
            href="/privacy"
            className="text-xs font-bold text-[#8B6914] hover:underline"
          >
            Kebijakan Privasi &rarr;
          </Link>
        </div>

        <article className="bg-white rounded-3xl border border-[#D4AF37]/35 shadow-sm overflow-hidden">
          <header className="px-6 sm:px-8 py-7 bg-gradient-to-br from-[#FAF3E3] via-[#FFFDF9] to-[#F7ECDA] border-b border-[#D4AF37]/25">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider mb-3">
              <FileText className="w-3.5 h-3.5" />
              <span>Ketentuan Layanan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
              Syarat &amp; Ketentuan Layanan (Terms of Service)
            </h1>
            <p className="text-xs text-stone-500 mt-1.5">
              Terakhir diperbarui: 29 Desember 2026 &bull; MEPlan (meplan.biz.id)
            </p>
          </header>

          <div className="px-6 sm:px-8 py-7 space-y-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">1. Penerimaan Ketentuan</h2>
              <p>
                Dengan mendaftar, membuat ruang kerja acara, melakukan pembayaran paket, atau
                menggunakan fitur undangan digital MEPlan, Anda menyetujui Syarat &amp; Ketentuan ini
                beserta{' '}
                <Link href="/privacy" className="font-bold text-[#8B6914] hover:underline">
                  Kebijakan Privasi
                </Link>{' '}
                kami yang disusun mengacu pada UU PDP No. 27 Tahun 2022 dan PP No. 33 Tahun 2026.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">2. Akun, Peran &amp; Keamanan</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Pemilik akun bertanggung jawab menjaga kerahasiaan kata sandi, PIN panitia, tautan
                  gabung tim, dan akun Google yang terhubung dengan ruang kerja MEPlan.
                </li>
                <li>
                  Pengguna dilarang mencoba mengakses ruang kerja klien lain, memanipulasi token
                  sesi, atau melakukan pengujian beban/eksploitasi tanpa izin tertulis.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">3. Paket Layanan, Masa Aktif &amp; Pembayaran</h2>
              <p>
                Nominal, mata uang, dan aktivasi paket berlangganan MEPlan diverifikasi secara
                otoritatif di sisi server (termasuk melalui QRIS manual maupun gerbang pembayaran
                resmi Mayar). Setelah paket diaktifkan dan ruang kerja digunakan, biaya paket bersifat
                final kecuali terjadi kegagalan sistem yang terverifikasi dari pihak MEPlan.
              </p>
              <p>
                Saat masa aktif paket berakhir dan melewati masa tenggang, MEPlan mengirimkan arsip
                data lengkap acara ke email/Google Drive yang Anda tentukan sebelum membersihkan data
                ruang kerja dari server demi keamanan privasi.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                4. Konten Pengguna &amp; Tanggung Jawab Data Tamu (UU PDP)
              </h2>
              <p>
                Seluruh foto, musik, teks acara, dan daftar tamu yang diunggah sepenuhnya menjadi
                tanggung jawab pemilik acara/EO selaku Pengendali Data atas daftar tamunya. Pengguna
                wajib memastikan memiliki dasar yang sah untuk memasukkan data tamu (seperti nama dan
                nomor WhatsApp) serta memastikan konten tidak melanggar hak cipta atau hukum yang
                berlaku di Indonesia.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">5. Ketersediaan Layanan</h2>
              <p>
                Kami berupaya menjaga ketersediaan sistem semaksimal mungkin terutama pada hari
                pelaksanaan acara. Pemeliharaan sistem terencana akan dilakukan tanpa memutus
                tautan undangan publik tamu yang sedang aktif.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">6. Kontak Resmi</h2>
              <p>
                Pertanyaan mengenai ketentuan layanan, hak data pribadi (UU PDP), kerja sama
                komersial, atau dukungan teknis dapat dikirim ke{' '}
                <a
                  href="mailto:support@meplan.biz.id"
                  className="font-bold text-[#8B6914] hover:underline"
                >
                  support@meplan.biz.id
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
