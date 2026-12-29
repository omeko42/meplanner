'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Shield,
  CheckCircle2,
  Wallet,
  Calendar,
  Eye,
  KeyRound,
  Send,
  Image as ImageIcon,
  ExternalLink,
  Copy,
  Check,
  Search,
  LayoutDashboard,
  Award,
  Globe,
  CreditCard,
  Coins,
  Mail,
  QrCode,
  Building2,
  Lock,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  FlaskConical,
  RefreshCw,
  AlertTriangle,
  FileCheck2,
  Clock,
  Maximize2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  MapPin,
  Music,
  BookOpen,
  Menu,
  Upload,
  Trash2,
} from 'lucide-react';
import {
  computeEffectiveMonthlyFromYearly,
  computeYearlyTotal,
  normalizePlanCatalogConfig,
} from '@/lib/packageCatalog';
import { WeddingRingsIcon } from '@/components/WeddingRingsIcon';
import { InfoTooltip } from '@/components/InfoTooltip';
import { FilterPopover } from '@/components/ui/FilterPopover';
import {
  ReactGoogleLoginButton,
  type GoogleLoginResponse,
} from '@/components/ReactGoogleLoginButton';
import {
  ClientGroupItem,
  ClientWorkspaceData,
  CommercialPaymentCategory,
  CommercialPaymentChannel,
  CommercialPaymentStatus,
  CommercialPaymentTransaction,
  EventCategoryType,
  GuestWish,
  InvitationThemePresetId,
  RsvpStatus,
  WeddingGuest,
  WeddingSettings,
} from '@/types';
import { DEFAULT_COMMERCIAL_PAYMENT_CHANNELS } from '@/data/seedData';
import {
  computeGuestInvitationHash,
  resolveGuestByHashTokenAcrossWorkspaces,
} from '@/lib/guestTokenHash';
import {
  SHOWCASE_DUMMY_CLIENT_METAS,
  getShowcaseDummyClientState,
  ShowcasePackageTier,
  MEPLANNER_THEME_PRESETS,
  findCatalogThemePreset,
  applyCatalogThemeToSettings,
} from '@/data/showcaseDummyClients';
import { PublicInvitationView } from '@/components/PublicInvitationView';
import TurnstileWidget from '@/components/TurnstileWidget';
import { TURNSTILE_PUBLIC_SITE_KEY } from '@/lib/turnstileClient';
import {
  MotionWords,
  useMotionSectionChoreography,
} from '@/components/MotionFormatStage';

const IDEMPOTENT_TX_STORAGE_KEY = 'mwm_active_idempotent_tx_v1';

interface CatalogFloralCornerProps {
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  enabled?: boolean;
}

const CatalogFloralCorner: React.FC<CatalogFloralCornerProps> = ({
  position,
  size = 'md',
  className = '',
  enabled = true,
}) => {
  if (!enabled) return null;

  const posClasses =
    position === 'top-left'
      ? 'top-0 left-0'
      : position === 'top-right'
        ? 'top-0 right-0 -scale-x-100'
        : position === 'bottom-left'
          ? 'bottom-0 left-0 -scale-y-100'
          : 'bottom-0 right-0 -scale-x-100 -scale-y-100';

  const sizeClasses =
    size === 'sm'
      ? 'w-14 h-14 sm:w-18 sm:h-18'
      : size === 'lg'
        ? 'w-24 h-24 sm:w-32 sm:h-32'
        : 'w-20 h-20 sm:w-24 sm:h-24';

  const swayClass =
    position === 'top-left' || position === 'bottom-right'
      ? 'animate-floral-sway'
      : 'animate-floral-sway-reverse';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-10 ${posClasses} ${sizeClasses} ${className}`}
    >
      <img
        src="/media/prefabs/floral-corner-gold.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className={`w-full h-full object-contain object-left-top opacity-92 drop-shadow-[0_2px_8px_rgba(120,90,40,0.22)] ${swayClass}`}
      />
    </div>
  );
};

const CatalogEventCrest: React.FC<{
  eventType?: EventCategoryType;
  className?: string;
}> = ({ eventType = 'WEDDING', className = 'w-6 h-6' }) => {
  switch (eventType) {
    case 'BIRTHDAY':
      return (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <path
            d="M4.5 20.5L6.5 9.5L11.5 14L14 7L16.5 14L21.5 9.5L23.5 20.5H4.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <path
            d="M5 23H23"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="14" cy="4.2" r="1.3" fill="currentColor" />
          <circle cx="6.2" cy="7.2" r="1.1" fill="currentColor" />
          <circle cx="21.8" cy="7.2" r="1.1" fill="currentColor" />
        </svg>
      );
    case 'GRADUATION':
      return (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <path
            d="M14 5L3 10.5L14 16L25 10.5L14 5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <path
            d="M7.5 13V19.5C7.5 21.5 10.5 23 14 23C17.5 23 20.5 21.5 20.5 19.5V13"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M23.5 11.2V18.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="23.5" cy="19.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'MEETING':
      return (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle
            cx="14"
            cy="14"
            r="9.5"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M14 3.5L16.8 11.2L24.5 14L16.8 16.8L14 24.5L11.2 16.8L3.5 14L11.2 11.2L14 3.5Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <circle cx="14" cy="14" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'GALA_DINNER':
      return (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <path
            d="M14 2.5L16.6 9.8L23.8 6.2L20.2 13.4L27.5 16L20.2 18.6L23.8 25.8L16.6 22.2L14 27.5L11.4 22.2L4.2 25.8L7.8 18.6L0.5 16L7.8 13.4L4.2 6.2L11.4 9.8L14 2.5Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <circle
            cx="14"
            cy="15.5"
            r="3"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
      );
    case 'WEDDING':
    default:
      return (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <path
            d="M14 2.8L15.1 5.6L17.9 6.7L15.1 7.8L14 10.6L12.9 7.8L10.1 6.7L12.9 5.6L14 2.8Z"
            fill="currentColor"
            fillOpacity="0.85"
          />
          <circle
            cx="10.8"
            cy="17"
            r="6.2"
            stroke="currentColor"
            strokeWidth="1.6"
            fill="currentColor"
            fillOpacity="0.06"
          />
          <circle
            cx="17.2"
            cy="17"
            r="6.2"
            stroke="currentColor"
            strokeWidth="1.6"
            fill="currentColor"
            fillOpacity="0.06"
          />
        </svg>
      );
  }
};

const CatalogGoldEmvChip: React.FC<{ className?: string }> = ({
  className = 'w-9 h-7',
}) => (
  <svg
    viewBox="0 0 48 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect
      x="1"
      y="1"
      width="46"
      height="34"
      rx="6"
      fill="url(#catalogEmvGoldGrad)"
      stroke="#9A742B"
      strokeWidth="1.2"
    />
    <path
      d="M16 1V35M32 1V35M1 12H16M32 12H47M1 24H16M32 24H47"
      stroke="#8B6914"
      strokeWidth="1"
      strokeOpacity="0.65"
    />
    <rect
      x="16"
      y="8"
      width="16"
      height="20"
      rx="3"
      stroke="#8B6914"
      strokeWidth="1"
      strokeOpacity="0.7"
      fill="#F3D77D"
      fillOpacity="0.25"
    />
    <defs>
      <linearGradient
        id="catalogEmvGoldGrad"
        x1="0"
        y1="0"
        x2="48"
        y2="36"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#FAF0CA" />
        <stop offset="0.45" stopColor="#D4AF37" />
        <stop offset="0.8" stopColor="#C5A059" />
        <stop offset="1" stopColor="#9A742B" />
      </linearGradient>
    </defs>
  </svg>
);

interface SimulationHostItem {
  name: string;
  role: string;
  parents: string;
  photo: string;
}

interface SimulationScheduleSession {
  badge: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  dresscode: string;
  mapsUrl: string;
}

interface SimulationMilestoneItem {
  year: string;
  title: string;
  desc: string;
}

interface SimulationGalleryPhoto {
  url: string;
  caption: string;
}

interface SimulationGuestWish {
  id: string;
  senderName: string;
  senderTitle: string;
  attendanceBadge: string;
  message: string;
  timestamp: string;
  hostReply?: string;
}

interface SimulationEventPreset {
  eventType: EventCategoryType;
  tabLabelId: string;
  tabLabelEn: string;
  badgeId: string;
  badgeEn: string;
  monogram: string;
  titleShort: string;
  titleFull: string;
  sectionTitleId: string;
  sectionTitleEn: string;
  quote: string;
  heroImage: string;
  profileCount: 1 | 2;
  frameStyle: 'ARCH_DOME' | 'CIRCLE' | 'EDITORIAL_RECT';
  showFloral: boolean;
  host1: SimulationHostItem;
  host2?: SimulationHostItem;
  eventTitle: string;
  eventDate: string;
  eventVenue: string;
  musicTrackLabel: string;
  sessions: [SimulationScheduleSession, SimulationScheduleSession];
  milestones: [
    SimulationMilestoneItem,
    SimulationMilestoneItem,
    SimulationMilestoneItem,
  ];
  galleryPhotos: [
    SimulationGalleryPhoto,
    SimulationGalleryPhoto,
    SimulationGalleryPhoto,
  ];
  dummyWishes: SimulationGuestWish[];
}

const DUMMY_ENVELOPE_CHANNELS = [
  {
    id: 'bca',
    label: 'Bank BCA',
    provider: 'Bank Central Asia (BCA Prioritas)',
    accountNumber: '8820 4591 2026',
    badge: 'Transfer Bank Instan',
  },
  {
    id: 'qris',
    label: 'QRIS Nasional',
    provider: 'QRIS Merchant Resmi • NMID ID2026008820',
    accountNumber: 'NMID-ID2026-8820-MEP',
    badge: 'Bebas Biaya Admin',
  },
  {
    id: 'ewallet',
    label: 'Mayar Instan',
    provider: 'QRIS, Virtual Account & E-Wallet (GoPay, OVO, DANA)',
    accountNumber: 'Checkout Otomatis Terverifikasi',
    badge: 'Otomatis Aktif',
  },
  {
    id: 'paypal',
    label: 'PayPal Global',
    provider: 'PayPal International Express',
    accountNumber: 'paypal.me/meplanner-vip-2026',
    badge: 'USD / Multi-Currency',
  },
] as const;

const SIMULATION_EVENT_PRESETS: Record<
  EventCategoryType,
  SimulationEventPreset
> = {
  WEDDING: {
    eventType: 'WEDDING',
    tabLabelId: '💍 Pernikahan',
    tabLabelEn: '💍 Wedding',
    badgeId: 'Undangan Pernikahan',
    badgeEn: 'The Wedding Celebration',
    monogram: 'R & C',
    titleShort: 'Rayhan & Clarissa',
    titleFull:
      'AKP Rayhan Dirgantara, S.Tr.K., S.I.K. & dr. Clarissa Aurelia, Sp.DV',
    sectionTitleId: 'Mempelai yang Berbahagia',
    sectionTitleEn: 'The Bride & Groom',
    quote:
      '"Dan di atas semuanya itu: kenakanlah kasih, sebagai pengikat yang mempersatukan dan menyempurnakan." — Kolose 3 : 14',
    heroImage:
      '/media/showcase/art-wedding-champagne.jpg',
    profileCount: 2,
    frameStyle: 'ARCH_DOME',
    showFloral: true,
    host1: {
      name: 'AKP Rayhan Dirgantara, S.Tr.K., S.I.K.',
      role: 'Mempelai Pria',
      parents: 'Putra dari Bapak Ir. H. Baskoro & Ibu Hj. Ratna Sari',
      photo:
        '/media/showcase/art-portrait-male.jpg',
    },
    host2: {
      name: 'dr. Clarissa Aurelia, Sp.DV',
      role: 'Mempelai Wanita',
      parents: 'Putri dari Bapak Prof. Dr. Hendra Wijaya & Ibu Dra. Sylvia',
      photo:
        '/media/showcase/art-portrait-female.jpg',
    },
    eventTitle: 'Pemberkatan & Grand Resepsi',
    eventDate: 'Sabtu, 24 Oktober 2026 • 18.30 WIB',
    eventVenue: 'Grand Ballroom Hotel Mulia Senayan, Jakarta',
    musicTrackLabel: 'Romantic Strings Serenade (Royalty-Free Preview)',
    sessions: [
      {
        badge: 'SESI 1 • AKAD / PEMBERKATAN',
        title: 'Upacara Pemberkatan Nikah Kudus',
        date: 'Sabtu, 24 Oktober 2026',
        time: '09.00 – 11.00 WIB',
        venue: 'Sanctuary Chapel & Heritage Hall, Jakarta Pusat',
        dresscode: 'Formal Putih Gading & Champagne Gold',
        mapsUrl: 'https://maps.google.com/?q=Hotel+Mulia+Senayan+Jakarta',
      },
      {
        badge: 'SESI 2 • GRAND RESEPSI VIP',
        title: 'Pedang Pora & Grand Ballroom Reception',
        date: 'Sabtu, 24 Oktober 2026',
        time: '18.30 – 21.30 WIB',
        venue: 'Grand Ballroom Hotel Mulia Senayan, Jakarta',
        dresscode: 'PDU / Black Tie / Kebaya & Batik Tulis Eksklusif',
        mapsUrl: 'https://maps.google.com/?q=Hotel+Mulia+Senayan+Jakarta',
      },
    ],
    milestones: [
      {
        year: '2022',
        title: 'Pertemuan Pertama',
        desc: 'Berawal dari penugasan kolaborasi bakti kesehatan dan kemanusiaan di Jakarta.',
      },
      {
        year: '2025',
        title: 'Pertunangan & Lamaran Resmi',
        desc: 'Pengikatan janji suci di hadapan kedua keluarga besar dengan restu penuh.',
      },
      {
        year: '2026',
        title: 'Ikatan Suci Pernikahan',
        desc: 'Melangkah bersama memulai bahtera rumah tangga pada 24 Oktober 2026.',
      },
    ],
    galleryPhotos: [
      {
        url: '/media/showcase/art-wedding-champagne.jpg',
        caption: 'The Royal Ballroom Editorial Portrait — Rayhan & Clarissa',
      },
      {
        url: '/media/showcase/art-wedding-polaroid.jpg',
        caption: 'Golden Hour Vows & Sacred Rings Ceremony',
      },
      {
        url: '/media/showcase/art-wedding-botanical.jpg',
        caption: 'Classic Heritage Garden Prewedding Suite',
      },
    ],
    dummyWishes: [
      {
        id: 'w-wed-1',
        senderName: 'Komjen Pol (Purn.) Drs. H. Hendra Wijaya',
        senderTitle: 'Tamu Kehormatan VVIP',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat menempuh hidup baru untuk AKP Rayhan & dr. Clarissa. Semoga menjadi keluarga yang rukun, penuh berkat, dan selalu menjadi teladan.',
        timestamp: 'Baru saja',
        hostReply:
          'Terima kasih banyak Bapak Jenderal beserta Ibu atas doa restu dan kehadirannya.',
      },
      {
        id: 'w-wed-2',
        senderName: 'Prof. Dr. dr. Setyo Wibowo, Sp.PD-KGEH',
        senderTitle: 'Kolega RSUPN Dr. Cipto Mangunkusumo',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat berbahagia dr. Clarissa & AKP Rayhan! Semoga cinta kasih selalu menyertai perjalanan rumah tangga kalian.',
        timestamp: '14 menit lalu',
        hostReply:
          'Terima kasih banyak Prof. Setyo atas doa terbaiknya untuk kami berdua.',
      },
      {
        id: 'w-wed-3',
        senderName: 'Kombes Pol Aditya Pratama, S.I.K., M.Si.',
        senderTitle: 'Rekan Senior Batalyon Akpol',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Lancar jaya sampai hari H Komandan Rayhan & dr. Clarissa! Kami beserta keluarga siap hadir di Grand Ballroom Mulia.',
        timestamp: '38 menit lalu',
      },
    ],
  },
  BIRTHDAY: {
    eventType: 'BIRTHDAY',
    tabLabelId: '🎂 Ulang Tahun',
    tabLabelEn: '🎂 Birthday',
    badgeId: 'Sweet 17th Birthday Soirée',
    badgeEn: 'Sweet 17th Birthday Soirée',
    monogram: 'A • 17',
    titleShort: 'Aurelia Putri',
    titleFull: 'Aurelia Maharani Putri — 17th Milestone Celebration',
    sectionTitleId: 'Profil Yang Berulang Tahun',
    sectionTitleEn: 'The Celebrant Spotlight',
    quote:
      '"Mensyukuri setiap langkah perjalanan usia baru bersama keluarga dan sahabat tercinta."',
    heroImage:
      '/media/showcase/art-bday-sweet17.jpg',
    profileCount: 1,
    frameStyle: 'CIRCLE',
    showFloral: true,
    host1: {
      name: 'Aurelia Maharani Putri',
      role: 'The Celebrant • Sweet 17th',
      parents: 'Putri Tercinta dari Bapak Pratama & Ibu Indah',
      photo:
        '/media/showcase/art-portrait-female.jpg',
    },
    eventTitle: 'Birthday Dinner & Candle Ceremony',
    eventDate: 'Minggu, 15 November 2026 • 19.00 WIB',
    eventVenue: 'The Glasshouse Rooftop Lounge, Surabaya',
    musicTrackLabel: 'Champagne Waltz & Acoustic Piano',
    sessions: [
      {
        badge: 'SESI 1 • WELCOME MOCKTAIL & PHOTO',
        title: 'Red Carpet Arrival & Sunset Rooftop Session',
        date: 'Minggu, 15 November 2026',
        time: '17.30 – 18.45 WIB',
        venue: 'Sky Foyer The Glasshouse, Surabaya',
        dresscode: 'Champagne Gold & Pastel Glam Attire',
        mapsUrl: 'https://maps.google.com/?q=Surabaya+Rooftop+Lounge',
      },
      {
        badge: 'SESI 2 • 17 CANDLES & GALA DINNER',
        title: 'Sweet 17th Candle Ceremony & Fine Dining',
        date: 'Minggu, 15 November 2026',
        time: '19.00 – 22.00 WIB',
        venue: 'The Glasshouse Rooftop Lounge, Surabaya',
        dresscode: 'Evening Gown & Smart Tailored Suit',
        mapsUrl: 'https://maps.google.com/?q=Surabaya+Rooftop+Lounge',
      },
    ],
    milestones: [
      {
        year: '2009',
        title: 'Kelahiran Penuh Sukacita',
        desc: 'Kelahiran Aurelia yang membawa kebahagiaan di tengah keluarga besar.',
      },
      {
        year: '2023',
        title: 'Penghargaan Musik & Akademik',
        desc: 'Meraih juara pertama resital piano klasik dan delegasi olimpiade sains.',
      },
      {
        year: '2026',
        title: 'Sweet Seventeen Soirée',
        desc: 'Merayakan usia ke-17 dengan penuh syukur bersama keluarga dan sahabat.',
      },
    ],
    galleryPhotos: [
      {
        url: '/media/showcase/art-bday-sweet17.jpg',
        caption: 'Sweet 17th Editorial Spotlight — Aurelia Putri',
      },
      {
        url: '/media/showcase/art-bday-garden.jpg',
        caption: 'Golden Confetti & 17 Candles Wish Ceremony',
      },
      {
        url: '/media/showcase/art-bday-golden50.jpg',
        caption: 'The Glasshouse Rooftop Soirée Ambience',
      },
    ],
    dummyWishes: [
      {
        id: 'w-bday-1',
        senderName: 'Keluarga Besar Ir. H. Darmawan',
        senderTitle: 'Keluarga Inti VIP',
        attendanceBadge: 'Hadir • 4 Pax',
        message:
          'Happy Sweet 17th Aurelia sayang! Semoga semakin sukses, sehat, dan selalu membanggakan Papa & Mama.',
        timestamp: '5 menit lalu',
        hostReply:
          'Terima kasih banyak Om & Tante atas doa dan kehadirannya!',
      },
      {
        id: 'w-bday-2',
        senderName: 'Michelle & Sahabat St. Louis',
        senderTitle: 'Best Friends Table',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Happy 17th Birthday Aurel!! Can’t wait to celebrate tonight at The Glasshouse!',
        timestamp: '19 menit lalu',
        hostReply: 'Thank you bestie! See you at the rooftop lounge!',
      },
      {
        id: 'w-bday-3',
        senderName: 'drg. Karina Putri & Partner',
        senderTitle: 'Tamu VIP',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat ulang tahun ke-17 Aurelia. Semoga segala cita-cita muliamu tercapai.',
        timestamp: '42 menit lalu',
      },
    ],
  },
  GRADUATION: {
    eventType: 'GRADUATION',
    tabLabelId: '🎓 Wisuda',
    tabLabelEn: '🎓 Graduation',
    badgeId: 'Syukuran Wisuda & Sumpah Dokter',
    badgeEn: 'Graduation & Medical Oath Celebration',
    monogram: 'K • P',
    titleShort: 'dr. Kevin Pratama',
    titleFull: 'dr. Kevin Pratama, S.Ked. — Fakultas Kedokteran',
    sectionTitleId: 'Profil Wisudawan',
    sectionTitleEn: 'The Graduate Profile',
    quote:
      '"Sebuah awal pengabdian baru dari perjalanan panjang menuntut ilmu."',
    heroImage:
      '/media/showcase/art-grad-cumlaude.jpg',
    profileCount: 1,
    frameStyle: 'ARCH_DOME',
    showFloral: false,
    host1: {
      name: 'dr. Kevin Pratama, S.Ked.',
      role: 'Wisudawan • Cum Laude',
      parents: 'Putra dari Bapak Drs. Santoso & Ibu Dewi',
      photo:
        '/media/showcase/art-portrait-male.jpg',
    },
    eventTitle: 'Tasyakuran Kelulusan & Ramah Tamah',
    eventDate: 'Sabtu, 28 November 2026 • 12.00 WIB',
    eventVenue: 'Padma Hotel Grand Ballroom, Semarang',
    musicTrackLabel: 'Grand Academic Orchestra Suite',
    sessions: [
      {
        badge: 'SESI 1 • PROSESI SUMPAH DOKTER',
        title: 'Sidang Terbuka Senat & Pelantikan Dokter',
        date: 'Sabtu, 28 November 2026',
        time: '08.00 – 11.00 WIB',
        venue: 'Auditorium Utama Fakultas Kedokteran, Semarang',
        dresscode: 'Toga Akademik / Pakaian Sipil Lengkap (PSL)',
        mapsUrl: 'https://maps.google.com/?q=Padma+Hotel+Semarang',
      },
      {
        badge: 'SESI 2 • TASYAKURAN & JAMUAN VIP',
        title: 'Syukuran Kelulusan & Ramah Tamah Keluarga',
        date: 'Sabtu, 28 November 2026',
        time: '12.00 – 15.00 WIB',
        venue: 'Padma Hotel Grand Ballroom, Semarang',
        dresscode: 'Batik Tulis Lengan Panjang / Smart Formal',
        mapsUrl: 'https://maps.google.com/?q=Padma+Hotel+Semarang',
      },
    ],
    milestones: [
      {
        year: '2020',
        title: 'Awal Studi Kedokteran',
        desc: 'Memulai pendidikan sarjana kedokteran dengan komitmen akademik penuh.',
      },
      {
        year: '2024',
        title: 'Kepaniteraan Klinik (Koas)',
        desc: 'Menyelesaikan rotasi klinik di rumah sakit pendidikan utama.',
      },
      {
        year: '2026',
        title: 'Sumpah Dokter • Cum Laude',
        desc: 'Resmi dilantik sebagai dokter dengan predikat kehormatan Cum Laude.',
      },
    ],
    galleryPhotos: [
      {
        url: '/media/showcase/art-grad-medical.jpg',
        caption: 'Grand Convocation & Medical Oath Ceremony',
      },
      {
        url: '/media/showcase/art-grad-cumlaude.jpg',
        caption: 'Cum Laude Academic Portrait — dr. Kevin Pratama',
      },
      {
        url: '/media/showcase/art-bday-golden50.jpg',
        caption: 'Family Tribute & Colleagues Celebration',
      },
    ],
    dummyWishes: [
      {
        id: 'w-grad-1',
        senderName: 'Prof. Dr. dr. Bambang Wibisono, Sp.B',
        senderTitle: 'Dekan & Guru Besar',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat atas pelantikan dr. Kevin Pratama dengan predikat Cum Laude. Selamat mengabdi bagi masyarakat dan kemanusiaan.',
        timestamp: '8 menit lalu',
        hostReply:
          'Terima kasih sebesar-besarnya Prof. Bambang atas bimbingan selama masa studi.',
      },
      {
        id: 'w-grad-2',
        senderName: 'dr. Raka Aditama & Rekan Sejawat',
        senderTitle: 'Sejawat Dokter Muda',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat Bro dr. Kevin! Perjuangan koas terbayar lunas hari ini. Sampai jumpa di Padma Ballroom!',
        timestamp: '22 menit lalu',
        hostReply: 'Siap dr. Raka! Terima kasih perjuangan barengnya!',
      },
      {
        id: 'w-grad-3',
        senderName: 'Keluarga Besar Bapak H. Nugroho',
        senderTitle: 'Keluarga Kehormatan',
        attendanceBadge: 'Hadir • 3 Pax',
        message:
          'Turut bersyukur dan bangga atas kelulusan dr. Kevin. Semoga ilmunya selalu membawa keberkahan.',
        timestamp: '45 menit lalu',
      },
    ],
  },
  MEETING: {
    eventType: 'MEETING',
    tabLabelId: '🏛️ Rapat Resmi',
    tabLabelEn: '🏛️ Corporate',
    badgeId: 'Undangan Rapat & Agenda Eksekutif',
    badgeEn: 'Official Corporate & Executive Agenda',
    monogram: 'R • D',
    titleShort: 'Rakornas Digital 2026',
    titleFull: 'Rapat Koordinasi Nasional & Forum Eksekutif 2026',
    sectionTitleId: 'Penyelenggara & Keynote Utama',
    sectionTitleEn: 'Executive Host & Keynote',
    quote:
      '"Sinergi kepemimpinan dan akselerasi transformasi menuju tata kelola berstandar global."',
    heroImage:
      '/media/showcase/art-corp-summit.jpg',
    profileCount: 1,
    frameStyle: 'EDITORIAL_RECT',
    showFloral: false,
    host1: {
      name: 'Komite Eksekutif & Keynote Speaker',
      role: 'Penyelenggara Utama',
      parents: 'Dewan Transformasi Digital & Mitra Strategis Nasional',
      photo:
        '/media/showcase/art-portrait-male.jpg',
    },
    eventTitle: 'Plenary Session & Executive Forum',
    eventDate: 'Kamis, 10 Desember 2026 • 08.30 WIB',
    eventVenue: 'Jakarta International Convention Center (JICC)',
    musicTrackLabel: 'Ambient Executive Lounge Instrumental',
    sessions: [
      {
        badge: 'SESI 1 • REGISTRASI VVIP & PLENARY',
        title: 'Registrasi Delegasi & Keynote Opening Ceremony',
        date: 'Kamis, 10 Desember 2026',
        time: '08.30 – 12.00 WIB',
        venue: 'Assembly Hall JICC Senayan, Jakarta',
        dresscode: 'Pakaian Sipil Lengkap (PSL) / Jas Formal Gelap',
        mapsUrl: 'https://maps.google.com/?q=JICC+Senayan+Jakarta',
      },
      {
        badge: 'SESI 2 • SIDANG KOMISI & MOU SIGNING',
        title: 'Executive Forum & Penandatanganan Pakta Integritas',
        date: 'Kamis, 10 Desember 2026',
        time: '13.30 – 17.00 WIB',
        venue: 'Summit Room JICC Senayan, Jakarta',
        dresscode: 'Executive Business Attire / Batik Resmi Lengan Panjang',
        mapsUrl: 'https://maps.google.com/?q=JICC+Senayan+Jakarta',
      },
    ],
    milestones: [
      {
        year: 'Q1 2026',
        title: 'Perumusan Cetak Biru Nasional',
        desc: 'Penyusunan arsitektur tata kelola digital terpadu lintas instansi.',
      },
      {
        year: 'Q3 2026',
        title: 'Integrasi & Audit Keamanan Cloud',
        desc: 'Standardisasi enkripsi data dan kesiapan infrastruktur di 38 provinsi.',
      },
      {
        year: 'Q4 2026',
        title: 'Rakornas & Peluncuran Ekosistem',
        desc: 'Konsolidasi pimpinan nasional pada 10 Desember 2026 di JICC Senayan.',
      },
    ],
    galleryPhotos: [
      {
        url: '/media/showcase/art-corp-summit.jpg',
        caption: 'Main Plenary Hall & Keynote Stage — JICC Senayan',
      },
      {
        url: '/media/showcase/art-corp-state.jpg',
        caption: 'Executive Delegation & Strategic Panel Session',
      },
      {
        url: '/media/showcase/art-gala-sapphire.jpg',
        caption: 'National Digital Transformation MoU Signing',
      },
    ],
    dummyWishes: [
      {
        id: 'w-meet-1',
        senderName: 'Dr. Ir. H. Prasetyo Hadi, M.Eng.',
        senderTitle: 'Staf Ahli Utama Kementerian',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Konfirmasi hadir pada sesi Plenary & Penandatanganan MoU. Apresiasi tinggi atas sistem registrasi digital yang sangat rapi.',
        timestamp: '10 menit lalu',
        hostReply:
          'Terima kasih Bapak Dr. Prasetyo. Kursi VVIP Baris A-01 telah disiapkan oleh tim protokol.',
      },
      {
        id: 'w-meet-2',
        senderName: 'Direksi PT Nusantara Cloud Mandiri',
        senderTitle: 'Mitra Strategis Utama',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Kami siap hadir mendukung penuh kesuksesan Rakornas Transformasi Digital 2026.',
        timestamp: '28 menit lalu',
        hostReply: 'Terima kasih kepada jajaran Direksi atas dukungannya.',
      },
      {
        id: 'w-meet-3',
        senderName: 'Sekretariat Daerah Provinsi Jawa Timur',
        senderTitle: 'Delegasi Provinsi',
        attendanceBadge: 'Hadir • 3 Pax',
        message:
          'Delegasi Pemprov Jatim telah tiba di Jakarta dan siap menghadiri seluruh rangkaian sidang komisi.',
        timestamp: '1 jam lalu',
      },
    ],
  },
  GALA_DINNER: {
    eventType: 'GALA_DINNER',
    tabLabelId: '🥂 Gala Dinner',
    tabLabelEn: '🥂 Gala Dinner',
    badgeId: 'Exclusive VIP Gala Dinner & Award Night',
    badgeEn: 'Exclusive VIP Gala Dinner & Award Night',
    monogram: 'R • S',
    titleShort: 'Royal Sapphire Gala',
    titleFull: 'Royal Sapphire Annual Appreciation Gala 2026',
    sectionTitleId: 'Tuan Rumah Kehormatan',
    sectionTitleEn: 'VIP Hosts & Board of Directors',
    quote:
      '"Malam apresiasi tertinggi bagi para mitra strategis dan tamu kehormatan."',
    heroImage:
      '/media/showcase/art-gala-sapphire.jpg',
    profileCount: 1,
    frameStyle: 'EDITORIAL_RECT',
    showFloral: false,
    host1: {
      name: 'Board of Directors & VIP Hosts',
      role: 'Tuan Rumah Kehormatan',
      parents: 'Royal Sapphire Enterprise & Executive Philanthropy Council',
      photo:
        '/media/showcase/art-portrait-male.jpg',
    },
    eventTitle: 'Red Carpet, Fine Dining & Awarding Night',
    eventDate: 'Jumat, 18 Desember 2026 • 19.00 WIB',
    eventVenue: 'The Ritz-Carlton Pacific Place Ballroom, Jakarta',
    musicTrackLabel: 'Luxury Jazz & Velvet Evening Quartet',
    sessions: [
      {
        badge: 'SESI 1 • RED CARPET & CHAMPAGNE LOUNGE',
        title: 'VVIP Arrival, Red Carpet & Symphony Aperitif',
        date: 'Jumat, 18 Desember 2026',
        time: '18.00 – 19.00 WIB',
        venue: 'Grand Foyer The Ritz-Carlton Pacific Place, Jakarta',
        dresscode: 'Black Tie / Luxury Evening Gown',
        mapsUrl: 'https://maps.google.com/?q=Ritz+Carlton+Pacific+Place+Jakarta',
      },
      {
        badge: 'SESI 2 • 5-COURSE ROYAL GALA & AWARDING',
        title: 'Fine Dining, Charity Auction & Appreciation Night',
        date: 'Jumat, 18 Desember 2026',
        time: '19.00 – 22.30 WIB',
        venue: 'The Ritz-Carlton Grand Ballroom, Jakarta',
        dresscode: 'Black Tie & Royal Sapphire Accent',
        mapsUrl: 'https://maps.google.com/?q=Ritz+Carlton+Pacific+Place+Jakarta',
      },
    ],
    milestones: [
      {
        year: '2016',
        title: 'Inisiasi Royal Sapphire Council',
        desc: 'Berdirinya forum kemitraan strategis dan filantropi korporasi.',
      },
      {
        year: '2021',
        title: 'Satu Dekade Kolaborasi Regional',
        desc: 'Memperluas jejaring investasi berkelanjutan di Asia Tenggara.',
      },
      {
        year: '2026',
        title: 'Annual Appreciation Gala 2026',
        desc: 'Malam penganugerahan tertinggi bagi 180 pemimpin & mitra kehormatan.',
      },
    ],
    galleryPhotos: [
      {
        url: '/media/showcase/art-gala-sapphire.jpg',
        caption: 'The Ritz-Carlton Candlelight Grand Ballroom',
      },
      {
        url: '/media/showcase/art-gala-velvet.jpg',
        caption: 'Symphony Orchestra & Royal Sapphire Awarding Stage',
      },
      {
        url: '/media/showcase/art-bday-golden50.jpg',
        caption: '5-Course Executive Michelin Curated Dining',
      },
    ],
    dummyWishes: [
      {
        id: 'w-gala-1',
        senderName: 'Dato’ Sri Alexander Tan & Madam Evelyn',
        senderTitle: 'VVIP Royal Table 01',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'An honor to attend the Royal Sapphire Annual Gala 2026. Looking forward to a magnificent evening of fellowship.',
        timestamp: '6 menit lalu',
        hostReply:
          'We are deeply honored by your presence, Dato’ Sri & Madam Evelyn.',
      },
      {
        id: 'w-gala-2',
        senderName: 'Komisaris Utama PT Mahakarya Investama',
        senderTitle: 'Platinum Patron',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Selamat atas penyelenggaraan Royal Sapphire Gala 2026. Konfirmasi hadir di Meja VVIP 02.',
        timestamp: '19 menit lalu',
        hostReply:
          'Terima kasih Bapak Komisaris Utama. Tim concierge kami siap menyambut.',
      },
      {
        id: 'w-gala-3',
        senderName: 'dr. Clarissa Aurelia & Partner',
        senderTitle: 'Philanthropy Ambassador',
        attendanceBadge: 'Hadir • 2 Pax',
        message:
          'Sukses untuk malam apresiasi dan lelang amal Royal Sapphire 2026!',
        timestamp: '42 menit lalu',
      },
    ],
  },
};

const SIMULATION_EVENT_KEYS: EventCategoryType[] = [
  'WEDDING',
  'BIRTHDAY',
  'GRADUATION',
  'MEETING',
  'GALA_DINNER',
];

const DUMMY_DASHBOARD_TASKS = [
  {
    id: 'tsk-1',
    phase: 'H-6 Bulan',
    titleId: 'Penetapan Tanggal Utama & Kontrak Grand Ballroom Venue',
    titleEn: 'Lock Primary Event Date & Grand Ballroom Venue Contract',
    category: 'Venue & Catering',
    pic: 'Host Utama',
    priority: 'Utama',
    defaultDone: true,
  },
  {
    id: 'tsk-2',
    phase: 'H-3 Bulan',
    titleId: 'Finalisasi Berkas Administrasi, Perizinan & Katering VIP 400 Pax',
    titleEn: 'Finalize Permits, Administration & 400 Pax VIP Catering',
    category: 'Administrasi & VIP',
    pic: 'EO / Panitia',
    priority: 'Prioritas Tinggi',
    defaultDone: true,
  },
  {
    id: 'tsk-3',
    phase: 'H-3 Bulan',
    titleId: 'Kurasi Tema Dekorasi Floral, Lighting & Sesi Foto/Video HD',
    titleEn: 'Curate Floral Decor, Architectural Lighting & HD Photo/Video',
    category: 'Dekorasi & Dokumentasi',
    pic: 'EO / Panitia',
    priority: 'Prioritas Tinggi',
    defaultDone: true,
  },
  {
    id: 'tsk-4',
    phase: 'H-1 Bulan',
    titleId: 'Validasi Kuota 180 Undangan VIP (410 Pax) & Distribusi Blast WA',
    titleEn: 'Validate 180 VIP Invitations (410 Pax) & 1-Click WA Blast',
    category: 'CRM Tamu & WA',
    pic: 'Keluarga',
    priority: 'Utama',
    defaultDone: true,
  },
  {
    id: 'tsk-5',
    phase: 'H-1 Bulan',
    titleId: 'Gladi Kotor, Pelunasan Vendor Dekorasi & Konfirmasi Kursi VVIP',
    titleEn: 'Technical Rehearsal, Decor Balance Settlement & VVIP Seating',
    category: 'Operasional',
    pic: 'EO / Panitia',
    priority: 'Prioritas Tinggi',
    defaultDone: false,
  },
  {
    id: 'tsk-6',
    phase: 'Hari-H',
    titleId: 'Briefing Protokol Sambutan VVIP, QR Gate Check-In & Dokumentasi Live',
    titleEn: 'VVIP Protocol Briefing, QR Gate Check-In & Live Documentation',
    category: 'Eksekusi Hari-H',
    pic: 'EO / Panitia',
    priority: 'Utama',
    defaultDone: false,
  },
] as const;

const DUMMY_DASHBOARD_VENDORS = [
  {
    id: 'vnd-1',
    name: 'Grand Ballroom & Executive Venue',
    category: 'Venue Utama',
    pagu: 'Rp 65.000.000',
    realisasi: 'Rp 60.000.000',
    terbayar: 'Rp 60.000.000',
    sisa: 'Rp 0',
    status: 'LUNAS' as const,
  },
  {
    id: 'vnd-2',
    name: 'Katering Eksklusif 400 Pax & VIP Stall',
    category: 'F&B Banquet',
    pagu: 'Rp 45.000.000',
    realisasi: 'Rp 42.500.000',
    terbayar: 'Rp 30.000.000',
    sisa: 'Rp 12.500.000',
    status: 'DP TERBAYAR' as const,
  },
  {
    id: 'vnd-3',
    name: 'Dekorasi Floral & Architectural Lighting',
    category: 'Dekorasi & Stage',
    pagu: 'Rp 25.000.000',
    realisasi: 'Rp 22.000.000',
    terbayar: 'Rp 12.000.000',
    sisa: 'Rp 10.000.000',
    status: 'DP TERBAYAR' as const,
  },
  {
    id: 'vnd-4',
    name: 'Dokumentasi Cinema 4K & Editorial Photo',
    category: 'Foto & Video',
    pagu: 'Rp 15.000.000',
    realisasi: 'Rp 14.500.000',
    terbayar: 'Rp 14.500.000',
    sisa: 'Rp 0',
    status: 'LUNAS' as const,
  },
  {
    id: 'vnd-5',
    name: 'Orchestra Entertainment & Sound System',
    category: 'Musik & Audio',
    pagu: 'Rp 10.000.000',
    realisasi: 'Rp 9.500.000',
    terbayar: 'Rp 2.000.000',
    sisa: 'Rp 7.500.000',
    status: 'DP TERBAYAR' as const,
  },
] as const;

const DUMMY_DASHBOARD_GUESTS = [
  {
    code: 'JHi4b3XgT2RQIDhZ9coLw',
    name: 'Komjen Pol (Purn.) Drs. H. Hendra Wijaya beserta Keluarga',
    institution: 'Tamu Kehormatan VVIP',
    priority: 'P1 - VIP',
    format: 'Cetak + Online',
    pax: 4,
    rsvp: 'Hadir (4 Pax)',
    phone: '0811-8800-001',
  },
  {
    code: 'K9m2pL7vR4xQ8nW3yB6cH',
    name: 'Prof. Dr. dr. Clarissa Wijaya, Sp.GK. & Partner',
    institution: 'Dewan Guru Besar Kedokteran',
    priority: 'P1 - VIP',
    format: 'Online Link',
    pax: 2,
    rsvp: 'Hadir (2 Pax)',
    phone: '0812-9900-002',
  },
  {
    code: 'M4n8rT1kZ5vB9qP2wX7jD',
    name: 'Kombes Pol Aditya Pratama, S.I.K., M.Si.',
    institution: 'Rekan Kehormatan & Keluarga',
    priority: 'P1 - VIP',
    format: 'Online Link',
    pax: 2,
    rsvp: 'Hadir (2 Pax)',
    phone: '0813-7700-003',
  },
  {
    code: 'P7q3wY6mN9cX2bV5kL8rF',
    name: 'Jajaran Direksi PT Mahakarya Nusantara Mandiri',
    institution: 'Mitra Strategis Eksekutif',
    priority: 'P1 - VIP',
    format: 'Cetak Tebal',
    pax: 4,
    rsvp: 'Menunggu Konfirmasi',
    phone: '0815-6600-004',
  },
  {
    code: 'R2t6yU9pL3kM7nB4vC8xZ',
    name: 'dr. Raka Aditama, Sp.JP (K) beserta Keluarga',
    institution: 'Kolega Rumah Sakit Pusat',
    priority: 'P2 - Kolega',
    format: 'Online Link',
    pax: 3,
    rsvp: 'Hadir (3 Pax)',
    phone: '0816-5500-005',
  },
] as const;

const OFFICIAL_PRODUCT_SCREENSHOTS = [
  {
    id: 'tracker',
    tabId: '1. Tracker',
    tabEn: '1. Tracker',
    badge: 'MODUL 1 • EXECUTIVE TRACKER',
    titleId: 'Executive Readiness Tracker & Countdown Multi-Acara',
    titleEn: 'Executive Readiness Tracker & Multi-Event Countdown',
    descId:
      'Pantau hitung mundur hari/jam/menit/detik tiap sesi acara, persentase kesiapan 92%, ringkasan moneter, dan statistik kehadiran tamu secara real-time.',
    descEn:
      'Monitor live countdowns across event sessions, 92% readiness score, budget overview, and guest attendance in real time.',
    kpiSummary: '92% Siap • 23/25 Tugas • 410 Pax',
    imageUrl: '/showcase/showcase-1-tracker.png',
  },
  {
    id: 'checklist',
    tabId: '2. Checklist',
    tabEn: '2. Checklist',
    badge: 'MODUL 2 • TIMELINE & PIC',
    titleId: 'Checklist Persiapan Bertahap (H-6 Bulan s/d Hari-H)',
    titleEn: 'Phased Preparation Checklist (6 Months Prior to Event Day)',
    descId:
      'Kelola daftar tugas dan dokumen penting berdasarkan fase waktu (H-6 Bulan s/d Hari-H), status interaktif, serta pembagian PIC tim/keluarga.',
    descEn:
      'Organize critical tasks and documents by timeline phase, interactive status checkboxes, and PIC assignment.',
    kpiSummary: '4 Fase • Filter PIC • Toggle Status Live',
    imageUrl: '/showcase/showcase-2-checklist.png',
  },
  {
    id: 'moneter',
    tabId: '3. Moneter',
    tabEn: '3. Budget',
    badge: 'MODUL 3 • ANGGARAN & VENDOR',
    titleId: 'Kalkulator Pagu Moneter, Realisasi & Pelunasan Vendor',
    titleEn: 'Budget Cap Calculator, Vendor Contracts & Payment Tracking',
    descId:
      'Kontrol target pagu Rp 160 Jt, realisasi kontrak Rp 148,5 Jt, DP terbayar Rp 118,5 Jt, hingga sisa pelunasan Rp 30 Jt secara transparan.',
    descEn:
      'Control target budget caps, actual vendor contracts, paid deposits, and remaining balances transparently.',
    kpiSummary: 'Pagu Rp 160 Jt • Hemat Rp 11,5 Jt • 5 Vendor',
    imageUrl: '/showcase/showcase-3-moneter.png',
  },
  {
    id: 'tamu',
    tabId: '4. Tamu & WA',
    tabEn: '4. Guests & WA',
    badge: 'MODUL 4 • CRM TAMU & BLAST WA',
    titleId: 'CRM Tamu VIP, Kuota Pax & Blast WhatsApp 1-Klik',
    titleEn: 'VIP Guest CRM, Pax Quota & 1-Click WhatsApp Blast',
    descId:
      'Kelola daftar tamu VIP (Cetak & Online), tautan personal tiap tamu, kuota 410 Pax, status RSVP, serta pratinjau pesan WhatsApp personal 1-klik.',
    descEn:
      'Manage VIP guests, personal direct invitation links, 410 Pax quota, RSVP statuses, and 1-click personalized WhatsApp messages.',
    kpiSummary: '180 Undangan • 48 VVIP • Auto-WA Link',
    imageUrl: '/showcase/showcase-4-tamu.png',
  },
  {
    id: 'pengaturan',
    tabId: '5. Studio Undangan',
    tabEn: '5. Invitation Studio',
    badge: 'MODUL 5 • STUDIO UNDANGAN & VIDEO',
    titleId: 'Studio Kustomisasi Konten, 3 Bagian Media & Transisi Slideshow',
    titleEn: 'Custom Invitation Studio, 3 Media Slots & Slideshow Transitions',
    descId:
      'Atur 3 slot media terpisah (Sampul, Hero, Wallpaper Video MP4), toggle ornamen floral/partikel, dan efek transisi slideshow secara instan.',
    descEn:
      'Configure 3 separate media slots (Cover, Hero, MP4 Video Wallpaper), ornament toggles, and slideshow transitions.',
    kpiSummary: '3 Slot Media • Ornamen ON • Slideshow HD',
    imageUrl: '/showcase/showcase-5-pengaturan.png',
  },
] as const;

type WevPackageId =
  | 'GRATIS'
  | 'PREMIUM'
  | 'BUSINESS'
  | 'ENTERPRISE'
  | 'MITRA_SILVER'
  | 'MITRA_GOLD';

type CatalogThemeStyle = string;

type ThemeLayoutArchetype =
  | 'EDITORIAL_CLASSIC'
  | 'POLAROID_MAGAZINE'
  | 'BOTANICAL_AIRY'
  | 'NUSANTARA_HERITAGE'
  | 'MODERN_BENTO'
  | 'CINEMA_3D';

interface CatalogThemeItem {
  id: string;
  name: string;
  eventType: EventCategoryType;
  dummyClientId: string;
  styleCategory: CatalogThemeStyle;
  layoutArchetype: ThemeLayoutArchetype;
  cinema3dWorld?: 'PENDOPO_NUSANTARA' | 'GLASS_ATRIUM' | 'STARLIGHT_PAVILION';
  themePreset: InvitationThemePresetId;
  profileFrameStyle: 'ARCH_DOME' | 'CIRCLE' | 'EDITORIAL_RECT';
  showFloralOrnaments: boolean;
  paletteColors: [string, string, string];
  thumbnailUrl: string;
  heroPrewedUrl: string;
  coverBgUrl: string;
  taglineId: string;
  taglineEn: string;
  tierBadge: string;
}

const MULTI_EVENT_THEME_CATALOG: CatalogThemeItem[] =
  MEPLANNER_THEME_PRESETS.map((item) => ({
    id: item.id,
    name: item.name,
    eventType: item.eventType,
    dummyClientId: item.dummyClientId,
    styleCategory: item.styleBadge,
    layoutArchetype: item.layoutArchetype,
    cinema3dWorld: item.cinema3dWorld,
    themePreset: item.themePreset,
    profileFrameStyle: item.frameStyle,
    showFloralOrnaments:
      item.showFloralCorners !== undefined
        ? item.showFloralCorners
        : item.layoutArchetype === 'BOTANICAL_AIRY',
    paletteColors: item.swatches,
    thumbnailUrl: item.coverImageUrl,
    heroPrewedUrl: item.heroImageUrl,
    coverBgUrl: item.coverImageUrl,
    taglineId: item.description,
    taglineEn: item.description,
    tierBadge: item.layoutArchetype === 'CINEMA_3D' ? '3D Cinema' : 'Premium',
  }));

interface BlogArticleItem {
  id: string;
  category: string;
  readTime: string;
  titleId: string;
  titleEn: string;
  excerptId: string;
  excerptEn: string;
  imageUrl: string;
  highlightsId: string[];
  highlightsEn: string[];
  conclusionId: string;
  conclusionEn: string;
}

const BLOG_ARTICLES: BlogArticleItem[] = [
  {
    id: 'blog-multi-session-streaming',
    category: 'Fitur & Panduan Acara',
    readTime: '4 Menit Baca',
    titleId:
      'Panduan Mengatur Rangkaian Acara Multi-Sesi, Live Streaming & Story Instagram di MEPlanner',
    titleEn:
      'How to Set Up Multi-Session Schedules, Live Streaming & Instagram Story Cards in MEPlanner',
    excerptId:
      'Pelajari cara mengatur jadwal bertingkat (Akad/Pemberkatan, Resepsi & Ngunduh Mantu), menautkan siaran langsung YouTube/Zoom, serta mengunduh kartu Story Instagram 9:16 siap unggah.',
    excerptEn:
      'Learn how to configure multi-session schedules (Matrimony & Reception), embed YouTube/Zoom Live Streaming, and download ready-to-share 9:16 Instagram Story cards.',
    imageUrl:
      '/media/showcase/art-wedding-champagne.jpg',
    highlightsId: [
      'Jadwal Rangkaian Multi-Sesi Fleksibel: Atur jam, lokasi gedung, titik koordinat Google Maps, dan dresscode terpisah untuk sesi Akad/Pemberkatan maupun Resepsi Malam.',
      'Embed Siaran Langsung (YouTube & Zoom Live): Tamu yang berhalangan hadir fisik dapat menonton siaran langsung acara Anda langsung dari dalam halaman undangan digital.',
      'Generator Story Instagram 9:16 (PNG 1080×1920): Unduh kartu e-invitation vertikal beresolusi tinggi lengkap dengan nama tamu dan QR Code Check-In hanya dalam 1 klik.',
      'Moderasi Buku Tamu & Layar Penerima Tamu: Kelola ucapan doa secara real-time dan tampilkan daftar kehadiran tamu VIP di layar resepsi saat Hari-H.',
    ],
    highlightsEn: [
      'Flexible Multi-Session Schedules: Configure separate times, venues, Google Maps pins, and dresscodes for Holy Matrimony, Reception, or Gala sessions.',
      'Embedded Live Streaming (YouTube & Zoom): Remote family and friends can watch your live broadcast directly inside the digital invitation page.',
      '9:16 Instagram Story Card Generator (1080×1920 PNG): Download a high-resolution vertical e-invitation card with personalized guest name and Check-In QR in 1 click.',
      'Real-Time Guestbook Moderation & Reception Screen: Manage guest wishes in real time and sync VIP check-ins at the venue reception desk.',
    ],
    conclusionId:
      'Seluruh fitur Jadwal Multi-Sesi, Link Live Streaming, dan Template Story Instagram tersedia langsung di ekosistem MEPlanner untuk menyempurnakan momen bahagia Anda.',
    conclusionEn:
      'Multi-Session Schedules, Live Streaming embeds, and 9:16 Instagram Story templates are built right into MEPlanner to elevate your celebration.',
  },
  {
    id: 'blog-85-questions',
    category: 'Persiapan Pernikahan',
    readTime: '6 Menit Baca',
    titleId:
      '85 Pertanyaan Penting Sebelum Menikah untuk Menyatukan Visi Finansial & Keluarga',
    titleEn:
      '85 Essential Questions Before Marriage to Align Financial & Family Visions',
    excerptId:
      'Persiapan pernikahan bukan hanya soal gedung dan katering, tetapi juga menyelaraskan nilai hidup, pengelolaan anggaran rumah tangga, hingga batas peran keluarga besar.',
    excerptEn:
      'Wedding preparation goes beyond venues and catering—it is about aligning life values, household budgets, and extended family boundaries.',
    imageUrl:
      '/media/showcase/art-wedding-polaroid.jpg',
    highlightsId: [
      'Visi Finansial & Transparansi: Bagaimana pembagian rekening tabungan, dana darurat, dan batas pagu biaya resepsi agar bebas utang?',
      'Komunikasi & Resolusi Konflik: Bagaimana cara menyepakati keputusan besar saat ada perbedaan pendapat antara pasangan atau orang tua?',
      'Karier, Domisili & Rencana Masa Depan: Kesepakatan mengenai mobilitas dinas/pekerjaan, tempat tinggal pasca-nikah, dan perencanaan anak.',
      'Pembagian Peran Persiapan Acara: Gunakan Modul Checklist H-6 Bulan di MEPlanner untuk membagi PIC antara Mempelai, Keluarga, dan WO secara adil.',
    ],
    highlightsEn: [
      'Financial Transparency: How will you manage joint savings, emergency funds, and a debt-free wedding budget cap?',
      'Conflict Resolution: How will you navigate major decisions when opinions differ between partners or parents?',
      'Career & Relocation: Aligning on job transfers, post-wedding residence, and family planning.',
      'Fair Task Delegation: Use MEPlanner’s 6-Month Checklist to assign clear PIC roles across Couple, Family, and WO.',
    ],
    conclusionId:
      'Mulai langkah awal yang harmonis dengan mengelola anggaran dan daftar tugas bersama pasangan di Workspace Planner MEPlanner.',
    conclusionEn:
      'Start your journey harmoniously by managing budgets and checklists together inside MEPlanner Workspace.',
  },
  {
    id: 'blog-7-qr-checkin',
    category: 'Manajemen Tamu Hari-H',
    readTime: '5 Menit Baca',
    titleId:
      '7 Tanda Acara Anda Perlu Sistem QR Code & 21-Char Hash Check-In di Meja Penerima Tamu',
    titleEn:
      '7 Signs Your Event Needs QR Code & 21-Char Hash Check-In at Guest Reception',
    excerptId:
      'Antrean panjang di buku tamu fisik sering membuat tamu VVIP menunggu lama. Ketahui mengapa sistem Layar Penerima Tamu digital kini menjadi standar baru.',
    excerptEn:
      'Long queues at physical guestbooks frustrate VVIP guests. Discover why digital Guest Reception check-in is the new gold standard.',
    imageUrl:
      '/media/showcase/art-gala-sapphire.jpg',
    highlightsId: [
      'Jumlah Tamu di Atas 100 Orang: Buku tamu manual memicu penumpukan di pintu masuk ballroom pada jam puncak acara.',
      'Kehadiran Pejabat / Tamu VVIP: Deteksi instan lencana P1-VIP di Layar Penerima Tamu agar tim protokol langsung mengarahkan ke meja kehormatan.',
      'Kontrol Kuota Pax Katering Akurat: Mencegah tamu tak diundang masuk sekaligus memantau jumlah pax real-time yang hadir di lokasi.',
      'Kode Undangan Personal Tamu: Setiap undangan di MEPlanner dilengkapi kode tautan unik khusus untuk masing-masing tamu.',
    ],
    highlightsEn: [
      'Over 100 Invited Guests: Physical guestbooks create bottlenecks at the ballroom entrance during peak arrival.',
      'VVIP & Official Protocol: Instant P1-VIP badge detection alerts ushers to escort honored guests to their reserved tables.',
      'Accurate Catering Pax Control: Tracks real-time headcount on site against confirmed RSVP pax.',
      'Personalized Guest Invitation Code: Every MEPlanner invitation includes a unique personal link for each guest.',
    ],
    conclusionId:
      'Fitur Layar Penerima Tamu (Guest Reception) sudah termasuk di semua paket berbayar MEPlan (Personal, Business & Enterprise)!',
    conclusionEn:
      'The Guest Reception screen is included in all paid MEPlan tiers (Personal, Business & Enterprise)!',
  },
  {
    id: 'blog-11-vendor-dp',
    category: 'Tips Anggaran & Vendor',
    readTime: '5 Menit Baca',
    titleId:
      'Jangan Transfer DP Vendor Sebelum 11 Hal Penting Ini Tertulis Jelas di Kontrak!',
    titleEn:
      'Never Transfer Vendor Deposits Before These 11 Clauses Are Written in the Contract!',
    excerptId:
      'Hindari biaya siluman (hidden charge) menjelang Hari-H. Pastikan 11 poin krusial ini tercatat di kontrak dan terpantau di Modul Moneter Anda.',
    excerptEn:
      'Avoid surprise hidden charges right before your event day. Make sure these 11 critical points are locked into your vendor contracts.',
    imageUrl:
      '/media/showcase/art-wedding-botanical.jpg',
    highlightsId: [
      'Rincian Spesifikasi Item & Jam Kerja: Pastikan durasi sewa ballroom, jam loading dekorasi, dan jumlah kru dokumentasi tertulis rinci.',
      'Kebijakan Perubahan Tanggal (Force Majeure) & Pembatalan: Ketahui syarat refund atau reschedule sejak awal.',
      'Jadwal Termin Pembayaran (DP, Cicilan, Pelunasan): Catat jatuh tempo H-30 atau H-14 di Modul Moneter MEPlanner agar tidak terkena denda keterlambatan.',
      'Biaya Overtime & Charge Venue: Tanyakan apakah harga sudah termasuk pajak PB1, listrik genset, dan biaya kebersihan gedung.',
    ],
    highlightsEn: [
      'Detailed Deliverables & Hours: Lock in ballroom rental hours, decoration loading times, and documentation crew size.',
      'Force Majeure & Reschedule Policy: Clarify refund and date-change terms upfront.',
      'Payment Milestone Schedule: Track DP, installments, and H-14 final settlement inside MEPlanner Budget Module.',
      'Overtime & Venue Corkage Fees: Confirm whether taxes, generator power, and security fees are included.',
    ],
    conclusionId:
      'Gunakan Kalkulator Pagu Moneter & Pelacakan Kontrak Vendor di MEPlanner untuk menghemat rata-rata 10–15% dari plafon anggaran Anda.',
    conclusionEn:
      'Use MEPlanner’s Budget Cap Calculator & Vendor Contract Tracker to save 10–15% on your event budget.',
  },
  {
    id: 'blog-10-wa-templates',
    category: 'Etika & Template WA',
    readTime: '4 Menit Baca',
    titleId:
      '10 Contoh Kata-Kata Pengantar Undangan Digital WhatsApp yang Sopan untuk Tamu VIP & Sahabat',
    titleEn:
      '10 Polite WhatsApp Digital Invitation Wording Templates for VIPs & Friends',
    excerptId:
      'Mengirim tautan undangan tidak boleh terkesan asal tempel. Berikut panduan etika dan template kalimat otomatis yang langsung menyertakan nama & gelar tamu.',
    excerptEn:
      'Sending digital invitations requires warm etiquette. Explore auto-personalized WhatsApp templates tailored for VIP officials, family, and friends.',
    imageUrl:
      '/media/showcase/art-wedding-wayang.jpg',
    highlightsId: [
      'Template Pejabat / Pimpinan / Perwira Tinggi: Menggunakan sapaan kehormatan formal, permohonan maaf bila berbagi via tautan digital, serta rincian waktu & dresscode.',
      'Template Keluarga Besar & Sesepuh: Menekankan permohonan doa restu dengan bahasa yang hangat dan penuh hormat.',
      'Template Rekan Kerja & Sahabat: Ringkas, hangat, dan langsung mengarahkan ke pengisian form RSVP agar kuota meja segera terkunci.',
      'Auto-Generator 1-Klik di MEPlanner: Variabel {nama_tamu} dan {link_hash} terisi otomatis tanpa perlu ketik manual satu per satu!',
    ],
    highlightsEn: [
      'VIP & Executive Protocol Template: Formal salutation, respectful digital note, and clear session & dresscode details.',
      'Extended Family & Elders Template: Warm, respectful wording emphasizing family blessings.',
      'Colleagues & Friends Template: Friendly, concise, and encourages immediate RSVP confirmation.',
      '1-Click Auto-Generator in MEPlanner: Automatically injects {guest_name} and {hash_link} with zero manual typing!',
    ],
    conclusionId:
      'Coba langsung fitur Generator Blast WhatsApp 1-Klik di Modul Tamu MEPlanner sekarang juga.',
    conclusionEn:
      'Test the 1-Click WhatsApp Blast Generator inside MEPlanner’s Guest CRM Module today.',
  },
];

const FAQ_ITEMS = [
  {
    qId: 'Apa bedanya paket Acara Pribadi (Gratis & Personal) dengan paket EO (Business & Enterprise)?',
    qEn: 'What is the difference between Personal event plans and EO Business / Enterprise plans?',
    aId: 'Semua akun baru mendapatkan 14 hari uji coba Gratis dulu (maks. 30 tamu). Untuk 1 acara pribadi dengan tamu & tema unlimited, pilih Personal (fleksibel Harian mulai Rp 2.000/hari, Bulanan Rp 49.000, atau Tahunan hemat 20%). Paket Business (mulai Rp 6.000/hari atau Rp 149.000/bulan, hingga 5 acara aktif) dirancang untuk EO rintisan/startup, sedangkan Enterprise (Hubungi Kami) untuk EO/agensi skala besar.',
    aEn: 'Every new account starts with a 14-day Free trial (up to 30 guests). For 1 personal event with unlimited guests & themes, choose Personal (Daily from Rp 2,000/day, Monthly Rp 49,000, or Yearly 20% off). Business (up to 5 active events) is built for starter EO/WO teams, while Enterprise (Custom) serves established agencies.',
  },
  {
    qId: 'Apa yang terjadi pada data acara saya setelah masa aktif berakhir?',
    qEn: 'What happens to my event data when the active period ends?',
    aId: 'Untuk menjaga privasi dan keamanan data pribadi, saat masa aktif selesai sistem otomatis mengirimkan arsip lengkap acara Anda (Daftar Tamu & RSVP, Buku Kas Kado, Buku Ucapan offline, dan cadangan JSON) sebagai lampiran ke email terdaftar sebelum data & akses login dibersihkan dari server.',
    aEn: 'To protect your privacy, when your active period ends, MEPlan emails your complete archive bundle (Guest & RSVP CSV, Gift Ledger CSV, offline Wishes book, and JSON backup) as attachments before removing the workspace data and login credentials.',
  },
  {
    qId: 'Apakah saya bisa mengganti tema undangan setelah mengisi data acara?',
    qEn: 'Can I switch invitation themes after entering my event details?',
    aId: 'Bisa! Seluruh tema terpisah dari data acara Anda. Anda dapat mengganti tema, palet warna, hingga bingkai foto kapan saja dalam 1 klik tanpa kehilangan data tamu atau RSVP.',
    aEn: 'Yes! All themes are decoupled from your event data, so you can switch themes, palettes, and photo frames anytime in 1 click without losing any guest or RSVP data.',
  },
  {
    qId: 'Bagaimana cara kerja slot acara di paket Business untuk EO rintisan?',
    qEn: 'How do active event slots work on the Business plan for starter EOs?',
    aId: 'Paket Business mencakup hingga 5 acara klien aktif sekaligus. Setelah acara satu klien selesai, EO cukup klik "Kirim Arsip ke Email & Tutup Acara" — data dikirim rapi ke email klien dan 1 slot langsung kosong kembali untuk klien berikutnya.',
    aEn: 'Business includes up to 5 active client events at once. When an event wraps up, archive & email the bundle to your client to immediately free up the slot for your next client.',
  },
  {
    qId: 'Bagaimana cara mendapatkan dukungan, berkontribusi, atau bergabung Program Affiliate?',
    qEn: 'How can I get support, contribute to development, or join the Affiliate Program?',
    aId: 'Untuk dukungan lisensi silakan hubungi support@meplan.biz.id, laporan bug & diskusi lewat menu Dukungan di footer, kontribusi pengembangan lewat tautan Contribute, atau daftar Program Affiliate (komisi 20%) di bagian bawah halaman ini.',
    aEn: 'For license support contact support@meplan.biz.id, report bugs via the footer Support links, contribute via the Contribute link, or join our 20% Affiliate Program below.',
  },
] as const;

type ExtendedPaymentTransaction = CommercialPaymentTransaction & {
  onChainVerified?: boolean;
  blockchainExplorerUrl?: string;
  selectedThemeId?: string;
  selectedThemeName?: string;
  eventType?: EventCategoryType;
  packageName?: string;
  packageLabel?: string;
};

interface Web3Window {
  ethereum?: {
    request: (args: {
      method: string;
      params?: unknown[];
    }) => Promise<unknown>;
  };
  tronWeb?: {
    defaultAddress?: {
      base58?: string;
    };
  };
}

function computeDeterministicHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

interface CommercialLandingViewProps {
  primarySettings: WeddingSettings;
  primaryGuests?: WeddingGuest[];
  clientGroups: ClientGroupItem[];
  clientWorkspaces?: Record<string, ClientWorkspaceData>;
  isAdminLoggedIn: boolean;
  adminUserName?: string;
  onOpenAdminPortal: () => void;
  onOpenDemoManager?: (
    dummyClientId: string,
    tier: ShowcasePackageTier,
    catalogThemeId?: string
  ) => void;
  onQuickCreateWithGoogle?: (payload: {
    email: string;
    displayName?: string;
    eventTitle?: string;
    eventType?: EventCategoryType;
    packageId:
      | 'GRATIS'
      | 'PREMIUM'
      | 'BUSINESS'
      | 'ENTERPRISE'
      | 'MITRA_SILVER'
      | 'MITRA_GOLD';
    catalogThemeId?: string;
    catalogThemeName?: string;
    themePreset?: InvitationThemePresetId;
    themeLayoutArchetype?: ThemeLayoutArchetype;
    coverImageUrl?: string;
    heroImageUrl?: string;
    isOAuthVerified?: boolean;
    accessToken?: string;
    verifiedAdminUser?: unknown;
  }) => void;
  onSelectClientInvitation: (
    clientId: string,
    guestTo?: string,
    guestCode?: string
  ) => void;
  onUpsertCommercialPayment?: (
    tx: CommercialPaymentTransaction
  ) => Promise<{
    ok: boolean;
    transaction: CommercialPaymentTransaction;
    timedOut?: boolean;
    error?: string;
  }>;
}

export const CommercialLandingView: React.FC<CommercialLandingViewProps> = ({
  primarySettings,
  primaryGuests,
  clientGroups,
  clientWorkspaces,
  isAdminLoggedIn,
  adminUserName,
  onOpenAdminPortal,
  onOpenDemoManager,
  onQuickCreateWithGoogle,
  onSelectClientInvitation,
  onUpsertCommercialPayment,
}) => {
  const [lang, setLang] = useState<'ID' | 'EN'>(
    primarySettings.defaultLanguage || 'ID'
  );
  const [copiedPaymentKey, setCopiedPaymentKey] = useState<string | null>(null);
  const [isPlannerMenuOpen, setIsPlannerMenuOpen] = useState(false);
  const plannerMenuRef = useRef<HTMLDivElement | null>(null);
  const landingMainRef = useRef<HTMLElement | null>(null);
  useMotionSectionChoreography(landingMainRef, true);

  useEffect(() => {
    if (!isPlannerMenuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (
        plannerMenuRef.current &&
        !plannerMenuRef.current.contains(e.target as Node)
      ) {
        setIsPlannerMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPlannerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlannerMenuOpen]);

  // Dedicated Checkout Page View State & Automatic 3-Step Payment Wizard State
  const [isCheckoutPageOpen, setIsCheckoutPageOpen] = useState(false);
  const [checkoutWizardStep, setCheckoutWizardStep] = useState<1 | 2 | 3>(1);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(86399);
  const [isConnectingWeb3, setIsConnectingWeb3] = useState(false);
  const [connectedWeb3Address, setConnectedWeb3Address] = useState<
    string | null
  >(null);
  const [verificationFeedback, setVerificationFeedback] = useState<
    string | null
  >(null);

  // Selected package tier & idempotent checkout state
  const [selectedWevPackageId, setSelectedWevPackageId] =
    useState<WevPackageId>('PREMIUM');
  const [selectedCheckoutTier, setSelectedCheckoutTier] = useState<
    'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP'
  >('EXCLUSIVE');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerCoupleName, setBuyerCoupleName] = useState('');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [simulateNetworkTimeout, setSimulateNetworkTimeout] = useState(false);
  const [activeTransaction, setActiveTransaction] =
    useState<ExtendedPaymentTransaction | null>(null);
  const [hasCompletedPayment, setHasCompletedPayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutConsentAccepted, setCheckoutConsentAccepted] = useState(false);
  const [checkoutTurnstileToken, setCheckoutTurnstileToken] = useState<string>('');
  const [isLaunchingMayar, setIsLaunchingMayar] = useState(false);
  const [mayarRedirectUrl, setMayarRedirectUrl] = useState<string | null>(null);
  const [proofImageUrl, setProofImageUrl] = useState<string>('');
  const [proofFileName, setProofFileName] = useState<string>('');
  const [isCompressingProof, setIsCompressingProof] = useState<boolean>(false);

  // Commercial Catalog Modals & Interactive States
  const [selectedCatalogThemeId, setSelectedCatalogThemeId] = useState<string>(
    'timeless-snapshot'
  );
  const [catalogEventFilter, setCatalogEventFilter] = useState<
    'ALL' | EventCategoryType
  >('ALL');
  const [catalogStyleFilter, setCatalogStyleFilter] = useState<
    'ALL' | CatalogThemeStyle
  >('ALL');
  const [catalogSearchQuery, setCatalogSearchQuery] = useState<string>('');
  const [showAllCatalogThemes, setShowAllCatalogThemes] =
    useState<boolean>(false);
  const [isEcoModalOpen, setIsEcoModalOpen] = useState<boolean>(false);
  const [isGuestLookupModalOpen, setIsGuestLookupModalOpen] =
    useState<boolean>(false);
  const [activeBlogArticle, setActiveBlogArticle] =
    useState<BlogArticleItem | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  // Instant Google / Gmail Workspace Creation Modal States
  const [isGoogleOnboardingModalOpen, setIsGoogleOnboardingModalOpen] =
    useState(false);
  const [googleOnboardingPackageId, setGoogleOnboardingPackageId] = useState<
    | 'GRATIS'
    | 'PREMIUM'
    | 'BUSINESS'
    | 'ENTERPRISE'
    | 'MITRA_SILVER'
    | 'MITRA_GOLD'
  >('GRATIS');
  const [googleOnboardingEmail, setGoogleOnboardingEmail] = useState('');
  const [googleOnboardingEventTitle, setGoogleOnboardingEventTitle] =
    useState('');
  const [googleOnboardingEventType, setGoogleOnboardingEventType] =
    useState<EventCategoryType>('WEDDING');
  const [googleOnboardingThemeId, setGoogleOnboardingThemeId] =
    useState<string>('timeless-snapshot');
  const [googleOnboardingConsent, setGoogleOnboardingConsent] =
    useState<boolean>(false);

  // 24-hour price lock countdown timer during Step 2
  useEffect(() => {
    if (!isCheckoutPageOpen || checkoutWizardStep !== 2) return;
    const timer = window.setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 86399));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCheckoutPageOpen, checkoutWizardStep]);

  const isMayarAutoEnabled = Boolean(
    primarySettings.commercialGatewayConfig?.enableMayarAutoCheckout
  );
  const isManualQrisEnabled =
    primarySettings.commercialGatewayConfig?.enableManualQrisCheckout !== false;

  const resolvedManualQrisImage = useMemo<string>(() => {
    const channels = primarySettings.commercialPaymentChannels || [];
    const customQrisCh = channels.find(
      (c) =>
        c.category === 'QRIS' &&
        c.id !== 'ch-mayar-id' &&
        c.qrCodeImageUrl &&
        !c.qrCodeImageUrl.includes('paypal-qr')
    );
    if (customQrisCh?.qrCodeImageUrl) return customQrisCh.qrCodeImageUrl;
    const rawSettingsQr = (primarySettings.commercialQrisImageUrl || '').trim();
    if (rawSettingsQr && !rawSettingsQr.includes('paypal-qr')) {
      return rawSettingsQr;
    }
    return '';
  }, [
    primarySettings.commercialPaymentChannels,
    primarySettings.commercialQrisImageUrl,
  ]);

  // Sanitized Official Payment Channels (KYC-compliant: Dual QRIS Manual + Mayar Auto controlled via Superadmin toggle, zero Crypto/placeholders)
  const allConfiguredChannels = useMemo<CommercialPaymentChannel[]>(() => {
    const raw =
      primarySettings.commercialPaymentChannels &&
      primarySettings.commercialPaymentChannels.length > 0
        ? primarySettings.commercialPaymentChannels
        : DEFAULT_COMMERCIAL_PAYMENT_CHANNELS;

    const isUnfinishedPlaceholder = (ch: CommercialPaymentChannel): boolean => {
      const addr = (ch.accountOrWalletAddress || '').toLowerCase();
      if (addr.includes('atur alamat wallet') || addr.includes('konfirmasi di dashboard')) {
        return true;
      }
      if (
        ch.id === 'ch-qris-id' &&
        !ch.qrCodeImageUrl &&
        addr.includes('nmid: my event planner indonesia')
      ) {
        return true;
      }
      return false;
    };

    const cleanedOther = raw.filter(
      (ch) =>
        ch.isActive &&
        ch.category !== 'CRYPTO' &&
        ch.id !== 'ch-mayar-id' &&
        ch.id !== 'ch-qris-manual-id' &&
        !(ch.id === 'ch-qris-id' && isManualQrisEnabled) &&
        !isUnfinishedPlaceholder(ch)
    );

    const existingManualCh = raw.find(
      (ch) => ch.id === 'ch-qris-manual-id' || (ch.id === 'ch-qris-id' && !isUnfinishedPlaceholder(ch))
    );
    const manualQrisDefault = DEFAULT_COMMERCIAL_PAYMENT_CHANNELS[0];
    const manualQrisChannel: CommercialPaymentChannel = {
      ...manualQrisDefault,
      ...(existingManualCh || {}),
      id: 'ch-qris-manual-id',
      isActive: isManualQrisEnabled,
      qrCodeImageUrl:
        (existingManualCh?.qrCodeImageUrl && !existingManualCh.qrCodeImageUrl.includes('paypal-qr')
          ? existingManualCh.qrCodeImageUrl
          : '') || resolvedManualQrisImage,
    };

    const mayarAutoDefault = DEFAULT_COMMERCIAL_PAYMENT_CHANNELS[1];
    const mayarAutoChannel: CommercialPaymentChannel = {
      ...mayarAutoDefault,
      id: 'ch-mayar-id',
      isActive: isMayarAutoEnabled,
    };

    const ordered: CommercialPaymentChannel[] = [];
    if (isMayarAutoEnabled) ordered.push(mayarAutoChannel);
    if (isManualQrisEnabled) ordered.push(manualQrisChannel);
    ordered.push(...cleanedOther);

    return ordered.length > 0 ? ordered : [manualQrisChannel];
  }, [
    primarySettings.commercialPaymentChannels,
    isMayarAutoEnabled,
    isManualQrisEnabled,
    resolvedManualQrisImage,
  ]);

  const activeMarketChannels = useMemo<CommercialPaymentChannel[]>(() => {
    return allConfiguredChannels.filter((ch) => {
      if (!ch.isActive || ch.category === 'CRYPTO') return false;
      if (lang === 'ID') {
        return ch.marketScope === 'ID' || ch.marketScope === 'BOTH';
      } else {
        if (ch.marketScope === 'ID') return false;
        if (
          ch.marketScope === 'BOTH' &&
          (ch.category === 'QRIS' || ch.category === 'BANK_TRANSFER')
        ) {
          return false;
        }
        return true;
      }
    });
  }, [allConfiguredChannels, lang]);

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    () => activeMarketChannels[0]?.id || ''
  );

  useEffect(() => {
    if (
      activeMarketChannels.length > 0 &&
      !activeMarketChannels.some((ch) => ch.id === selectedChannelId)
    ) {
      setSelectedChannelId(activeMarketChannels[0].id);
    }
  }, [activeMarketChannels, selectedChannelId]);

  const selectedChannel = useMemo<CommercialPaymentChannel | null>(() => {
    return (
      activeMarketChannels.find((c) => c.id === selectedChannelId) ||
      activeMarketChannels[0] ||
      null
    );
  }, [activeMarketChannels, selectedChannelId]);

  // Deterministic Idempotency Key & Order ID
  const { currentIdempotencyKey, currentOrderId } = useMemo(() => {
    const cleanEmail =
      buyerEmail
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 14) || 'guest';
    const tierCode = selectedWevPackageId.replace(/[^A-Z0-9]/g, '');
    const hashSuffix = computeDeterministicHash(
      `${buyerEmail.trim().toLowerCase() || 'guest'}|${tierCode}|${lang}`
    );
    return {
      currentIdempotencyKey: `IDEMP-MEP-${lang}-${tierCode}-${cleanEmail}-${hashSuffix}`,
      currentOrderId: `ORD-MEP-${tierCode.slice(0, 4)}-${hashSuffix}`,
    };
  }, [buyerEmail, selectedWevPackageId, lang]);

  // Recover active idempotent transaction from localStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(IDEMPOTENT_TX_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ExtendedPaymentTransaction;
      if (parsed && parsed.idempotencyKey) {
        setActiveTransaction(parsed);
        if (parsed.buyerEmail) setBuyerEmail(parsed.buyerEmail);
        if (parsed.buyerCoupleName) setBuyerCoupleName(parsed.buyerCoupleName);
        if (parsed.buyerWhatsapp) setBuyerWhatsapp(parsed.buyerWhatsapp);
        if (parsed.paymentReference)
          setPaymentReference(parsed.paymentReference);
        if (parsed.packageTier) setSelectedCheckoutTier(parsed.packageTier);
        if (parsed.channelId) setSelectedChannelId(parsed.channelId);
        if (
          parsed.status === 'PENDING_VERIFICATION' ||
          parsed.status === 'PAID_VERIFIED'
        ) {
          setHasCompletedPayment(true);
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  // Sync live status from Superadmin's primarySettings.commercialPayments
  useEffect(() => {
    const list = primarySettings.commercialPayments;
    if (!list || list.length === 0) return;
    const matched = list.find(
      (item) =>
        item.idempotencyKey === currentIdempotencyKey ||
        (activeTransaction &&
          item.idempotencyKey === activeTransaction.idempotencyKey)
    ) as ExtendedPaymentTransaction | undefined;
    if (matched) {
      setActiveTransaction((prev) => ({
        ...prev,
        ...matched,
      }));
      if (
        matched.status === 'PENDING_VERIFICATION' ||
        matched.status === 'PAID_VERIFIED'
      ) {
        setHasCompletedPayment(true);
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            IDEMPOTENT_TX_STORAGE_KEY,
            JSON.stringify(matched)
          );
        } catch {
          // Ignore quota errors
        }
      }
    }
  }, [
    primarySettings.commercialPayments,
    currentIdempotencyKey,
    activeTransaction,
  ]);

  const [guestCodeInput, setGuestCodeInput] = useState('');
  const [selectedLookupClientId] = useState<string>('client-utama');
  const [showLookupSuggestions, setShowLookupSuggestions] = useState(false);
  const [lookupGateError, setLookupGateError] = useState<string | null>(null);
  const [activeShowcaseIdx, setActiveShowcaseIdx] = useState<number>(0);
  const [showcaseViewMode, setShowcaseViewMode] = useState<
    'invitation_sim' | 'dashboard_modules'
  >('invitation_sim');
  const [simPackageTier, setSimPackageTier] = useState<
    'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP'
  >('ROYAL VIP');
  const [selectedDemoClientId, setSelectedDemoClientId] = useState<string>(
    'client-demo-wedding'
  );
  const [customDummyWishesByClient, setCustomDummyWishesByClient] = useState<
    Record<string, GuestWish[]>
  >({});
  const [simSectionToggles, setSimSectionToggles] = useState<{
    cover: boolean;
    quote: boolean;
    couple: boolean;
    events: boolean;
    story: boolean;
    gallery: boolean;
    rsvp: boolean;
    gift: boolean;
    wishes: boolean;
  }>({
    cover: true,
    quote: true,
    couple: true,
    events: true,
    story: true,
    gallery: true,
    rsvp: true,
    gift: true,
    wishes: true,
  });
  const [simEventType, setSimEventType] = useState<
    'WEDDING' | 'BIRTHDAY' | 'GRADUATION' | 'MEETING' | 'GALA_DINNER'
  >('WEDDING');
  const [simIsOpened, setSimIsOpened] = useState<boolean>(true);
  const [previewDeviceMode, setPreviewDeviceMode] = useState<
    'mobile' | 'desktop'
  >('mobile');
  const [simThemeOverride, setSimThemeOverride] =
    useState<InvitationThemePresetId | null>(null);

  // Sync selectedDemoClientId whenever simEventType changes
  useEffect(() => {
    const matched = SHOWCASE_DUMMY_CLIENT_METAS.find(
      (m) => m.eventType === simEventType
    );
    if (matched && matched.id !== selectedDemoClientId) {
      setSelectedDemoClientId(matched.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simEventType]);

  const handleSelectDummyClient = (dummyClientId: string) => {
    setSelectedDemoClientId(dummyClientId);
    setSimThemeOverride(null);
    const matched = SHOWCASE_DUMMY_CLIENT_METAS.find(
      (m) => m.id === dummyClientId
    );
    if (matched) {
      if (matched.eventType !== simEventType) {
        setSimEventType(matched.eventType);
      }
      const firstThemeForEvent = MULTI_EVENT_THEME_CATALOG.find(
        (t) => t.eventType === matched.eventType
      );
      if (firstThemeForEvent) {
        setSelectedCatalogThemeId(firstThemeForEvent.id);
      }
    }
  };

  const handleApplyCatalogThemeDemo = (theme: CatalogThemeItem) => {
    setSelectedCatalogThemeId(theme.id);
    setSelectedDemoClientId(theme.dummyClientId);
    setSimEventType(theme.eventType);
    setSimThemeOverride(theme.themePreset);
    setShowcaseViewMode('invitation_sim');
    setSimIsOpened(true);
    setPreviewDeviceMode('mobile');
    setIsCheckoutPageOpen(false);
    setLightboxScreenshot({
      title: `${theme.name} — ${theme.styleCategory}`,
      badge:
        lang === 'ID'
          ? `PRATINJAU TEMA • ${theme.tierBadge}`
          : `THEME DEMO • ${theme.tierBadge}`,
      desc: lang === 'ID' ? theme.taglineId : theme.taglineEn,
      imageUrl: theme.coverBgUrl || theme.thumbnailUrl,
      mode: 'invitation_sim',
    });
  };

  const activeDummyMeta = useMemo(
    () =>
      SHOWCASE_DUMMY_CLIENT_METAS.find((m) => m.id === selectedDemoClientId) ||
      SHOWCASE_DUMMY_CLIENT_METAS.find((m) => m.eventType === simEventType) ||
      SHOWCASE_DUMMY_CLIENT_METAS[0],
    [selectedDemoClientId, simEventType]
  );

  const activeCatalogTheme = useMemo<CatalogThemeItem | null>(() => {
    const resolvedPreset = findCatalogThemePreset(selectedCatalogThemeId);
    const targetId = resolvedPreset?.id || selectedCatalogThemeId;
    const byId = MULTI_EVENT_THEME_CATALOG.find((t) => t.id === targetId);
    if (byId && byId.eventType === activeDummyMeta.eventType) {
      return byId;
    }
    return (
      MULTI_EVENT_THEME_CATALOG.find(
        (t) => t.eventType === activeDummyMeta.eventType
      ) || null
    );
  }, [selectedCatalogThemeId, activeDummyMeta.eventType]);

  const effectiveSimThemePreset =
    simThemeOverride ||
    activeCatalogTheme?.themePreset ||
    activeDummyMeta.themePreset;

  const activeDummyState = useMemo(() => {
    const base = getShowcaseDummyClientState(
      activeDummyMeta.id,
      simPackageTier,
      activeCatalogTheme?.id
    );
    const themedSettings = activeCatalogTheme
      ? applyCatalogThemeToSettings(base.settings, activeCatalogTheme.id, {
          preserveCustomPhotos: false,
        })
      : base.settings;
    const resolvedPreset =
      simThemeOverride ||
      activeCatalogTheme?.themePreset ||
      themedSettings.themePreset;
    return {
      ...base,
      settings: {
        ...themedSettings,
        themePreset: resolvedPreset,
      } as WeddingSettings,
    };
  }, [
    activeDummyMeta.id,
    activeDummyMeta.badgeId,
    simPackageTier,
    simThemeOverride,
    activeCatalogTheme,
  ]);

  const filteredCatalogThemes = useMemo<CatalogThemeItem[]>(() => {
    const q = catalogSearchQuery.trim().toLowerCase();
    return MULTI_EVENT_THEME_CATALOG.filter((item) => {
      if (catalogEventFilter !== 'ALL' && item.eventType !== catalogEventFilter) {
        return false;
      }
      if (catalogStyleFilter !== 'ALL') {
        const hayStyle =
          `${item.styleCategory} ${item.name} ${item.layoutArchetype}`.toLowerCase();
        if (catalogStyleFilter === '3D') {
          if (item.layoutArchetype !== 'CINEMA_3D') return false;
        } else if (catalogStyleFilter === 'MINIMALIS') {
          if (!/minimalis|bersih|editorial|modern/i.test(hayStyle)) return false;
        } else if (catalogStyleFilter === 'FLORAL') {
          if (!/taman|daun|bunga|pastel|botani|mawar/i.test(hayStyle)) return false;
        } else if (catalogStyleFilter === 'ELEGAN') {
          if (!/elegan|mewah|malam|emas|gala|3d/i.test(hayStyle)) return false;
        } else if (catalogStyleFilter === 'ADAT') {
          if (!/adat|budaya|nusantara|wayang|keraton|pendopo/i.test(hayStyle))
            return false;
        } else if (catalogStyleFilter === 'CORPORATE') {
          if (!/korporat|resmi|instansi|forum|bisnis|kampus|profesi/i.test(hayStyle))
            return false;
        } else if (item.styleCategory !== catalogStyleFilter) {
          return false;
        }
      }
      if (q.length > 0) {
        const hay =
          `${item.name} ${item.styleCategory} ${item.taglineId} ${item.taglineEn} ${item.eventType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalogEventFilter, catalogStyleFilter, catalogSearchQuery]);

  const effectiveDummyWishes = useMemo(
    () => [
      ...(customDummyWishesByClient[activeDummyMeta.id] || []),
      ...activeDummyState.wishes,
    ],
    [customDummyWishesByClient, activeDummyMeta.id, activeDummyState.wishes]
  );

  const handleDummyLiveRsvpSubmit = async (payload: {
    guestName: string;
    invitationCode?: string;
    institution?: string;
    relation?: string;
    phone?: string;
    rsvpStatus: RsvpStatus;
    pax: number;
    sessionChoice?: WeddingGuest['sessionChoice'];
    message?: string;
  }) => {
    const newWish: GuestWish = {
      id: `wsh_live_${Date.now()}`,
      invitationCode: payload.invitationCode || activeDummyMeta.sampleHashToken,
      guestName: payload.guestName || activeDummyMeta.sampleGuestName,
      institution: payload.institution || 'Tamu Simulasi Katalog',
      relation: payload.relation || 'Tamu Kehormatan',
      rsvpStatus: payload.rsvpStatus,
      sessionChoice: payload.sessionChoice || 'Semua Sesi',
      pax: payload.pax || 2,
      message:
        payload.message ||
        `Selamat & sukses untuk acara ${activeDummyMeta.coupleLabel}!`,
      createdAt: new Date().toISOString(),
      isPinned: false,
      replyFromCouple: `Terima kasih banyak ${
        payload.guestName || activeDummyMeta.sampleGuestName
      } atas konfirmasi RSVP dan doa terbaiknya!`,
      moderationStatus: 'APPROVED',
    };
    setCustomDummyWishesByClient((prev) => ({
      ...prev,
      [activeDummyMeta.id]: [newWish, ...(prev[activeDummyMeta.id] || [])],
    }));
  };
  const [simIsOpeningAnim, setSimIsOpeningAnim] = useState<boolean>(false);
  const [simGalleryIdx, setSimGalleryIdx] = useState<number>(0);
  const [simRsvpStatus, setSimRsvpStatus] = useState<'HADIR' | 'BERHALANGAN'>(
    'HADIR'
  );
  const [simRsvpPax, setSimRsvpPax] = useState<number>(2);
  const [simWishName, setSimWishName] = useState<string>('');
  const [simWishText, setSimWishText] = useState<string>('');
  const [simCustomWishes, setSimCustomWishes] = useState<
    Partial<Record<EventCategoryType, SimulationGuestWish[]>>
  >({});
  const [simWishFeedback, setSimWishFeedback] = useState<string | null>(null);
  const [simEnvelopeIdx, setSimEnvelopeIdx] = useState<number>(0);
  const [copiedSimEnvelopeKey, setCopiedSimEnvelopeKey] = useState<
    string | null
  >(null);

  // Interactive Dummy Dashboard Module States
  const [simChecklistPhase, setSimChecklistPhase] =
    useState<string>('ALL');
  const [simDoneTaskIds, setSimDoneTaskIds] = useState<string[]>(() =>
    DUMMY_DASHBOARD_TASKS.filter((t) => t.defaultDone).map((t) => t.id)
  );
  const [simSelectedWaGuestCode, setSimSelectedWaGuestCode] =
    useState<string>('JHi4b3XgT2RQIDhZ9coLw');
  const [copiedSimWaLinkKey, setCopiedSimWaLinkKey] = useState<string | null>(
    null
  );
  const [simStudioNavTab, setSimStudioNavTab] = useState<string>('konten');
  const [simStudioOrnaments, setSimStudioOrnaments] = useState<{
    floralCorner: boolean;
    floatingParticles: boolean;
    calendarBtn: boolean;
    heroBadge: boolean;
  }>({
    floralCorner: true,
    floatingParticles: true,
    calendarBtn: true,
    heroBadge: false,
  });
  const [simStudioTransition, setSimStudioTransition] = useState<
    'CROSSFADE' | 'ZOOM_BLUR' | 'SLIDE'
  >('CROSSFADE');
  const [simVideoFitMode, setSimVideoFitMode] = useState<
    'AUTO_STRETCH' | 'COVER_CENTER' | 'CONTAIN_FULL'
  >('AUTO_STRETCH');

  const [lightboxScreenshot, setLightboxScreenshot] = useState<{
    title: string;
    badge: string;
    desc: string;
    imageUrl: string;
    mode?: 'dashboard_module' | 'invitation_sim';
    moduleId?: string;
  } | null>(null);

  const handleTriggerSimCoverOpen = () => {
    if (simIsOpeningAnim) return;
    setSimIsOpeningAnim(true);
    window.setTimeout(() => {
      setSimIsOpened(true);
      setSimIsOpeningAnim(false);
    }, 520);
  };

  const handleCopySimEnvelope = (key: string, accountValue: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(accountValue);
    }
    setCopiedSimEnvelopeKey(key);
    window.setTimeout(() => setCopiedSimEnvelopeKey(null), 2200);
  };

  const handleCopySimWaLink = (key: string, urlValue: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(urlValue);
    }
    setCopiedSimWaLinkKey(key);
    window.setTimeout(() => setCopiedSimWaLinkKey(null), 2200);
  };

  const handleToggleSimTaskDone = (taskId: string) => {
    setSimDoneTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleSubmitSimWish = (e: React.FormEvent) => {
    e.preventDefault();
    const activePreset =
      SIMULATION_EVENT_PRESETS[simEventType] ||
      SIMULATION_EVENT_PRESETS.WEDDING;
    const sender =
      simWishName.trim() ||
      (lang === 'ID'
        ? 'Bapak/Ibu Tamu Simulasi VIP'
        : 'Honored VIP Simulation Guest');
    const msg =
      simWishText.trim() ||
      (lang === 'ID'
        ? `Selamat & sukses untuk acara ${activePreset.titleShort}! Semoga seluruh rangkaian berjalan lancar dan penuh berkah.`
        : `Congratulations & best wishes for ${activePreset.titleShort}! Wishing a wonderful and blessed celebration.`);
    const badge =
      simRsvpStatus === 'HADIR'
        ? `${lang === 'ID' ? 'Hadir' : 'Attending'} • ${simRsvpPax} Pax`
        : lang === 'ID'
          ? 'Berhalangan • Doa Restu'
          : 'Warmest Regards';

    const newWish: SimulationGuestWish = {
      id: `sim-wish-${Date.now()}`,
      senderName: sender,
      senderTitle:
        lang === 'ID'
          ? 'Simulasi Buku Tamu Live'
          : 'Live Guestbook Simulation',
      attendanceBadge: badge,
      message: msg,
      timestamp: lang === 'ID' ? 'Baru saja (Live)' : 'Just now (Live)',
      hostReply:
        lang === 'ID'
          ? `Terima kasih banyak ${sender} atas konfirmasi RSVP dan doa restunya!`
          : `Thank you so much ${sender} for your RSVP and kind wishes!`,
    };

    setSimCustomWishes((prev) => ({
      ...prev,
      [simEventType]: [newWish, ...(prev[simEventType] || [])],
    }));
    setSimWishName('');
    setSimWishText('');
    setSimWishFeedback(
      lang === 'ID'
        ? '✓ RSVP & Ucapan Simulasi berhasil ditambahkan ke Buku Tamu!'
        : '✓ Simulated RSVP & Wish added to the live Guestbook!'
    );
    window.setTimeout(() => setSimWishFeedback(null), 3200);
  };

  // Combined Multi-Client Workspaces for 21-Char Hash Token Lookup
  const allWorkspacesForHashLookup = useMemo<
    Array<{
      clientId: string;
      clientLabel: string;
      guests: WeddingGuest[];
    }>
  >(() => {
    const workspaces: Array<{
      clientId: string;
      clientLabel: string;
      guests: WeddingGuest[];
    }> = [];
    const seenClientIds = new Set<string>();

    // 1. Primary Client ('client-utama')
    const primaryLabel = `${primarySettings.groomNickname || 'Agung'} & ${
      primarySettings.brideNickname || 'Selo'
    } (Client Utama)`;
    workspaces.push({
      clientId: 'client-utama',
      clientLabel: primaryLabel,
      guests: primaryGuests || [],
    });
    seenClientIds.add('client-utama');

    // 2. All configured clientWorkspaces
    if (clientWorkspaces) {
      for (const [cid, ws] of Object.entries(clientWorkspaces)) {
        if (seenClientIds.has(cid)) continue;
        seenClientIds.add(cid);
        const grp = clientGroups.find((g) => g.id === cid);
        const label =
          grp?.coupleLabel ||
          grp?.clientName ||
          (ws?.settings?.groomNickname
            ? `${ws.settings.groomNickname}${
                ws.settings.brideNickname && ws.settings.brideNickname !== '-'
                  ? ` & ${ws.settings.brideNickname}`
                  : ''
              }`
            : cid);
        workspaces.push({
          clientId: cid,
          clientLabel: label,
          guests: ws?.guests || [],
        });
      }
    }

    // 3. All 5 Separated Showcase Dummy Clients
    for (const meta of SHOWCASE_DUMMY_CLIENT_METAS) {
      if (seenClientIds.has(meta.id)) continue;
      seenClientIds.add(meta.id);
      const dummyState = getShowcaseDummyClientState(meta.id, simPackageTier);
      workspaces.push({
        clientId: meta.id,
        clientLabel: `${meta.coupleLabel} (${meta.badgeId})`,
        guests: dummyState.guests || [],
      });
    }

    return workspaces;
  }, [
    primarySettings.groomNickname,
    primarySettings.brideNickname,
    primaryGuests,
    clientWorkspaces,
    clientGroups,
    simPackageTier,
  ]);

  // Flatten all searchable guests with their deterministic 21-char Hash Token
  const allSearchableClientGuests = useMemo<
    Array<{
      clientId: string;
      clientLabel: string;
      guest: WeddingGuest;
      hashToken: string;
    }>
  >(() => {
    const list: Array<{
      clientId: string;
      clientLabel: string;
      guest: WeddingGuest;
      hashToken: string;
    }> = [];
    const seenKeys = new Set<string>();

    for (const ws of allWorkspacesForHashLookup) {
      for (const g of ws.guests || []) {
        const hashToken = computeGuestInvitationHash(ws.clientId, g);
        const k = `${ws.clientId}:${hashToken}:${g.id || g.invitationCode}`;
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          list.push({
            clientId: ws.clientId,
            clientLabel: ws.clientLabel,
            guest: g,
            hashToken,
          });
        }
      }
    }
    return list;
  }, [allWorkspacesForHashLookup]);

  const filteredLookupGuests = useMemo<
    Array<{
      clientId: string;
      clientLabel: string;
      guest: WeddingGuest;
      hashToken: string;
    }>
  >(() => {
    const q = guestCodeInput.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    return allSearchableClientGuests
      .filter(
        ({ guest: g, hashToken, clientLabel }) =>
          hashToken.toLowerCase().includes(q) ||
          g.guestName.toLowerCase().includes(q) ||
          g.invitationCode.toLowerCase().includes(q) ||
          (g.institution || '').toLowerCase().includes(q) ||
          clientLabel.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [allSearchableClientGuests, guestCodeInput]);

  const rawDeveloperUrl = primarySettings.developerCreditUrl?.trim() || '';
  const developerUrl =
    !rawDeveloperUrl || /github\.com\/omeko11/i.test(rawDeveloperUrl)
      ? 'https://github.com/omeko42'
      : rawDeveloperUrl;
  const rawPaypalConfig = primarySettings.commercialPaypalUrl?.trim() || '';
  const paypalHref =
    /^https?:\/\//i.test(rawPaypalConfig) &&
    rawPaypalConfig !== 'https://paypal.me/omeko42'
      ? rawPaypalConfig
      : 'https://www.paypal.com/ncp/payment/GJNLQTV45Y9NY';

  // Official domain support email (never exposes personal Gmail)
  const rawContactEmail = primarySettings.contactBusinessEmail?.trim();
  const businessEmail =
    rawContactEmail && rawContactEmail.toLowerCase() !== 'e98.bisnis@gmail.com'
      ? rawContactEmail
      : 'support@meplan.biz.id';
  const mailtoGeneralSupportUrl = `mailto:${businessEmail}?subject=${encodeURIComponent(
    lang === 'ID'
      ? 'Konsultasi & Dukungan Resmi MEPlanner — My Event Planner'
      : 'Official Inquiry & Support — MEPlanner'
  )}`;
  const mailtoPostPaymentUrl = `mailto:${businessEmail}?subject=${encodeURIComponent(
    lang === 'ID'
      ? `[Konfirmasi Bukti Bayar ${activeTransaction?.orderId || currentOrderId}] Paket ${selectedCheckoutTier} - ${buyerCoupleName || buyerEmail}`
      : `[Payment Receipt Confirmation ${activeTransaction?.orderId || currentOrderId}] ${selectedCheckoutTier} Plan - ${buyerCoupleName || buyerEmail}`
  )}&body=${encodeURIComponent(
    lang === 'ID'
      ? `Halo Tim My Event Planner,\n\nSaya telah melakukan pembayaran paket komersial dengan rincian berikut:\n- Order ID: ${activeTransaction?.orderId || currentOrderId}\n- Idempotency Key: ${activeTransaction?.idempotencyKey || currentIdempotencyKey}\n- Paket: ${selectedCheckoutTier}\n- Metode / Wallet: ${selectedChannel?.providerName || '-'}\n- Email Tujuan Pengiriman Akses (Maks. H+3): ${buyerEmail}\n- Nama Pasangan / Klien: ${buyerCoupleName || '-'}\n- No. Referensi / TXID: ${paymentReference || '-'}\n\nTerlampir bukti pembayaran kami. Terima kasih.`
      : `Hello My Event Planner Team,\n\nI have completed the payment for our commercial event planner suite:\n- Order ID: ${activeTransaction?.orderId || currentOrderId}\n- Idempotency Key: ${activeTransaction?.idempotencyKey || currentIdempotencyKey}\n- Plan: ${selectedCheckoutTier}\n- Payment Wallet: ${selectedChannel?.providerName || '-'}\n- Client Email for Credentials Delivery (Max D+3): ${buyerEmail}\n- Couple / Client Name: ${buyerCoupleName || '-'}\n- Reference / TXID: ${paymentReference || '-'}\n\nPlease find our payment receipt attached. Thank you.`
  )}`;

  const [pricingBillingCycle, setPricingBillingCycle] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const [pricingDailyExtraDays, setPricingDailyExtraDays] = useState<number>(0);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isEnterpriseModalOpen, setIsEnterpriseModalOpen] = useState(false);

  const planCfg = useMemo(
    () => normalizePlanCatalogConfig(primarySettings?.planCatalogConfig),
    [primarySettings?.planCatalogConfig]
  );

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (isEnterpriseModalOpen) setIsEnterpriseModalOpen(false);
        if (isMobileNavOpen) setIsMobileNavOpen(false);
        if (activeBlogArticle) setActiveBlogArticle(null);
        if (lightboxScreenshot) setLightboxScreenshot(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEnterpriseModalOpen, isMobileNavOpen, activeBlogArticle, lightboxScreenshot]);
  const [entName, setEntName] = useState('');
  const [entContact, setEntContact] = useState('');
  const [entCompany, setEntCompany] = useState('');
  const [entEventEstimate, setEntEventEstimate] = useState('10 - 25 Acara / Bulan');
  const [entRequirements, setEntRequirements] = useState('');
  const [entSubmitting, setEntSubmitting] = useState(false);
  const [entSubmitted, setEntSubmitted] = useState(false);
  const [entError, setEntError] = useState('');

  const handleSubmitEnterpriseInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entName.trim() || !entContact.trim() || !entCompany.trim()) {
      setEntError(
        lang === 'ID'
          ? 'Nama, kontak (Email/WA), dan nama EO/perusahaan wajib diisi.'
          : 'Name, contact, and company name are required.'
      );
      return;
    }
    setEntError('');
    setEntSubmitting(true);
    try {
      const res = await fetch('/api/enterprise/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: entName.trim(),
          contact: entContact.trim(),
          company: entCompany.trim(),
          eventEstimate: entEventEstimate,
          requirements: entRequirements.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEntError(data?.error || 'Gagal mengirim permintaan.');
        return;
      }
      setEntSubmitted(true);
    } catch {
      setEntError('Gagal terhubung ke server. Silakan coba lagi.');
    } finally {
      setEntSubmitting(false);
    }
  };

  const commercialPackages = useMemo(() => {
    const personalYearly = computeYearlyTotal(
      planCfg.personalMonthlyPrice,
      planCfg.personalYearlyDiscountPct
    );
    const personalYearlyMonthly = computeEffectiveMonthlyFromYearly(
      planCfg.personalMonthlyPrice,
      planCfg.personalYearlyDiscountPct
    );
    const businessYearly = computeYearlyTotal(
      planCfg.businessMonthlyPrice,
      planCfg.businessYearlyDiscountPct
    );
    const businessYearlyMonthly = computeEffectiveMonthlyFromYearly(
      planCfg.businessMonthlyPrice,
      planCfg.businessYearlyDiscountPct
    );
    const personalExtraDays =
      pricingDailyExtraDays > 0
        ? Math.max(planCfg.personalMinDays, pricingDailyExtraDays)
        : 0;
    const businessExtraDays =
      pricingDailyExtraDays > 0
        ? Math.max(planCfg.businessMinDays, pricingDailyExtraDays)
        : 0;
    const personalDailyTotal = personalExtraDays * planCfg.personalDailyPrice;
    const businessDailyTotal = businessExtraDays * planCfg.businessDailyPrice;

    return [
      {
        id: 'GRATIS' as WevPackageId,
        tier: 'STARTER' as const,
        simTier: 'STARTER' as const,
        badge:
          lang === 'ID'
            ? `UJI COBA • ${planCfg.freeTrialDays} HARI`
            : `TRIAL • ${planCfg.freeTrialDays} DAYS`,
        name: lang === 'ID' ? 'Gratis' : 'Free',
        subtitle:
          lang === 'ID'
            ? 'Mulai langsung tanpa bayar & tanpa kartu kredit.'
            : 'Start free immediately with no credit card required.',
        normalPriceLabel: lang === 'ID' ? 'Uji Coba Gratis' : 'Free Trial',
        discountBadge:
          lang === 'ID'
            ? `${planCfg.freeTrialDays} HARI`
            : `${planCfg.freeTrialDays} DAYS`,
        priceMain: lang === 'ID' ? 'Rp 0' : '$0',
        priceCryptoDisplay: '0 USDT',
        amountNumeric: 0,
        priceStrike: '',
        priceSubBadge:
          lang === 'ID'
            ? `1 Acara • Auto-arsip ke email setelah ${planCfg.freeTrialDays} hari`
            : `1 Event • Auto-archived to email after ${planCfg.freeTrialDays} days`,
        styleVariant: 'starter' as const,
        extraDaysToBill: 0,
        features:
          lang === 'ID'
            ? [
                `1 Acara (Aktif Gratis ${planCfg.freeTrialDays} Hari)`,
                `Maks. ${planCfg.freeMaxGuests} Tamu Undangan`,
                `Maks. ${planCfg.freeMaxPhotos} Foto Galeri (50 MB)`,
                `${planCfg.freeBasicThemes} Tema Dasar & Musik NCS`,
                'RSVP, Ucapan & Amplop Dasar',
              ]
            : [
                `1 Event (${planCfg.freeTrialDays} Days Free)`,
                `Up to ${planCfg.freeMaxGuests} Guests`,
                `Up to ${planCfg.freeMaxPhotos} Gallery Photos (50 MB)`,
                `${planCfg.freeBasicThemes} Basic Themes & NCS Music`,
                'Basic RSVP, Wishes & Envelope',
              ],
      },
      {
        id: 'PREMIUM' as WevPackageId,
        tier: 'STARTER' as const,
        simTier: 'EXCLUSIVE' as const,
        badge: lang === 'ID' ? 'ACARA PRIBADI' : 'PERSONAL EVENT',
        name: 'Personal',
        subtitle:
          lang === 'ID'
            ? `Untuk 1 acara pribadi. Termasuk ${planCfg.freeTrialDays} hari gratis pertama.`
            : `For 1 personal event. Includes ${planCfg.freeTrialDays} free days first.`,
        normalPriceLabel:
          pricingBillingCycle === 'daily'
            ? `Rp ${planCfg.personalDailyPrice.toLocaleString('id-ID')}/hari`
            : `Rp ${planCfg.personalMonthlyPrice.toLocaleString('id-ID')}/bln`,
        discountBadge:
          pricingBillingCycle === 'daily'
            ? personalExtraDays === 0
              ? `GRATIS ${planCfg.freeTrialDays} HR`
              : 'HARIAN'
            : pricingBillingCycle === 'yearly'
              ? `HEMAT ${planCfg.personalYearlyDiscountPct}%`
              : 'FAVORIT',
        priceMain:
          pricingBillingCycle === 'daily'
            ? personalExtraDays === 0
              ? lang === 'ID'
                ? 'Rp 0'
                : '$0'
              : lang === 'ID'
                ? `Rp ${planCfg.personalDailyPrice.toLocaleString('id-ID')}/hr`
                : `Rp ${planCfg.personalDailyPrice.toLocaleString('id-ID')}/day`
            : pricingBillingCycle === 'yearly'
              ? lang === 'ID'
                ? `Rp ${personalYearlyMonthly.toLocaleString('id-ID')}/bln`
                : `Rp ${personalYearlyMonthly.toLocaleString('id-ID')}/mo`
              : lang === 'ID'
                ? `Rp ${planCfg.personalMonthlyPrice.toLocaleString('id-ID')}/bln`
                : `Rp ${planCfg.personalMonthlyPrice.toLocaleString('id-ID')}/mo`,
        priceCryptoDisplay:
          pricingBillingCycle === 'daily'
            ? `${Math.max(0, Math.round(personalDailyTotal / 15000))} USDT`
            : pricingBillingCycle === 'yearly'
              ? `${Math.max(1, Math.round(personalYearly / 15000))} USDT/yr`
              : `${Math.max(1, Math.round(planCfg.personalMonthlyPrice / 15000))} USDT/mo`,
        amountNumeric:
          pricingBillingCycle === 'daily'
            ? personalDailyTotal
            : pricingBillingCycle === 'yearly'
              ? personalYearly
              : planCfg.personalMonthlyPrice,
        priceStrike:
          pricingBillingCycle === 'yearly'
            ? `Rp ${planCfg.personalMonthlyPrice.toLocaleString('id-ID')}`
            : '',
        priceSubBadge:
          pricingBillingCycle === 'daily'
            ? personalExtraDays === 0
              ? lang === 'ID'
                ? `Gratis ${planCfg.freeTrialDays} hari dulu • +Rp ${planCfg.personalDailyPrice.toLocaleString('id-ID')}/hr jika tambah`
                : `${planCfg.freeTrialDays} free days first • +Rp ${planCfg.personalDailyPrice.toLocaleString('id-ID')}/day to extend`
              : lang === 'ID'
                ? `Gratis ${planCfg.freeTrialDays} hr + ${personalExtraDays} hr = ${planCfg.freeTrialDays + personalExtraDays} hr • Rp ${personalDailyTotal.toLocaleString('id-ID')}`
                : `${planCfg.freeTrialDays} free + ${personalExtraDays} days = ${planCfg.freeTrialDays + personalExtraDays} days • Rp ${personalDailyTotal.toLocaleString('id-ID')}`
            : pricingBillingCycle === 'yearly'
              ? lang === 'ID'
                ? `Ditagih Rp ${personalYearly.toLocaleString('id-ID')} / tahun • 1 Acara + Arsip Email`
                : `Billed Rp ${personalYearly.toLocaleString('id-ID')} / year • 1 Event + Email Archive`
              : lang === 'ID'
                ? `Langganan bulanan • Termasuk ${planCfg.freeTrialDays} hr gratis + Arsip Email`
                : `Monthly plan • Includes ${planCfg.freeTrialDays} free days + Email Archive`,
        styleVariant: 'exclusive' as const,
        extraDaysToBill: personalExtraDays,
        features:
          lang === 'ID'
            ? [
                `Gratis ${planCfg.freeTrialDays} hari + fleksibel Harian/Bulanan/Tahunan`,
                'Unlimited Tamu & Galeri Foto',
                'Semua 31+ Tema & Musik Kustom',
                'Live Streaming & Story Instagram',
                'Layar Check-In QR & Buku Kas Kado',
                'Arsip lengkap dikirim ke email saat selesai',
              ]
            : [
                `${planCfg.freeTrialDays} free days + flexible Daily/Monthly/Yearly`,
                'Unlimited Guests & Gallery',
                'All 31+ Themes & Custom Music',
                'Live Streaming & IG Story Card',
                'QR Check-In & Cloud Gift Ledger',
                'Complete archive emailed when finished',
              ],
      },
      {
        id: 'BUSINESS' as WevPackageId,
        tier: 'EXCLUSIVE' as const,
        simTier: 'EXCLUSIVE' as const,
        badge: lang === 'ID' ? 'EO PEMULA / STARTUP' : 'STARTER EO / STARTUP',
        name: 'Business',
        subtitle:
          lang === 'ID'
            ? 'Untuk EO baru mulai, WO rintisan, atau tim acara.'
            : 'For emerging EOs, starter WOs, and event teams.',
        normalPriceLabel:
          pricingBillingCycle === 'daily'
            ? `Rp ${planCfg.businessDailyPrice.toLocaleString('id-ID')}/hari`
            : `Rp ${planCfg.businessMonthlyPrice.toLocaleString('id-ID')}/bln`,
        discountBadge:
          pricingBillingCycle === 'daily'
            ? businessExtraDays === 0
              ? `GRATIS ${planCfg.freeTrialDays} HR`
              : 'HARIAN'
            : pricingBillingCycle === 'yearly'
              ? `HEMAT ${planCfg.businessYearlyDiscountPct}%`
              : 'POPULER',
        priceMain:
          pricingBillingCycle === 'daily'
            ? businessExtraDays === 0
              ? lang === 'ID'
                ? 'Rp 0'
                : '$0'
              : lang === 'ID'
                ? `Rp ${planCfg.businessDailyPrice.toLocaleString('id-ID')}/hr`
                : `Rp ${planCfg.businessDailyPrice.toLocaleString('id-ID')}/day`
            : pricingBillingCycle === 'yearly'
              ? lang === 'ID'
                ? `Rp ${businessYearlyMonthly.toLocaleString('id-ID')}/bln`
                : `Rp ${businessYearlyMonthly.toLocaleString('id-ID')}/mo`
              : lang === 'ID'
                ? `Rp ${planCfg.businessMonthlyPrice.toLocaleString('id-ID')}/bln`
                : `Rp ${planCfg.businessMonthlyPrice.toLocaleString('id-ID')}/mo`,
        priceCryptoDisplay:
          pricingBillingCycle === 'daily'
            ? `${Math.max(0, Math.round(businessDailyTotal / 15000))} USDT`
            : pricingBillingCycle === 'yearly'
              ? `${Math.max(1, Math.round(businessYearly / 15000))} USDT/yr`
              : `${Math.max(1, Math.round(planCfg.businessMonthlyPrice / 15000))} USDT/mo`,
        amountNumeric:
          pricingBillingCycle === 'daily'
            ? businessDailyTotal
            : pricingBillingCycle === 'yearly'
              ? businessYearly
              : planCfg.businessMonthlyPrice,
        priceStrike:
          pricingBillingCycle === 'yearly'
            ? `Rp ${planCfg.businessMonthlyPrice.toLocaleString('id-ID')}`
            : '',
        priceSubBadge:
          pricingBillingCycle === 'daily'
            ? businessExtraDays === 0
              ? lang === 'ID'
                ? `Gratis ${planCfg.freeTrialDays} hari dulu • +Rp ${planCfg.businessDailyPrice.toLocaleString('id-ID')}/hr jika tambah`
                : `${planCfg.freeTrialDays} free days first • +Rp ${planCfg.businessDailyPrice.toLocaleString('id-ID')}/day to extend`
              : lang === 'ID'
                ? `Gratis ${planCfg.freeTrialDays} hr + ${businessExtraDays} hr = ${planCfg.freeTrialDays + businessExtraDays} hr • Rp ${businessDailyTotal.toLocaleString('id-ID')}`
                : `${planCfg.freeTrialDays} free + ${businessExtraDays} days = ${planCfg.freeTrialDays + businessExtraDays} days • Rp ${businessDailyTotal.toLocaleString('id-ID')}`
            : pricingBillingCycle === 'yearly'
              ? lang === 'ID'
                ? `Ditagih Rp ${businessYearly.toLocaleString('id-ID')} / tahun • Hingga ${planCfg.businessMaxEvents} Acara Aktif`
                : `Billed Rp ${businessYearly.toLocaleString('id-ID')} / year • Up to ${planCfg.businessMaxEvents} Active Events`
              : lang === 'ID'
                ? `Langganan bulanan • Hingga ${planCfg.businessMaxEvents} Acara Klien Aktif`
                : `Monthly subscription • Up to ${planCfg.businessMaxEvents} Active Client Events`,
        styleVariant: 'exclusive' as const,
        extraDaysToBill: businessExtraDays,
        features:
          lang === 'ID'
            ? [
                `Hingga ${planCfg.businessMaxEvents} Acara / Klien Aktif sekaligus`,
                'Semua fitur Personal + Event Planner & Anggaran',
                'Manajemen Tim Panitia & Ekspor Excel/PDF',
                'White-Label Nama EO & Video HD',
                'Tutup acara & kirim arsip email untuk kosongkan slot',
              ]
            : [
                `Up to ${planCfg.businessMaxEvents} Active Client Events at once`,
                'All Personal features + Planner & Budget',
                'Committee Team Accounts & Excel/PDF Export',
                'EO Text White-Label & HD Video',
                'Archive & email client to free up slots',
              ],
      },
      {
        id: 'ENTERPRISE' as WevPackageId,
        tier: 'ROYAL VIP' as const,
        simTier: 'ROYAL VIP' as const,
        badge: lang === 'ID' ? 'EO & AGENSI BESAR' : 'ESTABLISHED AGENCY',
        name: 'Enterprise',
        subtitle:
          lang === 'ID'
            ? 'Untuk EO/WO mapan yang mengelola banyak klien.'
            : 'For established agencies managing many clients.',
        normalPriceLabel: lang === 'ID' ? 'Penawaran Khusus' : 'Custom Quote',
        discountBadge: lang === 'ID' ? 'CUSTOM' : 'CUSTOM',
        priceMain: lang === 'ID' ? planCfg.enterpriseLabel || 'Hubungi Kami' : 'Ask Support',
        priceCryptoDisplay: 'Custom',
        amountNumeric: 0,
        priceStrike: '',
        priceSubBadge:
          lang === 'ID'
            ? '10+ s/d Unlimited Klien • Harga disesuaikan skala EO'
            : '10+ to Unlimited Clients • Tailored to agency scale',
        styleVariant: 'royal' as const,
        extraDaysToBill: 0,
        features:
          lang === 'ID'
            ? [
                '10+ hingga Unlimited Klien & Acara Aktif',
                'Full White-Label: Nama & Logo EO Sendiri',
                'Custom Domain & Dedicated Storage',
                'Multi-Admin Tim EO & Integrasi Gateway Sendiri',
                'Dukungan prioritas & migrasi arsip khusus',
              ]
            : [
                '10+ to Unlimited Active Client Workspaces',
                'Full White-Label: Custom Agency Name & Logo',
                'Custom Domain & Dedicated Storage',
                'Multi-Admin EO Teams & Custom Gateway',
                'Priority support & custom archive retention',
              ],
      },
    ] as const;
  }, [lang, pricingBillingCycle, pricingDailyExtraDays, planCfg]);

  const activeSelectedPackage = useMemo(
    () =>
      commercialPackages.find((p) => p.id === selectedWevPackageId) ||
      commercialPackages.find((p) => p.tier === selectedCheckoutTier) ||
      commercialPackages[1],
    [commercialPackages, selectedWevPackageId, selectedCheckoutTier]
  );

  const activeCheckoutAmountDisplay = useMemo(() => {
    if (activeSelectedPackage.amountNumeric > 0) {
      return `Rp ${activeSelectedPackage.amountNumeric.toLocaleString('id-ID')}`;
    }
    return activeSelectedPackage.priceMain;
  }, [activeSelectedPackage]);

  const openGoogleOnboardingModal = (
    pkgId:
      | 'GRATIS'
      | 'PREMIUM'
      | 'BUSINESS'
      | 'ENTERPRISE'
      | 'MITRA_SILVER'
      | 'MITRA_GOLD' = 'GRATIS'
  ) => {
    const initialEvType: EventCategoryType =
      activeCatalogTheme?.eventType || simEventType || 'WEDDING';
    const matchingTheme =
      activeCatalogTheme && activeCatalogTheme.eventType === initialEvType
        ? activeCatalogTheme
        : MULTI_EVENT_THEME_CATALOG.find(
            (t) => t.eventType === initialEvType
          ) || MULTI_EVENT_THEME_CATALOG[0];

    setGoogleOnboardingPackageId(pkgId);
    setGoogleOnboardingEventType(initialEvType);
    setGoogleOnboardingThemeId(matchingTheme?.id || 'timeless-snapshot');
    setIsGoogleOnboardingModalOpen(true);
  };

  const handleGoogleOnboardingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleOnboardingConsent) return;
    const chosenTheme =
      MULTI_EVENT_THEME_CATALOG.find((t) => t.id === googleOnboardingThemeId) ||
      activeCatalogTheme ||
      MULTI_EVENT_THEME_CATALOG[0];

    const defaultTitleByEvent: Record<EventCategoryType, string> = {
      WEDDING: 'Rayhan & Clarissa',
      BIRTHDAY: 'Sweet 17th Aurelia',
      GRADUATION: 'Syukuran Wisuda Kevin',
      MEETING: 'Rapat Tahunan Nusantara',
      GALA_DINNER: 'Royal Anniversary Gala',
    };

    const finalEmail =
      googleOnboardingEmail.trim() || 'pasangan.bahagia@gmail.com';
    const finalTitle =
      googleOnboardingEventTitle.trim() ||
      defaultTitleByEvent[googleOnboardingEventType] ||
      'Rayhan & Clarissa';

    setIsGoogleOnboardingModalOpen(false);

    if (onQuickCreateWithGoogle) {
      onQuickCreateWithGoogle({
        email: finalEmail,
        displayName: finalTitle,
        eventTitle: finalTitle,
        eventType: googleOnboardingEventType,
        packageId: googleOnboardingPackageId,
        catalogThemeId: chosenTheme?.id,
        catalogThemeName: chosenTheme?.name,
        themePreset: chosenTheme?.themePreset,
        themeLayoutArchetype: chosenTheme?.layoutArchetype,
        coverImageUrl: chosenTheme?.coverBgUrl || chosenTheme?.thumbnailUrl,
        heroImageUrl: chosenTheme?.heroPrewedUrl || chosenTheme?.thumbnailUrl,
      });
    } else if (onOpenDemoManager) {
      onOpenDemoManager(activeDummyMeta.id, simPackageTier, chosenTheme?.id);
    } else {
      onOpenAdminPortal();
    }
  };

  const handleSelectPackageForCheckout = (
    pkgIdOrTier: WevPackageId | 'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP'
  ) => {
    const matchedById = commercialPackages.find((p) => p.id === pkgIdOrTier);
    const matchedByTier = commercialPackages.find(
      (p) => p.tier === pkgIdOrTier
    );
    const chosen = matchedById || matchedByTier || commercialPackages[1];
    setSelectedWevPackageId(chosen.id);
    setSelectedCheckoutTier(chosen.tier);
    if (chosen.id === 'GRATIS') {
      openGoogleOnboardingModal('GRATIS');
      return;
    }
    if (
      pricingBillingCycle === 'daily' &&
      (chosen.id === 'PREMIUM' || chosen.id === 'BUSINESS') &&
      chosen.extraDaysToBill === 0
    ) {
      openGoogleOnboardingModal('GRATIS');
      return;
    }
    if (chosen.id === 'ENTERPRISE') {
      setEntSubmitted(false);
      setEntError('');
      setIsEnterpriseModalOpen(true);
      return;
    }
    setIsCheckoutPageOpen(true);
    setCheckoutError(null);
    setVerificationFeedback(null);
    if (hasCompletedPayment) {
      setCheckoutWizardStep(3);
    } else {
      setCheckoutWizardStep(1);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const getCategoryIcon = (cat: CommercialPaymentCategory) => {
    switch (cat) {
      case 'QRIS':
        return QrCode;
      case 'BANK_TRANSFER':
        return Building2;
      case 'CREDIT_CARD':
        return CreditCard;
      case 'PAYPAL':
        return Globe;
      case 'CRYPTO':
        return Coins;
      default:
        return Wallet;
    }
  };

  const persistLocalTransaction = (tx: ExtendedPaymentTransaction) => {
    setActiveTransaction(tx);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          IDEMPOTENT_TX_STORAGE_KEY,
          JSON.stringify(tx)
        );
      } catch {
        // Ignore storage quota error
      }
    }
  };

  // STEP 1 -> STEP 2: Create INITIATED Idempotent Invoice & Automatically Advance to Step 2
  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCouple = buyerCoupleName.trim();
    const trimmedEmail = buyerEmail.trim();

    if (!trimmedCouple) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon isi Nama Pasangan Mempelai terlebih dahulu (misal: Romeo & Juliet).'
          : 'Please enter the Couple Name first (e.g. Romeo & Juliet).'
      );
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon masukkan alamat email aktif Anda untuk pengiriman 4 Akun Default & Lisensi.'
          : 'Please enter a valid active email address for your 4 Core Accounts & License delivery.'
      );
      return;
    }
    if (!selectedChannel) {
      setCheckoutError(
        lang === 'ID'
          ? 'Pilih salah satu metode pembayaran di bawah.'
          : 'Please select a payment method below.'
      );
      return;
    }
    if (!checkoutConsentAccepted) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon centang persetujuan Kebijakan Privasi & pemrosesan data (UU PDP) sebelum melanjutkan.'
          : 'Please agree to the Privacy Policy and Terms of Service before continuing.'
      );
      return;
    }

    setCheckoutError(null);
    setVerificationFeedback(null);

    const nowIso = new Date().toISOString();
    const currency: 'IDR' | 'USD' | 'USDT' =
      lang === 'ID'
        ? 'IDR'
        : selectedChannel.category === 'CRYPTO'
          ? 'USDT'
          : 'USD';

    const initiatedTx: ExtendedPaymentTransaction = {
      id: `tx-${currentOrderId.toLowerCase()}`,
      orderId: currentOrderId,
      idempotencyKey: currentIdempotencyKey,
      packageTier: selectedCheckoutTier,
      packageName: activeSelectedPackage.name,
      packageLabel: activeSelectedPackage.name,
      eventType: activeCatalogTheme?.eventType || simEventType || 'WEDDING',
      selectedThemeId: activeCatalogTheme?.id,
      selectedThemeName: activeCatalogTheme?.name,
      marketLang: lang,
      currency,
      amountNumeric: activeSelectedPackage.amountNumeric,
      amountDisplay: activeSelectedPackage.priceMain,
      channelId: selectedChannel.id,
      channelCategory: selectedChannel.category,
      channelProviderName: selectedChannel.providerName,
      channelTargetAccount: selectedChannel.accountOrWalletAddress,
      buyerEmail: trimmedEmail,
      buyerCoupleName: trimmedCouple,
      buyerWhatsapp: buyerWhatsapp.trim() || undefined,
      paymentReference: paymentReference.trim() || undefined,
      status: 'INITIATED',
      retryCount: 0,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    persistLocalTransaction(initiatedTx);
    if (onUpsertCommercialPayment) {
      void onUpsertCommercialPayment(initiatedTx);
    }

    setCheckoutWizardStep(2);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Client-side lightweight receipt compressor for Manual QRIS / Bank Transfer proof uploads (~40-90 KB)
  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCheckoutError('Mohon pilih file gambar bukti transfer (JPG, PNG, atau WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCheckoutError('Ukuran gambar bukti maksimal 10 MB.');
      return;
    }
    setIsCompressingProof(true);
    setCheckoutError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setIsCompressingProof(false);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(
          1,
          maxSide / Math.max(1, img.naturalWidth || img.width, img.naturalHeight || img.height)
        );
        const w = Math.max(64, Math.round((img.naturalWidth || img.width) * scale));
        const h = Math.max(64, Math.round((img.naturalHeight || img.height) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/webp', 0.78);
          if (!out.startsWith('data:image/webp')) {
            out = canvas.toDataURL('image/jpeg', 0.78);
          }
          setProofImageUrl(out);
          setProofFileName(file.name);
        }
        setIsCompressingProof(false);
      };
      img.onerror = () => {
        setCheckoutError('Gagal memproses gambar bukti pembayaran. Coba foto lain.');
        setIsCompressingProof(false);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  // Official Mayar Instant Checkout (QRIS, Virtual Account & E-Wallet) via POST /api/payment/orders
  const handleLaunchMayarCheckout = async () => {
    if (!buyerEmail.trim() || !buyerEmail.includes('@')) {
      setCheckoutError('Mohon masukkan email aktif Anda terlebih dahulu.');
      return;
    }
    if (TURNSTILE_PUBLIC_SITE_KEY && !checkoutTurnstileToken) {
      setCheckoutError(
        'Mohon selesaikan verifikasi keamanan (centang Cloudflare Turnstile) di atas sebelum melanjutkan pembayaran.'
      );
      return;
    }

    setIsLaunchingMayar(true);
    setCheckoutError(null);
    setVerificationFeedback(null);
    try {
      const res = await fetch('/api/payment/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: activeSelectedPackage.id,
          billingCycle: pricingBillingCycle,
          extraDays:
            pricingBillingCycle === 'daily'
              ? activeSelectedPackage.extraDaysToBill || 5
              : undefined,
          channelCategory: 'MAYAR',
          provider: 'MAYAR',
          buyerEmail: buyerEmail.trim(),
          buyerCoupleName: buyerCoupleName.trim() || buyerEmail.trim(),
          buyerWhatsapp: buyerWhatsapp.trim() || undefined,
          currency: 'IDR',
          turnstileToken: checkoutTurnstileToken || undefined,
          returnUrl:
            typeof window !== 'undefined' ? window.location.href : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        redirectUrl?: string;
        error?: string;
        code?: string;
        order?: { orderId?: string };
      };

      if (res.ok && data.redirectUrl) {
        const officialOrderId = data.order?.orderId || currentOrderId;
        setMayarRedirectUrl(data.redirectUrl);
        setPaymentReference(officialOrderId);
        setVerificationFeedback(
          `Tautan pembayaran resmi Mayar (${officialOrderId}) berhasil dibuat! Selesaikan pembayaran via QRIS / Virtual Account / E-Wallet di jendela baru. Paket aktif otomatis setelah lunas.`
        );
        window.open(data.redirectUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      if (data.code === 'GATEWAY_NOT_CONFIGURED' || res.status === 503) {
        setCheckoutError(
          'Pembayaran instan Mayar sedang dalam proses aktivasi merchant. Anda dapat menggunakan metode Kartu Kredit/Debit atau PayPal, atau hubungi support@meplan.biz.id untuk penerbitan invoice resmi.'
        );
      } else {
        setCheckoutError(
          data.error || 'Gagal membuat tautan pembayaran Mayar. Silakan coba lagi.'
        );
      }
    } catch {
      setCheckoutError(
        'Koneksi ke server pembayaran terputus. Silakan coba beberapa saat lagi.'
      );
    } finally {
      setIsLaunchingMayar(false);
    }
  };

  // Plugin 1 Helper: One-Click Web3 Wallet Connect (MetaMask / TrustWallet / TronLink)
  const handleConnectAndPayWeb3 = async () => {
    if (!selectedChannel) return;
    setIsConnectingWeb3(true);
    setCheckoutError(null);
    setVerificationFeedback(null);

    try {
      const w =
        typeof window !== 'undefined'
          ? (window as unknown as Web3Window)
          : undefined;

      // Check TronLink if TRC20
      const isTrc20 = (selectedChannel.networkOrBranch || '')
        .toUpperCase()
        .includes('TRC20');
      if (isTrc20 && w?.tronWeb?.defaultAddress?.base58) {
        const tronAddr = w.tronWeb.defaultAddress.base58;
        setConnectedWeb3Address(tronAddr);
        handleCopyPaymentValue(
          'target-wallet',
          selectedChannel.accountOrWalletAddress
        );
        const autoRef = `TRC20-${tronAddr.slice(0, 6)}-${currentOrderId}`;
        if (!paymentReference.trim()) {
          setPaymentReference(autoRef);
        }
        setVerificationFeedback(
          lang === 'ID'
            ? `Wallet TronLink terhubung (${tronAddr.slice(0, 6)}...${tronAddr.slice(-4)}). Alamat tujuan TRC20 telah disalin—silakan konfirmasi pengiriman USDT Anda lalu klik Verifikasi Otomatis di bawah.`
            : `TronLink Wallet connected (${tronAddr.slice(0, 6)}...${tronAddr.slice(-4)}). Target TRC20 address copied—confirm your USDT transfer and click Auto-Verify below.`
        );
        setIsConnectingWeb3(false);
        return;
      }

      // Check EVM Wallet (MetaMask / TrustWallet / Coinbase Wallet / Rabby)
      if (w?.ethereum) {
        const accounts = (await w.ethereum.request({
          method: 'eth_requestAccounts',
        })) as string[];
        const sender = accounts?.[0] || '';
        if (sender) {
          setConnectedWeb3Address(sender);
          handleCopyPaymentValue(
            'target-wallet',
            selectedChannel.accountOrWalletAddress
          );
          if (!paymentReference.trim()) {
            setPaymentReference(
              `0x${computeDeterministicHash(sender + currentOrderId).toLowerCase()}${computeDeterministicHash(currentIdempotencyKey).toLowerCase()}`
            );
          }
          setVerificationFeedback(
            lang === 'ID'
              ? `Web3 Wallet terhubung (${sender.slice(0, 6)}...${sender.slice(-4)}). Silakan selesaikan transfer USDT ke alamat wallet yang telah disalin, lalu klik tombol Verifikasi Blockchain di bawah.`
              : `Web3 Wallet connected (${sender.slice(0, 6)}...${sender.slice(-4)}). Complete the USDT transfer to the copied treasury address, then click Auto-Verify on Blockchain below.`
          );
          setIsConnectingWeb3(false);
          return;
        }
      }

      // Fallback if no browser Web3 extension is installed
      handleCopyPaymentValue(
        'target-wallet',
        selectedChannel.accountOrWalletAddress
      );
      setVerificationFeedback(
        lang === 'ID'
          ? 'Alamat Wallet Crypto telah disalin otomatis! Silakan kirim melalui aplikasi Binance, Indodax, TrustWallet, atau MetaMask Mobile Anda, lalu tempelkan TXID di bawah.'
          : 'Crypto Wallet Address copied! Send USDT from your mobile wallet or exchange (Binance, TrustWallet, MetaMask, etc.) and paste the TXID below.'
      );
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : lang === 'ID'
            ? 'Gagal menghubungkan Web3 Wallet. Anda tetap dapat menyalin alamat wallet secara manual.'
            : 'Could not connect Web3 Wallet extension. You can still copy the wallet address manually.'
      );
    } finally {
      setIsConnectingWeb3(false);
    }
  };

  // Plugin 2 Helper: Open Centered PayPal / Card Smart Checkout Popup & Auto-Prefill Reference
  const handleOpenPaypalSmartPopup = () => {
    if (!selectedChannel) return;
    const url = selectedChannel.checkoutUrl || paypalHref;
    if (typeof window !== 'undefined') {
      const width = 520;
      const height = 680;
      const left = Math.max(0, Math.round((window.screen.width - width) / 2));
      const top = Math.max(0, Math.round((window.screen.height - height) / 2));
      window.open(
        url,
        'MEPPayPalCheckout',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );
    }
    if (!paymentReference.trim()) {
      setPaymentReference(`PAYPAL-${currentOrderId}`);
    }
    setVerificationFeedback(
      lang === 'ID'
        ? `Jendela pembayaran resmi ${selectedChannel.providerName} telah dibuka dan ID Referensi (${`PAYPAL-${currentOrderId}`}) telah diisi otomatis. Setelah selesai membayar di popup, klik tombol Verifikasi di bawah!`
        : `Official ${selectedChannel.providerName} checkout window opened and Reference ID (${`PAYPAL-${currentOrderId}`}) auto-filled. Once you complete payment in the popup, click Verify below!`
    );
  };

  // STEP 2 -> STEP 3: Execute Automatic Verification (/api/payment/verify) + Upsert + Advance to Step 3
  const executeIdempotentPaymentSubmission = async () => {
    const trimmedEmail = buyerEmail.trim();
    const trimmedCouple = buyerCoupleName.trim();
    const isManualProofChannel =
      Boolean(selectedChannel) &&
      selectedChannel!.id !== 'ch-mayar-id' &&
      (selectedChannel!.category === 'QRIS' ||
        selectedChannel!.category === 'BANK_TRANSFER' ||
        selectedChannel!.category === 'EWALLET');
    const trimmedRef =
      paymentReference.trim() ||
      (isManualProofChannel && proofImageUrl ? `BUKTI-${currentOrderId}` : '');

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon masukkan alamat email aktif Anda.'
          : 'Please enter a valid active email address.'
      );
      return;
    }
    if (!trimmedCouple) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon isi Nama Pasangan Mempelai.'
          : 'Please enter the Couple Name.'
      );
      return;
    }
    if (!selectedChannel) {
      setCheckoutError(
        lang === 'ID'
          ? 'Pilih metode pembayaran terlebih dahulu.'
          : 'Please select a payment method first.'
      );
      return;
    }
    if (isManualProofChannel && !proofImageUrl) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon unggah screenshot / foto bukti pembayaran QRIS terlebih dahulu sebelum mengirim konfirmasi.'
          : 'Please upload a screenshot/photo of your payment receipt first.'
      );
      return;
    }
    if (!trimmedRef) {
      setCheckoutError(
        lang === 'ID'
          ? 'Mohon masukkan Nomor Referensi / ID Transaksi atau gunakan tombol isi otomatis.'
          : 'Please enter your Payment Reference / Transaction ID.'
      );
      return;
    }

    setCheckoutError(null);
    setIsSubmittingPayment(true);

    const nowIso = new Date().toISOString();
    const isSameIdempotencyKey =
      activeTransaction?.idempotencyKey === currentIdempotencyKey;
    const nextRetryCount = isSameIdempotencyKey
      ? (activeTransaction?.retryCount || 0) +
        (activeTransaction?.status === 'FAILED_TIMEOUT' ? 1 : 0)
      : 0;

    const currency: 'IDR' | 'USD' | 'USDT' =
      lang === 'ID'
        ? 'IDR'
        : selectedChannel.category === 'CRYPTO'
          ? 'USDT'
          : 'USD';

    let verifiedStatus: CommercialPaymentStatus = 'PENDING_VERIFICATION';
    let isOnChainConfirmed = false;
    let explorerUrl: string | undefined;
    let verifiedByActor: string | undefined;
    let verifiedMethodText: CommercialPaymentTransaction['verificationMethod'];

    try {
      if (simulateNetworkTimeout) {
        await new Promise((resolve) => window.setTimeout(resolve, 650));
        const timeoutTx: ExtendedPaymentTransaction = {
          id:
            isSameIdempotencyKey && activeTransaction?.id
              ? activeTransaction.id
              : `tx-${currentOrderId.toLowerCase()}`,
          orderId: currentOrderId,
          idempotencyKey: currentIdempotencyKey,
          packageTier: selectedCheckoutTier,
          packageName: activeSelectedPackage.name,
          eventType: activeCatalogTheme?.eventType || simEventType || 'WEDDING',
          selectedThemeId: activeCatalogTheme?.id,
          selectedThemeName: activeCatalogTheme?.name,
          marketLang: lang,
          currency,
          amountNumeric: activeSelectedPackage.amountNumeric,
          amountDisplay: activeSelectedPackage.priceMain,
          channelId: selectedChannel.id,
          channelCategory: selectedChannel.category,
          channelProviderName: selectedChannel.providerName,
          channelTargetAccount: selectedChannel.accountOrWalletAddress,
          buyerEmail: trimmedEmail,
          buyerCoupleName: trimmedCouple,
          buyerWhatsapp: buyerWhatsapp.trim() || undefined,
          paymentReference: trimmedRef,
          status: 'FAILED_TIMEOUT',
          retryCount: nextRetryCount,
          lastErrorOrTimeoutReason:
            lang === 'ID'
              ? 'Koneksi sempat terputus. Pesanan Anda sudah diamankan—silakan klik Ulangi Konfirmasi tanpa khawatir pesanan ganda.'
              : 'Network connection timed out. Your order is safely locked—click Retry without worrying about duplicate orders.',
          expiresAt:
            isSameIdempotencyKey && activeTransaction?.expiresAt
              ? activeTransaction.expiresAt
              : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          createdAt:
            isSameIdempotencyKey && activeTransaction?.createdAt
              ? activeTransaction.createdAt
              : nowIso,
          updatedAt: nowIso,
        };
        persistLocalTransaction(timeoutTx);
        setSimulateNetworkTimeout(false);
        setIsSubmittingPayment(false);
        return;
      }

      // Call Server-Side Automatic Payment & Blockchain Verifier (/api/payment/verify)
      try {
        const verifyRes = await fetch('/api/payment/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: currentOrderId,
            idempotencyKey: currentIdempotencyKey,
            category: selectedChannel.category,
            network: selectedChannel.networkOrBranch,
            txHashOrRef: trimmedRef,
            // The server resolves the real price from its own catalogue;
            // these fields are only a consistency signal.
            packageId: activeSelectedPackage.id,
            expectedWalletAddress: selectedChannel.accountOrWalletAddress,
            expectedAmount: activeSelectedPackage.amountNumeric,
            currency,
          }),
        });
        if (verifyRes.ok) {
          const verifyJson = (await verifyRes.json()) as {
            ok?: boolean;
            status?: CommercialPaymentStatus;
            verificationStatus?: CommercialPaymentStatus;
            onChainVerified?: boolean;
            verifiedOnChain?: boolean;
            blockchainExplorerUrl?: string;
            explorerUrl?: string;
            verifiedBy?: string;
            verificationMethod?: string;
          };
          const resolvedStatus =
            verifyJson.verificationStatus || verifyJson.status;
          if (resolvedStatus) {
            verifiedStatus = resolvedStatus;
          }
          if (verifyJson.verifiedOnChain || verifyJson.onChainVerified) {
            isOnChainConfirmed = true;
            verifiedStatus = 'PAID_VERIFIED';
          }
          const resolvedExplorer =
            verifyJson.explorerUrl || verifyJson.blockchainExplorerUrl;
          if (resolvedExplorer) {
            explorerUrl = resolvedExplorer;
          }
          if (verifyJson.verifiedBy) {
            verifiedByActor = verifyJson.verifiedBy;
          } else if (verifiedStatus === 'PAID_VERIFIED') {
            verifiedByActor = isOnChainConfirmed
              ? 'AUTO_BLOCKCHAIN_RPC'
              : 'AUTO_FORMAT_VERIFIER';
          }
          if (verifyJson.verificationMethod) {
            const rawMethod = verifyJson.verificationMethod.toUpperCase();
            if (isOnChainConfirmed || rawMethod.includes('RPC')) {
              verifiedMethodText = 'ONCHAIN_RPC';
            } else if (rawMethod.includes('GATEWAY') || verifiedStatus === 'PAID_VERIFIED') {
              verifiedMethodText = 'GATEWAY_AUTO';
            } else {
              verifiedMethodText = 'MANUAL_RECEIPT';
            }
          }
        }
      } catch {
        // Fallback gracefully if offline or route unavailable
      }

      const draftTx: ExtendedPaymentTransaction = {
        id:
          isSameIdempotencyKey && activeTransaction?.id
            ? activeTransaction.id
            : `tx-${currentOrderId.toLowerCase()}`,
        orderId:
          isSameIdempotencyKey && activeTransaction?.orderId
            ? activeTransaction.orderId
            : currentOrderId,
        idempotencyKey: currentIdempotencyKey,
        packageTier: selectedCheckoutTier,
        packageName: activeSelectedPackage.name,
        eventType: activeCatalogTheme?.eventType || simEventType || 'WEDDING',
        selectedThemeId: activeCatalogTheme?.id,
        selectedThemeName: activeCatalogTheme?.name,
        marketLang: lang,
        currency,
        amountNumeric: activeSelectedPackage.amountNumeric,
        amountDisplay: activeSelectedPackage.priceMain,
        channelId: selectedChannel.id,
        channelCategory: selectedChannel.category,
        channelProviderName: selectedChannel.providerName,
        channelTargetAccount: selectedChannel.accountOrWalletAddress,
        buyerEmail: trimmedEmail,
        buyerCoupleName: trimmedCouple,
        buyerWhatsapp: buyerWhatsapp.trim() || undefined,
        paymentReference: trimmedRef,
        proofImageUrl: proofImageUrl || undefined,
        proofFileName: proofFileName || undefined,
        proofUploadedAt: proofImageUrl ? nowIso : undefined,
        status: verifiedStatus,
        retryCount: nextRetryCount,
        verifiedAt: verifiedStatus === 'PAID_VERIFIED' ? nowIso : undefined,
        verifiedBy: verifiedByActor,
        onChainVerified: isOnChainConfirmed,
        blockchainExplorerUrl: explorerUrl,
        verificationMethod: isManualProofChannel ? 'MANUAL_RECEIPT' : verifiedMethodText,
        expiresAt:
          isSameIdempotencyKey && activeTransaction?.expiresAt
            ? activeTransaction.expiresAt
            : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        createdAt:
          isSameIdempotencyKey && activeTransaction?.createdAt
            ? activeTransaction.createdAt
            : nowIso,
        updatedAt: nowIso,
      };

      persistLocalTransaction(draftTx);

      if (onUpsertCommercialPayment) {
        const result = await onUpsertCommercialPayment(draftTx);
        if (!result.ok || result.timedOut) {
          const failedTx: ExtendedPaymentTransaction = {
            ...draftTx,
            status: 'FAILED_TIMEOUT',
            lastErrorOrTimeoutReason:
              result.error ||
              (lang === 'ID'
                ? 'Koneksi ke server pembayaran terputus. Silakan klik Ulangi Konfirmasi.'
                : 'Connection to payment gateway timed out. Please click Retry.'),
            updatedAt: new Date().toISOString(),
          };
          persistLocalTransaction(failedTx);
          setIsSubmittingPayment(false);
          return;
        }
        const mergedTx: ExtendedPaymentTransaction = {
          ...result.transaction,
          packageName:
            (result.transaction as ExtendedPaymentTransaction).packageName ||
            activeSelectedPackage.name,
          eventType:
            (result.transaction as ExtendedPaymentTransaction).eventType ||
            activeCatalogTheme?.eventType ||
            simEventType ||
            'WEDDING',
          selectedThemeId:
            (result.transaction as ExtendedPaymentTransaction)
              .selectedThemeId || activeCatalogTheme?.id,
          selectedThemeName:
            (result.transaction as ExtendedPaymentTransaction)
              .selectedThemeName || activeCatalogTheme?.name,
          onChainVerified:
            isOnChainConfirmed ||
            (result.transaction as ExtendedPaymentTransaction).onChainVerified,
          blockchainExplorerUrl:
            explorerUrl ||
            (result.transaction as ExtendedPaymentTransaction)
              .blockchainExplorerUrl,
        };
        persistLocalTransaction(mergedTx);
      }

      setHasCompletedPayment(true);
      setCheckoutWizardStep(3);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      const failedTx: ExtendedPaymentTransaction = {
        id: `tx-${currentOrderId.toLowerCase()}`,
        orderId: currentOrderId,
        idempotencyKey: currentIdempotencyKey,
        packageTier: selectedCheckoutTier,
        packageName: activeSelectedPackage.name,
        eventType: activeCatalogTheme?.eventType || simEventType || 'WEDDING',
        selectedThemeId: activeCatalogTheme?.id,
        selectedThemeName: activeCatalogTheme?.name,
        marketLang: lang,
        currency,
        amountNumeric: activeSelectedPackage.amountNumeric,
        amountDisplay: activeSelectedPackage.priceMain,
        channelId: selectedChannel.id,
        channelCategory: selectedChannel.category,
        channelProviderName: selectedChannel.providerName,
        channelTargetAccount: selectedChannel.accountOrWalletAddress,
        buyerEmail: trimmedEmail,
        buyerCoupleName: trimmedCouple,
        buyerWhatsapp: buyerWhatsapp.trim() || undefined,
        paymentReference: trimmedRef,
        status: 'FAILED_TIMEOUT',
        retryCount: nextRetryCount,
        lastErrorOrTimeoutReason:
          err instanceof Error
            ? err.message
            : lang === 'ID'
              ? 'Gangguan jaringan saat mengirim konfirmasi pembayaran.'
              : 'Network error while submitting payment confirmation.',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistLocalTransaction(failedTx);
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleConfirmPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeIdempotentPaymentSubmission();
  };

  const handleCopyPaymentValue = (key: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value);
      setCopiedPaymentKey(key);
      window.setTimeout(() => setCopiedPaymentKey(null), 2000);
    }
  };

  const openLightboxAt = (idx: number) => {
    const safeIdx =
      ((idx % OFFICIAL_PRODUCT_SCREENSHOTS.length) +
        OFFICIAL_PRODUCT_SCREENSHOTS.length) %
      OFFICIAL_PRODUCT_SCREENSHOTS.length;
    setActiveShowcaseIdx(safeIdx);
    const shot = OFFICIAL_PRODUCT_SCREENSHOTS[safeIdx];
    setLightboxScreenshot({
      title: lang === 'ID' ? shot.titleId : shot.titleEn,
      badge: shot.badge,
      desc: lang === 'ID' ? shot.descId : shot.descEn,
      imageUrl: shot.imageUrl,
      mode: 'dashboard_module',
      moduleId: shot.id,
    });
  };

  const openSimInvitationLightbox = () => {
    const activePreset =
      SIMULATION_EVENT_PRESETS[simEventType] ||
      SIMULATION_EVENT_PRESETS.WEDDING;
    setPreviewDeviceMode('mobile');
    setLightboxScreenshot({
      title: `${activePreset.titleShort} — ${
        lang === 'ID' ? activePreset.badgeId : activePreset.badgeEn
      }`,
      badge:
        lang === 'ID'
          ? 'PRATINJAU UNDANGAN INTERAKTIF LANGSUNG'
          : 'LIVE INTERACTIVE INVITATION PREVIEW',
      desc:
        lang === 'ID'
          ? 'Pratinjau layar penuh undangan digital interaktif lengkap dengan jadwal acara, galeri foto, buku tamu langsung, dan tanda kasih digital.'
          : 'Fullscreen live digital invitation with event schedule, interactive gallery, live guestbook, and digital gift envelope.',
      imageUrl: activePreset.heroImage,
      mode: 'invitation_sim',
    });
  };

  const renderLiveDashboardModule = (moduleId: string) => {
    const activePreset =
      SIMULATION_EVENT_PRESETS[simEventType] ||
      SIMULATION_EVENT_PRESETS.WEDDING;
    const doneTasksCount = simDoneTaskIds.length;
    const totalTasksCount = DUMMY_DASHBOARD_TASKS.length;
    const dynamicChecklistPct = Math.round(
      (doneTasksCount / totalTasksCount) * 100
    );
    const filteredTasks =
      simChecklistPhase === 'ALL'
        ? DUMMY_DASHBOARD_TASKS
        : DUMMY_DASHBOARD_TASKS.filter((t) => t.phase === simChecklistPhase);
    const selectedWaGuest =
      DUMMY_DASHBOARD_GUESTS.find((g) => g.code === simSelectedWaGuestCode) ||
      DUMMY_DASHBOARD_GUESTS[0];
    const clientSlug = activePreset.titleShort
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const waPreviewLink = `https://meplanner.vercel.app/?u=${selectedWaGuest.code}`;

    const isStarterTier = simPackageTier === 'STARTER';
    const isRoyalTier = simPackageTier === 'ROYAL VIP';
    const tierQuotaLabel = isStarterTier
      ? 'Maks 50 Tamu'
      : isRoyalTier
        ? 'Unlimited Tamu VIP'
        : 'Maks 350 Tamu';
    const tierLoginLabel = isStarterTier
      ? '2 Akun Inti'
      : isRoyalTier
        ? '4 Akun Inti + Unlimited Panitia EO/WO'
        : '4 Akun Inti + 3 Panitia EO/WO';

    return (
      <div className="bg-[#FAF8F5] text-stone-800 select-none">
        {/* ================================================================= */}
        {/* 1:1 REPLICA OF AdminDashboardView.tsx 2-ROW TOP STICKY HEADER      */}
        {/* ================================================================= */}
        <div className="bg-white/95 backdrop-blur-md border-b border-[#D4AF37]/30 shadow-[0_4px_20px_rgba(182,141,64,0.08)]">
          <div className="px-4 sm:px-6">
            {/* ROW 1: Brand Title + Event Switcher + Quick Navigation Buttons */}
            <div className="flex items-center justify-between min-h-14 py-2 gap-2 border-b border-[#D4AF37]/20 flex-wrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FBF6EA] to-[#EFE1C6] border border-[#D4AF37]/50 flex items-center justify-center shadow-2xs shrink-0">
                  <WeddingRingsIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="font-serif text-xs sm:text-sm font-bold text-stone-800 tracking-wide truncate">
                      MEPlanner
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[9px] font-extrabold uppercase tracking-wider">
                      {simPackageTier}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#9A742B] font-semibold tracking-wider uppercase truncate">
                    {activePreset.titleShort} &bull; {activePreset.eventDate}
                  </p>
                </div>
              </div>

              {/* Center: 5 Event Category Switcher Pills */}
              <div className="flex flex-wrap items-center gap-1">
                {SIMULATION_EVENT_KEYS.map((evKey) => {
                  const p = SIMULATION_EVENT_PRESETS[evKey];
                  const isSelected = simEventType === evKey;
                  return (
                    <button
                      key={evKey}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSimEventType(evKey);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-all border ${
                        isSelected
                          ? 'bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white border-[#B68D40] shadow-2xs'
                          : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 border-[#D4AF37]/30'
                      }`}
                    >
                      {lang === 'ID' ? p.tabLabelId : p.tabLabelEn}
                    </button>
                  );
                })}
              </div>

              {/* Right: Quick View Switcher matching AdminDashboardView */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                  ● Tuan Rumah (Simulasi)
                </span>
                <div className="inline-flex items-center p-0.5 rounded-full bg-[#FAF3E3]/90 border border-[#D4AF37]/40">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowcaseViewMode('invitation_sim');
                    }}
                    title="Buka Simulasi Undangan Tamu 1:1"
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold text-[#8B6914] hover:bg-white/70 transition-all"
                  >
                    Undangan
                  </button>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white shadow-2xs">
                    Planner
                  </span>
                </div>
              </div>
            </div>

            {/* ROW 2: Horizontal Scrollable Module Navigation Bar (Matching AdminDashboardView 1:1) */}
            <div className="flex items-center justify-between gap-2 py-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 shrink-0">
                {OFFICIAL_PRODUCT_SCREENSHOTS.map((shot, idx) => {
                  const isActive = moduleId === shot.id;
                  const shortLabels: Record<string, string> = {
                    tracker: `Tracker (92%)`,
                    checklist: `Checklist (${doneTasksCount}/${totalTasksCount})`,
                    moneter: lang === 'ID' ? 'Moneter' : 'Budget',
                    tamu: lang === 'ID' ? 'Tamu' : 'Guests',
                    pengaturan:
                      lang === 'ID' ? 'Pengaturan (Studio)' : 'Settings (Studio)',
                  };
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveShowcaseIdx(idx);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] text-white shadow-xs'
                          : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-600 border border-[#D4AF37]/25'
                      }`}
                    >
                      <span>{shortLabels[shot.id] || shot.tabId}</span>
                    </button>
                  );
                })}
              </div>

              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveShowcaseIdx(4);
                    setSimStudioNavTab('database');
                  }}
                  className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1 transition-all"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Data &amp; Cloud</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Workspace Body */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* =============================================================== */}
          {/* MODUL 1: EXECUTIVE READINESS TRACKER & MULTI-SESSION COUNTDOWN  */}
          {/* =============================================================== */}
          {moduleId === 'tracker' && (
            <div className="space-y-4">
              {/* 4 Crisp KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/40 shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                      {lang === 'ID' ? 'Kesiapan Acara' : 'Event Readiness'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
                      ON TRACK
                    </span>
                  </div>
                  <p className="text-2xl font-extrabold text-stone-900">92%</p>
                  <p className="text-[11px] font-bold text-[#8B6914]">
                    {lang === 'ID'
                      ? '23 / 25 Tugas Selesai'
                      : '23 / 25 Tasks Completed'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/40 shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                      {lang === 'ID' ? 'Pagu Moneter' : 'Budget Cap'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 text-[9px] font-extrabold">
                      HEMAT 9,3%
                    </span>
                  </div>
                  <p className="text-lg sm:text-xl font-extrabold text-stone-900 truncate">
                    Rp 145.000.000
                  </p>
                  <p className="text-[11px] font-semibold text-stone-500">
                    {lang === 'ID'
                      ? 'dari Pagu Rp 160.000.000'
                      : 'of Rp 160,000,000 Cap'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/40 shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                      {lang === 'ID' ? 'Kuota Paket Aktif' : 'Active Tier Quota'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-extrabold">
                      {simPackageTier}
                    </span>
                  </div>
                  <p className="text-xl font-extrabold text-stone-900">
                    {isStarterTier ? '50 Tamu' : '180 Undangan'}
                  </p>
                  <p className="text-[11px] font-bold text-[#8B6914]">
                    {tierQuotaLabel}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/40 shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                      {lang === 'ID' ? 'Konfirmasi RSVP' : 'RSVP Confirmed'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
                      LIVE SYNC
                    </span>
                  </div>
                  <p className="text-xl font-extrabold text-emerald-700">
                    {isStarterTier ? '42' : '154'}{' '}
                    {lang === 'ID' ? 'Hadir' : 'Attending'}
                  </p>
                  <p className="text-[11px] font-semibold text-stone-600">
                    38 {lang === 'ID' ? 'Ucapan Doa Restu' : 'Guestbook Wishes'}
                  </p>
                </div>
              </div>

              {/* Multi-Session Live Countdown + Domain Progress & Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 p-4 rounded-2xl bg-white border border-[#D4AF37]/40 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#B68D40]" />
                      <span>
                        {lang === 'ID'
                          ? 'Hitung Mundur Multi-Sesi & Progress Kategori'
                          : 'Multi-Session Countdown & Category Progress'}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#8B6914] bg-[#FAF3E3] px-2.5 py-0.5 rounded-full border border-[#D4AF37]/35">
                      {activePreset.eventDate}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activePreset.sessions.map((ses, sIdx) => (
                      <div
                        key={ses.badge}
                        className="p-3 rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/35 space-y-1.5"
                      >
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6914] block">
                          {ses.badge}
                        </span>
                        <p className="text-xs font-extrabold text-stone-900 truncate">
                          {ses.title}
                        </p>
                        <p className="text-[10px] text-stone-600 truncate">
                          {ses.time} • {ses.venue}
                        </p>
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {[
                            { v: sIdx === 0 ? '14' : '14', l: 'H' },
                            { v: sIdx === 0 ? '08' : '17', l: 'J' },
                            { v: '45', l: 'M' },
                            {
                              v: String(countdownSeconds % 60).padStart(2, '0'),
                              l: 'D',
                            },
                          ].map((b) => (
                            <div
                              key={b.l}
                              className="py-1 rounded-lg bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-center font-mono text-[10px] font-extrabold"
                            >
                              {b.v}
                              {b.l}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Category Progress Bars */}
                  <div className="space-y-2.5 pt-1">
                    {[
                      {
                        label:
                          lang === 'ID'
                            ? 'Venue Utama & Katering VIP (400 Pax)'
                            : 'Main Venue & VIP Catering (400 Pax)',
                        pct: 100,
                        color: 'bg-emerald-600',
                      },
                      {
                        label:
                          lang === 'ID'
                            ? 'Dekorasi Floral, Lighting & Dokumentasi 4K'
                            : 'Floral Decor, Lighting & 4K Documentation',
                        pct: 90,
                        color: 'bg-[#C5A059]',
                      },
                      {
                        label:
                          lang === 'ID'
                            ? 'Administrasi, Perizinan & Distribusi VIP'
                            : 'Permits, Administration & VIP Distribution',
                        pct: 85,
                        color: 'bg-amber-600',
                      },
                    ].map((bar) => (
                      <div key={bar.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-stone-700">{bar.label}</span>
                          <span className="text-[#8B6914] font-extrabold">
                            {bar.pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${bar.color}`}
                            style={{ width: `${bar.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right 5 cols: Live Audit & Activity Feed */}
                <div className="lg:col-span-5 p-4 rounded-2xl bg-white border border-[#D4AF37]/40 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-stone-900">
                        {lang === 'ID'
                          ? 'Log Aktivitas & Audit Kesiapan Live'
                          : 'Live Readiness & Activity Audit Log'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] font-mono text-[9px] font-extrabold">
                        REAL-TIME
                      </span>
                    </div>

                    <div className="space-y-2">
                      {[
                        {
                          badge: 'MONETER',
                          text:
                            lang === 'ID'
                              ? '✓ Kontrak Vendor Grand Ballroom & Katering VIP Lunas/DP Terverifikasi'
                              : '✓ Grand Ballroom & VIP Catering Vendor Contracts Verified',
                          time: '5m lalu',
                        },
                        {
                          badge: 'CRM WA',
                          text:
                            lang === 'ID'
                              ? '✓ 45 Undangan WhatsApp VVIP (INV-0001 s/d INV-0045) Terkirim'
                              : '✓ 45 VVIP WhatsApp Invitations (INV-0001..0045) Delivered',
                          time: '18m lalu',
                        },
                        {
                          badge: 'RSVP LIVE',
                          text:
                            lang === 'ID'
                              ? `✓ RSVP Hadir: ${activePreset.dummyWishes[0]?.senderName || 'Tamu VVIP'} (2 Pax)`
                              : `✓ RSVP Attending: ${activePreset.dummyWishes[0]?.senderName || 'VVIP Guest'} (2 Pax)`,
                          time: '32m lalu',
                        },
                      ].map((log) => (
                        <div
                          key={log.text}
                          className="p-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200/90 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[9px] font-extrabold text-[#8B6914]">
                              [{log.badge}]
                            </span>
                            <span className="text-[10px] text-stone-400">
                              {log.time}
                            </span>
                          </div>
                          <p className="font-semibold text-stone-800 leading-snug">
                            {log.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center justify-between">
                    <span>
                      {lang === 'ID'
                        ? '✓ Sinkronisasi Cloud & Google Sheets Aktif'
                        : '✓ Cloud & Google Sheets Sync Active'}
                    </span>
                    <span className="font-mono text-[10px]">100% OK</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODUL 2: INTERACTIVE PHASED CHECKLIST (H-6 BULAN S/D HARI-H)    */}
          {/* =============================================================== */}
          {moduleId === 'checklist' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3.5 rounded-2xl border border-[#D4AF37]/40">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      id: 'ALL',
                      label:
                        lang === 'ID'
                          ? `Semua Fase (${DUMMY_DASHBOARD_TASKS.length})`
                          : `All Phases (${DUMMY_DASHBOARD_TASKS.length})`,
                    },
                    { id: 'H-6 Bulan', label: 'H-6 Bulan' },
                    { id: 'H-3 Bulan', label: 'H-3 Bulan' },
                    { id: 'H-1 Bulan', label: 'H-1 Bulan' },
                    { id: 'Hari-H', label: 'Hari-H' },
                  ].map((ph) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSimChecklistPhase(ph.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                        simChecklistPhase === ph.id
                          ? 'bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white border border-[#B68D40]'
                          : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 border border-stone-200'
                      }`}
                    >
                      {ph.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-[#8B6914] bg-[#FAF3E3] px-3 py-1 rounded-xl border border-[#D4AF37]/40">
                    {lang === 'ID'
                      ? `Selesai: ${doneTasksCount}/${totalTasksCount} (${dynamicChecklistPct}%) — Klik tugas untuk uji coba!`
                      : `Done: ${doneTasksCount}/${totalTasksCount} (${dynamicChecklistPct}%) — Click any task to toggle!`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredTasks.map((task) => {
                  const isDone = simDoneTaskIds.includes(task.id);
                  return (
                    <div
                      key={task.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSimTaskDone(task.id);
                      }}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        isDone
                          ? 'bg-emerald-50/60 border-emerald-300/90 shadow-2xs'
                          : 'bg-white hover:bg-[#FAF3E3]/40 border-[#D4AF37]/40 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSimTaskDone(task.id);
                          }}
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 font-extrabold transition-all ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border-2 border-[#B68D40] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] font-mono text-[9px] font-extrabold">
                              {task.phase}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[9px] font-extrabold">
                              PIC: {task.pic}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[9px] font-extrabold">
                              {task.priority}
                            </span>
                          </div>
                          <p
                            className={`text-xs font-extrabold leading-snug ${
                              isDone
                                ? 'line-through text-stone-500'
                                : 'text-stone-900'
                            }`}
                          >
                            {lang === 'ID' ? task.titleId : task.titleEn}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {isDone
                          ? lang === 'ID'
                            ? '✓ Selesai'
                            : '✓ Done'
                          : lang === 'ID'
                            ? '⏳ Proses'
                            : '⏳ In Progress'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODUL 3: MONETER, PAGU ANGGARAN & KONTRAK PELUNASAN VENDOR      */}
          {/* =============================================================== */}
          {moduleId === 'moneter' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/40">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {lang === 'ID' ? 'Target Pagu Anggaran' : 'Target Budget Cap'}
                  </p>
                  <p className="text-lg font-extrabold text-stone-900 mt-1">
                    Rp 160.000.000
                  </p>
                  <span className="inline-block mt-1 text-[10px] font-bold text-stone-500">
                    100% Plafon Maksimal
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/40">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {lang === 'ID'
                      ? 'Total Kontrak Realisasi'
                      : 'Actual Contracts'}
                  </p>
                  <p className="text-lg font-extrabold text-[#8B6914] mt-1">
                    Rp 148.500.000
                  </p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
                    ✓ HEMAT Rp 11,5 Jt di Bawah Pagu
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/40">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {lang === 'ID'
                      ? 'Sudah Dibayar (DP / Lunas)'
                      : 'Paid (Deposit / Full)'}
                  </p>
                  <p className="text-lg font-extrabold text-emerald-700 mt-1">
                    Rp 118.500.000
                  </p>
                  <span className="inline-block mt-1 text-[10px] font-bold text-emerald-700">
                    79,8% Terbayar Resmi
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/40">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {lang === 'ID'
                      ? 'Sisa Pelunasan Vendor'
                      : 'Remaining Balance'}
                  </p>
                  <p className="text-lg font-extrabold text-amber-800 mt-1">
                    Rp 30.000.000
                  </p>
                  <span className="inline-block mt-1 text-[10px] font-bold text-amber-800">
                    Jatuh Tempo H-14 Acara
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#D4AF37]/40 overflow-hidden">
                <div className="px-4 py-3 bg-[#FAF3E3] border-b border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-stone-900">
                    {lang === 'ID'
                      ? 'Rincian Kontrak Vendor & Status Pelunasan (5 Vendor Utama)'
                      : 'Vendor Contracts & Payment Settlement Breakdown (5 Core Vendors)'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#D4AF37]/50 text-[#8B6914] font-mono text-[10px] font-extrabold">
                    AUDIT MONETER TRANSPARAN
                  </span>
                </div>

                <div className="divide-y divide-stone-200/80">
                  {DUMMY_DASHBOARD_VENDORS.map((v) => (
                    <div
                      key={v.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#FAF8F5] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/35 text-[#8B6914] text-[9px] font-extrabold">
                            {v.category}
                          </span>
                          <p className="text-xs font-extrabold text-stone-900 truncate">
                            {v.name}
                          </p>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Pagu: <strong>{v.pagu}</strong> &bull; Kontrak
                          Realisasi:{' '}
                          <strong className="text-stone-800">
                            {v.realisasi}
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
                        <div className="text-left sm:text-right text-[11px]">
                          <p className="text-emerald-700 font-extrabold">
                            Dibayar: {v.terbayar}
                          </p>
                          <p className="text-stone-500 font-semibold">
                            Sisa: {v.sisa}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                            v.status === 'LUNAS'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {v.status === 'LUNAS' ? '✓ LUNAS' : '⏳ DP TERBAYAR'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODUL 4: CRM TAMU VIP, KUOTA PAX & BLAST WHATSAPP 1-KLIK        */}
          {/* =============================================================== */}
          {moduleId === 'tamu' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3.5 rounded-2xl border border-[#D4AF37]/40">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white text-xs font-extrabold">
                    Paket {simPackageTier}: {tierQuotaLabel}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-xs font-extrabold">
                    ★ P1 - VIP: {isStarterTier ? '15' : '48'} Tamu
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                    👥 Total Kuota: {isStarterTier ? '100' : '410'} Pax
                  </span>
                </div>
                <span className="text-[11px] font-bold text-stone-500">
                  {lang === 'ID'
                    ? 'Klik "Kirim WA" untuk melihat pratinjau pesan otomatis:'
                    : 'Click "Send WA" to preview auto-generated message:'}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 rounded-2xl bg-white border border-[#D4AF37]/40 divide-y divide-stone-200/80 overflow-hidden">
                  {DUMMY_DASHBOARD_GUESTS.map((g) => {
                    const isSelected = selectedWaGuest.code === g.code;
                    const guestLink = `https://meplanner.vercel.app/?u=${g.code}`;
                    return (
                      <div
                        key={g.code}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSimSelectedWaGuestCode(g.code);
                        }}
                        className={`p-3.5 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isSelected ? 'bg-[#FAF3E3]/70' : 'hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[9px] font-extrabold">
                              {g.priority}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700 text-[9px] font-bold">
                              {g.pax} Pax • {g.format}
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-stone-900 truncate">
                            {g.name}
                          </p>
                          <p className="text-[10px] text-stone-500 truncate">
                            {!g.institution ||
                            g.institution.trim() === '' ||
                            g.institution.trim() === '-'
                              ? 'di Tempat'
                              : g.institution}{' '}
                            • RSVP:{' '}
                            <strong className="text-emerald-700">{g.rsvp}</strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSimSelectedWaGuestCode(g.code);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow-2xs"
                          >
                            <Send className="w-3 h-3" />
                            <span>Kirim WA</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopySimWaLink(g.code, guestLink);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-extrabold inline-flex items-center gap-1"
                          >
                            {copiedSimWaLinkKey === g.code ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Tersalin!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Salin Link</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right 5 Cols: Live Auto-Generated WhatsApp Message Preview */}
                <div className="lg:col-span-5 p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-[#F4FBF7] to-white text-stone-900 border border-emerald-300 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                      {lang === 'ID'
                        ? 'Pratinjau Pesan WhatsApp Otomatis'
                        : 'Auto-Generated WhatsApp Preview'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-800 font-mono text-[9px] font-extrabold">
                      {selectedWaGuest.pax} Pax • Link Personal
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-emerald-200 text-[11px] leading-relaxed space-y-2 font-sans text-stone-800 shadow-2xs">
                    <p>
                      Kepada Yth.{' '}
                      <strong className="text-emerald-800">
                        {selectedWaGuest.name}
                      </strong>
                    </p>
                    <p>
                      Tanpa mengurangi rasa hormat, kami mengundang Bapak/Ibu
                      untuk menghadiri acara{' '}
                      <strong className="text-stone-900">
                        {activePreset.titleFull}
                      </strong>{' '}
                      pada <strong>{activePreset.eventDate}</strong> di{' '}
                      <strong>{activePreset.eventVenue}</strong>.
                    </p>
                    <p className="font-mono text-[10px] text-[#8B6914] break-all bg-[#FAF3E3]/70 p-2 rounded-lg border border-[#D4AF37]/40">
                      🔗 Link Undangan Personal: {waPreviewLink}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopySimWaLink('preview-wa', waPreviewLink);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E6C76B] text-stone-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    {copiedSimWaLinkKey === 'preview-wa' ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>✓ Link Undangan Dummy Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Salin Link &amp; Pesan WhatsApp Dummy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODUL 5: STUDIO PENGATURAN UNDANGAN (1:1 REPLICA WIRA SATYA 96) */}
          {/* =============================================================== */}
          {moduleId === 'pengaturan' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Sidebar (Matching AdminDashboardView Settings Left Column 1:1) */}
              <div className="lg:col-span-3 rounded-3xl bg-white border border-[#D4AF37]/40 p-3.5 shadow-2xs space-y-1.5">
                <div className="px-2.5 py-1.5 border-b border-stone-100 mb-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                    {lang === 'ID'
                      ? 'Studio Pengaturan'
                      : 'Customization Studio'}
                  </p>
                  <p className="text-[11px] font-bold text-stone-500 truncate">
                    {activePreset.titleShort}
                  </p>
                </div>
                {[
                  {
                    id: 'konten',
                    label:
                      lang === 'ID' ? 'Konten Undangan' : 'Invitation Content',
                    sub: '9 Seksi & Ornamen',
                  },
                  {
                    id: 'tema',
                    label: lang === 'ID' ? 'Tema & Latar' : 'Theme & Media',
                    sub: '3 Slot Media & Video 25MB',
                  },
                  {
                    id: 'jadwal',
                    label: lang === 'ID' ? 'Jadwal Acara' : 'Event Schedule',
                    sub: '2 Sesi & Google Maps',
                  },
                  {
                    id: 'akun',
                    label: lang === 'ID' ? 'Akun & Akses' : 'Accounts & Roles',
                    sub: tierLoginLabel,
                  },
                  {
                    id: 'database',
                    label: lang === 'ID' ? 'Database' : 'Cloud & Backup',
                    sub: 'Supabase & JSON',
                  },
                ].map((nav) => {
                  const isAct = simStudioNavTab === nav.id;
                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSimStudioNavTab(nav.id);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl transition-all flex items-center justify-between gap-2 ${
                        isAct
                          ? 'bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] text-white shadow-xs'
                          : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 border border-transparent hover:border-[#D4AF37]/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {nav.label}
                        </p>
                        <p
                          className={`text-[10px] truncate ${
                            isAct ? 'text-white/90' : 'text-stone-500'
                          }`}
                        >
                          {nav.sub}
                        </p>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>

              {/* Right Content Panel (Switches dynamically between konten, tema, jadwal, akun, database) */}
              <div className="lg:col-span-9 rounded-3xl bg-white border border-[#D4AF37]/40 p-4 sm:p-6 shadow-2xs space-y-5">
                {simStudioNavTab === 'konten' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200/80">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                          {lang === 'ID'
                            ? 'Manajemen Konten & 9 Seksi Undangan Publik'
                            : 'Public Invitation 9-Section Visibility & Ornaments'}
                        </span>
                        <h5 className="font-serif text-base font-extrabold text-stone-900">
                          {lang === 'ID'
                            ? 'Atur Visibilitas Seksi (ON/OFF Terhubung ke Undangan Dummy)'
                            : 'Toggle Section Visibility (Connected Live to Dummy Invitation)'}
                        </h5>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowcaseViewMode('invitation_sim');
                          setSimIsOpened(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white border border-[#B68D40] text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat Hasil di Undangan</span>
                      </button>
                    </div>

                    {/* Visual Ornaments Quick Toggles */}
                    <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/35 space-y-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                        {lang === 'ID'
                          ? 'Ornamen Editorial & Lencana Atas Foto (Klik untuk Uji Coba):'
                          : 'Editorial Ornaments & Top Photo Badge (Click to Toggle):'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          {
                            key: 'floralCorner' as const,
                            label: `🌸 Ornamen Sudut Floral: ${simStudioOrnaments.floralCorner ? 'ON' : 'OFF'}`,
                          },
                          {
                            key: 'heroBadge' as const,
                            label: `🏷️ Lencana Atas Foto Hero: ${simStudioOrnaments.heroBadge ? 'ON' : 'OFF (Default Bersih)'}`,
                          },
                          {
                            key: 'floatingParticles' as const,
                            label: `✨ Partikel Emas: ${simStudioOrnaments.floatingParticles ? 'ON' : 'OFF'}`,
                          },
                          {
                            key: 'calendarBtn' as const,
                            label: `📅 Tombol Google Calendar: ${simStudioOrnaments.calendarBtn ? 'ON' : 'OFF'}`,
                          },
                        ].map((tog) => (
                          <button
                            key={tog.key}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSimStudioOrnaments((prev) => ({
                                ...prev,
                                [tog.key]: !prev[tog.key],
                              }));
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all ${
                              simStudioOrnaments[tog.key]
                                ? 'bg-emerald-700 text-white border-emerald-600 shadow-2xs'
                                : 'bg-white text-stone-600 border-stone-300'
                            }`}
                          >
                            {tog.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 9 Invitation Section Cards matching AdminDashboardView */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {[
                        {
                          key: 'cover' as const,
                          num: '01',
                          title: 'Sampul & Judul Hero',
                          desc: 'Layar pembuka tirai & judul utama',
                        },
                        {
                          key: 'quote' as const,
                          num: '02',
                          title: 'Ayat / Kutipan Doa',
                          desc: 'Untaian doa & kutipan pembuka',
                        },
                        {
                          key: 'couple' as const,
                          num: '03',
                          title: 'Profil Tuan Rumah',
                          desc: `${activePreset.profileCount} Profil (${activePreset.frameStyle})`,
                        },
                        {
                          key: 'events' as const,
                          num: '04',
                          title: 'Rangkaian Acara',
                          desc: '2 Sesi Jadwal, Dresscode & Maps',
                        },
                        {
                          key: 'story' as const,
                          num: '05',
                          title: 'Kisah & Milestone',
                          desc: isStarterTier
                            ? '🔒 Eksklusif Paket EXCLUSIVE+'
                            : '3 Babak Perjalanan Hidup',
                        },
                        {
                          key: 'gallery' as const,
                          num: '06',
                          title: 'Galeri Momen HD',
                          desc: isStarterTier
                            ? '🔒 Eksklusif Paket EXCLUSIVE+'
                            : '12 Foto Pre-Event Ultra-HD',
                        },
                        {
                          key: 'rsvp' as const,
                          num: '07',
                          title: 'Konfirmasi RSVP',
                          desc: 'Form Kehadiran & Kuota Pax',
                        },
                        {
                          key: 'gift' as const,
                          num: '08',
                          title: 'Amplop Digital',
                          desc: isRoyalTier
                            ? 'QRIS, Virtual Account, E-Wallet & Bank'
                            : 'Transfer Bank & QRIS (Domestik)',
                        },
                        {
                          key: 'wishes' as const,
                          num: '09',
                          title: 'Ucapan & Penutup',
                          desc: 'Buku Tamu Live & Balasan Host',
                        },
                      ].map((sec) => {
                        const isOn = simSectionToggles[sec.key];
                        return (
                          <div
                            key={sec.key}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSimSectionToggles((prev) => ({
                                ...prev,
                                [sec.key]: !prev[sec.key],
                              }));
                            }}
                            className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-2 ${
                              isOn
                                ? 'bg-[#FAF3E3]/55 border-[#D4AF37]/60 shadow-2xs'
                                : 'bg-stone-50 border-stone-200 opacity-75'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <span className="text-[9px] font-mono font-extrabold text-[#8B6914]">
                                SEKSI {sec.num}
                              </span>
                              <p className="text-xs font-extrabold text-stone-900 truncate">
                                {sec.title}
                              </p>
                              <p className="text-[10px] text-stone-500 truncate">
                                {sec.desc}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                                isOn
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-stone-300 text-stone-700'
                              }`}
                            >
                              {isOn ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {simStudioNavTab === 'tema' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200/80">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                          {lang === 'ID'
                            ? 'Arsitektur 3 Slot Media Terpisah & Video Latar 25 MB'
                            : '3 Separate Media Slots & 25 MB Video Background'}
                        </span>
                        <h5 className="font-serif text-base font-extrabold text-stone-900">
                          {activePreset.titleShort} — Tema, Foto &amp; Video
                          Sinematik
                        </h5>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                        ✓ Supabase CDN Aktif
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 space-y-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[9px] font-extrabold">
                          1. SAMPUL DEPAN (COVER)
                        </span>
                        <div className="h-24 rounded-xl overflow-hidden relative border border-stone-300">
                          <img
                            src={activePreset.galleryPhotos[0].url}
                            alt="Cover Slot"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/90 text-stone-900 border border-stone-200 text-[9px] font-bold shadow-2xs">
                            {isStarterTier
                              ? '1 Foto HD'
                              : '3 Foto HD • Slideshow'}
                          </span>
                        </div>
                        <p className="text-[10px] font-bold text-stone-600">
                          Maks 10 MB/foto + Interactive Studio Cropper
                        </p>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 space-y-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[9px] font-extrabold">
                          2. BANNER HERO ATAS
                        </span>
                        <div className="h-24 rounded-xl overflow-hidden relative border border-stone-300">
                          <img
                            src={activePreset.galleryPhotos[1].url}
                            alt="Hero Slot"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/90 text-stone-900 border border-stone-200 text-[9px] font-bold shadow-2xs">
                            Feathered Alpha-Mask
                          </span>
                        </div>
                        <p className="text-[10px] font-bold text-stone-600">
                          Transisi gradasi menyatu mulus dengan kertas krem
                        </p>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 space-y-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[9px] font-extrabold">
                          3. WALLPAPER &amp; VIDEO 25 MB
                        </span>
                        <div className="h-24 rounded-xl overflow-hidden relative border border-stone-300 bg-[#FAF3E3]">
                          <img
                            src={activePreset.galleryPhotos[2].url}
                            alt="Wallpaper Slot"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <span className="absolute inset-0 flex items-center justify-center text-stone-900 text-[10px] font-extrabold bg-white/65 backdrop-blur-2xs">
                            {isStarterTier
                              ? '🔒 Video 25MB (EXCLUSIVE+)'
                              : '🎬 MP4 18.4 MB Aktif'}
                          </span>
                        </div>
                        <p className="text-[10px] font-bold text-stone-600">
                          Mode Video: Auto-Stretch Responsif (9:16 HP ↔ 16:9 PC)
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
                          Gaya Transisi Slideshow Latar:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { id: 'CROSSFADE' as const, label: 'Crossfade Halus' },
                            { id: 'ZOOM_BLUR' as const, label: 'Zoom & Blur' },
                            { id: 'SLIDE' as const, label: 'Geser Sinematik' },
                          ].map((tr) => (
                            <button
                              key={tr.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSimStudioTransition(tr.id);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all ${
                                simStudioTransition === tr.id
                                  ? 'bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white border-[#B68D40]'
                                  : 'bg-white text-stone-700 border-stone-300'
                              }`}
                            >
                              {tr.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
                          Mode Fit Video Latar (MP4/WebM s/d 25 MB):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              id: 'AUTO_STRETCH' as const,
                              label: 'Auto-Stretch (HP & PC)',
                            },
                            {
                              id: 'COVER_CENTER' as const,
                              label: 'Cover Center Proporsional',
                            },
                            { id: 'CONTAIN_FULL' as const, label: 'Contain Utuh' },
                          ].map((vf) => (
                            <button
                              key={vf.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSimVideoFitMode(vf.id);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all ${
                                simVideoFitMode === vf.id
                                  ? 'bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white border-[#B68D40]'
                                  : 'bg-white text-stone-700 border-stone-300'
                              }`}
                            >
                              {vf.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {simStudioNavTab === 'jadwal' && (
                  <div className="space-y-3">
                    <h5 className="font-serif text-base font-extrabold text-stone-900">
                      {lang === 'ID'
                        ? 'Pengaturan 2 Sesi Acara & Titik Koordinat Google Maps'
                        : '2 Event Sessions & Google Maps Pin Configuration'}
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activePreset.sessions.map((ses) => (
                        <div
                          key={ses.badge}
                          className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 space-y-1.5"
                        >
                          <span className="px-2 py-0.5 rounded bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] font-mono text-[9px] font-extrabold">
                            {ses.badge}
                          </span>
                          <p className="text-sm font-extrabold text-stone-900">
                            {ses.title}
                          </p>
                          <p className="text-xs font-bold text-[#8B6914]">
                            {ses.date} • {ses.time}
                          </p>
                          <p className="text-xs text-stone-600">{ses.venue}</p>
                          <p className="text-[11px] text-stone-500">
                            Dresscode: <strong>{ses.dresscode}</strong>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {simStudioNavTab === 'akun' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="font-serif text-base font-extrabold text-stone-900">
                        Manajemen Akun Login Keluarga &amp; Tim Panitia EO/WO
                      </h5>
                      <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white text-[10px] font-extrabold">
                        Paket {simPackageTier}: {tierLoginLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        {
                          role: 'Akun Utama 1 (Host / Mempelai Pria)',
                          user: `${clientSlug}_host1`,
                          status: 'AKTIF',
                        },
                        {
                          role: 'Akun Utama 2 (Co-Host / Mempelai Wanita)',
                          user: `${clientSlug}_host2`,
                          status: 'AKTIF',
                        },
                        {
                          role: 'Akun Keluarga Pria (Orang Tua)',
                          user: `${clientSlug}_kel1`,
                          status: isStarterTier ? '🔒 EXCLUSIVE+' : 'AKTIF',
                        },
                        {
                          role: 'Akun Koordinator Panitia EO / WO',
                          user: `${clientSlug}_wo1`,
                          status: isStarterTier
                            ? '🔒 EXCLUSIVE+'
                            : isRoyalTier
                              ? 'UNLIMITED WO'
                              : '3 AKUN WO',
                        },
                      ].map((acc) => (
                        <div
                          key={acc.user}
                          className="p-3 rounded-2xl bg-[#FAF8F5] border border-stone-200 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-stone-900">
                              {acc.role}
                            </p>
                            <p className="font-mono text-[10px] text-stone-500">
                              ID: {acc.user}
                            </p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold">
                            {acc.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {simStudioNavTab === 'database' && (
                  <div className="space-y-3">
                    <h5 className="font-serif text-base font-extrabold text-stone-900">
                      Sinkronisasi Cloud Supabase, Google Sheets &amp; Backup JSON
                    </h5>
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-950">
                      <p className="font-extrabold">
                        ✓ Workspace Terhubung ke Cloud Database &amp; CDN Storage
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        Seluruh perubahan checklist, kontrak vendor, daftar tamu
                        VIP, dan foto/video undangan otomatis tersimpan secara
                        real-time serta dapat diekspor ke file Backup JSON kapan
                        saja.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const scrollToShowcase = () => {
    setIsCheckoutPageOpen(false);
    if (typeof document !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById('showcase')
          ?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    }
  };

  const getEventCategoryLabel = (
    eventType: EventCategoryType,
    currentLang: 'ID' | 'EN'
  ): string => {
    switch (eventType) {
      case 'WEDDING':
        return currentLang === 'ID' ? '💍 Pernikahan' : '💍 Wedding';
      case 'BIRTHDAY':
        return currentLang === 'ID' ? '🎂 Ulang Tahun' : '🎂 Birthday';
      case 'GRADUATION':
        return currentLang === 'ID' ? '🎓 Wisuda' : '🎓 Graduation';
      case 'MEETING':
        return currentLang === 'ID' ? '🏛️ Rapat Resmi' : '🏛️ Corporate';
      case 'GALA_DINNER':
        return currentLang === 'ID' ? '🥂 Gala Dinner' : '🥂 Gala Dinner';
      default:
        return currentLang === 'ID' ? '💍 Pernikahan' : '💍 Wedding';
    }
  };

  const handleQuickLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowLookupSuggestions(false);
    const cleanKey = guestCodeInput.trim();
    if (!cleanKey) {
      setLookupGateError(
        lang === 'ID'
          ? 'Key undangan tidak valid atau tidak ditemukan. Pastikan Anda memasukkan Key unik yang dikirimkan kepada Anda.'
          : 'Invalid or unknown Invitation Key. Please enter the exact unique Key sent to you.'
      );
      return;
    }

    const exactKeyMatch = allSearchableClientGuests.find(
      (item) => item.hashToken === cleanKey
    );
    if (exactKeyMatch) {
      setLookupGateError(null);
      setIsGuestLookupModalOpen(false);
      onSelectClientInvitation(
        exactKeyMatch.clientId,
        exactKeyMatch.guest.guestName,
        exactKeyMatch.hashToken
      );
      return;
    }

    // Fallback to server-side public sanitized invitation resolver
    try {
      const res = await fetch(
        `/api/invitation/public?hash=${encodeURIComponent(cleanKey)}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data?.guest) {
        setLookupGateError(null);
        setIsGuestLookupModalOpen(false);
        onSelectClientInvitation(
          data.clientId || 'client-utama',
          data.guest.guestName,
          data.hashToken || cleanKey
        );
        return;
      }
    } catch {
      // Fall through to error message
    }

    setLookupGateError(
      lang === 'ID'
        ? 'Key undangan tidak valid atau tidak ditemukan. Pastikan Anda memasukkan Key unik yang dikirimkan kepada Anda.'
        : 'Invalid or unknown Invitation Key. Please enter the exact unique Key sent to you.'
    );
  };

  const [phoneLiveCountdown, setPhoneLiveCountdown] = useState({
    days: 151,
    hours: 22,
    minutes: 12,
    seconds: 36,
  });

  useEffect(() => {
    const mainEv =
      activeDummyState.settings.scheduleEvents?.find((e) => e.isMainEvent) ||
      activeDummyState.settings.scheduleEvents?.[0];
    const targetIso =
      mainEv?.datetime ||
      activeDummyState.settings.weddingDatetime ||
      '2026-12-19T09:00:00+07:00';
    const parsedTarget = new Date(targetIso).getTime();
    const effectiveTarget =
      Number.isFinite(parsedTarget) && parsedTarget > Date.now()
        ? parsedTarget
        : Date.now() + 28 * 24 * 60 * 60 * 1000 + 6 * 60 * 60 * 1000;
    const updatePhoneTimer = () => {
      const diff = Math.max(0, effectiveTarget - Date.now());
      setPhoneLiveCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    };
    updatePhoneTimer();
    const id = window.setInterval(updatePhoneTimer, 1000);
    return () => window.clearInterval(id);
  }, [activeDummyState.settings]);

  const renderPhoneScreenPreview = (
    theme: CatalogThemeItem | null | undefined,
    coupleLabel: string,
    isHeroSize: boolean
  ) => {
    const archetype: ThemeLayoutArchetype =
      theme?.layoutArchetype || 'EDITORIAL_CLASSIC';
    const imgUrl =
      theme?.coverBgUrl ||
      theme?.thumbnailUrl ||
      activeDummyState.settings.coverBgUrl ||
      '/media/showcase/art-wedding-champagne.jpg';
    const fallbackImg =
      '/media/showcase/art-wedding-champagne.jpg';

    const eventTopBadge =
      theme?.eventType === 'BIRTHDAY'
        ? lang === 'ID'
          ? 'PERAYAAN ULANG TAHUN'
          : 'BIRTHDAY CELEBRATION'
        : theme?.eventType === 'GRADUATION'
          ? lang === 'ID'
            ? 'SYUKURAN WISUDA'
            : 'GRADUATION CELEBRATION'
          : theme?.eventType === 'MEETING'
            ? lang === 'ID'
              ? 'RAPAT EKSEKUTIF'
              : 'EXECUTIVE SUMMIT'
            : theme?.eventType === 'GALA_DINNER'
              ? lang === 'ID'
                ? 'JAMUAN GALA DINNER'
                : 'ROYAL GALA DINNER'
              : lang === 'ID'
                ? 'PERNIKAHAN DARI'
                : 'THE WEDDING OF';

    const honoredGuestLabel =
      lang === 'ID' ? 'Tamu Kehormatan' : 'Honored Guest';

    const toLabel = lang === 'ID' ? 'Kepada Yth:' : 'To:';

    const countdownBoxes = [
      {
        val: String(phoneLiveCountdown.days).padStart(2, '0'),
        label: lang === 'ID' ? 'Hari' : 'Days',
      },
      {
        val: String(phoneLiveCountdown.hours).padStart(2, '0'),
        label: lang === 'ID' ? 'Jam' : 'Hrs',
      },
      {
        val: String(phoneLiveCountdown.minutes).padStart(2, '0'),
        label: lang === 'ID' ? 'Mnt' : 'Min',
      },
      {
        val: String(phoneLiveCountdown.seconds).padStart(2, '0'),
        label: lang === 'ID' ? 'Dtk' : 'Sec',
      },
    ];

    if (archetype === 'CINEMA_3D') {
      return (
        <div
          className={`${
            isHeroSize ? 'h-[500px]' : 'h-full'
          } overflow-hidden relative bg-stone-950 text-white flex flex-col justify-between select-none`}
        >
          <img
            src={imgUrl}
            alt={theme?.name || coupleLabel}
            className="absolute inset-0 w-full h-full object-cover scale-105 group-hover:scale-110 transition-transform duration-700"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = fallbackImg;
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(12,9,7,0.72) 0%, rgba(12,9,7,0.18) 42%, rgba(12,9,7,0.86) 100%)',
            }}
          />
          <div className="relative z-10 pt-1.5 flex flex-col items-center gap-1.5">
            <div
              className={`${
                isHeroSize ? 'w-24 h-4' : 'w-14 h-3'
              } bg-stone-950 rounded-full mx-auto shadow-inner`}
            />
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3D98B] text-stone-950 text-[8px] font-extrabold uppercase tracking-wider shadow-md">
              <Sparkles className="w-2.5 h-2.5" />
              <span>3D Cinema Flythrough</span>
            </span>
          </div>

          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-4 space-y-2.5' : 'px-2.5 space-y-1.5'
            } text-center my-auto`}
          >
            <p className="text-[7.5px] font-extrabold uppercase tracking-[0.22em] text-[#F5DC93]">
              {eventTopBadge}
            </p>
            <h3
              className={`font-editorial font-bold text-[#FFFDF9] leading-tight drop-shadow ${
                isHeroSize ? 'text-2xl' : 'text-sm'
              }`}
            >
              {coupleLabel}
            </h3>
            <p className="text-[8px] text-[#F5E7C8]/90 truncate">
              {theme?.name || 'Undangan 3D'}
            </p>

            <div className="grid grid-cols-4 gap-1 max-w-[190px] mx-auto pt-1">
              {countdownBoxes.map((b) => (
                <div
                  key={b.label}
                  className="rounded-lg bg-stone-950/60 border border-[#D4AF37]/45 py-1 text-center"
                >
                  <p className="text-[10px] font-bold text-white leading-none">
                    {b.val}
                  </p>
                  <p className="text-[6.5px] text-[#F5DC93] uppercase mt-0.5">
                    {b.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-stone-950/65 border border-[#D4AF37]/50 px-2.5 py-1.5 max-w-[180px] mx-auto">
              <p className="text-[6.5px] uppercase tracking-widest text-[#F5DC93]">
                {toLabel}
              </p>
              <p className="text-[9.5px] font-bold text-white truncate">
                {honoredGuestLabel}
              </p>
            </div>
          </div>

          <div className="relative z-10 px-3 pb-2.5">
            <div className="w-full py-1.5 rounded-full bg-gradient-to-r from-[#C5A059] via-[#E3C16E] to-[#B68D40] text-stone-950 text-[8.5px] font-extrabold text-center shadow-md">
              {lang === 'ID' ? 'Masuk Gerbang 3D →' : 'Enter 3D Portal →'}
            </div>
          </div>
        </div>
      );
    }

    if (archetype === 'POLAROID_MAGAZINE') {
      return (
        <div
          className={`${
            isHeroSize ? 'h-[500px]' : 'h-full'
          } overflow-hidden relative bg-[#F7F3EE] text-stone-900 flex flex-col justify-between select-none`}
        >
          {/* Dynamic Island */}
          <div className="relative z-10 pt-1.5">
            <div
              className={`${
                isHeroSize ? 'w-24 h-4' : 'w-14 h-3'
              } bg-stone-950 rounded-full mx-auto shadow-inner`}
            />
          </div>

          {/* Center Magazine Editorial Content */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-4 space-y-2' : 'px-2.5 space-y-1'
            } text-center my-auto`}
          >
            <div className="flex items-center justify-between border-b border-stone-300/90 pb-1 text-[7px] sm:text-[8px] font-mono font-extrabold uppercase tracking-wider text-[#8B6914]">
              <span>{lang === 'ID' ? 'EDISI NO. 01' : 'ISSUE NO. 01'}</span>
              <span>{eventTopBadge.split(' ')[0]}</span>
            </div>

            <h3
              className={`font-editorial font-bold uppercase tracking-tight text-stone-900 leading-tight truncate ${
                isHeroSize ? 'text-lg sm:text-xl' : 'text-xs'
              }`}
            >
              {coupleLabel}
            </h3>

            {/* Tilted White Polaroid Photo Card */}
            <div
              className={`bg-white p-1.5 pb-3 rounded-xl shadow-md -rotate-2 border border-stone-200 mx-auto transition-transform duration-500 group-hover:rotate-0 ${
                isHeroSize ? 'w-[175px]' : 'w-[122px]'
              }`}
            >
              <div
                className={`${
                  isHeroSize ? 'h-[105px]' : 'h-[70px]'
                } w-full rounded-lg overflow-hidden bg-stone-200`}
              >
                <img
                  src={imgUrl}
                  alt={theme?.name || coupleLabel}
                  loading="lazy"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fbApplied) return;
                    e.currentTarget.dataset.fbApplied = '1';
                    e.currentTarget.src = fallbackImg;
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <p
                className={`font-editorial italic text-[#8B6914] font-bold truncate mt-1 ${
                  isHeroSize ? 'text-[10px]' : 'text-[8px]'
                }`}
              >
                {theme?.name || coupleLabel}
              </p>
            </div>

            {/* 4 White Capsule Countdown Pills */}
            <div
              className={`grid grid-cols-4 gap-1 mx-auto ${
                isHeroSize ? 'max-w-[215px] pt-1' : 'max-w-[156px]'
              }`}
            >
              {countdownBoxes.map((cd) => (
                <div
                  key={cd.label}
                  className="rounded-full bg-white border border-stone-300 py-1 px-0.5 text-center shadow-2xs"
                >
                  <p
                    className={`${
                      isHeroSize ? 'text-[10px]' : 'text-[8px]'
                    } font-extrabold text-stone-900 leading-none`}
                  >
                    {cd.val}
                  </p>
                  <p className="text-[7px] text-stone-500">{cd.label}</p>
                </div>
              ))}
            </div>

            {/* Stamp Guest Badge */}
            <div>
              <div
                className={`inline-block rounded-lg bg-white border border-dashed border-[#8B6914]/70 ${
                  isHeroSize ? 'px-3 py-1' : 'px-2 py-0.5'
                }`}
              >
                <p
                  className={`${
                    isHeroSize ? 'text-[9px]' : 'text-[7.5px]'
                  } font-bold text-stone-800`}
                >
                  {toLabel}{' '}
                  <span className="text-[#8B6914]">{honoredGuestLabel}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Floating Pill Dock */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-3.5 pb-3.5' : 'px-2 pb-2'
            }`}
          >
            <div
              className={`rounded-2xl bg-white border border-stone-200/90 ${
                isHeroSize ? 'px-3 py-2 text-[9px]' : 'px-2 py-1 text-[7px]'
              } flex items-center justify-around font-bold text-stone-800 shadow-md`}
            >
              <span className="text-[#8B6914]">
                {lang === 'ID' ? 'Beranda' : 'Home'}
              </span>
              <span>{lang === 'ID' ? 'Acara' : 'Events'}</span>
              <span>{lang === 'ID' ? 'Galeri' : 'Gallery'}</span>
              <span>{lang === 'ID' ? 'Kado' : 'Gift'}</span>
              <span>RSVP</span>
            </div>
          </div>
        </div>
      );
    }

    if (archetype === 'BOTANICAL_AIRY') {
      return (
        <div
          className={`${
            isHeroSize ? 'h-[500px]' : 'h-full'
          } overflow-hidden relative bg-gradient-to-b from-white via-[#F6FAF7] to-[#EEF5F0] text-stone-900 flex flex-col justify-between select-none`}
        >
          <CatalogFloralCorner position="top-left" size="sm" enabled={true} />
          <CatalogFloralCorner position="top-right" size="sm" enabled={true} />

          {/* Dynamic Island */}
          <div className="relative z-10 pt-1.5">
            <div
              className={`${
                isHeroSize ? 'w-24 h-4' : 'w-14 h-3'
              } bg-stone-950 rounded-full mx-auto shadow-inner`}
            />
          </div>

          {/* Center Botanical Cathedral Arch Content */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-4 space-y-2' : 'px-2.5 space-y-1'
            } text-center my-auto`}
          >
            <div>
              <span
                className={`inline-block rounded-full bg-white/95 border border-emerald-300/80 text-[#8B6914] font-bold uppercase tracking-widest ${
                  isHeroSize
                    ? 'px-2.5 py-0.5 text-[8px]'
                    : 'px-2 py-0.5 text-[6.5px]'
                }`}
              >
                {eventTopBadge}
              </span>
            </div>

            <h3
              className={`font-editorial italic font-bold text-stone-900 leading-tight truncate ${
                isHeroSize ? 'text-xl sm:text-2xl' : 'text-sm'
              }`}
            >
              {coupleLabel}
            </h3>

            {/* Tall Cathedral Arch Photo Frame */}
            <div
              className={`rounded-t-full rounded-b-xl border-2 border-white shadow-md overflow-hidden mx-auto bg-stone-100 ${
                isHeroSize ? 'w-[124px] h-[138px]' : 'w-[84px] h-[94px]'
              }`}
            >
              <img
                src={imgUrl}
                alt={theme?.name || coupleLabel}
                loading="lazy"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbApplied) return;
                  e.currentTarget.dataset.fbApplied = '1';
                  e.currentTarget.src = fallbackImg;
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>

            {/* 4 Airy Pill Countdown Boxes */}
            <div
              className={`grid grid-cols-4 gap-1 mx-auto ${
                isHeroSize ? 'max-w-[215px]' : 'max-w-[156px]'
              }`}
            >
              {countdownBoxes.map((cd) => (
                <div
                  key={cd.label}
                  className="rounded-full bg-white/95 border border-emerald-200/90 py-1 px-0.5 text-center shadow-2xs"
                >
                  <p
                    className={`${
                      isHeroSize ? 'text-[10px]' : 'text-[8px]'
                    } font-extrabold text-[#8B6914] leading-none`}
                  >
                    {cd.val}
                  </p>
                  <p className="text-[7px] text-stone-500">{cd.label}</p>
                </div>
              ))}
            </div>

            {/* Guest Pill */}
            <div>
              <div
                className={`inline-block rounded-full bg-white/90 border border-emerald-200/90 ${
                  isHeroSize ? 'px-3 py-1' : 'px-2 py-0.5'
                }`}
              >
                <p
                  className={`${
                    isHeroSize ? 'text-[9px]' : 'text-[7.5px]'
                  } font-bold text-stone-800`}
                >
                  {toLabel}{' '}
                  <span className="text-[#8B6914]">{honoredGuestLabel}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Floating Dock */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-3.5 pb-3.5' : 'px-2 pb-2'
            }`}
          >
            <div
              className={`rounded-2xl bg-white/95 border border-emerald-200/80 ${
                isHeroSize ? 'px-3 py-2 text-[9px]' : 'px-2 py-1 text-[7px]'
              } flex items-center justify-around font-bold text-stone-800 shadow-md`}
            >
              <span className="text-[#8B6914]">
                {lang === 'ID' ? 'Beranda' : 'Home'}
              </span>
              <span>{lang === 'ID' ? 'Acara' : 'Events'}</span>
              <span>{lang === 'ID' ? 'Galeri' : 'Gallery'}</span>
              <span>{lang === 'ID' ? 'Kado' : 'Gift'}</span>
              <span>RSVP</span>
            </div>
          </div>
        </div>
      );
    }

    if (archetype === 'NUSANTARA_HERITAGE') {
      return (
        <div
          className={`${
            isHeroSize ? 'h-[500px]' : 'h-full'
          } overflow-hidden relative bg-[radial-gradient(ellipse_at_top,_#f0d8b8,_#fdf8f0_70%)] text-[#6b4226] border-y-2 border-[#C89D54] flex flex-col justify-between select-none`}
        >
          {/* Dynamic Island */}
          <div className="relative z-10 pt-1.5">
            <div
              className={`${
                isHeroSize ? 'w-24 h-4' : 'w-14 h-3'
              } bg-stone-950 rounded-full mx-auto shadow-inner`}
            />
          </div>

          {/* Center Kraton Royal Content */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-4 space-y-2' : 'px-2.5 space-y-1'
            } text-center my-auto`}
          >
            <p
              className={`${
                isHeroSize ? 'text-[8.5px]' : 'text-[6.5px]'
              } font-serif font-extrabold tracking-widest text-[#8b5a2b] truncate`}
            >
              ꧁༺ {eventTopBadge} ༻꧂
            </p>

            <h3
              className={`font-editorial font-bold text-[#6b4226] leading-tight truncate ${
                isHeroSize ? 'text-xl sm:text-2xl' : 'text-sm'
              }`}
            >
              {coupleLabel}
            </h3>

            {/* Gunungan Arch Portrait */}
            <div
              className={`rounded-t-full rounded-b-lg border-2 border-[#C89D54] shadow-md overflow-hidden mx-auto bg-[#f5e9d6] ${
                isHeroSize ? 'w-[120px] h-[135px]' : 'w-[82px] h-[92px]'
              }`}
            >
              <img
                src={imgUrl}
                alt={theme?.name || coupleLabel}
                loading="lazy"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbApplied) return;
                  e.currentTarget.dataset.fbApplied = '1';
                  e.currentTarget.src = fallbackImg;
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>

            {/* 4 Gold-Bordered Countdown Boxes */}
            <div
              className={`grid grid-cols-4 gap-1 mx-auto ${
                isHeroSize ? 'max-w-[215px]' : 'max-w-[156px]'
              }`}
            >
              {countdownBoxes.map((cd) => (
                <div
                  key={cd.label}
                  className="rounded-xl bg-[#fdf8f0] border border-[#C89D54] py-1 px-0.5 text-center shadow-2xs"
                >
                  <p
                    className={`${
                      isHeroSize ? 'text-[10px]' : 'text-[8px]'
                    } font-extrabold text-[#6b4226] leading-none`}
                  >
                    {cd.val}
                  </p>
                  <p className="text-[7px] text-[#8b5a2b]">{cd.label}</p>
                </div>
              ))}
            </div>

            {/* Guest Plaque */}
            <div>
              <div
                className={`inline-block rounded-xl bg-[#f5e9d6] border border-[#C89D54] ${
                  isHeroSize ? 'px-3 py-1' : 'px-2 py-0.5'
                }`}
              >
                <p
                  className={`${
                    isHeroSize ? 'text-[9px]' : 'text-[7.5px]'
                  } font-bold text-[#6b4226]`}
                >
                  {toLabel}{' '}
                  <span className="text-[#8b5a2b]">{honoredGuestLabel}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Floating Dock */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-3.5 pb-3.5' : 'px-2 pb-2'
            }`}
          >
            <div
              className={`rounded-2xl bg-[#fdf8f0] border border-[#C89D54] ${
                isHeroSize ? 'px-3 py-2 text-[9px]' : 'px-2 py-1 text-[7px]'
              } flex items-center justify-around font-bold text-[#6b4226] shadow-md`}
            >
              <span className="text-[#8B6914]">
                {lang === 'ID' ? 'Beranda' : 'Home'}
              </span>
              <span>{lang === 'ID' ? 'Acara' : 'Events'}</span>
              <span>{lang === 'ID' ? 'Galeri' : 'Gallery'}</span>
              <span>{lang === 'ID' ? 'Kado' : 'Gift'}</span>
              <span>RSVP</span>
            </div>
          </div>
        </div>
      );
    }

    if (archetype === 'MODERN_BENTO') {
      return (
        <div
          className={`${
            isHeroSize ? 'h-[500px]' : 'h-full'
          } overflow-hidden relative bg-stone-950 text-white flex flex-col justify-between select-none`}
        >
          {/* Dynamic Island */}
          <div className="relative z-10 pt-1.5">
            <div
              className={`${
                isHeroSize ? 'w-24 h-4' : 'w-14 h-3'
              } bg-black rounded-full mx-auto border border-white/10`}
            />
          </div>

          {/* Center Modern Bento Layout */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-3.5 space-y-2' : 'px-2.5 space-y-1.5'
            } my-auto`}
          >
            {/* Top Cinema Photo Card */}
            <div
              className={`rounded-2xl overflow-hidden relative border border-white/15 ${
                isHeroSize ? 'h-[210px]' : 'h-[145px]'
              }`}
            >
              <img
                src={imgUrl}
                alt={theme?.name || coupleLabel}
                loading="lazy"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbApplied) return;
                  e.currentTarget.dataset.fbApplied = '1';
                  e.currentTarget.src = fallbackImg;
                }}
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-2.5 text-left">
                <span className="inline-block px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[7px] font-bold uppercase tracking-wider text-[#F3D77D] mb-0.5">
                  {eventTopBadge}
                </span>
                <h3
                  className={`font-editorial font-bold text-white leading-tight truncate ${
                    isHeroSize ? 'text-lg' : 'text-xs'
                  }`}
                >
                  {coupleLabel}
                </h3>
                <p className="text-[8px] text-white/80 truncate">
                  {theme?.name || activeDummyMeta.themeLabel}
                </p>
              </div>
            </div>

            {/* Structured 4-Box Dark Bento Countdown Grid */}
            <div className="grid grid-cols-4 gap-1.5">
              {countdownBoxes.map((cd) => (
                <div
                  key={cd.label}
                  className="rounded-xl bg-white/10 border border-white/20 py-1.5 px-0.5 text-center"
                >
                  <p
                    className={`${
                      isHeroSize ? 'text-xs' : 'text-[9px]'
                    } font-extrabold text-[#F3D77D] leading-none`}
                  >
                    {cd.val}
                  </p>
                  <p className="text-[7px] text-white/75 mt-0.5">{cd.label}</p>
                </div>
              ))}
            </div>

            {/* Guest Bento Pill */}
            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 flex items-center justify-between">
              <span className="text-[8px] uppercase tracking-wider text-white/70">
                {toLabel}
              </span>
              <span
                className={`${
                  isHeroSize ? 'text-[10px]' : 'text-[8px]'
                } font-bold text-white truncate`}
              >
                {honoredGuestLabel}
              </span>
            </div>
          </div>

          {/* Bottom Floating Dock */}
          <div
            className={`relative z-10 ${
              isHeroSize ? 'px-3.5 pb-3.5' : 'px-2 pb-2'
            }`}
          >
            <div
              className={`rounded-2xl bg-white/95 backdrop-blur-md ${
                isHeroSize ? 'px-3 py-2 text-[9px]' : 'px-2 py-1 text-[7px]'
              } flex items-center justify-around font-bold text-stone-800 shadow-lg`}
            >
              <span className="text-[#8B6914]">
                {lang === 'ID' ? 'Beranda' : 'Home'}
              </span>
              <span>{lang === 'ID' ? 'Acara' : 'Events'}</span>
              <span>{lang === 'ID' ? 'Galeri' : 'Gallery'}</span>
              <span>{lang === 'ID' ? 'Kado' : 'Gift'}</span>
              <span>RSVP</span>
            </div>
          </div>
        </div>
      );
    }

    // Default: EDITORIAL_CLASSIC
    return (
      <div
        className={`${
          isHeroSize ? 'h-[500px]' : 'h-full'
        } overflow-hidden relative bg-stone-950 flex flex-col justify-between select-none`}
      >
        <img
          src={imgUrl}
          alt={theme?.name || 'Invitation Preview'}
          loading="lazy"
          onError={(e) => {
            if (e.currentTarget.dataset.fbApplied) return;
            e.currentTarget.dataset.fbApplied = '1';
            e.currentTarget.src = fallbackImg;
          }}
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-stone-950/60 via-stone-950/38 to-stone-950/88" />

        {/* Top Dynamic Island Pill */}
        <div className="relative z-10 pt-2">
          <div
            className={`${
              isHeroSize ? 'w-24 h-5' : 'w-14 h-3'
            } bg-stone-950 rounded-full mx-auto shadow-inner`}
          />
        </div>

        {/* Center Couple Names & Countdown Boxes */}
        <div
          className={`relative z-10 ${
            isHeroSize ? 'px-5 space-y-2.5' : 'px-3 space-y-1.5'
          } text-center text-white my-auto`}
        >
          <p
            className={`${
              isHeroSize ? 'text-[10px]' : 'text-[7.5px]'
            } uppercase tracking-[0.24em] text-[#FAF3E3] font-semibold`}
          >
            {eventTopBadge}
          </p>
          <h3
            className={`font-editorial italic font-bold tracking-wide text-white drop-shadow-sm leading-tight ${
              isHeroSize ? 'text-2xl sm:text-3xl' : 'text-base'
            }`}
          >
            {coupleLabel}
          </h3>
          <p
            className={`${
              isHeroSize ? 'text-[11px]' : 'text-[8.5px]'
            } text-white/90 font-medium truncate`}
          >
            {theme?.name || activeDummyMeta.themeLabel}
          </p>

          {/* 4 Frosted-Glass Countdown Boxes */}
          <div
            className={`grid grid-cols-4 gap-1.5 mx-auto ${
              isHeroSize ? 'pt-1 max-w-[220px]' : 'pt-0.5 max-w-[160px]'
            }`}
          >
            {countdownBoxes.map((cd) => (
              <div
                key={cd.label}
                className="rounded-xl bg-white/20 backdrop-blur-md border border-white/30 py-1.5 px-0.5 text-center"
              >
                <p
                  className={`${
                    isHeroSize ? 'text-xs' : 'text-[8.5px]'
                  } font-extrabold text-white leading-none`}
                >
                  {cd.val}
                </p>
                <p
                  className={`${
                    isHeroSize ? 'text-[9px]' : 'text-[7px]'
                  } text-[#FAF3E3] mt-0.5`}
                >
                  {cd.label}
                </p>
              </div>
            ))}
          </div>

          {/* Guest Name Box */}
          <div className="pt-1">
            <div
              className={`inline-block rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 ${
                isHeroSize ? 'px-4 py-1.5' : 'px-2.5 py-1'
              }`}
            >
              <p
                className={`${
                  isHeroSize ? 'text-[9px]' : 'text-[7px]'
                } uppercase tracking-widest text-[#FAF3E3]`}
              >
                {toLabel}
              </p>
              <p
                className={`${
                  isHeroSize ? 'text-xs' : 'text-[8.5px]'
                } font-bold text-white mt-0.5`}
              >
                {honoredGuestLabel}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Floating Navigation Dock */}
        <div
          className={`relative z-10 ${
            isHeroSize ? 'px-4 pb-4' : 'px-2.5 pb-2.5'
          }`}
        >
          <div
            className={`rounded-2xl bg-white/95 backdrop-blur-md ${
              isHeroSize ? 'px-3 py-2 text-[9px]' : 'px-2 py-1 text-[7px]'
            } flex items-center justify-around font-bold text-stone-800 shadow-lg`}
          >
            <span className="text-[#8B6914]">
              {lang === 'ID' ? 'Beranda' : 'Home'}
            </span>
            <span>{lang === 'ID' ? 'Acara' : 'Events'}</span>
            <span>{lang === 'ID' ? 'Galeri' : 'Gallery'}</span>
            <span>{lang === 'ID' ? 'Kado' : 'Gift'}</span>
            <span>RSVP</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen pt-16 sm:pt-18 overflow-x-clip bg-white text-stone-900 flex flex-col justify-between selection:bg-[#D4AF37]/25">
      {/* MINIMAL EXECUTIVE TOP NAVBAR */}
      <header className="fixed top-0 inset-x-0 z-50 border-b border-stone-200/80 bg-white/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Clean Brand Logo + Wordmark */}
          <button
            type="button"
            onClick={() => setIsCheckoutPageOpen(false)}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            title="MEPlan.biz.id"
          >
            <WeddingRingsIcon
              className="w-8 h-8 transition-transform duration-200 group-hover:scale-105"
              logoUrl={(primarySettings as any).brandLogoUrl}
            />
            <span className="font-sans text-[16px] font-bold tracking-tight text-stone-950">
              ME<span className="text-[#8B6914]">Plan</span>
            </span>
          </button>

          {/* Center: Quiet 4-item Editorial Nav */}
          <nav className="hidden md:flex items-center gap-6">
            <a
              href="#tema"
              onClick={() => setIsCheckoutPageOpen(false)}
              className="text-[13px] font-medium text-stone-600 hover:text-stone-950 transition-colors"
            >
              {lang === 'ID' ? 'Tema' : 'Themes'}
            </a>
            <a
              href="#fitur"
              onClick={() => setIsCheckoutPageOpen(false)}
              className="text-[13px] font-medium text-stone-600 hover:text-stone-950 transition-colors"
            >
              {lang === 'ID' ? 'Fitur' : 'Features'}
            </a>
            <a
              href="#paket"
              onClick={() => setIsCheckoutPageOpen(false)}
              className="text-[13px] font-medium text-stone-600 hover:text-stone-950 transition-colors"
            >
              {lang === 'ID' ? 'Harga' : 'Pricing'}
            </a>
            <a
              href="#faq"
              onClick={() => setIsCheckoutPageOpen(false)}
              className="text-[13px] font-medium text-stone-600 hover:text-stone-950 transition-colors"
            >
              FAQ
            </a>
          </nav>

          {/* Right: Compact Utility & Action Group */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLookupGateError(null);
                setGuestCodeInput('');
                setIsGuestLookupModalOpen(true);
              }}
              className="hidden sm:inline-flex items-center rounded-xl px-2.5 py-2 text-[12px] font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-950 transition-colors cursor-pointer"
              title={
                lang === 'ID'
                  ? 'Buka undangan dengan kode akses'
                  : 'Open invitation with access code'
              }
            >
              <span>{lang === 'ID' ? 'Cek Undangan' : 'Invitation'}</span>
            </button>

            {onOpenDemoManager && (
              <button
                type="button"
                onClick={() =>
                  onOpenDemoManager(
                    activeDummyMeta.id,
                    'GRATIS',
                    activeCatalogTheme?.id
                  )
                }
                className="hidden lg:inline-flex items-center rounded-xl px-2.5 py-2 text-[12px] font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-950 transition-colors cursor-pointer"
              >
                <span>{lang === 'ID' ? 'Demo' : 'Demo'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ID' ? 'EN' : 'ID'))}
              className="rounded-xl border border-stone-200/90 bg-stone-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:border-stone-300 hover:text-stone-950 transition-colors cursor-pointer"
              title={
                lang === 'ID'
                  ? 'Switch Language to English (EN)'
                  : 'Ganti Bahasa ke Indonesia (ID)'
              }
            >
              {lang}
            </button>

            <button
              type="button"
              onClick={() => onOpenAdminPortal()}
              className="rounded-xl px-3 py-2 text-[12px] font-semibold text-stone-700 hover:bg-stone-100 hover:text-stone-950 transition-colors cursor-pointer"
            >
              {isAdminLoggedIn
                ? 'Planner'
                : lang === 'ID'
                  ? 'Masuk'
                  : 'Sign In'}
            </button>

            {!isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => onOpenAdminPortal()}
                className="inline-flex items-center gap-1 rounded-xl bg-stone-950 hover:bg-stone-800 px-3.5 py-2 text-[12px] font-semibold text-white transition-all cursor-pointer"
              >
                <span>{lang === 'ID' ? 'Daftar' : 'Sign Up'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMobileNavOpen((prev) => !prev)}
              aria-label={isMobileNavOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={isMobileNavOpen}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              {isMobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer (< md) */}
        {isMobileNavOpen && (
          <div className="md:hidden border-t border-stone-200 bg-white/95 backdrop-blur-xl px-4 py-3 space-y-1.5 shadow-lg">
            {[
              { href: '#tema', label: lang === 'ID' ? 'Tema Undangan' : 'Themes' },
              { href: '#fitur', label: lang === 'ID' ? 'Fitur Utama' : 'Features' },
              { href: '#paket', label: lang === 'ID' ? 'Harga & Paket' : 'Pricing' },
              { href: '#faq', label: 'FAQ' },
            ].map((navItem) => (
              <a
                key={navItem.href}
                href={navItem.href}
                onClick={() => {
                  setIsCheckoutPageOpen(false);
                  setIsMobileNavOpen(false);
                }}
                className="block px-3 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 hover:text-stone-950"
              >
                {navItem.label}
              </a>
            ))}
            <div className="pt-2 border-t border-stone-100 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  setLookupGateError(null);
                  setGuestCodeInput('');
                  setIsGuestLookupModalOpen(true);
                }}
                className="flex-1 px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold text-stone-800 cursor-pointer"
              >
                {lang === 'ID' ? 'Cek Undangan' : 'Check Invitation'}
              </button>
              {onOpenDemoManager && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileNavOpen(false);
                    onOpenDemoManager(
                      activeDummyMeta.id,
                      'GRATIS',
                      activeCatalogTheme?.id
                    );
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/50 text-xs font-bold text-[#8B6914] cursor-pointer"
                >
                  {lang === 'ID' ? 'Coba Demo' : 'Try Demo'}
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT: EITHER FULL-AUTO 3-STEP PAYMENT WIZARD OR MAIN LANDING PAGE */}
      <main ref={landingMainRef} className="flex-1 min-w-0">
        {isCheckoutPageOpen ? (
          /* DEDICATED 2-COLUMN FULL-AUTO 3-STEP PAYMENT GATEWAY WIZARD */
          <section className="py-8 sm:py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 min-w-0">
            {/* Top Back Button & 3 Separate Step Cards (Masing-Masing) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsCheckoutPageOpen(false)}
                className="max-w-full rounded-2xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/45 px-3.5 py-2.5 text-[#8B6914] font-extrabold text-xs sm:text-sm shadow-2xs inline-flex items-center gap-2 self-start md:self-auto transition-all"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {lang === 'ID'
                    ? 'Kembali ke Halaman Paket & Katalog'
                    : 'Back to Pricing Plans & Catalog'}
                </span>
              </button>

              <div className="grid grid-cols-3 gap-2 w-full md:w-auto min-w-0">
                <button
                  type="button"
                  onClick={() => setCheckoutWizardStep(1)}
                  className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-2xl border text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                    checkoutWizardStep === 1
                      ? 'bg-[#8B6914] text-white border-[#8B6914] ring-2 ring-[#D4AF37]/40'
                      : 'bg-white text-[#8B6914] border-[#D4AF37]/40 hover:bg-[#FAF3E3]'
                  }`}
                >
                  <span className="sm:hidden truncate">
                    1. {lang === 'ID' ? 'Metode' : 'Method'}
                  </span>
                  <span className="hidden sm:inline truncate">
                    1.{' '}
                    {lang === 'ID'
                      ? `Identitas & Metode (${activeSelectedPackage.name})`
                      : `Identity & Method (${activeSelectedPackage.name})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (buyerCoupleName.trim() && buyerEmail.includes('@')) {
                      setCheckoutWizardStep(2);
                    }
                  }}
                  className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-2xl border text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                    checkoutWizardStep === 2
                      ? 'bg-[#8B6914] text-white border-[#8B6914] ring-2 ring-[#D4AF37]/40'
                      : buyerCoupleName.trim() && buyerEmail.includes('@')
                        ? 'bg-white text-[#8B6914] border-[#D4AF37]/40 hover:bg-[#FAF3E3]'
                        : 'bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed'
                  }`}
                >
                  <span className="sm:hidden truncate">
                    2. {lang === 'ID' ? 'Bayar' : 'Pay'}
                  </span>
                  <span className="hidden sm:inline truncate">
                    2.{' '}
                    {lang === 'ID'
                      ? 'Pembayaran Otomatis'
                      : 'Automated Payment'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (hasCompletedPayment) {
                      setCheckoutWizardStep(3);
                    }
                  }}
                  className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-2xl border text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                    checkoutWizardStep === 3
                      ? 'bg-emerald-700 text-white border-emerald-600 ring-2 ring-emerald-400/40'
                      : hasCompletedPayment
                        ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-700'
                        : 'bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed'
                  }`}
                >
                  <span className="sm:hidden truncate">
                    3. {lang === 'ID' ? 'Lisensi' : 'License'}
                  </span>
                  <span className="hidden sm:inline truncate">
                    3.{' '}
                    {lang === 'ID'
                      ? 'Sertifikat & Lisensi'
                      : 'Certificate & License'}
                  </span>
                </button>
              </div>
            </div>

            {/* 2-COLUMN EXECUTIVE PAYMENT GATEWAY GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
              {/* LEFT COLUMN (lg:col-span-5): INVOICE SUMMARY, 6-PACKAGE SWITCHER & IDEMPOTENCY PROTECTION */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 min-w-0 space-y-5">
                <div className="rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-[#FAF3E3] to-[#F3E5C8] text-stone-900 border-2 border-[#D4AF37] p-5 sm:p-6 shadow-[0_16px_40px_rgba(182,141,64,0.16)] space-y-5 min-w-0 overflow-hidden">
                  {/* Quick 6-Tier Switcher Tabs (Gratis, Premium, Business, Enterprise, Mitra Silver, Mitra Gold) */}
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#8B6914]">
                      {lang === 'ID'
                        ? 'Pilih / Ganti Paket Resmi MEPlanner:'
                        : 'Select / Switch Official MEPlanner Package:'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 min-w-0">
                      {commercialPackages.map((pkgItem) => {
                        const isSelectedPkg =
                          activeSelectedPackage.id === pkgItem.id;
                        return (
                          <button
                            key={pkgItem.id}
                            type="button"
                            onClick={() => {
                              setSelectedWevPackageId(pkgItem.id);
                              setSelectedCheckoutTier(pkgItem.tier);
                            }}
                            className={`min-w-0 truncate py-2 px-2 rounded-xl border border-[#D4AF37]/45 text-[10px] font-extrabold transition-all flex flex-col items-center justify-center ${
                              isSelectedPkg
                                ? 'bg-gradient-to-r from-[#C5A059] to-[#9A742B] text-white shadow-2xs'
                                : 'bg-white/85 text-stone-800 hover:bg-white'
                            }`}
                          >
                            <span className="truncate max-w-full">
                              {pkgItem.name}
                            </span>
                            <span
                              className={`text-[9px] font-mono ${
                                isSelectedPkg ? 'text-amber-100' : 'text-[#8B6914]'
                              }`}
                            >
                              {pkgItem.priceMain}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Package Details */}
                  <div className="space-y-3 pt-2 border-t border-[#D4AF37]/30 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-3 py-1 rounded-full bg-white/90 border border-[#D4AF37]/50 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                        {activeSelectedPackage.badge}
                      </span>
                      <span className="text-[10px] font-mono text-stone-600">
                        {activeTransaction?.orderId || currentOrderId}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <h2 className="font-serif text-2xl font-extrabold text-stone-900">
                        Paket {activeSelectedPackage.name}
                      </h2>
                      <p className="text-xs text-stone-700">
                        {activeSelectedPackage.subtitle}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-white/90 border border-[#D4AF37]/45 space-y-1.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <p className="text-[10px] uppercase tracking-widest text-[#8B6914] font-extrabold">
                          {lang === 'ID'
                            ? 'Total Tagihan Resmi MEPlanner'
                            : 'Official MEPlanner License Amount'}
                        </p>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-extrabold">
                          {activeSelectedPackage.discountBadge}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span className="text-3xl font-extrabold text-stone-900">
                          {activeCheckoutAmountDisplay}
                        </span>
                        <span className="text-xs font-bold line-through text-stone-400">
                          {activeSelectedPackage.priceStrike}
                        </span>
                      </div>
                      <p className="text-[10px] font-bold text-[#8B6914]">
                        {activeSelectedPackage.normalPriceLabel} &rarr;{' '}
                        MEPlanner: {activeSelectedPackage.priceMain}
                      </p>
                      <p className="text-[11px] text-stone-600">
                        {activeSelectedPackage.priceSubBadge}
                      </p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                        {lang === 'ID'
                          ? 'Fitur & Fasilitas Paket:'
                          : 'Included Plan Features:'}
                      </p>
                      <ul className="space-y-2 text-xs text-stone-800">
                        {activeSelectedPackage.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Transaction Security & Anti-Duplicate Protection Box */}
                  <div className="p-4 rounded-2xl bg-white/90 border border-[#D4AF37]/40 space-y-2 text-xs min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-[#8B6914] flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-[#B68D40] shrink-0" />
                        <span>
                          {lang === 'ID'
                            ? 'Jaminan Transaksi Aman Anti-Duplikat'
                            : 'Safe & Anti-Duplicate Transaction Protection'}
                        </span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        RESMI &amp; AMAN
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-stone-700 space-y-0.5 bg-[#FAF8F5] p-2.5 rounded-xl border border-stone-200/90 min-w-0 overflow-hidden">
                      <p className="truncate">
                        <span className="text-stone-500">Order ID:</span>{' '}
                        <strong className="text-stone-900">
                          {activeTransaction?.orderId || currentOrderId}
                        </strong>
                      </p>
                      <p className="truncate">
                        <span className="text-stone-500">
                          {lang === 'ID'
                            ? 'Kode Unik Transaksi:'
                            : 'Unique Transaction Key:'}
                        </span>{' '}
                        <strong className="text-[#8B6914]">
                          {activeTransaction?.idempotencyKey ||
                            currentIdempotencyKey}
                        </strong>
                      </p>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {lang === 'ID'
                        ? 'Dilindungi Sistem Keamanan Transaksi: Jika koneksi terputus saat konfirmasi, Anda dapat mengulangi verifikasi kapan saja tanpa khawatir pesanan ganda.'
                        : 'Protected by Transaction Security: If your connection drops during confirmation, you can safely retry without duplicate orders.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN (lg:col-span-7): AUTOMATIC 3-STEP WIZARD SCREENS (ONLY CURRENT STEP RENDERED) */}
              <div className="lg:col-span-7 min-w-0">
                {/* ===================================================================== */}
                {/* SCREEN 1: IDENTITAS KLIEN & PILIH METODE PEMBAYARAN AMAN              */}
                {/* ===================================================================== */}
                {checkoutWizardStep === 1 && (
                  <form
                    onSubmit={handleProceedToStep2}
                    className="rounded-3xl bg-white border border-[#D4AF37]/45 p-5 sm:p-7 shadow-[0_12px_36px_rgba(182,141,64,0.1)] space-y-6 min-w-0 overflow-hidden"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-200/80">
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#8B6914]">
                          {lang === 'ID'
                            ? 'Langkah 1 dari 3 • Identitas Klien & Pilih Metode Pembayaran Aman'
                            : 'Step 1 of 3 • Client Identity & Select Secure Payment Method'}
                        </span>
                        <h3 className="font-serif text-lg sm:text-xl font-extrabold text-stone-900 mt-0.5">
                          {lang === 'ID'
                            ? 'Data Pemesan & Kanal Pembayaran Resmi'
                            : 'Buyer Details & Official Payment Channel'}
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider self-start sm:self-auto shrink-0">
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'ID' ? 'Transaksi Terenkripsi SSL' : 'SSL Secured Checkout'}
                        </span>
                      </span>
                    </div>

                    {/* Client Identity Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-700 mb-1.5">
                          {lang === 'ID'
                            ? 'Nama Pasangan Mempelai *'
                            : 'Couple Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={buyerCoupleName}
                          onChange={(e) => setBuyerCoupleName(e.target.value)}
                          placeholder={
                            lang === 'ID'
                              ? 'Misal: Romeo & Juliet'
                              : 'e.g. Romeo & Juliet'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-xs font-bold text-stone-900 focus:border-[#B68D40] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-700 mb-1.5">
                          {lang === 'ID'
                            ? 'No. WhatsApp Konfirmasi (Opsional)'
                            : 'WhatsApp Number (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={buyerWhatsapp}
                          onChange={(e) => setBuyerWhatsapp(e.target.value)}
                          placeholder={
                            lang === 'ID'
                              ? '0812xxxxxxxx'
                              : '+1 / +62 / International WhatsApp'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-xs font-medium text-stone-900 focus:border-[#B68D40] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-700 mb-1.5">
                          {lang === 'ID'
                            ? 'Email Aktif Klien (Wajib — Tujuan Pengiriman 4 Akun & Lisensi) *'
                            : 'Active Client Email (Required — Destination for 4 Core Accounts & License) *'}
                        </label>
                        <input
                          type="email"
                          required
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder={
                            lang === 'ID'
                              ? 'email.anda@domain.com'
                              : 'your.email@domain.com'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-xs font-bold text-stone-900 focus:border-[#B68D40] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Selectable Wallet / Gateway Cards */}
                    <div className="space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-stone-700">
                          {lang === 'ID'
                            ? `Pilih Metode Pembayaran Resmi (${activeMarketChannels.length} Kanal Aktif)`
                            : `Select Official Payment Method (${activeMarketChannels.length} Active Channels)`}
                        </label>
                        <span className="text-[10px] font-bold text-[#8B6914]">
                          {lang === 'ID' ? 'Pasar Indonesia (IDR)' : 'Global Market (USD)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                        {activeMarketChannels.map((ch) => {
                          const Icon = getCategoryIcon(ch.category);
                          const isActive = selectedChannel?.id === ch.id;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => setSelectedChannelId(ch.id)}
                              className={`min-w-0 overflow-hidden p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-2.5 ${
                                isActive
                                  ? 'bg-gradient-to-br from-[#FAF3E3] to-[#F3E5C8]/70 border-2 border-[#B68D40] shadow-sm'
                                  : 'bg-[#FAF8F5] hover:bg-[#FAF3E3]/50 border-stone-200/90'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                    isActive
                                      ? 'bg-gradient-to-br from-[#C5A059] to-[#B68D40] text-white shadow-2xs'
                                      : 'bg-white border border-[#D4AF37]/35 text-[#8B6914]'
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/90 border border-[#D4AF37]/30 text-[#8B6914] mb-1">
                                    {ch.category.replace('_', ' ')}
                                  </span>
                                  <p className="text-xs font-extrabold text-stone-900 leading-snug break-words">
                                    {ch.providerName}
                                  </p>
                                  {ch.networkOrBranch && (
                                    <p className="text-[10px] text-stone-500 truncate mt-0.5">
                                      {ch.networkOrBranch}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-1 ${
                                  isActive
                                    ? 'bg-[#8B6914] text-white'
                                    : 'border border-stone-300 bg-white'
                                }`}
                              >
                                {isActive && <Check className="w-3 h-3" />}
                              </div>
                            </button>
                          );
                        })}

                        {/* Show upcoming Auto-Mayar QRIS card cleanly when Mayar toggle is OFF in Superadmin */}
                        {lang === 'ID' && !isMayarAutoEnabled && (
                          <div
                            aria-disabled="true"
                            className="min-w-0 overflow-hidden p-3.5 rounded-2xl border border-dashed border-stone-300 bg-stone-50/90 text-left flex items-start justify-between gap-2.5 opacity-80 select-none"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 bg-white border border-stone-200 text-stone-400">
                                <QrCode className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1 mb-1">
                                  <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-800">
                                    SEGERA AKTIF
                                  </span>
                                  <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-white border border-stone-200 text-stone-500">
                                    OTOMATIS
                                  </span>
                                </div>
                                <p className="text-xs font-extrabold text-stone-700 leading-snug break-words">
                                  QRIS &amp; VA Otomatis (Mayar)
                                </p>
                                <p className="text-[10px] text-stone-500 mt-0.5">
                                  Menunggu aktivasi merchant Mayar • Gunakan QRIS Manual di samping
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FAF8F5] border border-stone-200/90 text-[11px] text-stone-600 leading-relaxed cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checkoutConsentAccepted}
                        onChange={(e) => {
                          setCheckoutConsentAccepted(e.target.checked);
                          if (e.target.checked && checkoutError) {
                            setCheckoutError(null);
                          }
                        }}
                        required
                        className="mt-0.5 w-4 h-4 accent-[#8B6914] rounded shrink-0 cursor-pointer"
                      />
                      <span>
                        {lang === 'ID' ? (
                          <>
                            Saya menyetujui{' '}
                            <a
                              href="/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Kebijakan Privasi
                            </a>{' '}
                            &amp;{' '}
                            <a
                              href="/terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Syarat Ketentuan
                            </a>{' '}
                            MEPlan, termasuk pemrosesan data transaksi &amp; acara sesuai UU PDP dan PP No. 33/2026.
                          </>
                        ) : (
                          <>
                            I agree to MEPlan&apos;s{' '}
                            <a
                              href="/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Privacy Policy
                            </a>{' '}
                            &amp;{' '}
                            <a
                              href="/terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Terms of Service
                            </a>{' '}
                            for order and event data processing under Indonesia&apos;s PDP Law.
                          </>
                        )}
                      </span>
                    </label>

                    {checkoutError && (
                      <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3.5 py-2.5 rounded-xl">
                        {checkoutError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full max-w-full py-3.5 sm:py-4 px-4 sm:px-5 rounded-2xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all text-center leading-snug"
                    >
                      <span className="min-w-0 break-words">
                        {lang === 'ID'
                          ? 'Lanjut ke Pembayaran Otomatis (Langkah 2)'
                          : 'Proceed to Automated Payment (Step 2)'}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </form>
                )}

                {/* ===================================================================== */}
                {/* SCREEN 2: EKSEKUSI PEMBAYARAN OTOMATIS & VERIFIKASI SECURITY          */}
                {/* ===================================================================== */}
                {checkoutWizardStep === 2 && selectedChannel && (
                  <div className="rounded-3xl bg-white border border-[#D4AF37]/45 p-5 sm:p-7 shadow-[0_12px_36px_rgba(182,141,64,0.1)] space-y-5 min-w-0 overflow-hidden">
                    {/* Top Bar inside Step 2 Card */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200/80">
                      <button
                        type="button"
                        onClick={() => setCheckoutWizardStep(1)}
                        className="max-w-full inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-[#FAF3E3] text-stone-700 hover:text-[#8B6914] text-xs font-extrabold transition-all"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {lang === 'ID'
                            ? 'Ubah Data / Metode (Langkah 1)'
                            : 'Edit Details / Method (Step 1)'}
                        </span>
                      </button>

                      <span
                        title={
                          lang === 'ID'
                            ? 'Batas waktu kunci harga promo selama 24 jam'
                            : '24-hour promotional price lock countdown timer'
                        }
                        className="max-w-full inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] text-xs font-mono font-extrabold shadow-2xs"
                      >
                        <Clock className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
                        <span className="truncate">
                          {lang === 'ID'
                            ? `Kunci Harga: ${formatCountdown(countdownSeconds)}`
                            : `Price Lock: ${formatCountdown(countdownSeconds)}`}
                        </span>
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#8B6914]">
                        {lang === 'ID'
                          ? 'Langkah 2 dari 3 • Eksekusi Pembayaran Otomatis & Verifikasi Security'
                          : 'Step 2 of 3 • Automated Payment Execution & Security Verification'}
                      </span>
                      <h3 className="font-serif text-lg sm:text-xl font-extrabold text-stone-900 mt-0.5 break-words">
                        {selectedChannel.providerName}
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5 break-words">
                        {lang === 'ID'
                          ? `Pemesan: ${buyerCoupleName} (${buyerEmail}) • Order ID: ${currentOrderId}`
                          : `Buyer: ${buyerCoupleName} (${buyerEmail}) • Order ID: ${currentOrderId}`}
                      </p>
                    </div>

                    {/* Locked Amount & Target Wallet/Account Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 min-w-0">
                      <div className="sm:col-span-5 min-w-0 p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 flex flex-col justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                            {lang === 'ID'
                              ? 'Nominal Terkunci'
                              : 'Locked Exact Amount'}
                          </p>
                          <p className="text-xl sm:text-2xl font-extrabold text-[#8B6914] mt-0.5 break-words">
                            {activeCheckoutAmountDisplay}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPaymentValue(
                              'amount',
                              String(activeSelectedPackage.amountNumeric)
                            )
                          }
                          className="w-full max-w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 transition-all"
                        >
                          {copiedPaymentKey === 'amount' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {lang === 'ID'
                                  ? 'Nominal Tersalin!'
                                  : 'Amount Copied!'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {lang === 'ID'
                                  ? 'Salin Nominal'
                                  : 'Copy Exact Amount'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="sm:col-span-7 min-w-0 p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 flex flex-col justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                              {selectedChannel.id === 'ch-mayar-id'
                                ? 'Payment Gateway Resmi'
                                : selectedChannel.category === 'PAYPAL'
                                  ? lang === 'ID'
                                    ? 'Merchant PayPal Resmi'
                                    : 'Official PayPal Merchant'
                                  : lang === 'ID'
                                    ? 'Nomor Rekening / Tujuan'
                                    : 'Target Account'}
                            </p>
                            {selectedChannel.networkOrBranch && (
                              <span className="text-[10px] font-extrabold text-[#8B6914] bg-[#FAF3E3] px-2 py-0.5 rounded-md border border-[#D4AF37]/30">
                                {selectedChannel.networkOrBranch}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs font-extrabold text-stone-900 break-words mt-1">
                            {selectedChannel.accountOrWalletAddress}
                          </p>
                          {selectedChannel.accountHolder && (
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              a.n.{' '}
                              <strong className="text-stone-700">
                                {selectedChannel.accountHolder}
                              </strong>
                            </p>
                          )}
                        </div>
                        {selectedChannel.id === 'ch-mayar-id' ? (
                          <div className="w-full py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px] inline-flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Verifikasi Otomatis via Webhook Mayar</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyPaymentValue(
                                'target-wallet',
                                selectedChannel.accountOrWalletAddress
                              )
                            }
                            className="w-full max-w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 shadow-2xs transition-all"
                          >
                            {copiedPaymentKey === 'target-wallet' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white shrink-0" />
                                <span className="truncate">
                                  {lang === 'ID'
                                    ? 'Alamat / Rekening Tersalin!'
                                    : 'Address / Account Copied!'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {lang === 'ID'
                                    ? 'Salin Tujuan Pembayaran'
                                    : 'Copy Payment Destination'}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* =============================================================== */}
                    {/* PLUGIN 1: CRYPTO WEB3 AUTO-PAY + ON-CHAIN BLOCKCHAIN VERIFIER   */}
                    {/* =============================================================== */}
                    {selectedChannel.category === 'CRYPTO' && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50/90 via-white to-[#FAF3E3]/60 border-2 border-[#D4AF37]/60 space-y-4 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                            <Coins className="w-4 h-4 text-[#B68D40] shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'Plugin Web3 Wallet & On-Chain Blockchain Verifier'
                                : 'Web3 Wallet Plugin & On-Chain Blockchain Verifier'}
                            </span>
                          </span>
                          {connectedWeb3Address && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono text-[10px] font-bold">
                              Connected: {connectedWeb3Address.slice(0, 6)}...
                              {connectedWeb3Address.slice(-4)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isConnectingWeb3}
                          onClick={() => void handleConnectAndPayWeb3()}
                          title={
                            lang === 'ID'
                              ? 'Bayar otomatis 1-klik menggunakan MetaMask, TrustWallet, atau TronLink'
                              : 'One-click payment via MetaMask, TrustWallet, or TronLink'
                          }
                          className="w-full max-w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white border border-[#B68D40] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all text-center leading-snug"
                        >
                          <Coins className="w-4 h-4 text-white shrink-0" />
                          <span className="min-w-0 break-words">
                            {isConnectingWeb3
                              ? lang === 'ID'
                                ? 'Menghubungkan Web3 Wallet...'
                                : 'Connecting Web3 Wallet...'
                              : lang === 'ID'
                                ? 'Bayar via Web3 Wallet'
                                : 'Pay via Web3 Wallet'}
                          </span>
                        </button>

                        {selectedChannel.qrCodeImageUrl && (
                          <div className="p-3 rounded-2xl bg-white border border-stone-200 flex flex-col items-center text-center space-y-1.5">
                            <p className="text-[11px] font-bold text-stone-700">
                              {lang === 'ID'
                                ? 'Atau Scan QR Deposit Crypto Resmi:'
                                : 'Or Scan Official Crypto Deposit QR:'}
                            </p>
                            <img
                              src={selectedChannel.qrCodeImageUrl}
                              alt={selectedChannel.providerName}
                              className="max-h-48 w-auto rounded-xl border border-stone-200 p-1.5 bg-white"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* =============================================================== */}
                    {/* PLUGIN 2: PAYPAL / CREDIT CARD SMART POPUP & QR                 */}
                    {/* =============================================================== */}
                    {(selectedChannel.category === 'PAYPAL' ||
                      selectedChannel.category === 'CREDIT_CARD') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-sky-50/80 via-white to-indigo-50/40 border-2 border-sky-300/80 space-y-4 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-950 flex items-center gap-1.5">
                            <Globe className="w-4 h-4 text-[#0070BA] shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'PayPal & Visa/Mastercard Smart Checkout Popup'
                                : 'PayPal & Visa/Mastercard Smart Checkout Popup'}
                            </span>
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold">
                            Auto-Capture Ready
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={handleOpenPaypalSmartPopup}
                          title={
                            lang === 'ID'
                              ? 'Buka jendela pembayaran resmi PayPal, Visa, atau Mastercard'
                              : 'Open official PayPal, Visa, or Mastercard checkout popup'
                          }
                          className="w-full max-w-full py-3.5 px-4 rounded-2xl bg-[#0070BA] hover:bg-[#005EA6] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all text-center leading-snug"
                        >
                          <CreditCard className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 break-words">
                            {lang === 'ID'
                              ? 'Checkout PayPal / Kartu'
                              : 'PayPal / Card Checkout'}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </button>

                        <div className="p-3.5 rounded-2xl bg-white border border-sky-200/80 flex flex-col items-center text-center space-y-2">
                          <p className="text-xs font-extrabold text-stone-900">
                            {lang === 'ID'
                              ? 'Atau Scan QR Code PayPal Resmi My Event Planner:'
                              : 'Or Scan Official My Event Planner PayPal QR Code:'}
                          </p>
                          <img
                            src={
                              selectedChannel.qrCodeImageUrl ||
                              '/paypal-qr-mwm.png'
                            }
                            alt="Official PayPal QR Code"
                            className="max-h-48 w-auto rounded-xl border border-sky-100 shadow-xs p-2 bg-white"
                          />
                        </div>
                      </div>
                    )}

                    {/* =============================================================== */}
                    {/* PLUGIN 3: MAYAR INSTANT / QRIS MANUAL + UPLOAD BUKTI BAYAR (IDR)*/}
                    {/* =============================================================== */}
                    {(selectedChannel.category === 'QRIS' ||
                      selectedChannel.category === 'BANK_TRANSFER' ||
                      selectedChannel.category === 'EWALLET') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#FAF3E3]/70 via-white to-emerald-50/40 border-2 border-[#D4AF37]/55 space-y-4 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                            <QrCode className="w-4 h-4 text-[#8B6914] shrink-0" />
                            <span>
                              {selectedChannel.id === 'ch-mayar-id'
                                ? 'Pembayaran Otomatis Mayar (QRIS, Virtual Account & E-Wallet)'
                                : 'QRIS Manual (DANA Bisnis / Semua Bank & E-Wallet)'}
                            </span>
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              selectedChannel.id === 'ch-mayar-id'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {selectedChannel.id === 'ch-mayar-id'
                              ? 'Otomatis Aktif'
                              : 'Manual • Upload Bukti'}
                          </span>
                        </div>

                        {selectedChannel.id === 'ch-mayar-id' ? (
                          <div className="space-y-3">
                            {TURNSTILE_PUBLIC_SITE_KEY && (
                              <div className="flex justify-center py-1">
                                <TurnstileWidget
                                  siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                                  action="checkout"
                                  onToken={(tok) => setCheckoutTurnstileToken(tok)}
                                  onError={() => setCheckoutTurnstileToken('')}
                                />
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={isLaunchingMayar}
                              onClick={() => void handleLaunchMayarCheckout()}
                              className="w-full max-w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                            >
                              {isLaunchingMayar ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                                  <span>Membuat Tautan Pembayaran Mayar...</span>
                                </>
                              ) : (
                                <>
                                  <QrCode className="w-4 h-4 shrink-0" />
                                  <span>
                                    Bayar Sekarang via Mayar (QRIS / VA / E-Wallet)
                                  </span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                </>
                              )}
                            </button>

                            {mayarRedirectUrl && (
                              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                                <a
                                  href={mayarRedirectUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-extrabold text-emerald-800 underline inline-flex items-center gap-1"
                                >
                                  <span>Buka ulang halaman pembayaran Mayar</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {/* Manual QRIS Image Display (DANA Bisnis / Custom QRIS uploaded in Superadmin) */}
                            {selectedChannel.qrCodeImageUrl || resolvedManualQrisImage ? (
                              <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/40 flex flex-col items-center text-center space-y-2 shadow-2xs">
                                <p className="text-xs font-extrabold text-stone-900">
                                  Scan QRIS Resmi — {selectedChannel.providerName}
                                </p>
                                <img
                                  src={selectedChannel.qrCodeImageUrl || resolvedManualQrisImage}
                                  alt="QRIS Manual MEPlan"
                                  className="max-h-64 w-auto rounded-xl border border-stone-200 p-2 bg-white shadow-xs"
                                />
                                <p className="text-[11px] text-stone-500">
                                  Bayar tepat sebesar{' '}
                                  <strong className="text-stone-900">
                                    {activeCheckoutAmountDisplay}
                                  </strong>{' '}
                                  menggunakan DANA, GoPay, OVO, ShopeePay, atau M-Banking.
                                </p>
                              </div>
                            ) : (
                              <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 space-y-1">
                                <p className="font-extrabold">
                                  Kode QRIS Manual sedang disiapkan admin.
                                </p>
                                <p className="text-[11px] text-amber-900/90 leading-relaxed">
                                  Admin dapat langsung mengunggah gambar QRIS DANA Bisnis di{' '}
                                  <strong>Superadmin → Pembayaran → QRIS Manual</strong>, atau pembeli dapat meminta QRIS resmi lewat{' '}
                                  <strong>support@meplan.biz.id</strong> lalu mengunggah bukti transfer di bawah.
                                </p>
                              </div>
                            )}

                            {/* Upload Bukti Pembayaran (Required for Manual QRIS / Transfer) */}
                            <div className="p-4 rounded-2xl bg-white border-2 border-dashed border-[#D4AF37]/60 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                                  <Upload className="w-4 h-4 text-[#B68D40] shrink-0" />
                                  <span>Unggah Bukti Pembayaran (Screenshot / Struk) *</span>
                                </p>
                                {proofImageUrl && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                    ✓ Bukti Terlampir
                                  </span>
                                )}
                              </div>

                              {proofImageUrl ? (
                                <div className="flex flex-col sm:flex-row items-center gap-3 p-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200">
                                  <img
                                    src={proofImageUrl}
                                    alt="Preview Bukti Pembayaran"
                                    className="w-24 h-24 object-cover rounded-lg border border-stone-300 bg-white shrink-0"
                                  />
                                  <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                                    <p className="text-xs font-bold text-stone-900 truncate">
                                      {proofFileName || 'bukti-pembayaran.webp'}
                                    </p>
                                    <p className="text-[11px] text-emerald-700 font-semibold">
                                      Bukti berhasil dikompresi &amp; siap dikirim untuk verifikasi admin.
                                    </p>
                                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-bold cursor-pointer">
                                        <Upload className="w-3 h-3" />
                                        <span>Ganti Foto</span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          onChange={handleProofFileChange}
                                          className="hidden"
                                        />
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setProofImageUrl('');
                                          setProofFileName('');
                                        }}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Hapus</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <label className="flex flex-col items-center justify-center gap-1.5 py-5 px-4 rounded-xl bg-[#FAF8F5] hover:bg-[#FAF3E3]/70 border border-stone-200 cursor-pointer transition-all text-center">
                                  <Upload className="w-6 h-6 text-[#B68D40]" />
                                  <span className="text-xs font-extrabold text-stone-900">
                                    {isCompressingProof
                                      ? 'Mengompresi gambar bukti...'
                                      : 'Klik untuk Pilih Foto / Screenshot Bukti Bayar'}
                                  </span>
                                  <span className="text-[10px] text-stone-500">
                                    Format JPG, PNG, atau WEBP (maks. 10 MB, otomatis dikompresi ringan)
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={isCompressingProof}
                                    onChange={handleProofFileChange}
                                    className="hidden"
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        )}

                        {selectedChannel.instructions && (
                          <p className="text-xs text-stone-600 leading-relaxed">
                            {selectedChannel.instructions}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Feedback Banner if Web3 or Popup was triggered */}
                    {verificationFeedback && (
                      <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-semibold leading-relaxed">
                        {verificationFeedback}
                      </div>
                    )}

                    {/* Timeout Recovery Banner inside Step 2 */}
                    {activeTransaction?.status === 'FAILED_TIMEOUT' && (
                      <div className="p-4 rounded-2xl bg-amber-50 text-stone-900 border-2 border-amber-400 shadow-sm space-y-3 min-w-0">
                        <div className="flex items-start gap-3 min-w-0">
                          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                          <div className="space-y-1 text-xs leading-relaxed min-w-0">
                            <p className="font-extrabold text-amber-800 uppercase tracking-wider">
                              {lang === 'ID'
                                ? `Peringatan Koneksi Terputus (Percobaan #${activeTransaction.retryCount || 0})`
                                : `Network Interrupted (Retry #${activeTransaction.retryCount || 0})`}
                            </p>
                            <p className="text-stone-700">{activeTransaction.lastErrorOrTimeoutReason}</p>
                            <p className="font-mono text-[10px] text-[#8B6914] break-all">
                              {lang === 'ID' ? 'Kode Unik Transaksi:' : 'Unique Transaction Key:'}{' '}
                              {activeTransaction.idempotencyKey}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isSubmittingPayment}
                          onClick={() =>
                            void executeIdempotentPaymentSubmission()
                          }
                          className="w-full max-w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-all text-center leading-snug"
                        >
                          <RefreshCw
                            className={`w-4 h-4 shrink-0 ${
                              isSubmittingPayment ? 'animate-spin' : ''
                            }`}
                          />
                          <span className="min-w-0 break-words">
                            {lang === 'ID'
                              ? 'Ulangi Verifikasi Pembayaran'
                              : 'Retry Payment Verification'}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Automatic Security Verification Form (Advances to Step 3) */}
                    <form
                      onSubmit={handleConfirmPaymentSubmit}
                      className="space-y-3 pt-2 border-t border-stone-200/80 min-w-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <label className="text-[11px] font-extrabold uppercase tracking-wider text-stone-700">
                            {selectedChannel.category === 'PAYPAL' ||
                            selectedChannel.category === 'CREDIT_CARD'
                              ? lang === 'ID'
                                ? 'ID Transaksi PayPal / 4 Digit Terakhir Kartu *'
                                : 'PayPal Transaction ID / Card Last 4 Digits *'
                              : selectedChannel.id === 'ch-mayar-id'
                                ? 'Nomor Order / Referensi Mayar *'
                                : 'Nomor Referensi / Catatan Transfer (Opsional jika sudah unggah bukti)'}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentReference(`INV-${currentOrderId}`)
                            }
                            className="text-[10px] font-extrabold text-[#8B6914] hover:underline text-left"
                          >
                            {lang === 'ID'
                              ? `+ Gunakan ID Invoice Otomatis (INV-${currentOrderId})`
                              : `+ Auto-Fill Invoice ID (INV-${currentOrderId})`}
                          </button>
                        </div>
                        <input
                          type="text"
                          required={
                            selectedChannel.id === 'ch-mayar-id' ||
                            selectedChannel.category === 'PAYPAL' ||
                            selectedChannel.category === 'CREDIT_CARD' ||
                            !proofImageUrl
                          }
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder={
                            selectedChannel.category === 'PAYPAL' ||
                            selectedChannel.category === 'CREDIT_CARD'
                              ? `PAYPAL-${currentOrderId}`
                              : `Opsional: Nomor RRN / nama pengirim di DANA / M-Banking`
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-xs font-mono font-bold text-stone-900 focus:border-[#B68D40] focus:bg-white focus:outline-none"
                        />
                      </div>

                      {checkoutError && (
                        <p className="text-xs font-bold text-rose-600">
                          {checkoutError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 bg-[#FAF8F5] px-3 py-2 rounded-xl border border-stone-200/80 min-w-0 overflow-hidden">
                        <span className="font-mono text-[10px] truncate max-w-full">
                          {lang === 'ID' ? 'Kode Unik Transaksi:' : 'Unique Transaction Key:'} {currentIdempotencyKey}
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingPayment}
                        title={
                          selectedChannel.category === 'CRYPTO'
                            ? lang === 'ID'
                              ? 'Verifikasi otomatis transaksi di Blockchain dan selesaikan order'
                              : 'Auto-verify transaction on Blockchain and complete order'
                            : selectedChannel.category === 'PAYPAL' ||
                                selectedChannel.category === 'CREDIT_CARD'
                              ? lang === 'ID'
                                ? 'Verifikasi pembayaran PayPal/Kartu dan lanjutkan otomatis'
                                : 'Verify PayPal/Card payment and continue automatically'
                              : lang === 'ID'
                                ? 'Verifikasi pembayaran dan aktifkan lisensi otomatis'
                                : 'Verify payment and activate license automatically'
                        }
                        className="w-full max-w-full py-3.5 sm:py-4 px-4 sm:px-5 rounded-2xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all text-center leading-snug"
                      >
                        {isSubmittingPayment ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                            <span className="min-w-0 break-words">
                              {lang === 'ID'
                                ? 'Memverifikasi Pembayaran...'
                                : 'Verifying Payment...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span className="min-w-0 break-words">
                              {lang === 'ID'
                                ? 'Konfirmasi Pembayaran →'
                                : 'Confirm Payment →'}
                            </span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                )}

                {/* ===================================================================== */}
                {/* SCREEN 3: SERTIFIKAT KEAMANAN, BUKTI PEMBAYARAN & KONTAK PRIORITAS    */}
                {/* ===================================================================== */}
                {checkoutWizardStep === 3 && (
                  <div className="rounded-3xl bg-gradient-to-br from-emerald-50/90 via-[#FFFDF9] to-amber-50/60 border-2 border-emerald-400 text-stone-900 p-5 sm:p-7 shadow-[0_18px_45px_rgba(16,185,129,0.12)] space-y-5 animate-fadeIn min-w-0 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-emerald-200">
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800">
                          {lang === 'ID'
                            ? 'Langkah 3 dari 3 • Pembayaran Tercatat & Sertifikat Keamanan'
                            : 'Step 3 of 3 • Payment Recorded & Security Certificate'}
                        </span>
                        <h3 className="font-serif text-xl sm:text-2xl font-extrabold text-stone-900 mt-0.5 flex items-center gap-2">
                          <FileCheck2 className="w-6 h-6 text-emerald-600 shrink-0" />
                          <span>
                            {lang === 'ID'
                              ? 'Bukti Konfirmasi Pembayaran Resmi'
                              : 'Official Payment Confirmation Certificate'}
                          </span>
                        </h3>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          activeTransaction?.onChainVerified ||
                          activeTransaction?.status === 'PAID_VERIFIED'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]'
                        }`}
                      >
                        {activeTransaction?.onChainVerified
                          ? '⛓️ PAID_VERIFIED (On-Chain Confirmed)'
                          : activeTransaction?.status === 'PAID_VERIFIED'
                            ? lang === 'ID'
                              ? '✓ LUNAS TERVERIFIKASI'
                              : '✓ PAID_VERIFIED'
                            : lang === 'ID'
                              ? '⏳ MENUNGGU VERIFIKASI (MAKS. H+3)'
                              : '⏳ PENDING VERIFICATION (MAX D+3)'}
                      </span>
                    </div>

                    {/* Digital Certificate Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white p-4 rounded-2xl border border-emerald-200 text-stone-800 font-mono min-w-0 shadow-2xs">
                      <div className="min-w-0">
                        <span className="text-emerald-700 text-[10px] font-bold block">
                          Order ID:
                        </span>
                        <strong className="text-stone-900 break-all">
                          {activeTransaction?.orderId || currentOrderId}
                        </strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-emerald-700 text-[10px] font-bold block">
                          {lang === 'ID'
                            ? 'Kode Unik Transaksi:'
                            : 'Unique Transaction Key:'}
                        </span>
                        <strong className="text-[#8B6914] break-all">
                          {activeTransaction?.idempotencyKey ||
                            currentIdempotencyKey}
                        </strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-emerald-700 text-[10px] font-bold block">
                          {lang === 'ID'
                            ? 'Paket & Nominal:'
                            : 'Plan & Amount:'}
                        </span>
                        <strong className="text-stone-900 break-words">
                          {activeTransaction?.packageTier ||
                            selectedCheckoutTier}{' '}
                          •{' '}
                          {activeTransaction?.amountDisplay ||
                            activeCheckoutAmountDisplay}
                        </strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-emerald-700 text-[10px] font-bold block">
                          {lang === 'ID'
                            ? 'Metode & Referensi:'
                            : 'Wallet & Reference:'}
                        </span>
                        <strong className="text-stone-900 break-all">
                          {activeTransaction?.channelProviderName ||
                            selectedChannel?.providerName}{' '}
                          (
                          {activeTransaction?.paymentReference ||
                            paymentReference}
                          )
                        </strong>
                      </div>
                    </div>

                    {(activeTransaction?.proofImageUrl || proofImageUrl) && (
                      <div className="p-3.5 rounded-2xl bg-white border border-emerald-200 flex items-center gap-3.5">
                        <img
                          src={activeTransaction?.proofImageUrl || proofImageUrl}
                          alt="Bukti Pembayaran Terlampir"
                          className="w-16 h-16 object-cover rounded-xl border border-stone-200 shrink-0"
                        />
                        <div className="min-w-0 text-xs">
                          <p className="font-extrabold text-emerald-900">
                            ✓ Bukti Pembayaran Terlampir
                          </p>
                          <p className="text-stone-600 text-[11px] mt-0.5">
                            Tangkapan layar bukti transfer Anda sudah diterima admin MEPlan untuk verifikasi &amp; aktivasi paket.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Optional Blockchain Explorer Proof & Provisioned Client Badges */}
                    {(activeTransaction?.blockchainExplorerUrl ||
                      activeTransaction?.provisionedClientId) && (
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {activeTransaction?.blockchainExplorerUrl && (
                          <a
                            href={activeTransaction.blockchainExplorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={
                              lang === 'ID'
                                ? 'Lihat bukti transaksi on-chain di Blockchain Explorer'
                                : 'View on-chain transaction proof on Blockchain Explorer'
                            }
                            className="max-w-full inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] border border-[#D4AF37] text-[#8B6914] text-xs font-extrabold transition-all"
                          >
                            <Coins className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {lang === 'ID'
                                ? 'Bukti Blockchain'
                                : 'Blockchain Proof'}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        )}
                        {activeTransaction?.provisionedClientId && (
                          <span className="max-w-full inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-extrabold break-all">
                            🚀 Workspace Klien Otomatis Siap (
                            {activeTransaction.provisionedClientId})
                          </span>
                        )}
                      </div>
                    )}

                    {/* Exact SLA Message & Priority Email Contact */}
                    <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/50 flex items-start gap-3 min-w-0 shadow-2xs">
                      <div className="w-9 h-9 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div className="space-y-1.5 text-xs sm:text-sm text-stone-700 leading-relaxed min-w-0">
                        {lang === 'ID' ? (
                          <p>
                            Terima kasih! Pembayaran Anda telah tercatat. Tim
                            kami akan menghubungi Anda melalui email maksimal{' '}
                            <strong className="text-[#8B6914] underline decoration-[#D4AF37]/60 underline-offset-2">
                              H+3 setelah pembayaran
                            </strong>{' '}
                            untuk pengiriman akses 4 Akun Default &amp;
                            Workspace Klien. Untuk konfirmasi bukti bayar
                            prioritas, silakan hubungi:{' '}
                            <a
                              href={mailtoPostPaymentUrl}
                              className="font-extrabold text-emerald-700 underline hover:text-emerald-900 break-all"
                            >
                              {businessEmail}
                            </a>
                            .
                          </p>
                        ) : (
                          <p>
                            Thank you! Your payment confirmation has been
                            recorded. Our team will contact you via email within
                            a maximum of{' '}
                            <strong className="text-[#8B6914] underline decoration-[#D4AF37]/60 underline-offset-2">
                              3 days (D+3) after payment
                            </strong>{' '}
                            with your 4 Core Accounts &amp; Client Workspace
                            credentials. For priority payment receipt
                            confirmation, please contact:{' '}
                            <a
                              href={mailtoPostPaymentUrl}
                              className="font-extrabold text-emerald-700 underline hover:text-emerald-900 break-all"
                            >
                              {businessEmail}
                            </a>
                            .
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons on Step 3 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCheckoutPageOpen(false);
                            if (onQuickCreateWithGoogle) {
                              onQuickCreateWithGoogle({
                                email:
                                  buyerEmail.trim() || 'klien@gmail.com',
                                displayName:
                                  buyerCoupleName.trim() || 'Rayhan & Clarissa',
                                eventTitle:
                                  buyerCoupleName.trim() || 'Rayhan & Clarissa',
                                eventType:
                                  activeCatalogTheme?.eventType ||
                                  simEventType ||
                                  'WEDDING',
                                packageId: selectedWevPackageId,
                                catalogThemeId: activeCatalogTheme?.id,
                                catalogThemeName: activeCatalogTheme?.name,
                                themePreset: activeCatalogTheme?.themePreset,
                                themeLayoutArchetype:
                                  activeCatalogTheme?.layoutArchetype,
                                coverImageUrl:
                                  activeCatalogTheme?.coverBgUrl ||
                                  activeCatalogTheme?.thumbnailUrl,
                                heroImageUrl:
                                  activeCatalogTheme?.heroPrewedUrl ||
                                  activeCatalogTheme?.thumbnailUrl,
                              });
                            } else if (onOpenDemoManager) {
                              onOpenDemoManager(
                                activeDummyMeta.id,
                                simPackageTier,
                                activeCatalogTheme?.id
                              );
                            } else {
                              onOpenAdminPortal();
                            }
                          }}
                          className="max-w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm transition-all text-center leading-snug cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 break-words">
                            {lang === 'ID'
                              ? '🚀 Buka Management Planner Sesuai Paket Ini'
                              : '🚀 Open Management Planner for This Package'}
                          </span>
                        </button>
                        <a
                          href={mailtoPostPaymentUrl}
                          className="max-w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E6C76B] text-stone-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-all text-center leading-snug"
                        >
                          <Mail className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 break-words">
                            {lang === 'ID'
                              ? `Kirim Bukti Bayar Prioritas ke ${businessEmail}`
                              : `Send Priority Payment Receipt to ${businessEmail}`}
                          </span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPaymentValue(
                              'official-email',
                              businessEmail
                            )
                          }
                          className="max-w-full py-2.5 px-3.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-xs inline-flex items-center gap-1.5 transition-all shadow-2xs"
                        >
                          {copiedPaymentKey === 'official-email' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>
                                {lang === 'ID'
                                  ? 'Email Tersalin!'
                                  : 'Email Copied!'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[#8B6914] shrink-0" />
                              <span>
                                {lang === 'ID'
                                  ? 'Salin Email Resmi'
                                  : 'Copy Official Email'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCheckoutWizardStep(2)}
                        className="max-w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FAF3E3] border border-stone-200 text-stone-700 text-xs font-bold transition-all shadow-2xs"
                      >
                        {lang === 'ID'
                          ? '← Lihat Detail Pembayaran'
                          : '← View Payment Details'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          /* MAIN LANDING PAGE VIEW — 100% ORIGINAL CLEAN LUXURY MEPLANNER */
          <>
            {/* ================================================================= */}
            {/* SECTION 1: EDITORIAL MULTI-EVENT SPLIT HERO                       */}
            {/* ================================================================= */}
            <section className="relative bg-[#FAF8F5] py-14 sm:py-20 lg:py-24 border-b border-stone-200/80 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_-15%,rgba(197,160,89,0.14),transparent)]"
              />
              <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                {/* Left 7 Cols — Clean Editorial Copy Without Clutter Above Headline */}
                <div className="lg:col-span-7 text-left space-y-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8B6914]">
                    MEPlan.biz.id
                  </p>

                  <h1 className="font-editorial text-3xl sm:text-5xl lg:text-[50px] font-bold text-stone-950 leading-[1.1] tracking-tight">
                    <MotionWords
                      text={
                        lang === 'ID'
                          ? 'Undangan digital eksklusif dan persiapan acara dalam satu tempat.'
                          : 'Exclusive digital invitations and event planning in one place.'
                      }
                      delay={0.08}
                      stagger={0.055}
                      blurPx={8}
                    />
                  </h1>

                  <p className="text-stone-600 text-[15px] leading-relaxed max-w-lg">
                    {lang === 'ID'
                      ? 'Pilih tema, atur tamu & RSVP, pantau anggaran, hingga kirim undangan personal via WhatsApp.'
                      : 'Pick a theme, manage guests & RSVPs, track budgets, and share personal invitations effortlessly.'}
                  </p>

                  {/* Crisp 3-Action CTA Row */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenAdminPortal()}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-stone-950 hover:bg-stone-800 text-white font-semibold text-[13px] shadow-md shadow-stone-950/10 transition-all cursor-pointer"
                    >
                      <span>
                        {lang === 'ID' ? 'Mulai Gratis' : 'Start Free'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {onOpenDemoManager && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDemoManager(
                            activeDummyMeta.id,
                            'GRATIS',
                            activeCatalogTheme?.id
                          )
                        }
                        className="px-5 py-3 rounded-2xl border border-[#C5A059]/45 bg-[#FAF3E3]/70 hover:bg-[#FAF3E3] text-[#8B6914] font-semibold text-[13px] transition-all cursor-pointer"
                      >
                        {lang === 'ID' ? 'Coba Demo' : 'Try Demo'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        document
                          .getElementById('tema')
                          ?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="px-5 py-3 rounded-2xl border border-stone-300/90 bg-white hover:border-stone-400 text-stone-800 font-semibold text-[13px] transition-all cursor-pointer"
                    >
                      {lang === 'ID' ? 'Lihat Tema' : 'Browse Themes'}
                    </button>
                  </div>

                  {/* Understated Editorial Highlights Rail */}
                  <div className="pt-4 grid grid-cols-3 gap-4 max-w-lg border-t border-stone-200/80">
                    <div>
                      <p className="text-sm sm:text-base font-bold text-stone-950 tabular-nums">
                        5 {lang === 'ID' ? 'Kategori' : 'Categories'}
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {lang === 'ID'
                          ? 'Nikah, Ultah, Wisuda, Gala'
                          : 'Wedding, Gala & Summit'}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm sm:text-base font-bold text-stone-950 tabular-nums">
                        {MULTI_EVENT_THEME_CATALOG.length}{' '}
                        {lang === 'ID' ? 'Desain' : 'Themes'}
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {lang === 'ID'
                          ? 'Termasuk 3 tema 3D interaktif'
                          : 'Includes 3 interactive 3D worlds'}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm sm:text-base font-bold text-stone-950">
                        {lang === 'ID' ? 'Privat & Aman' : 'Private Access'}
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {lang === 'ID'
                          ? 'Tautan khusus tiap tamu'
                          : 'Personal guest links'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right 5 Cols — iPhone Mockup Frame + Event Switcher Below Phone */}
                <div className="lg:col-span-5 flex flex-col items-center">
                  {(() => {
                    const categoryThemes = MULTI_EVENT_THEME_CATALOG.filter(
                      (t) => t.eventType === simEventType
                    );
                    const heroThemes =
                      categoryThemes.length > 0
                        ? categoryThemes.slice(0, 8)
                        : MULTI_EVENT_THEME_CATALOG.slice(0, 8);
                    const currentPhoneTheme =
                      activeCatalogTheme || heroThemes[0];

                    return (
                      <>
                        <div
                          onClick={() => {
                            if (currentPhoneTheme) {
                              handleApplyCatalogThemeDemo(currentPhoneTheme);
                            } else {
                              openSimInvitationLightbox();
                            }
                          }}
                          title={
                            lang === 'ID'
                              ? 'Klik layar HP untuk membuka Demo Interaktif'
                              : 'Click phone screen to open Interactive Demo'
                          }
                          className="w-[270px] sm:w-[295px] mx-auto rounded-[46px] border-[10px] border-stone-900 bg-white shadow-[0_25px_60px_rgba(0,0,0,0.18)] overflow-hidden relative cursor-pointer group"
                        >
                          {/* Inside Phone Screen — 1:1 Archetype-Accurate Preview */}
                          {renderPhoneScreenPreview(
                            currentPhoneTheme,
                            activeDummyMeta.coupleLabel,
                            true
                          )}
                        </div>

                        {/* Champagne Gold Pagination Dots Below Phone */}
                        <div className="flex justify-center items-center gap-2 mt-4">
                          {heroThemes.map((tItem) => {
                            const isDotActive =
                              currentPhoneTheme?.id === tItem.id;
                            return (
                              <button
                                key={tItem.id}
                                type="button"
                                onClick={() => {
                                  setSelectedCatalogThemeId(tItem.id);
                                  setSelectedDemoClientId(tItem.dummyClientId);
                                  setSimEventType(tItem.eventType);
                                  setSimThemeOverride(tItem.themePreset);
                                }}
                                title={tItem.name}
                                className={`h-2 rounded-full transition-all cursor-pointer ${
                                  isDotActive
                                    ? 'w-6 bg-[#8B6914]'
                                    : 'w-2 bg-stone-300 hover:bg-stone-400'
                                }`}
                              />
                            );
                          })}
                        </div>

                        {/* Exclusive Event Category Switcher Positioned Below Phone Mockup */}
                        <div className="mt-4 inline-flex flex-wrap justify-center items-center gap-1 rounded-2xl border border-stone-200/90 bg-white/95 p-1 shadow-2xs max-w-full">
                          {(
                            [
                              {
                                id: 'WEDDING' as const,
                                label: lang === 'ID' ? 'Pernikahan' : 'Wedding',
                              },
                              {
                                id: 'BIRTHDAY' as const,
                                label: lang === 'ID' ? 'Ulang Tahun' : 'Birthday',
                              },
                              {
                                id: 'GRADUATION' as const,
                                label: lang === 'ID' ? 'Wisuda' : 'Graduation',
                              },
                              {
                                id: 'MEETING' as const,
                                label: lang === 'ID' ? 'Rapat' : 'Summit',
                              },
                              {
                                id: 'GALA_DINNER' as const,
                                label: 'Gala',
                              },
                            ] as const
                          ).map((cat) => {
                            const isCatActive = simEventType === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  setCatalogEventFilter(cat.id);
                                  setSimEventType(cat.id);
                                  const firstTheme =
                                    MULTI_EVENT_THEME_CATALOG.find(
                                      (t) => t.eventType === cat.id
                                    );
                                  if (firstTheme) {
                                    setSelectedCatalogThemeId(firstTheme.id);
                                    setSelectedDemoClientId(
                                      firstTheme.dummyClientId
                                    );
                                    setSimThemeOverride(firstTheme.themePreset);
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                                  isCatActive
                                    ? 'bg-stone-950 text-white shadow-2xs'
                                    : 'text-stone-600 hover:text-stone-950 hover:bg-stone-100/80'
                                }`}
                              >
                                {cat.label}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            </section>

            {/* ================================================================= */}
            {/* SECTION 2 (#tema): KATALOG TEMA LINTAS ACARA                      */}
            {/* ================================================================= */}
            <section
              id="tema"
              className="bg-white py-16 sm:py-20 border-b border-stone-200/80 scroll-mt-16"
            >
              <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center max-w-2xl mx-auto">
                  <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900">
                    {lang === 'ID'
                      ? 'Katalog Tema Lintas Acara'
                      : 'Multi-Event Theme Catalog'}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 mt-3 leading-relaxed">
                    {lang === 'ID'
                      ? 'Pilih kategori acara di bawah ini. Setiap tema tersinkronisasi penuh dengan editor Management Planner dan layar undangan tamu.'
                      : 'Select an event category below. Every theme syncs seamlessly with the Management Planner editor and guest invitation screen.'}
                  </p>
                </div>

                {/* Clean Search + Cascading Filter Popover for Theme Catalog */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-8 max-w-2xl mx-auto">
                  <div className="relative flex-1 min-w-[210px] max-w-xs">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={catalogSearchQuery}
                      onChange={(e) => setCatalogSearchQuery(e.target.value)}
                      placeholder={
                        lang === 'ID' ? 'Cari nama tema...' : 'Search theme name...'
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-medium text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#C5A059]"
                    />
                  </div>
                  <FilterPopover
                    buttonLabel={lang === 'ID' ? 'Filter Tema' : 'Filter Themes'}
                    groups={[
                      {
                        id: 'event_type',
                        label: lang === 'ID' ? 'Jenis Acara' : 'Event Type',
                        value: catalogEventFilter,
                        onChange: (v) => {
                          setCatalogEventFilter(v as 'ALL' | EventCategoryType);
                          setCatalogStyleFilter('ALL');
                        },
                        options: [
                          {
                            value: 'ALL',
                            label: lang === 'ID' ? 'Semua Acara' : 'All Events',
                          },
                          {
                            value: 'WEDDING',
                            label: lang === 'ID' ? 'Pernikahan' : 'Wedding',
                          },
                          {
                            value: 'BIRTHDAY',
                            label: lang === 'ID' ? 'Ulang Tahun' : 'Birthday',
                          },
                          {
                            value: 'GRADUATION',
                            label: lang === 'ID' ? 'Wisuda' : 'Graduation',
                          },
                          {
                            value: 'MEETING',
                            label: lang === 'ID' ? 'Rapat Resmi' : 'Corporate',
                          },
                          {
                            value: 'GALA_DINNER',
                            label: 'Gala Dinner',
                          },
                        ],
                      },
                      {
                        id: 'style',
                        label: lang === 'ID' ? 'Gaya Desain' : 'Design Style',
                        value: catalogStyleFilter,
                        onChange: (v) =>
                          setCatalogStyleFilter(v as 'ALL' | CatalogThemeStyle),
                        options: [
                          {
                            value: 'ALL',
                            label: lang === 'ID' ? 'Semua Gaya' : 'All Styles',
                          },
                          {
                            value: '3D',
                            label: lang === 'ID' ? '✨ 3D Interaktif' : '✨ Interactive 3D',
                          },
                          { value: 'MINIMALIS', label: 'Minimalis' },
                          { value: 'FLORAL', label: 'Floral' },
                          { value: 'ELEGAN', label: 'Elegan' },
                          { value: 'ADAT', label: 'Adat & Budaya' },
                          { value: 'CORPORATE', label: 'Resmi & Bisnis' },
                        ],
                      },
                    ]}
                  />
                </div>

                {/* 4-Column Grid of Clean Phone Mockup Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-10 max-w-6xl mx-auto">
                  {(showAllCatalogThemes
                    ? filteredCatalogThemes
                    : filteredCatalogThemes.slice(0, 8)
                  ).map((theme) => {
                    const dummyMetaForTheme =
                      SHOWCASE_DUMMY_CLIENT_METAS.find(
                        (m) => m.id === theme.dummyClientId
                      ) || SHOWCASE_DUMMY_CLIENT_METAS[0];
                    const cleanCategoryText =
                      theme.eventType === 'WEDDING'
                        ? lang === 'ID'
                          ? 'Pernikahan'
                          : 'Wedding'
                        : theme.eventType === 'BIRTHDAY'
                          ? lang === 'ID'
                            ? 'Ulang Tahun'
                            : 'Birthday'
                          : theme.eventType === 'GRADUATION'
                            ? lang === 'ID'
                              ? 'Wisuda'
                              : 'Graduation'
                            : theme.eventType === 'MEETING'
                              ? lang === 'ID'
                                ? 'Rapat Resmi'
                                : 'Corporate'
                              : 'Gala Dinner';

                    return (
                      <div
                        key={theme.id}
                        className="bg-white rounded-3xl p-4 border border-stone-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col items-center"
                      >
                        {/* Realistic iPhone Mockup — 1:1 Archetype-Accurate Preview */}
                        <div
                          onClick={() => handleApplyCatalogThemeDemo(theme)}
                          className="w-[200px] mx-auto rounded-[32px] border-[6px] border-stone-900 aspect-[9/18] overflow-hidden relative shadow-md bg-stone-950 cursor-pointer group"
                        >
                          {renderPhoneScreenPreview(
                            theme,
                            dummyMetaForTheme.coupleLabel,
                            false
                          )}
                        </div>

                        {/* Centered High-Contrast Theme Title, Swatches & 1-Sentence Human Description on White Card */}
                        <div className="text-center mt-3.5 mb-3 px-1">
                          <div className="flex items-center justify-center gap-1.5 mb-1.5">
                            {theme.paletteColors.map((hex, sIdx) => (
                              <span
                                key={`${theme.id}-sw-${sIdx}`}
                                className="w-3 h-3 rounded-full border border-stone-300 shadow-2xs"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <h3 className="text-sm font-bold text-stone-900">
                            {theme.name}
                          </h3>
                          <p className="text-[11px] font-semibold text-[#8B6914] mt-0.5">
                            {cleanCategoryText} &bull; {theme.styleCategory}
                          </p>
                          <p className="text-[11px] text-stone-600 mt-1 line-clamp-2 leading-relaxed">
                            {lang === 'ID' ? theme.taglineId : theme.taglineEn}
                          </p>
                        </div>

                        {/* Two Clean Action Buttons Side by Side */}
                        <div className="grid grid-cols-2 gap-2 w-full mt-auto">
                          <button
                            type="button"
                            onClick={() => handleApplyCatalogThemeDemo(theme)}
                            className="py-2.5 px-2 rounded-xl bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-900 border border-stone-300 font-bold text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#8B6914] shrink-0" />
                            <span>
                              {lang === 'ID' ? 'Lihat Contoh' : 'Live Demo'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCatalogThemeId(theme.id);
                              setSelectedDemoClientId(theme.dummyClientId);
                              setSimEventType(theme.eventType);
                              setSimThemeOverride(theme.themePreset);
                              setGoogleOnboardingPackageId('GRATIS');
                              setGoogleOnboardingEventType(theme.eventType);
                              setGoogleOnboardingThemeId(theme.id);
                              setIsGoogleOnboardingModalOpen(true);
                            }}
                            className="py-2.5 px-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1 shadow-2xs transition-all cursor-pointer"
                          >
                            <span>
                              {lang === 'ID' ? 'Pakai Tema Ini' : 'Use Theme'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination / View All 31 Themes Controls */}
                {filteredCatalogThemes.length > 8 && (
                  <div className="mt-10 flex flex-col items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setShowAllCatalogThemes((prev) => !prev)}
                      className="px-6 py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs inline-flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                    >
                      <span>
                        {showAllCatalogThemes
                          ? lang === 'ID'
                            ? 'Tampilkan Lebih Sedikit (8 Tema Utama)'
                            : 'Show Compact Grid (8 Themes)'
                          : lang === 'ID'
                            ? `Lihat Semua ${filteredCatalogThemes.length} Tema`
                            : `View All ${filteredCatalogThemes.length} Themes`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* ================================================================= */}
            {/* SECTION 3 (#fitur): 4 PILAR EKOSISTEM MEPLANNER                   */}
            {/* ================================================================= */}
            <section
              id="fitur"
              className="bg-[#FAF8F5] py-16 sm:py-20 border-b border-stone-200/80 scroll-mt-16"
            >
              <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center max-w-2xl mx-auto">
                  <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900">
                    {lang === 'ID'
                      ? '4 Pilar Ekosistem MEPlan'
                      : '4 Core Pillars of MEPlan'}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 mt-3 leading-relaxed">
                    {lang === 'ID'
                      ? 'Dirancang dari nol sebagai ruang kerja terpadu antara katalog desain, manajemen acara, privasi tamu, dan pengalaman hari-H.'
                      : 'Engineered from the ground up as a unified workspace connecting design catalog, event management, guest privacy, and event-day execution.'}
                  </p>
                </div>

                {/* 4 Clean Luxury White Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12 max-w-6xl mx-auto">
                  {/* Pillar 1: Sinkronisasi Katalog & Planner */}
                  <div className="bg-white border border-stone-200/90 rounded-3xl p-6 flex flex-col justify-between shadow-2xs">
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 flex items-center justify-center">
                        <LayoutDashboard className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Sinkronisasi Katalog & Planner'
                          : 'Catalog & Planner Sync'}
                      </h3>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {lang === 'ID'
                          ? 'Tema di katalog langsung diterapkan ke workspace lengkap dengan Live Preview Samping.'
                          : 'Catalog themes apply directly to your workspace complete with a side-by-side Live Preview.'}
                      </p>
                    </div>
                    <ul className="space-y-2 pt-5 mt-5 border-t border-stone-200/80 text-xs font-semibold text-stone-800">
                      {[
                        lang === 'ID'
                          ? `${MULTI_EVENT_THEME_CATALOG.length} Tema Multi-Kategori + 3D`
                          : `${MULTI_EVENT_THEME_CATALOG.length} Multi-Event & 3D Themes`,
                        lang === 'ID'
                          ? 'Live Preview Samping'
                          : 'Side-by-Side Live Preview',
                        lang === 'ID'
                          ? '6 Arketipe (Termasuk 3D Cinema)'
                          : '6 Layout Archetypes (incl. 3D)',
                      ].map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Pillar 2: Akses Tamu Berbasis Key Unik */}
                  <div className="bg-white border border-stone-200/90 rounded-3xl p-6 flex flex-col justify-between shadow-2xs">
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 flex items-center justify-center">
                        <KeyRound className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Akses Tamu Berbasis Key Unik'
                          : 'Unique Key Guest Access'}
                      </h3>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {lang === 'ID'
                          ? 'Privasi tamu terjaga; undangan hanya dapat dibuka menggunakan Key unik tanpa bocor di pencarian publik.'
                          : 'Guest privacy stays protected; invitations open exclusively via unique Keys with zero public directory leaks.'}
                      </p>
                    </div>
                    <ul className="space-y-2 pt-5 mt-5 border-t border-stone-200/80 text-xs font-semibold text-stone-800">
                      {[
                        lang === 'ID'
                          ? 'Token Key 21 Karakter'
                          : '21-Char Unique Key Token',
                        lang === 'ID'
                          ? 'Bebas Bocor Data Tamu'
                          : 'Zero Guest Data Leaks',
                        lang === 'ID'
                          ? 'Sapaan Nama Personal'
                          : 'Personalized Guest Greeting',
                      ].map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Pillar 3: Manajemen Jadwal, Budget & Tamu VIP */}
                  <div className="bg-white border border-stone-200/90 rounded-3xl p-6 flex flex-col justify-between shadow-2xs">
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 flex items-center justify-center">
                        <Calendar className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Manajemen Jadwal, Budget & Tamu VIP'
                          : 'Schedule, Budget & VIP Guest CRM'}
                      </h3>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {lang === 'ID'
                          ? 'Atur switch Acara Utama, hitung mundur otomatis, alokasi anggaran, checklist panitia, dan blast WhatsApp.'
                          : 'Control primary event switches, automated countdowns, budget allocation, committee checklists, and WhatsApp blasts.'}
                      </p>
                    </div>
                    <ul className="space-y-2 pt-5 mt-5 border-t border-stone-200/80 text-xs font-semibold text-stone-800">
                      {[
                        lang === 'ID'
                          ? 'Switch Sesi Acara Utama'
                          : 'Primary Session Switch',
                        lang === 'ID'
                          ? 'Kalkulator Budget & Vendor'
                          : 'Budget & Vendor Tracker',
                        lang === 'ID'
                          ? 'Blast WhatsApp 1-Klik'
                          : '1-Click WhatsApp Blast',
                      ].map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Pillar 4: Musik Bebas Klaim & Amplop Digital */}
                  <div className="bg-white border border-stone-200/90 rounded-3xl p-6 flex flex-col justify-between shadow-2xs">
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 flex items-center justify-center">
                        <Music className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Musik Bebas Klaim & Amplop Digital'
                          : 'Royalty-Free Music & Digital Envelope'}
                      </h3>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {lang === 'ID'
                          ? 'Pustaka musik NCS bebas hak cipta, embed Spotify/YouTube, serta rekening & QRIS fleksibel sesuai tuan rumah.'
                          : 'Curated NCS copyright-free audio, Spotify/YouTube embeds, and flexible host bank accounts & QRIS.'}
                      </p>
                    </div>
                    <ul className="space-y-2 pt-5 mt-5 border-t border-stone-200/80 text-xs font-semibold text-stone-800">
                      {[
                        lang === 'ID'
                          ? 'Musik NCS Bebas Klaim'
                          : 'NCS Royalty-Free Library',
                        lang === 'ID'
                          ? 'Embed Spotify & YouTube'
                          : 'Spotify & YouTube Embed',
                        lang === 'ID'
                          ? 'Amplop Bank, QRIS & Alamat'
                          : 'Bank, QRIS & Gift Address',
                      ].map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            {/* ================================================================= */}
            {/* SECTION 4: LAYAR PENERIMA TAMU & CHECK-IN HARI-H                  */}
            {/* ================================================================= */}
            <section className="py-12 bg-white border-b border-stone-200/80">
              <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <div className="relative overflow-hidden rounded-3xl bg-[#0F1419] border border-white/[0.08] text-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-2xl">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#C5A059]/12 blur-3xl"
                  />
                  <div className="relative z-10 lg:col-span-7 space-y-4">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                      {lang === 'ID'
                        ? 'PENERIMA TAMU & CHECK-IN HARI-H'
                        : 'EVENT-DAY RECEPTION & CHECK-IN'}
                    </p>
                    <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-white leading-[1.15] tracking-tight">
                      {lang === 'ID'
                        ? 'Sambut tamu kehormatan dengan check-in QR instan.'
                        : 'Welcome honored guests with instant QR check-in.'}
                    </h2>
                    <p className="text-[13px] sm:text-[14px] text-zinc-400 leading-relaxed max-w-xl">
                      {lang === 'ID'
                        ? 'Memudahkan panitia dan tim penerima tamu memverifikasi kehadiran tamu VIP, nomor meja, serta kuota pendamping secara real-time di lokasi acara.'
                        : 'Empower your usher and protocol team to verify VIP arrivals, table assignments, and guest headcount in real time at the venue entrance.'}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenDemoManager) {
                            onOpenDemoManager(
                              activeDummyMeta.id,
                              simPackageTier,
                              activeCatalogTheme?.id
                            );
                          } else {
                            onOpenAdminPortal();
                          }
                        }}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#C5A059] hover:bg-[#D4AF37] text-[#0B0F13] font-semibold text-[13px] transition-all cursor-pointer"
                      >
                        <span>
                          {lang === 'ID'
                            ? 'Coba Layar Penerima Tamu'
                            : 'Try Reception Screen'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Right 5 Cols: Clean Visual Preview Card of Guest Reception */}
                  <div className="relative z-10 lg:col-span-5">
                    <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                          <span className="text-xs font-semibold text-zinc-200">
                            {lang === 'ID' ? 'Layar Penerima Tamu' : 'Reception Live Screen'}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-[#D4AF37]">
                          QR READY
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] text-stone-900 p-4 flex items-center gap-3.5 shadow-lg">
                        <div className="w-11 h-11 rounded-xl bg-white text-[#8B6914] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                          <QrCode className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B6914]">
                            {lang === 'ID'
                              ? 'TAMU KEHORMATAN TERVERIFIKASI'
                              : 'VERIFIED HONORED GUEST'}
                          </p>
                          <p className="text-sm font-bold text-stone-950 truncate">
                            Bpk/Ibu Tamu VIP &amp; Keluarga
                          </p>
                          <p className="text-[11px] text-stone-600 tabular-nums">
                            Meja VIP 01 &bull; 2 Pax Hadir
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ================================================================= */}
            {/* SECTION 5: 4 PAKET RESMI MEPLAN (#paket / #harga alias)           */}
            {/* ================================================================= */}
            <div id="harga" className="scroll-mt-16" aria-hidden="true" />
            <section
              id="paket"
              className="py-16 sm:py-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-16"
            >
              <div className="text-center max-w-2xl mx-auto space-y-3">
                <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900">
                  {lang === 'ID' ? 'Pilihan Paket MEPlan' : 'MEPlan Plans'}
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {lang === 'ID'
                    ? 'Pilih paket acara pribadi atau langganan EO. Saat masa aktif berakhir, arsip data otomatis dikirim ke email Anda.'
                    : 'Choose a personal event pass or an EO subscription. When active time ends, your data archive is emailed automatically.'}
                </p>

                {/* Harian / Bulanan / Tahunan Toggle */}
                <div className="pt-2 inline-flex items-center gap-1 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-1">
                  <button
                    type="button"
                    onClick={() => setPricingBillingCycle('daily')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      pricingBillingCycle === 'daily'
                        ? 'bg-stone-950 text-white shadow-2xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    {lang === 'ID' ? 'Harian' : 'Daily'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingBillingCycle('monthly')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      pricingBillingCycle === 'monthly'
                        ? 'bg-stone-950 text-white shadow-2xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    {lang === 'ID' ? 'Bulanan' : 'Monthly'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingBillingCycle('yearly')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1 ${
                      pricingBillingCycle === 'yearly'
                        ? 'bg-stone-950 text-white shadow-2xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    <span>{lang === 'ID' ? 'Tahunan' : 'Yearly'}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 text-[10px] font-bold">
                      -{planCfg.personalYearlyDiscountPct}%
                    </span>
                  </button>
                </div>

                {/* Daily Extra Duration Selector (Free 14 Days First + Optional Extra Days) */}
                {pricingBillingCycle === 'daily' && (
                  <div className="mt-3 p-3 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 text-left space-y-2">
                    <p className="text-[11px] font-bold text-stone-800 text-center">
                      {lang === 'ID'
                        ? `Semua akun mulai dengan ${planCfg.freeTrialDays} hari gratis dulu — tambah durasi hanya jika diperlukan:`
                        : `Every account starts with ${planCfg.freeTrialDays} free days first — add extra days only if needed:`}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {[0, Math.max(5, planCfg.personalMinDays), 7, 14, 30]
                        .filter((v, idx, arr) => arr.indexOf(v) === idx)
                        .map((daysOpt) => (
                          <button
                            key={daysOpt}
                            type="button"
                            onClick={() => setPricingDailyExtraDays(daysOpt)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                              pricingDailyExtraDays === daysOpt
                                ? 'bg-stone-950 text-white border-stone-950'
                                : 'bg-white text-stone-700 border-stone-200 hover:border-[#B68D40]'
                            }`}
                          >
                            {daysOpt === 0
                              ? lang === 'ID'
                                ? `Gratis Saja (${planCfg.freeTrialDays} hr)`
                                : `Free Only (${planCfg.freeTrialDays}d)`
                              : `+${daysOpt} ${lang === 'ID' ? 'hari' : 'days'}`}
                          </button>
                        ))}
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-white border border-stone-200">
                        <span className="text-[10px] font-bold text-stone-500">+</span>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={pricingDailyExtraDays}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0)));
                            setPricingDailyExtraDays(val);
                          }}
                          aria-label={lang === 'ID' ? 'Jumlah hari tambahan' : 'Extra days'}
                          className="w-11 text-[11px] font-bold text-stone-900 bg-transparent outline-none text-center"
                        />
                        <span className="text-[10px] font-bold text-stone-500">
                          {lang === 'ID' ? 'hr' : 'd'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch min-w-0">
                {commercialPackages.map((pkg) => {
                  const isRoyal = pkg.styleVariant === 'royal';
                  const isExclusive = pkg.styleVariant === 'exclusive';

                  return (
                    <div
                      key={pkg.id}
                      className={`min-w-0 overflow-hidden rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all ${
                        isRoyal
                          ? 'bg-[#0D1117] text-white border border-stone-800 shadow-md relative'
                          : isExclusive && pkg.id === 'PREMIUM'
                            ? 'bg-[#FAF8F5] text-stone-900 border-2 border-stone-900 shadow-md'
                            : 'bg-white text-stone-900 border border-stone-200/90 shadow-2xs'
                      }`}
                    >
                      <div className="space-y-4 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3
                              className={`font-editorial text-xl sm:text-2xl font-bold ${
                                isRoyal ? 'text-white' : 'text-stone-900'
                              }`}
                            >
                              {pkg.name}
                            </h3>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                isRoyal ? 'text-[#D4AF37]' : 'text-[#8B6914]'
                              }`}
                            >
                              {pkg.discountBadge}
                            </span>
                          </div>
                          <p
                            className={`text-xs mt-1 leading-relaxed ${
                              isRoyal ? 'text-zinc-400' : 'text-stone-600'
                            }`}
                          >
                            {pkg.subtitle}
                          </p>

                          <div
                            className={`mt-4 pt-4 border-t ${
                              isRoyal ? 'border-white/10' : 'border-stone-200/80'
                            }`}
                          >
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span
                                className={`text-2xl font-extrabold tracking-tight ${
                                  isRoyal ? 'text-[#D4AF37]' : 'text-stone-900'
                                }`}
                              >
                                {pkg.priceMain}
                              </span>
                              {pkg.priceStrike && (
                                <span className="text-xs font-semibold line-through text-stone-400">
                                  {pkg.priceStrike}
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-[11px] font-medium mt-1 ${
                                isRoyal ? 'text-zinc-400' : 'text-stone-500'
                              }`}
                            >
                              {pkg.priceSubBadge}
                            </p>
                          </div>
                        </div>

                        <ul className="space-y-2 text-xs pt-1">
                          {pkg.features.map((f) => (
                            <li key={f} className="flex items-start gap-2">
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                  isRoyal ? 'text-[#D4AF37]' : 'text-[#8B6914]'
                                }`}
                              />
                              <span className={isRoyal ? 'text-zinc-300' : 'text-stone-700'}>
                                {f}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div
                        className={`pt-5 mt-5 border-t space-y-2 min-w-0 ${
                          isRoyal ? 'border-white/10' : 'border-stone-200/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPackageForCheckout(pkg.id)}
                          className={`w-full max-w-full py-3 px-4 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isRoyal
                              ? 'bg-[#D4AF37] hover:bg-[#E6C76B] text-stone-950 shadow-xs'
                              : 'bg-stone-900 hover:bg-stone-800 text-white shadow-2xs'
                          }`}
                        >
                          <span className="truncate">
                            {pkg.id === 'ENTERPRISE'
                              ? lang === 'ID'
                                ? planCfg.enterpriseLabel || 'Hubungi Kami'
                                : 'Ask Support'
                              : pkg.id === 'GRATIS' ||
                                  (pricingBillingCycle === 'daily' &&
                                    pkg.extraDaysToBill === 0)
                                ? lang === 'ID'
                                  ? `Mulai Gratis ${planCfg.freeTrialDays} Hari`
                                  : `Start ${planCfg.freeTrialDays}-Day Free`
                                : pricingBillingCycle === 'daily'
                                  ? lang === 'ID'
                                    ? `Tambah +${pkg.extraDaysToBill} Hari (${pkg.name})`
                                    : `Add +${pkg.extraDaysToBill} Days (${pkg.name})`
                                  : lang === 'ID'
                                    ? `Pilih ${pkg.name}`
                                    : `Choose ${pkg.name}`}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Enterprise Custom Inquiry Modal */}
              {isEnterpriseModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="MEPlan Enterprise Inquiry"
                  className="fixed inset-0 z-[100] bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4"
                  onClick={() => setIsEnterpriseModalOpen(false)}
                >
                  <div
                    className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 text-left text-stone-900 relative shadow-2xl border border-stone-200 space-y-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label={lang === 'ID' ? 'Tutup' : 'Close'}
                      onClick={() => setIsEnterpriseModalOpen(false)}
                      className="absolute top-4 right-4 p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>

                    <div className="space-y-1 pr-8">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B6914]">
                        MEPlan Enterprise
                      </p>
                      <h3 className="font-editorial text-xl font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Penawaran Khusus EO & Agensi'
                          : 'Custom EO & Agency Inquiry'}
                      </h3>
                      <p className="text-xs text-stone-600">
                        {lang === 'ID'
                          ? 'Ceritakan skala klien & kebutuhan white-label tim Anda.'
                          : 'Tell us your client volume and white-label requirements.'}
                      </p>
                    </div>

                    {entSubmitted ? (
                      <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
                        <p className="font-bold">
                          {lang === 'ID'
                            ? 'Permintaan Enterprise berhasil dikirim.'
                            : 'Enterprise inquiry received.'}
                        </p>
                        <p className="text-emerald-700 leading-relaxed">
                          {lang === 'ID'
                            ? 'Tim MEPlan akan segera menghubungi Anda melalui kontak yang dicantumkan.'
                            : 'Our team will reach out shortly via your provided contact.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsEnterpriseModalOpen(false)}
                          className="mt-1 px-4 py-2 rounded-xl bg-stone-900 text-white font-bold text-xs cursor-pointer"
                        >
                          {lang === 'ID' ? 'Tutup' : 'Close'}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitEnterpriseInquiry} className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            {lang === 'ID' ? 'Nama Lengkap *' : 'Full Name *'}
                          </label>
                          <input
                            type="text"
                            required
                            value={entName}
                            onChange={(e) => setEntName(e.target.value)}
                            placeholder="Nama PIC / Pemilik EO"
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-stone-700 mb-1">
                              {lang === 'ID' ? 'Email / WhatsApp *' : 'Email / Phone *'}
                            </label>
                            <input
                              type="text"
                              required
                              value={entContact}
                              onChange={(e) => setEntContact(e.target.value)}
                              placeholder="email@eo.id / 0812..."
                              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-stone-700 mb-1">
                              {lang === 'ID' ? 'Nama EO / Agensi *' : 'Agency Name *'}
                            </label>
                            <input
                              type="text"
                              required
                              value={entCompany}
                              onChange={(e) => setEntCompany(e.target.value)}
                              placeholder="Contoh: Aura Wedding EO"
                              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            {lang === 'ID'
                              ? 'Estimasi Acara / Klien Aktif'
                              : 'Estimated Active Clients'}
                          </label>
                          <select
                            value={entEventEstimate}
                            onChange={(e) => setEntEventEstimate(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-semibold"
                          >
                            <option value="10 - 25 Acara / Bulan">10 – 25 Acara / Bulan</option>
                            <option value="26 - 50 Acara / Bulan">26 – 50 Acara / Bulan</option>
                            <option value="50+ Acara / Bulan (Unlimited)">50+ Acara / Bulan</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            {lang === 'ID' ? 'Kebutuhan Khusus (Opsional)' : 'Requirements (Optional)'}
                          </label>
                          <textarea
                            rows={2}
                            value={entRequirements}
                            onChange={(e) => setEntRequirements(e.target.value)}
                            placeholder="Custom domain, logo EO, multi-admin, integrasi payment..."
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs"
                          />
                        </div>
                        {entError && (
                          <p className="text-xs font-semibold text-rose-600">{entError}</p>
                        )}
                        <p className="text-[11px] text-stone-500 leading-relaxed">
                          {lang === 'ID' ? (
                            <>
                              Dengan mengirim permintaan ini, Anda menyetujui pemrosesan data kontak sesuai{' '}
                              <a
                                href="/privacy"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-[#8B6914] underline hover:text-stone-900"
                              >
                                Kebijakan Privasi
                              </a>{' '}
                              MEPlan (UU PDP).
                            </>
                          ) : (
                            <>
                              By submitting, you agree to contact data processing under MEPlan&apos;s{' '}
                              <a
                                href="/privacy"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-[#8B6914] underline hover:text-stone-900"
                              >
                                Privacy Policy
                              </a>
                              .
                            </>
                          )}
                        </p>
                        <button
                          type="submit"
                          disabled={entSubmitting}
                          className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {entSubmitting
                            ? lang === 'ID'
                              ? 'Mengirim...'
                              : 'Sending...'
                            : lang === 'ID'
                              ? 'Kirim Permintaan Enterprise'
                              : 'Send Enterprise Inquiry'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* ================================================================= */}
            {/* SECTION 6: PANDUAN & ARTIKEL PERSIAPAN ACARA (#blog)              */}
            {/* ================================================================= */}
            <section
              id="blog"
              className="py-16 sm:py-20 bg-[#FAF8F5] border-t border-stone-200/80 scroll-mt-16"
            >
              <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="text-center max-w-2xl mx-auto space-y-2">
                  <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900">
                    {lang === 'ID'
                      ? 'Panduan & Inspirasi Persiapan Acara'
                      : 'Event Planning Guides & Inspiration'}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600">
                    {lang === 'ID'
                      ? 'Panduan praktis manajemen anggaran, protokol tamu VIP, dan etika undangan digital.'
                      : 'Practical guides on budget management, VIP guest protocol, and digital invitation etiquette.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
                  {BLOG_ARTICLES.map((art) => (
                    <div
                      key={art.id}
                      onClick={() => setActiveBlogArticle(art)}
                      className="group cursor-pointer rounded-2xl bg-white border border-stone-200/90 hover:border-[#D4AF37] overflow-hidden flex flex-col justify-between transition-all shadow-2xs"
                    >
                      <div>
                        <div className="relative h-36 overflow-hidden">
                          <img
                            src={art.imageUrl}
                            alt={lang === 'ID' ? art.titleId : art.titleEn}
                            loading="lazy"
                            onError={(e) => {
                              if (e.currentTarget.dataset.fbApplied) return;
                              e.currentTarget.dataset.fbApplied = '1';
                              e.currentTarget.src =
                                '/media/showcase/art-wedding-champagne.jpg';
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <div className="p-4 space-y-2">
                          <p className="text-[10px] font-bold text-[#8B6914] uppercase tracking-wider">
                            {art.category} &bull; {art.readTime}
                          </p>
                          <h3 className="font-sans text-xs sm:text-sm font-bold text-stone-900 line-clamp-3 group-hover:text-[#8B6914] transition-colors leading-snug">
                            {lang === 'ID' ? art.titleId : art.titleEn}
                          </h3>
                          <p className="text-[11px] text-stone-600 line-clamp-3 leading-relaxed">
                            {lang === 'ID' ? art.excerptId : art.excerptEn}
                          </p>
                        </div>
                      </div>
                      <div className="px-4 py-2.5 border-t border-stone-100 flex items-center justify-between text-[11px] font-bold text-[#8B6914]">
                        <span>
                          {lang === 'ID'
                            ? 'Baca Selengkapnya'
                            : 'Read Full Article'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* ================================================================= */}
            {/* SECTION 7: FAQ INTERAKTIF & CUSTOMER SERVICE (#faq)               */}
            {/* ================================================================= */}
            <section
              id="faq"
              className="py-16 sm:py-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 scroll-mt-16"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left 7 Cols: Interactive FAQ Accordion */}
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900">
                      {lang === 'ID'
                        ? 'Pertanyaan yang Sering Diajukan'
                        : 'Frequently Asked Questions'}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-600 mt-1.5">
                      {lang === 'ID'
                        ? 'Jawaban cepat seputar pembuatan undangan digital dan fitur MEPlan.'
                        : 'Quick answers about creating digital invitations and MEPlan features.'}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {FAQ_ITEMS.map((item, idx) => {
                      const isOpen = openFaqIdx === idx;
                      return (
                        <div
                          key={item.qId}
                          className={`rounded-2xl border transition-all overflow-hidden ${
                            isOpen
                              ? 'bg-white border-[#D4AF37] shadow-2xs'
                              : 'bg-white border-stone-200/90 hover:border-stone-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                            className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <span className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                              {lang === 'ID' ? item.qId : item.qEn}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-[#8B6914] shrink-0 transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="px-4 pb-4 pt-2 border-t border-stone-100 text-xs text-stone-600 leading-relaxed bg-[#FAF8F5]">
                              {lang === 'ID' ? item.aId : item.aEn}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right 5 Cols: Official Customer Service & Consultation Card */}
                <div className="lg:col-span-5 rounded-3xl bg-[#FAF8F5] border border-stone-200/90 p-6 space-y-5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider mb-2.5">
                      <Shield className="w-3.5 h-3.5 text-[#8B6914]" />
                      <span>
                        {lang === 'ID'
                          ? 'Layanan Resmi MEPlan'
                          : 'Official MEPlan Support'}
                      </span>
                    </span>
                    <h3 className="font-editorial text-xl font-bold text-stone-900">
                      {lang === 'ID'
                        ? 'Pusat Bantuan & Konsultasi Resmi MEPlan'
                        : 'Official MEPlan Support & Consultation Center'}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                      {lang === 'ID'
                        ? 'Butuh panduan memilih paket, aktivasi lisensi multi-acara, atau kustomisasi White-Label WO/EO? Tim Customer Service resmi kami siap membantu Anda.'
                        : 'Need help choosing a plan, activating multi-event licenses, or setting up WO/EO White-Label branding? Our official support team is ready to assist.'}
                    </p>
                  </div>

                  {/* Official License & Support Highlights */}
                  <div className="space-y-2.5">
                    {[
                      {
                        titleId: 'Aktivasi Instan via Akun Google / Gmail',
                        titleEn: 'Instant Activation via Google / Gmail Account',
                        descId:
                          'Buat draf undangan dan buka dashboard manajemen acara langsung dalam 1 klik dengan akun Google Anda.',
                        descEn:
                          'Create your invitation draft and open the event management workspace in 1 click with your Google account.',
                      },
                      {
                        titleId: `Gratis ${planCfg.freeTrialDays} Hari Pertama + Paket Fleksibel`,
                        titleEn: `${planCfg.freeTrialDays} Free Days First + Flexible Plans`,
                        descId: `Coba gratis ${planCfg.freeTrialDays} hari dulu tanpa bayar, lalu perpanjang harian, bulanan, atau tahunan sesuai kebutuhan acara — lengkap dengan auto-arsip ke email saat selesai.`,
                        descEn: `Try free for ${planCfg.freeTrialDays} days with zero upfront payment, then extend daily, monthly, or yearly as needed — with automatic email archiving when finished.`,
                      },
                      {
                        titleId: 'Panduan Migrasi & Multi-Acara',
                        titleEn: 'Multi-Event & Agency Migration Guide',
                        descId:
                          'Dukungan penuh pengaturan jadwal multi-sesi, embed Live Streaming, template Story Instagram, dan kuota WO/EO.',
                        descEn:
                          'Full support for multi-session schedules, Live Streaming embeds, 9:16 Instagram Story templates, and WO/EO quotas.',
                      },
                    ].map((item) => (
                      <div
                        key={item.titleId}
                        className="p-3.5 rounded-2xl bg-white border border-stone-200/90 space-y-1"
                      >
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0" />
                          <p className="text-xs font-bold text-stone-900">
                            {lang === 'ID' ? item.titleId : item.titleEn}
                          </p>
                        </div>
                        <p className="text-[11px] text-stone-600 leading-relaxed pl-6">
                          {lang === 'ID' ? item.descId : item.descEn}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-stone-200/80 flex flex-col gap-2.5">
                    <a
                      href="https://github.com/omeko42/meplanner/issues"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-2xs transition-all"
                    >
                      <span>
                        {lang === 'ID' ? 'Pusat Bantuan' : 'Help Center'}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => openGoogleOnboardingModal('GRATIS')}
                      className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/60 text-[#8B6914] font-bold text-xs transition-all cursor-pointer"
                    >
                      {lang === 'ID'
                        ? 'Buat Undangan Gratis'
                        : 'Create Free Invitation'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Ecosystem: Program Affiliate & Contribute */}
              <div
                id="affiliate"
                className="scroll-mt-24 pt-4 grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <div className="rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F3E9D2]/60 p-6 flex flex-col justify-between gap-4 shadow-2xs">
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B6914]">
                      {lang === 'ID' ? 'Program Affiliate' : 'Affiliate Program'}
                    </p>
                    <h3 className="font-editorial text-xl font-bold text-stone-900">
                      {lang === 'ID'
                        ? 'Komisi 20% untuk setiap referensi.'
                        : 'Earn 20% on every referral.'}
                    </h3>
                    <p className="text-xs text-stone-600 leading-relaxed">
                      {lang === 'ID'
                        ? 'Bagikan tautan referensi ke klien, rekan WO/EO, atau audiens Anda dan dapatkan komisi tiap paket aktif.'
                        : 'Share your link with clients or your audience and earn commission on every paid plan.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEntSubmitted(false);
                        setEntError('');
                        setIsEnterpriseModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{lang === 'ID' ? 'Gabung Affiliate' : 'Join Affiliate'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href="#paket"
                      className="px-4 py-2 rounded-xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] font-semibold text-xs transition-colors"
                    >
                      {lang === 'ID' ? 'Paket Mitra' : 'Partner Plans'}
                    </a>
                  </div>
                </div>

                <div className="rounded-3xl border border-stone-800 bg-[#0D1117] text-zinc-200 p-6 flex flex-col justify-between gap-4 shadow-sm">
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">
                      {lang === 'ID' ? 'Kolaborasi Terbuka' : 'Open Collaboration'}
                    </p>
                    <h3 className="font-editorial text-xl font-bold text-white">
                      {lang === 'ID'
                        ? 'Ikut kembangkan MEPlan.'
                        : 'Help build MEPlan.'}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {lang === 'ID'
                        ? 'Punya ide fitur, desain tema baru, atau masukan perbaikan? Bergabung langsung dengan tim pengembang.'
                        : 'Have a feature idea, theme concept, or bug report? Collaborate directly with our contributors.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href="https://github.com/omeko42"
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C76B] text-stone-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Contribute</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href="https://github.com/omeko42/meplanner/discussions"
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{lang === 'ID' ? 'Forum Diskusi' : 'Discussions'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Minimalist Release Rail (StashinMe-inspired v1.0 Live + Next Phase) */}
              <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center justify-between gap-4 rounded-3xl border border-[#C5A059]/35 bg-[#FAF8F5] px-6 py-4">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B6914]">
                      v1.0 &middot; LIVE
                    </span>
                    <p className="mt-0.5 text-[13px] font-medium text-stone-800">
                      {lang === 'ID'
                        ? `${MULTI_EVENT_THEME_CATALOG.length} tema (termasuk 3D) · Tamu & RSVP · Broadcast WA · Anggaran · Check-in QR`
                        : `${MULTI_EVENT_THEME_CATALOG.length} themes (incl. 3D) · Guest & RSVP · WhatsApp broadcast · Budget · QR check-in`}
                    </p>
                  </div>
                  <span className="w-2 h-2 shrink-0 rounded-full bg-emerald-500" />
                </div>

                <div className="flex items-center justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white px-6 py-4">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      NEXT PHASE
                    </span>
                    <p className="mt-0.5 font-mono text-[13px] font-semibold text-stone-700">
                      TBA
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 font-mono text-[10px] text-stone-500">
                    <Lock className="w-3 h-3" />
                    PRIVATE
                  </span>
                </div>
              </div>
            </section>

            {/* Partner Infrastructure Logos (Monochrome Logo-Only Strip Above Footer) */}
            <section
              aria-label="Technology Infrastructure"
              className="mx-auto max-w-6xl px-4 sm:px-6 pb-14 pt-2"
            >
              <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6 rounded-3xl border border-stone-200/80 bg-[#FAF8F5]/80 px-6 py-6 sm:gap-x-14">
                <a
                  href="https://github.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub"
                  title="GitHub"
                  className="text-stone-400 transition-colors hover:text-stone-900"
                >
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                  </svg>
                </a>

                <a
                  href="https://vercel.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Vercel"
                  title="Vercel"
                  className="text-stone-400 transition-colors hover:text-stone-950"
                >
                  <svg className="h-5 w-6" viewBox="0 0 24 22" fill="currentColor" aria-hidden="true">
                    <path d="M12 0L24 21.5H0L12 0Z" />
                  </svg>
                </a>

                <a
                  href="https://supabase.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Supabase"
                  title="Supabase"
                  className="text-stone-400 transition-colors hover:text-emerald-600"
                >
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M13.6 22.8c-.6.8-1.9.3-1.9-.7V13h9.1c1 0 1.6 1.2.9 2l-8.1 7.8Z" />
                    <path d="M10.4 1.2c.6-.8 1.9-.3 1.9.7V11H3.2c-1 0-1.6-1.2-.9-2l8.1-7.8Z" opacity="0.65" />
                  </svg>
                </a>

                <a
                  href="https://www.cloudflare.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Cloudflare"
                  title="Cloudflare"
                  className="text-stone-400 transition-colors hover:text-amber-500"
                >
                  <svg className="h-6 w-9" viewBox="0 0 36 24" fill="currentColor" aria-hidden="true">
                    <path d="M26.8 18.5H9.2a4.6 4.6 0 0 1-.8-9.1 7.2 7.2 0 0 1 13.7-2.2 5.4 5.4 0 0 1 7.6 4.9c0 .3 0 .6-.1.9a3.2 3.2 0 0 1-2.8 5.5Z" />
                  </svg>
                </a>

                <a
                  href="https://cloud.google.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Google"
                  title="Google"
                  className="text-stone-400 transition-colors hover:text-stone-900"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6Z" />
                    <path d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" opacity="0.85" />
                    <path d="M6.2 13.6a6 6 0 0 1 0-3.2V7.7H2.8a10 10 0 0 0 0 8.6l3.4-2.7Z" opacity="0.7" />
                    <path d="M12 6.1c1.5 0 2.9.5 3.9 1.5l2.9-2.9A10 10 0 0 0 2.8 7.7l3.4 2.7c.8-2.5 3.1-4.3 5.8-4.3Z" opacity="0.9" />
                  </svg>
                </a>
              </div>
            </section>
          </>
        )}
      </main>

      {/* ================================================================= */}
      {/* MODAL 1: PEMBACA ARTIKEL & INSPIRASI BLOG (activeBlogArticle)      */}
      {/* ================================================================= */}
      {activeBlogArticle && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveBlogArticle(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-white border border-stone-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-48 overflow-hidden">
              <img
                src={activeBlogArticle.imageUrl}
                alt={
                  lang === 'ID'
                    ? activeBlogArticle.titleId
                    : activeBlogArticle.titleEn
                }
                onError={(e) => {
                  if (e.currentTarget.dataset.fbApplied) return;
                  e.currentTarget.dataset.fbApplied = '1';
                  e.currentTarget.src =
                    '/media/showcase/art-wedding-champagne.jpg';
                }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <button
                type="button"
                onClick={() => setActiveBlogArticle(null)}
                className="absolute top-3 right-3 p-2 rounded-xl bg-white/90 hover:bg-white text-stone-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-5 right-5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FAF3E3]">
                  {activeBlogArticle.category} &bull; {activeBlogArticle.readTime}
                </p>
                <h4 className="font-sans text-base sm:text-xl font-bold text-white">
                  {lang === 'ID'
                    ? activeBlogArticle.titleId
                    : activeBlogArticle.titleEn}
                </h4>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4 text-xs text-stone-700 leading-relaxed max-h-[65vh] overflow-y-auto">
              <p className="text-stone-600 text-xs sm:text-sm">
                {lang === 'ID'
                  ? activeBlogArticle.excerptId
                  : activeBlogArticle.excerptEn}
              </p>

              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-2.5">
                <p className="font-bold text-[#8B6914] uppercase tracking-wider text-[10px]">
                  {lang === 'ID'
                    ? 'Poin Utama & Checklist Praktis:'
                    : 'Key Takeaways & Practical Checklist:'}
                </p>
                <ul className="space-y-2">
                  {(lang === 'ID'
                    ? activeBlogArticle.highlightsId
                    : activeBlogArticle.highlightsEn
                  ).map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#8B6914] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="p-3.5 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/40 text-stone-900 font-semibold">
                {lang === 'ID'
                  ? activeBlogArticle.conclusionId
                  : activeBlogArticle.conclusionEn}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveBlogArticle(null);
                    handleSelectPackageForCheckout('PREMIUM');
                  }}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs cursor-pointer"
                >
                  {lang === 'ID'
                    ? `Coba Gratis ${planCfg.freeTrialDays} Hari / Paket Personal`
                    : `Try ${planCfg.freeTrialDays}-Day Free / Personal Plan`}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBlogArticle(null)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs cursor-pointer"
                >
                  {lang === 'ID' ? 'Tutup Artikel' : 'Close Article'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN LIVE INTERACTIVE UI LIGHTBOX MODAL */}
      {lightboxScreenshot && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
          onClick={() => setLightboxScreenshot(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[94vh] rounded-3xl bg-white border border-stone-200 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2.5">
                <h4 className="font-editorial text-sm sm:text-lg font-bold text-stone-900 truncate">
                  {lightboxScreenshot.title}
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {lightboxScreenshot.mode === 'invitation_sim' && (
                  <>
                    {/* Device Viewport Toggle: Mobile Phone Frame vs Desktop Fullscreen */}
                    <div className="inline-flex items-center p-0.5 rounded-xl bg-stone-100 border border-stone-200">
                      <button
                        type="button"
                        onClick={() => setPreviewDeviceMode('mobile')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          previewDeviceMode === 'mobile'
                            ? 'bg-stone-900 text-white shadow-2xs'
                            : 'text-stone-700 hover:text-stone-900'
                        }`}
                      >
                        {lang === 'ID'
                          ? '📱 Mode HP (Sesuai Mockup)'
                          : '📱 Mobile Frame'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewDeviceMode('desktop')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          previewDeviceMode === 'desktop'
                            ? 'bg-stone-900 text-white shadow-2xs'
                            : 'text-stone-700 hover:text-stone-900'
                        }`}
                      >
                        {lang === 'ID' ? '💻 Mode Desktop' : '💻 Desktop View'}
                      </button>
                    </div>

                    {/* Gate Toggle: Cover (Sampul) vs Main Invitation (Isi Undangan) */}
                    <button
                      type="button"
                      onClick={() => setSimIsOpened((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] text-[#8B6914] border border-[#D4AF37]/50 text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span>
                        {simIsOpened
                          ? lang === 'ID'
                            ? '📖 Lihat Sampul'
                            : '📖 View Cover'
                          : lang === 'ID'
                            ? '✨ Isi Undangan'
                            : '✨ View Content'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLightboxScreenshot(null);
                        if (onOpenDemoManager) {
                          onOpenDemoManager(
                            activeDummyMeta.id,
                            simPackageTier,
                            activeCatalogTheme?.id
                          );
                        } else {
                          onOpenAdminPortal();
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'ID'
                          ? 'Buka di Management Planner'
                          : 'Open in Management Planner'}
                      </span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxScreenshot(null)}
                  title={
                    lang === 'ID' ? 'Tutup Layar Penuh' : 'Close Fullscreen'
                  }
                  className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>{lang === 'ID' ? 'Tutup' : 'Close'}</span>
                </button>
              </div>
            </div>

            {/* Live Interactive React Body */}
            {lightboxScreenshot.mode === 'invitation_sim' ? (
              previewDeviceMode === 'mobile' ? (
                <div className="flex-1 overflow-y-auto bg-stone-200/75 p-2 sm:p-4 flex items-center justify-center">
                  <div className="w-full max-w-[430px] h-[80vh] mx-auto rounded-[42px] border-[8px] border-stone-900 shadow-2xl overflow-hidden bg-white relative [transform:translateZ(0)]">
                    <div className="w-full h-full overflow-y-auto overflow-x-hidden">
                      <PublicInvitationView
                        key={`lightbox-${activeDummyMeta.id}-${simPackageTier}-${selectedCatalogThemeId}-${lang}-${simIsOpened}-mobile`}
                        settings={activeDummyState.settings}
                        guests={activeDummyState.guests}
                        wishes={effectiveDummyWishes}
                        guestParamName={
                          lang === 'ID' ? 'Tamu Kehormatan' : 'Honored Guest'
                        }
                        guestParamCode=""
                        defaultOpened={simIsOpened}
                        isAdminLoggedIn={false}
                        onOpenAdminPortal={() => {
                          setLightboxScreenshot(null);
                          if (onOpenDemoManager) {
                            onOpenDemoManager(
                              activeDummyMeta.id,
                              simPackageTier,
                              activeCatalogTheme?.id
                            );
                          } else {
                            onOpenAdminPortal();
                          }
                        }}
                        onSubmitRsvp={handleDummyLiveRsvpSubmit}
                        {...({ externalLang: lang } as any)}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 relative overflow-hidden bg-[#FAF8F5] [transform:translateZ(0)] h-[82vh]">
                  <div className="w-full h-full overflow-y-auto overflow-x-hidden">
                    <PublicInvitationView
                      key={`lightbox-${activeDummyMeta.id}-${simPackageTier}-${selectedCatalogThemeId}-${lang}-${simIsOpened}-desktop`}
                      settings={activeDummyState.settings}
                      guests={activeDummyState.guests}
                      wishes={effectiveDummyWishes}
                      guestParamName={
                        lang === 'ID' ? 'Tamu Kehormatan' : 'Honored Guest'
                      }
                      guestParamCode=""
                      defaultOpened={simIsOpened}
                      isAdminLoggedIn={false}
                      onOpenAdminPortal={() => {
                        setLightboxScreenshot(null);
                        if (onOpenDemoManager) {
                          onOpenDemoManager(
                            activeDummyMeta.id,
                            simPackageTier,
                            activeCatalogTheme?.id
                          );
                        } else {
                          onOpenAdminPortal();
                        }
                      }}
                      onSubmitRsvp={handleDummyLiveRsvpSubmit}
                      {...({ externalLang: lang } as any)}
                    />
                  </div>
                </div>
              )
            ) : (
              <div className="flex-1 overflow-y-auto bg-[#FAF8F5]">
                {renderLiveDashboardModule(
                  lightboxScreenshot.moduleId ||
                    OFFICIAL_PRODUCT_SCREENSHOTS[activeShowcaseIdx]?.id ||
                    'tracker'
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL CEK UNDANGAN DENGAN KEY (EXACT HASH TOKEN ONLY — ZERO LEAK) */}
      {/* ================================================================= */}
      {isGuestLookupModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsGuestLookupModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-[#FAF8F5] border-b border-stone-200 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-editorial text-base sm:text-lg font-bold text-stone-900">
                  {lang === 'ID'
                    ? '🔑 Cek Undangan dengan Key'
                    : '🔑 Check Invitation by Key'}
                </h4>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  {lang === 'ID'
                    ? 'Masukkan Key unik undangan yang tertera pada pesan undangan personal Anda.'
                    : 'Enter the unique Invitation Key included in your personal invitation message.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGuestLookupModalOpen(false)}
                className="p-1.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-600 hover:text-stone-900 transition-all cursor-pointer shrink-0"
                title={lang === 'ID' ? 'Tutup' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body — Exact Key Input Only, Zero Dropdown, Zero Sample Guest List */}
            <div className="p-5 sm:p-6">
              <form onSubmit={handleQuickLookupSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1.5">
                    {lang === 'ID'
                      ? 'Key Undangan Unik'
                      : 'Unique Invitation Key'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#8B6914] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={guestCodeInput}
                      onChange={(e) => {
                        setGuestCodeInput(e.target.value);
                        setLookupGateError(null);
                      }}
                      placeholder={
                        lang === 'ID'
                          ? 'Tempel Key Undangan di sini...'
                          : 'Paste your Invitation Key here...'
                      }
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-300 text-xs font-mono font-semibold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#8B6914]"
                      autoFocus
                    />
                  </div>
                </div>

                {lookupGateError && (
                  <p className="p-3 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/50 text-stone-900 text-xs font-semibold leading-relaxed">
                    {lookupGateError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                >
                  <span>
                    {lang === 'ID' ? 'Buka Undangan →' : 'Open Invitation →'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL BUAT UNDANGAN VIA AKUN GOOGLE (GMAIL)                       */}
      {/* ================================================================= */}
      {isGoogleOnboardingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsGoogleOnboardingModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-[#FAF8F5] border-b border-stone-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white border border-stone-200 shadow-2xs flex items-center justify-center shrink-0">
                  <svg
                    className="w-5 h-5"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.49 12.275c0-.85-.075-1.675-.215-2.475H12v4.685h6.445a5.51 5.51 0 0 1-2.39 3.615v3.005h3.87c2.265-2.085 3.565-5.155 3.565-8.83Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.955-1.075 7.94-2.91l-3.87-3.005c-1.075.72-2.45 1.145-4.07 1.145-3.13 0-5.78-2.115-6.725-4.955H1.275v3.1C3.25 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.275 14.275A7.21 7.21 0 0 1 4.9 12c0-.79.135-1.555.375-2.275v-3.1H1.275A11.99 11.99 0 0 0 0 12c0 1.935.465 3.765 1.275 5.375l4-3.1Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.77c1.76 0 3.34.605 4.585 1.795l3.44-3.44C17.95 1.19 15.235 0 12 0 7.31 0 3.25 2.7 1.275 6.625l4 3.1C6.22 6.885 8.87 4.77 12 4.77Z"
                    />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#8B6914]">
                    {lang === 'ID'
                      ? `Paket Terpilih: ${googleOnboardingPackageId}`
                      : `Selected Plan: ${googleOnboardingPackageId}`}
                  </p>
                  <h4 className="font-editorial text-base sm:text-lg font-bold text-stone-900 truncate">
                    {lang === 'ID'
                      ? 'Buat Undangan via Akun Google (Gmail)'
                      : 'Create Invitation via Google Account (Gmail)'}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGoogleOnboardingModalOpen(false)}
                className="p-1.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-600 hover:text-stone-900 transition-all cursor-pointer shrink-0"
                title={lang === 'ID' ? 'Tutup' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body Form */}
            <form
              onSubmit={handleGoogleOnboardingSubmit}
              className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {/* Official react-google-login Popup Button */}
              <div className="space-y-1.5">
                <ReactGoogleLoginButton
                  lang={lang}
                  allowAutoRegister={true}
                  displayName={googleOnboardingEventTitle.trim() || undefined}
                  eventType={googleOnboardingEventType}
                  buttonText={
                    lang === 'ID'
                      ? 'Masuk Otomatis dengan Google (Popup OAuth)'
                      : 'Sign in with Google (OAuth Popup)'
                  }
                  onSuccess={(response: GoogleLoginResponse) => {
                    const selectedThemeObj =
                      MULTI_EVENT_THEME_CATALOG.find(
                        (t) => t.id === googleOnboardingThemeId
                      ) || MULTI_EVENT_THEME_CATALOG[0];
                    setIsGoogleOnboardingModalOpen(false);
                    if (onQuickCreateWithGoogle) {
                      onQuickCreateWithGoogle({
                        email: response.profileObj.email,
                        displayName: response.profileObj.name,
                        eventTitle:
                          googleOnboardingEventTitle.trim() ||
                          response.profileObj.name,
                        eventType: googleOnboardingEventType,
                        packageId: googleOnboardingPackageId,
                        catalogThemeId: selectedThemeObj.id,
                        catalogThemeName: selectedThemeObj.name,
                        themePreset: selectedThemeObj.themePreset,
                        themeLayoutArchetype:
                          selectedThemeObj.layoutArchetype,
                        coverImageUrl: selectedThemeObj.coverBgUrl,
                        heroImageUrl: selectedThemeObj.heroPrewedUrl,
                        isOAuthVerified: response.isOAuthVerified,
                        accessToken: response.accessToken,
                        verifiedAdminUser: response.verifiedAdminUser,
                      });
                    } else {
                      onOpenAdminPortal();
                    }
                  }}
                />
              </div>

              {/* Field 1: Alamat Akun Google (@gmail.com) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-stone-700">
                  {lang === 'ID'
                    ? '1. Alamat Akun Google (@gmail.com) *'
                    : '1. Google Account Email (@gmail.com) *'}
                </label>
                <input
                  type="email"
                  required
                  value={googleOnboardingEmail}
                  onChange={(e) => setGoogleOnboardingEmail(e.target.value)}
                  placeholder="nama.anda@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-300 text-xs font-bold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#8B6914]"
                />
              </div>

              {/* Field 2: Kategori Acara (5 Pills) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-stone-700">
                  {lang === 'ID'
                    ? '2. Pilih Kategori Acara'
                    : '2. Select Event Category'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'WEDDING' as const, label: 'Pernikahan' },
                      { id: 'BIRTHDAY' as const, label: 'Ulang Tahun' },
                      { id: 'GRADUATION' as const, label: 'Wisuda' },
                      { id: 'MEETING' as const, label: 'Rapat Resmi' },
                      { id: 'GALA_DINNER' as const, label: 'Gala Dinner' },
                    ] as const
                  ).map((evItem) => {
                    const isSelected = googleOnboardingEventType === evItem.id;
                    return (
                      <button
                        key={evItem.id}
                        type="button"
                        onClick={() => {
                          setGoogleOnboardingEventType(evItem.id);
                          const firstTheme = MULTI_EVENT_THEME_CATALOG.find(
                            (t) => t.eventType === evItem.id
                          );
                          if (firstTheme) {
                            setGoogleOnboardingThemeId(firstTheme.id);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 border-stone-200'
                        }`}
                      >
                        {evItem.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Field 3: Nama Pasangan / Judul Acara */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-stone-700">
                  {lang === 'ID'
                    ? '3. Nama Pasangan / Judul Acara'
                    : '3. Couple Name / Event Title'}
                </label>
                <input
                  type="text"
                  value={googleOnboardingEventTitle}
                  onChange={(e) =>
                    setGoogleOnboardingEventTitle(e.target.value)
                  }
                  placeholder={
                    googleOnboardingEventType === 'BIRTHDAY'
                      ? 'Contoh: Sweet 17th Aurelia'
                      : googleOnboardingEventType === 'GRADUATION'
                        ? 'Contoh: Syukuran Wisuda Kevin'
                        : googleOnboardingEventType === 'MEETING'
                          ? 'Contoh: Rapat Tahunan Nusantara'
                          : googleOnboardingEventType === 'GALA_DINNER'
                            ? 'Contoh: Royal Anniversary Gala'
                            : 'Contoh: Rayhan & Clarissa'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-300 text-xs font-bold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#8B6914]"
                />
              </div>

              {/* Field 4: Pilih Tema Awal (Sinkron 31 Tema Katalog) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-stone-700">
                  {lang === 'ID'
                    ? `4. Pilih Tema Awal (Sinkron ${MULTI_EVENT_THEME_CATALOG.length} Tema Katalog)`
                    : `4. Choose Initial Theme (Synced with ${MULTI_EVENT_THEME_CATALOG.length} Catalog Themes)`}
                </label>
                <select
                  value={googleOnboardingThemeId}
                  onChange={(e) => setGoogleOnboardingThemeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-300 text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#8B6914]"
                >
                  {MULTI_EVENT_THEME_CATALOG.filter(
                    (t) => t.eventType === googleOnboardingEventType
                  ).map((themeItem) => (
                    <option key={themeItem.id} value={themeItem.id}>
                      {themeItem.name} — {themeItem.styleCategory}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/90 text-[11px] text-stone-600 leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={googleOnboardingConsent}
                  onChange={(e) => setGoogleOnboardingConsent(e.target.checked)}
                  required
                  className="mt-0.5 w-4 h-4 accent-[#8B6914] rounded shrink-0 cursor-pointer"
                />
                <span>
                  {lang === 'ID' ? (
                    <>
                      Saya menyetujui{' '}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#8B6914] underline hover:text-stone-900"
                      >
                        Kebijakan Privasi
                      </a>{' '}
                      dan{' '}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#8B6914] underline hover:text-stone-900"
                      >
                        Syarat &amp; Ketentuan
                      </a>{' '}
                      MEPlan (UU PDP &amp; PP No. 33/2026).
                    </>
                  ) : (
                    <>
                      I agree to MEPlan&apos;s{' '}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#8B6914] underline hover:text-stone-900"
                      >
                        Privacy Policy
                      </a>{' '}
                      and{' '}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#8B6914] underline hover:text-stone-900"
                      >
                        Terms of Service
                      </a>{' '}
                      (Indonesia PDP Law).
                    </>
                  )}
                </span>
              </label>

              {/* Primary CTA Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <span>
                    {lang === 'ID'
                      ? 'Masuk dengan Google & Buka Management Sekarang'
                      : 'Sign in with Google & Open Management Now'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXECUTIVE MULTI-COLUMN FOOTER (STASHINME ARCHITECTURE) */}
      <footer className="border-t border-white/[0.08] bg-[#080C10] text-zinc-300">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <WeddingRingsIcon
                  className="w-8 h-8"
                  logoUrl={(primarySettings as any).brandLogoUrl}
                />
                <span className="text-[15px] font-bold tracking-tight text-white">
                  ME<span className="text-[#D4AF37]">Plan</span>
                </span>
              </div>
              <p className="max-w-xs text-[12px] leading-relaxed text-zinc-400">
                {lang === 'ID'
                  ? 'Undangan digital eksklusif, daftar tamu & RSVP, dan persiapan acara di MEPlan.biz.id.'
                  : 'Exclusive digital invitations, guest lists & RSVPs, and event planning at MEPlan.biz.id.'}
              </p>
              <a
                href="https://github.com/omeko42"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#D4AF37] transition hover:text-[#E8CB6B]"
              >
                <span>Contribute</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Produk */}
            <div className="space-y-2.5 lg:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'ID' ? 'Produk' : 'Product'}
              </p>
              <ul className="space-y-2 text-[13px] text-zinc-400">
                {onOpenDemoManager && (
                  <li>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDemoManager(
                          activeDummyMeta.id,
                          'GRATIS',
                          activeCatalogTheme?.id
                        )
                      }
                      className="transition hover:text-white cursor-pointer"
                    >
                      {lang === 'ID' ? 'Coba Demo' : 'Try Demo'}
                    </button>
                  </li>
                )}
                <li>
                  <a href="#tema" className="transition hover:text-white">
                    {lang === 'ID' ? 'Katalog Tema' : 'Theme Catalog'}
                  </a>
                </li>
                <li>
                  <a href="#paket" className="transition hover:text-white">
                    {lang === 'ID' ? 'Paket Harga' : 'Pricing'}
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAdminPortal()}
                    className="transition hover:text-white cursor-pointer"
                  >
                    {lang === 'ID' ? 'Masuk' : 'Sign In'}
                  </button>
                </li>
                <li>
                  <a href="/login" className="transition hover:text-white">
                    {lang === 'ID' ? 'Daftar Akun' : 'Sign Up'}
                  </a>
                </li>
              </ul>
            </div>

            {/* Kolaborasi */}
            <div className="space-y-2.5 lg:col-span-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'ID' ? 'Kolaborasi' : 'Collaborate'}
              </p>
              <ul className="space-y-2 text-[13px] text-zinc-400">
                <li>
                  <a
                    href="https://github.com/omeko42"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-white"
                  >
                    <span>Contribute</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="#affiliate"
                    className="transition hover:text-white"
                  >
                    {lang === 'ID' ? 'Program Affiliate' : 'Affiliate Program'}
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/omeko42/meplanner/issues"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-white"
                  >
                    <span>
                      {lang === 'ID' ? 'Laporkan Bug' : 'Report Issue'}
                    </span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </li>
              </ul>
            </div>

            {/* Dukungan */}
            <div className="space-y-2.5 lg:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'ID' ? 'Dukungan' : 'Support'}
              </p>
              <ul className="space-y-2 text-[12px] text-zinc-400">
                <li>
                  <a
                    href={mailtoGeneralSupportUrl}
                    className="transition hover:text-white"
                  >
                    {businessEmail}
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/omeko42/meplanner/discussions"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-white"
                  >
                    <span>
                      {lang === 'ID' ? 'Forum Diskusi' : 'Discussions'}
                    </span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="transition hover:text-white"
                  >
                    FAQ
                  </a>
                </li>
                <li className="text-zinc-500">Indonesia &middot; WIB</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] pt-6 text-[12px] text-zinc-500 sm:flex-row">
            <span>&copy; 2026 MEPlan.biz.id. All rights reserved.</span>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <a
                href="/privacy"
                className="transition hover:text-zinc-200"
              >
                {lang === 'ID' ? 'Kebijakan Privasi' : 'Privacy Policy'}
              </a>
              <a
                href="/terms"
                className="transition hover:text-zinc-200"
              >
                {lang === 'ID' ? 'Syarat & Ketentuan' : 'Terms of Service'}
              </a>
              <span>&middot; v1.0 &middot; Built in Indonesia</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
