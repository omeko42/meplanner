# 🛡️ Security Policy & Commercial Source Code Protection Guide

> **MEPlan — My Event Planner (Commercial SaaS Security Standard)**  
> Live Production: [https://meplan.biz.id](https://meplan.biz.id) · Owner & Lead Developer: **Eko Agung Krisdianto ([@omeko42](https://github.com/omeko42))**

---

## 1. Perlindungan Kredensial & Data Privasi

Seluruh kunci rahasia, data pribadi tamu, dan konfigurasi infrastruktur dilindungi dengan standar keamanan berikut:
- **Git Ignore Hardening (`.gitignore`)**:
  - File `.env`, `.env.*`, `.env.local`, `.vercel`, sertifikat (`*.pem`, `*.key`), kredensial (`*secret*`, `*credentials*`), folder ekspor lokal (`exports/`), serta cadangan database lokal (`database/`, `data_aplikasi/`, `.data/`, `*.sql`, `*.bak`) diblokir secara otomatis agar tidak pernah ter-commit ke repositori GitHub.
  - Hanya file template `.env.example` (dengan nilai *placeholder* aman) yang disertakan di dalam repositori.
- **Penguncian Konfigurasi Sensitif di Backend Environment**:
  - Kunci produksi (`SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_SUPPORT_FROM`, `TURNSTILE_SECRET_KEY`, `CRON_SECRET`) dikonfigurasi secara terenkripsi di **Vercel Environment Variables** dan tidak pernah terekspos ke *client bundle*.
  - Header pengirim email (`no-reply@meplan.biz.id` & `support@meplan.biz.id`) dikunci sepenuhnya di sisi backend (*env-only*) dan seluruh konfigurasi sensitif disanitasi sebelum dikirim oleh API undangan publik (`/api/invitation/public`).

---

## 2. Keamanan Otentikasi, Isolasi Multi-Tenant & Webhook

1. **Kriptografi Password Satu Arah (`scrypt` + Timing-Safe Verification)**:
   - Seluruh kredensial akun di-hash menggunakan `scrypt` dengan *salt* unik serta diverifikasi dengan perbandingan waktu konstan (`crypto.timingSafeEqual`).
   - Dilengkapi proteksi *Rate-Limiting*, Cloudflare Turnstile anti-bot, serta sesi cookie JWT `HttpOnly`.
2. **Isolasi Multi-Workspace & Verifikasi Mandiri Klien**:
   - Setiap klien memiliki ruang kerja (*workspace*) terisolasi sehingga akun satu klien tidak dapat mengakses atau memodifikasi data maupun akun milik klien lain atau Superadmin.
   - Perubahan kredensial akun inti oleh klien diverifikasi menggunakan **password akun yang sedang login** (`currentPassword`) dengan pembatasan ketat pada `clientId` masing-masing.
3. **Role-Based Access Control (RBAC)**:
   - Memisahkan hak akses antara **Superadmin**, **Akun Inti Penyelenggara / EO** (akses penuh), dan **Akun Panitia / WO** (fokus operasional, checklist, & check-in tamu tanpa akses finansial/moneter).
4. **Proteksi Webhook & SSRF Guard**:
   - Pengiriman auto-arsip ke Google Drive Apps Script Webhook dilindungi validasi protokol `https://` dan pemblokiran alamat jaringan internal/privat (*SSRF Guard*).

---

## 📞 Pelaporan Celah Keamanan (Reporting a Vulnerability)

Jika Anda menemukan potensi celah keamanan pada layanan **MEPlan (`meplan.biz.id`)**, mohon untuk **tidak** mempublikasikannya secara terbuka. Segera hubungi tim pengembang secara langsung melalui:
- **Email Resmi Support & Keamanan**: [support@meplan.biz.id](mailto:support@meplan.biz.id)
- **GitHub Resmi**: [@omeko42](https://github.com/omeko42)
- **LinkedIn Resmi**: [Eko Agung Krisdianto (@omeko42)](https://www.linkedin.com/in/omeko42)
