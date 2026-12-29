import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Clock, Cpu, Globe, Lock, ShieldCheck, Trash2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi — MEPlan',
  description:
    'Kebijakan privasi, perlindungan data pribadi tamu dan klien, pemrosesan AI lokal, serta kepatuhan UU PDP No. 27/2022 & PP No. 33 Tahun 2026 di platform MEPlan.',
};

export default function PrivacyPolicyPage() {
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
            href="/terms"
            className="text-xs font-bold text-[#8B6914] hover:underline"
          >
            Syarat &amp; Ketentuan &rarr;
          </Link>
        </div>

        <article className="bg-white rounded-3xl border border-[#D4AF37]/35 shadow-sm overflow-hidden">
          <header className="px-6 sm:px-8 py-7 bg-gradient-to-br from-[#FAF3E3] via-[#FFFDF9] to-[#F7ECDA] border-b border-[#D4AF37]/25">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Kepatuhan UU PDP &amp; PP No. 33/2026</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
              Kebijakan Privasi (Privacy Policy)
            </h1>
            <p className="text-xs text-stone-500 mt-1.5">
              Terakhir diperbarui: 29 Desember 2026 &bull; Berlaku untuk seluruh layanan MEPlan (meplan.biz.id)
            </p>
          </header>

          <div className="px-6 sm:px-8 py-7 space-y-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                1. Dasar Hukum &amp; Peran Pengelolaan Data
              </h2>
              <p>
                MEPlan berkomitmen melindungi data pribadi pemilik acara (klien), tim panitia/EO,
                dan tamu undangan sesuai dengan{' '}
                <strong>Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong>{' '}
                serta peraturan pelaksananya dalam{' '}
                <strong>Peraturan Pemerintah Nomor 33 Tahun 2026 (PP 33/2026)</strong>.
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>MEPlan sebagai Pengendali Data Pribadi:</strong> untuk data pendaftaran akun,
                  autentikasi login, penagihan paket, dan dukungan pelanggan klien/EO.
                </li>
                <li>
                  <strong>MEPlan sebagai Prosesor Data Pribadi:</strong> untuk daftar tamu undangan,
                  nomor WhatsApp tamu, RSVP, ucapan doa, dan catatan kado yang diinput atau dikelola
                  oleh pemilik acara/EO di dalam ruang kerjanya masing-masing.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                2. Klasifikasi Data yang Dikumpulkan &amp; Tujuan Pemrosesan
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Data Akun Klien &amp; Panitia (Data Pribadi Umum):</strong> Nama, alamat
                  email, username, peran akses, serta kata sandi/PIN yang disimpan dalam bentuk hash
                  kriptografis satu arah (<em>scrypt</em>). Kami tidak pernah menyimpan sandi dalam
                  teks biasa.
                </li>
                <li>
                  <strong>Data Acara, Media &amp; Anggaran:</strong> Jadwal acara, foto/video galeri,
                  daftar tugas persiapan, susunan panitia, dan catatan anggaran RAB yang terisolasi
                  hanya bagi pemilik ruang kerja dan akun terotorisasi.
                </li>
                <li>
                  <strong>Data Tamu Undangan, RSVP &amp; Buku Kado:</strong> Nama tamu, instansi/relasi,
                  nomor WhatsApp (opsional untuk pengiriman undangan), status kehadiran (RSVP), jumlah
                  pax, ucapan doa, serta catatan pengirim kado.
                </li>
                <li>
                  <strong>Data Pembayaran &amp; Verifikasi:</strong> Email pemesan, nominal paket,
                  nomor referensi transaksi, dan tangkapan layar bukti bayar manual (jika memilih QRIS
                  manual) yang semata-mata digunakan untuk aktivasi lisensi dan audit transaksi.
                </li>
                <li>
                  <strong>Data Teknis &amp; Keamanan:</strong> Alamat IP terbatas untuk proteksi
                  rate-limit, verifikasi anti-bot Cloudflare Turnstile, serta log audit aktivitas
                  ruang kerja.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                3. Pemrosesan Fitur AI Lokal di Perangkat Pengguna
              </h2>
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/30 flex items-start gap-3 text-xs">
                <Cpu className="w-4 h-4 text-[#8B6914] shrink-0 mt-0.5" />
                <p>
                  Fitur <strong>Potong AI (Standee 2.5D/3D)</strong> di Studio MEPlan dijalankan{' '}
                  <strong>100% secara lokal di browser perangkat Anda</strong> menggunakan model
                  komputasi sisi klien (WebAssembly/ONNX). Foto yang Anda potong tidak pernah dikirim
                  ke server AI pihak ketiga mana pun dan tidak digunakan untuk melatih model AI.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                4. Isolasi Multi-Tenant &amp; Keamanan Penyimpanan
              </h2>
              <p>
                Data setiap acara dipisahkan secara ketat (<em>tenant isolation</em>) dengan kontrol
                akses berbasis peran (RBAC) dan centang izin menu. Akun Panitia tidak dapat mengakses
                anggaran/RAB kecuali secara sadar diberikan izin oleh pemilik acara. Data tamu dan
                klien <strong>tidak pernah dijual, disewakan, atau dibagikan</strong> untuk keperluan
                iklan atau pemasaran pihak ketiga.
              </p>
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/30 flex items-start gap-3 text-xs">
                <Lock className="w-4 h-4 text-[#8B6914] shrink-0 mt-0.5" />
                <p>
                  Sesi autentikasi menggunakan <strong>JSON Web Token (JWT) bertanda tangan HMAC-SHA256</strong>{' '}
                  dalam cookie <code>HttpOnly</code>, <code>SameSite=Lax</code>, dan{' '}
                  <code>Secure</code> (HTTPS). Database dilindungi Row-Level Security (RLS),
                  enkripsi transmisi TLS/HTTPS, serta tautan tamu berbasis kunci unik (hash) agar
                  daftar tamu tidak bocor ke publik.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                5. Mitra Infrastruktur &amp; Transfer Data Lintas Negara
              </h2>
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/30 flex items-start gap-3 text-xs">
                <Globe className="w-4 h-4 text-[#8B6914] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p>
                    Untuk menjaga keandalan layanan, MEPlan menggunakan penyedia infrastruktur cloud
                    dan pembayaran terenkripsi berikut:
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      <strong>Vercel</strong> (hosting aplikasi &amp; jaringan edge global)
                    </li>
                    <li>
                      <strong>Supabase</strong> (database PostgreSQL terenkripsi &amp; penyimpanan media)
                    </li>
                    <li>
                      <strong>Cloudflare</strong> (DNS, proteksi DDoS &amp; Turnstile anti-bot)
                    </li>
                    <li>
                      <strong>Google OAuth</strong> (autentikasi akun Google opsional)
                    </li>
                    <li>
                      <strong>Resend</strong> (pengiriman email verifikasi, struk, &amp; arsip data)
                    </li>
                    <li>
                      <strong>Mayar</strong> (gerbang pembayaran resmi Indonesia — QRIS, VA &amp; E-Wallet)
                    </li>
                  </ul>
                  <p className="text-stone-600">
                    Sebagian penyedia cloud di atas beroperasi di pusat data luar wilayah Indonesia
                    (transfer data lintas negara sesuai ketentuan PP 33/2026) dengan standar enkripsi
                    dan perlindungan data yang setara atau lebih tinggi.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                6. Masa Simpan (Retensi), Auto-Arsip &amp; Notifikasi Insiden
              </h2>
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/30 flex items-start gap-3 text-xs">
                <Clock className="w-4 h-4 text-[#8B6914] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p>
                    <strong>Retensi &amp; Pembersihan Data:</strong> Data ruang kerja disimpan selama
                    masa aktif paket ditambah masa tenggang (<em>grace period</em>). Setelah masa
                    aktif berakhir atau saat Anda menutup acara, sistem mengemas arsip lengkap
                    (Daftar Tamu CSV, Buku Kas Kado CSV, Buku Ucapan HTML offline, &amp; cadangan
                    JSON) ke email/Google Drive terdaftar sebelum data dan kredensial login ruang
                    kerja dibersihkan dari server MEPlan.
                  </p>
                  <p>
                    <strong>Notifikasi Kegagalan Pelindungan Data:</strong> Apabila terjadi insiden
                    keamanan yang berdampak pada data pribadi, MEPlan berkomitmen menyampaikan
                    pemberitahuan tertulis kepada subjek data terdampak dan otoritas terkait paling
                    lambat <strong>3 &times; 24 jam</strong> sejak insiden diketahui sesuai mandat
                    UU PDP dan PP 33/2026.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-extrabold text-stone-900">
                7. Hak Subjek Data &amp; Penghapusan Mandiri
              </h2>
              <p>
                Sesuai UU PDP dan PP 33/2026, Anda berhak untuk:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Mengakses, memperbaiki, dan memperbarui data pribadi serta daftar tamu Anda.</li>
                <li>
                  Mengekspor salinan data secara mandiri dalam format CSV, Excel, HTML, dan JSON
                  melalui menu <strong>Pengaturan &rarr; Database</strong> atau{' '}
                  <strong>Pengaturan &rarr; Paket (Arsip Data)</strong>.
                </li>
                <li>
                  Menarik persetujuan pemrosesan data dan meminta penghapusan permanen data ruang
                  kerja atau data tamu tertentu kapan saja.
                </li>
              </ul>
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 flex items-start gap-3 text-xs text-stone-700">
                <Trash2 className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p>
                  Untuk menutup acara dan menghapus permanen seluruh data ruang kerja secara mandiri,
                  buka <strong>Dasbor Planner &rarr; Pengaturan &rarr; Paket &rarr; Arsip Data &rarr; Tutup &amp; Hapus</strong>,
                  atau ajukan permintaan penghapusan data ke kontak resmi pelindungan data kami di{' '}
                  <a
                    href="mailto:support@meplan.biz.id?subject=Permintaan%20Hak%20Data%20Pribadi%20(UU%20PDP)"
                    className="font-bold text-[#8B6914] hover:underline"
                  >
                    support@meplan.biz.id
                  </a>{' '}
                  (ditindaklanjuti maksimal <strong>3 &times; 24 jam</strong> kerja).
                </p>
              </div>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
