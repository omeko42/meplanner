<div align="center">

<img src="src/app/icon.svg" alt="MEPlan Logo" width="76" height="76" />

# MEPlan — My Event Planner

**Multi-Tenant Digital Invitation Suite, Guest & RSVP Manager, Budget RAB, Multi-Platform Live Streaming & Event Planning Workspace**

[![Live App](https://img.shields.io/badge/Live-meplan.biz.id-C5A059?style=for-the-badge&logo=vercel&logoColor=white)](https://meplan.biz.id)
[![GitHub Release](https://img.shields.io/github/v/release/omeko42/meplanner?style=for-the-badge&color=15803D&label=Release)](https://github.com/omeko42/meplanner/releases/latest)
[![Next.js](https://img.shields.io/badge/Next.js-14%20App%20Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%26%20RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Resend](https://img.shields.io/badge/Resend-Transactional%20Email-18181B?style=for-the-badge&logo=resend&logoColor=white)](https://resend.com/)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Turnstile%20%26%20DNS-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://www.cloudflare.com/)

[Buka Aplikasi (`meplan.biz.id`)](https://meplan.biz.id) · [Portal Login](https://meplan.biz.id/login) · [Rilis Terbaru (`v1.0.0`)](https://github.com/omeko42/meplanner/releases/latest) · [Kebijakan Privasi](https://meplan.biz.id/privacy) · [Syarat & Ketentuan](https://meplan.biz.id/terms) · [Keamanan](SECURITY.md)

</div>

---

## Ringkasan Platform

**MEPlan** (`https://meplan.biz.id`) adalah platform SaaS *multi-tenant* untuk pengelolaan acara menyeluruh (Pernikahan, Khitanan, Ulang Tahun, Wisuda, & Corporate) yang memadukan **Planner Studio** (Checklist, RAB, Buku Tamu, QR Check-In, Analitik) dengan **Undangan Digital Personal** siap sebar.

---

## Fitur Utama

| Modul | Deskripsi |
| --- | --- |
| **Multi-Tenant Workspace & Paket Fleksibel** | Mendukung tier **Gratis (14 hari trial)**, **Personal** (harian/bulanan/tahunan), **Business** (EO multi-acara + White-Label), dan **Enterprise** dengan integrasi pembayaran **Mayar** serta panel konfigurasi global **Set Plan** (ringkasan *read-only*, pop-up edit, & konfirmasi *approval*). |
| **Undangan Digital Mewah (31+ Tema)** | 5 arsitektur layout (*Editorial Classic*, *Polaroid Magazine*, *Botanical Airy*, *Nusantara Heritage*, *Modern Bento*), musik latar, galeri slideshow, buku ucapan, amplop digital/kado, serta sampul personal dengan sorotan acara utama. |
| **Multi-Platform Live Streaming** | Kelola banyak kanal siaran langsung (**YouTube Live, Instagram Live, TikTok Live, Facebook Live, Zoom, Google Meet**) dengan validasi anti-`rtmp://`. YouTube Live tampil *embed* 16:9 langsung di undangan, lengkap dengan *tab switcher* lintas platform. |
| **Buku Tamu, Kuota Pax & QR Check-In** | Kelola ratusan tamu VIP & reguler dengan link personal ter-hash (`/{hash}`), penguncian `invitationToken` permanen saat edit tamu, **QR Code berlogo 3D MEPlan** (1:1 antara layar & unduhan PNG), Layar Penerima Tamu Hari-H, serta ekspor **PDF & Excel (`.xlsx`)**. |
| **Otomasi Kirim WhatsApp** | Multi-template pesan WA berdasarkan kategori/prioritas tamu dengan variabel dinamis (`{nama_tamu}`, `{acara_utama}`, `{jadwal_acara}`, `{lokasi_utama}`, `{link_undangan}`, `{kode_undangan}`) serta tautan pendek `/wa/{hash}` dengan pratinjau Open Graph. |
| **Email 2 Kanal & Auto-Arsip Expired** | Kanal **`no-reply@meplan.biz.id`** (OTP, struk pembayaran Mayar otomatis, pengiriman 4 file arsip) dan **`support@meplan.biz.id`** (tiket bantuan & *auto-reply*) melalui **Resend + Mailspace**, ditambah **Vercel Cron** harian (`08:00 WIB`) untuk auto-arsip (Tamu CSV, Buku Kas Kado CSV, Buku Ucapan HTML, Backup JSON) via Email & **Google Drive Webhook**. |
| **Manajemen Anggaran (RAB) & Checklist** | Pelacakan pos anggaran (Belum DP / DP / Lunas), grafik analitik distribusi biaya (*Recharts*), checklist fase timeline (`H-6 Bulan` hingga `Hari-H`), dan ekspor laporan resmi. |
| **Keamanan Production-Grade** | Autentikasi `scrypt` + JWT `HttpOnly` Cookie, Google OAuth, Cloudflare Turnstile anti-bot, verifikasi password mandiri per klien dengan isolasi tenant ketat, penguncian header `From` khusus di Backend Env, sanitasi API publik, SSRF guard, CSP Headers, dan Supabase RLS. |

---

## Tech Stack

- **Framework:** Next.js 14 (App Router) · React 18 · TypeScript 5
- **Styling & UI:** Tailwind CSS · Lucide Icons · Recharts · Sonner
- **Export & QR Engine:** jsPDF + jsPDF-AutoTable (PDF) · SheetJS `xlsx` (Excel) · Custom QR Matrix + 3D MEPlan Canvas Renderer
- **Database & Storage:** Supabase PostgreSQL (RLS) · Supabase Storage
- **Email & Otomasi:** Resend (Outbound API) · Mailspace (Inbound Support) · Vercel Cron Jobs · Google Apps Script Webhook
- **Pembayaran & Keamanan:** Mayar Payment Gateway · Cloudflare DNS & Turnstile · Google OAuth

---

## Rute Utama Aplikasi

| Route | Fungsi |
| :--- | :--- |
| `/` | Landing Page Komersial MEPlan, Demo Sandbox interaktif, & Planner Studio (saat login) |
| `/[hash]` & `/wa/[hash]` | Undangan digital personal tamu & redirect WhatsApp cepat lengkap dengan OG preview |
| `/login` | Portal login mandiri (Username/Email, Google OAuth, Cloudflare Turnstile) |
| `/reset-password` | Permintaan & konfirmasi atur ulang kata sandi via email |
| `/auth/verify` | Verifikasi email pendaftaran akun baru |
| `/api/cron/expire-workspaces` | Cron harian (`08:00 WIB`) untuk pengingat & auto-arsip workspace yang habis masa aktif |
| `/privacy` & `/terms` | Kebijakan Privasi (UU PDP) & Syarat Ketentuan Layanan |

---

## Struktur Proyek Ringkas

```text
src/
├── app/
│   ├── [hash]/                 # Halaman undangan personal tamu + OG metadata
│   ├── api/                    # API Routes (auth, payment, gift, email, archive, cron, public)
│   ├── login/ & reset-password/# Portal autentikasi mandiri
│   ├── globals.css & layout.tsx
│   └── page.tsx                # Entry Commercial Landing, Demo Sandbox & Planner Studio
├── components/
│   ├── AdminDashboardView.tsx  # Planner Studio, Set Plan, Tamu, RAB, Checklist, Streaming
│   ├── PublicInvitationView.tsx# Render 5 arsitektur undangan + Live Streaming + RSVP + Kado
│   ├── CommercialLandingView.tsx
│   └── QrCodeCanvas.tsx        # Komponen QR Code + Logo 3D MEPlan
├── lib/                        # Auth, Email 2 Kanal, Auto-Arsip, Live Streaming, QR, Pricing
└── types/                      # Definisi skema TypeScript terpusat
```

---

## Setup Lokal & Perintah Cepat

1. **Salin template environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Isi kredensial di `.env.local` (file ini diabaikan oleh `.gitignore` dan tidak pernah di-commit).

2. **Install & jalankan pengembangan lokal:**
   ```bash
   npm install
   npm run dev            # http://localhost:3000
   ```

3. **Validasi kualitas & build produksi:**
   ```bash
   npm run typecheck      # cek tipe TypeScript (tsc --noEmit)
   npm run lint:security  # audit ESLint seluruh rute API & modul keamanan
   npm run hash-password  # generate scrypt hash untuk SUPERADMIN_PASSWORD_HASH
   npm run build          # build produksi Next.js
   ```

---

## Keamanan & Kontak

Detail kebijakan keamanan, isolasi tenant, dan pelaporan kerentanan tersedia di [`SECURITY.md`](SECURITY.md).

- **Website Resmi:** [https://meplan.biz.id](https://meplan.biz.id)
- **Dukungan & Keamanan:** [support@meplan.biz.id](mailto:support@meplan.biz.id)
- **Pengembang:** Eko Agung Krisdianto ([@omeko42](https://github.com/omeko42))
