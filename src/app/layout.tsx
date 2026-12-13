import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from 'sonner';
import { MobileTouchTooltipBridge } from '@/components/InfoTooltip';
import { MobileTypingErgonomics } from '@/components/MobileTypingErgonomics';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  interactiveWidget: 'resizes-content',
  themeColor: '#FAF8F5',
};

const APP_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://meplan.biz.id'
).replace(/\/+$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(APP_SITE_URL),
  title: 'MEPlan — Undangan Digital & Perencana Acara',
  description:
    'Undangan digital eksklusif, daftar tamu & RSVP, dan persiapan acara dalam satu tempat di MEPlan.biz.id.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icon-192x192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [{ url: '/icon-192x192.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'MEPlan — Undangan Digital & Perencana Acara',
    description:
      'Undangan digital eksklusif, daftar tamu & RSVP, dan persiapan acara dalam satu tempat di MEPlan.biz.id.',
    url: APP_SITE_URL,
    siteName: 'MEPlan.biz.id',
    locale: 'id_ID',
    type: 'website',
    images: [
      {
        url: `${APP_SITE_URL}/og-meplanner-logo-m-light.jpg`,
        secureUrl: `${APP_SITE_URL}/og-meplanner-logo-m-light.jpg`,
        type: 'image/jpeg',
        width: 800,
        height: 800,
        alt: 'MEPlan — Undangan Digital & Perencana Acara',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'MEPlan — Undangan Digital & Perencana Acara',
    description:
      'Undangan digital eksklusif, daftar tamu & RSVP, dan persiapan acara dalam satu tempat di MEPlan.biz.id.',
    images: [`${APP_SITE_URL}/og-meplanner-logo-m-light.jpg`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&family=Great+Vibes&family=Inter:wght@300;400;500;600;700;800&display=swap"
        />
      </head>
      <body
        style={{ fontFamily: 'var(--font-inter)' }}
        className="min-h-screen antialiased bg-[#FAF8F5] text-stone-800"
      >
        {children}
        <Toaster richColors position="top-center" closeButton />
        <MobileTouchTooltipBridge />
        <MobileTypingErgonomics />
      </body>
    </html>
  );
}
