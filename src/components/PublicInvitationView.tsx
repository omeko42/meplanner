'use client';

import React, { useState, useEffect, useMemo, useRef, startTransition } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import TurnstileWidget from '@/components/TurnstileWidget';
import { TURNSTILE_PUBLIC_SITE_KEY } from '@/lib/turnstileClient';
import { isGroupGuest, isGroupInvitationName } from '@/lib/groupGuestHelper';
import {
  isGlobalVirtualGuest,
  isWorkspaceGlobalShareEnabled,
  resolveWorkspaceGlobalShareKey,
} from '@/lib/globalInvitationKey';
import {
  Heart,
  Calendar,
  MapPin,
  Clock,
  Music,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ListMusic,
  Send,
  Copy,
  Check,
  Gift,
  CheckCircle2,
  Users,
  MessageSquareHeart,
  ExternalLink,
  QrCode,
  BookOpen,
  Camera,
  Lock,
  Award,
  Pin,
  X,
  Sparkles,
  Shield,
  Search,
  Globe,
  Download,
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
} from 'lucide-react';
import {
  WeddingSettings,
  WeddingGuest,
  GuestWish,
  RsvpStatus,
  GalleryPhotoItem,
  BackgroundSlideItem,
  PhotoAdjustment,
  MusicTrackItem,
  InvitationInteractionType,
  EventCategoryType,
} from '@/types';
import {
  weddingMusicPlayer,
  getEffectiveMusicPlaylist,
  getEffectiveScheduleEvents,
  getEffectiveLoveStory,
  getEffectiveGalleryPhotos,
  getPhotoAdjustStyle,
  analyzeWishModeration,
  formatForensicUserAgent,
} from '@/lib/clientSync';
import {
  extractYouTubeStreamId,
  getEffectiveLiveStreamChannels,
  getPlatformStyleMeta,
} from '@/lib/liveStreaming';
import { WeddingRingsIcon } from '@/components/WeddingRingsIcon';
import { InfoTooltip } from '@/components/InfoTooltip';
import {
  QrCodeCanvas,
  renderQRCodeToDataUrl,
} from '@/components/QrCodeCanvas';
import { findCatalogThemePreset } from '@/data/showcaseDummyClients';
import {
  computeGuestInvitationHash,
  matchGuestWithinSingleClient,
} from '@/lib/guestTokenHash';
import { buildDynamicQrisPayload } from '@/lib/qrisDynamic';
import { playMotionSfx, resolveMotionPalette } from '@/lib/motionFormatEngine';
import { launchCelebrationCanvasBurst } from '@/lib/motionFormatArt';
import {
  MotionAmbientCanvas,
  MotionCurtainTransition,
  MotionScrollProgressBar,
  MotionSectionArtDivider,
  MotionWords,
  useMotionCoverEntrance,
  useMotionSectionChoreography,
} from '@/components/MotionFormatStage';
import { resolveCinema3DWorld } from '@/lib/cinema3dWorlds';

const Invitation3DFlythrough = dynamic(
  () => import('@/components/Invitation3DFlythrough'),
  { ssr: false }
);

interface PublicInvitationViewProps {
  clientId?: string;
  settings: WeddingSettings;
  guests: WeddingGuest[];
  wishes: GuestWish[];
  guestParamName: string;
  guestParamCode: string;
  autoCheckInParam?: string;
  isAdminLoggedIn: boolean;
  defaultOpened?: boolean;
  externalLang?: 'ID' | 'EN';
  onOpenAdminPortal: () => void;
  onOpenLandingPage?: () => void;
  onTrackAnalytics?: (payload: {
    type: InvitationInteractionType;
    guestName?: string;
    invitationCode?: string;
    detail?: string;
    deviceInfo?: string;
  }) => void;
  onSubmitRsvp: (payload: {
    guestName: string;
    invitationCode?: string;
    institution?: string;
    relation?: string;
    phone?: string;
    rsvpStatus: RsvpStatus;
    pax: number;
    sessionChoice?: WeddingGuest['sessionChoice'];
    message?: string;
    originalUrlGuestParam?: string;
    originalUrlCodeParam?: string;
    matchedGuestRecordName?: string;
    userAgent?: string;
    devicePlatform?: string;
    turnstileToken?: string;
  }) => Promise<void>;
  onCheckInGuest?: (payload: {
    guestId?: string;
    invitationCode?: string;
    hashToken?: string;
    guestName?: string;
    pax?: number;
  }) => Promise<WeddingGuest | void>;
}

type InvitationThemeKey =
  | 'champagne_gold'
  | 'sage_botanical'
  | 'blush_rose'
  | 'royal_navy'
  | 'terracotta_rust'
  | 'javanese_kraton'
  | 'wayang_gold'
  | 'midnight_elegance'
  | 'espresso_rustic'
  | 'blubloom_azure';

export type ThemeLayoutArchetype =
  | 'POLAROID_MAGAZINE'
  | 'BOTANICAL_AIRY'
  | 'NUSANTARA_HERITAGE'
  | 'MODERN_BENTO'
  | 'EDITORIAL_CLASSIC'
  | 'CINEMA_3D';

function resolveInvitationThemePreset(
  raw?: string,
  selectedCatalogThemeId?: string | null
): InvitationThemeKey {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'sage_botanical' || normalized === 'sage-garden') {
    return 'sage_botanical';
  }
  if (normalized === 'blush_rose' || normalized === 'ivory-rose') {
    return 'blush_rose';
  }
  if (normalized === 'royal_navy' || normalized === 'royal-navy') {
    return 'royal_navy';
  }
  if (normalized === 'terracotta_rust' || normalized === 'terracotta-rust') {
    return 'terracotta_rust';
  }
  if (normalized === 'javanese_kraton' || normalized === 'javanese-kraton') {
    return 'javanese_kraton';
  }
  if (normalized === 'wayang_gold' || normalized === 'wayang-gold') {
    return 'wayang_gold';
  }
  if (normalized === 'midnight_elegance' || normalized === 'midnight-elegance') {
    return 'midnight_elegance';
  }
  if (normalized === 'espresso_rustic' || normalized === 'espresso-rustic') {
    return 'espresso_rustic';
  }
  if (normalized === 'blubloom_azure' || normalized === 'blubloom-azure') {
    return 'blubloom_azure';
  }

  const catalogByRaw = raw ? findCatalogThemePreset(raw) : undefined;
  if (catalogByRaw?.themePreset) {
    return catalogByRaw.themePreset as InvitationThemeKey;
  }

  const catalogBySelected = selectedCatalogThemeId
    ? findCatalogThemePreset(selectedCatalogThemeId)
    : undefined;
  if (catalogBySelected?.themePreset && (!raw || normalized === 'champagne_gold')) {
    return catalogBySelected.themePreset as InvitationThemeKey;
  }

  return 'champagne_gold';
}

function resolveThemeLayoutArchetype(
  settings: WeddingSettings,
  themeKey: InvitationThemeKey
): ThemeLayoutArchetype {
  const explicit = String(
    (
      settings as WeddingSettings & {
        themeLayoutArchetype?: string;
        layoutArchetype?: string;
      }
    ).themeLayoutArchetype ||
      (settings as WeddingSettings & { layoutArchetype?: string })
        .layoutArchetype ||
      ''
  )
    .trim()
    .toUpperCase();
  if (
    explicit === 'POLAROID_MAGAZINE' ||
    explicit === 'BOTANICAL_AIRY' ||
    explicit === 'NUSANTARA_HERITAGE' ||
    explicit === 'MODERN_BENTO' ||
    explicit === 'EDITORIAL_CLASSIC' ||
    explicit === 'CINEMA_3D'
  ) {
    return explicit as ThemeLayoutArchetype;
  }

  const catalogMatch = findCatalogThemePreset(
    (settings as WeddingSettings & { selectedCatalogThemeId?: string })
      .selectedCatalogThemeId ||
      settings.activeClientId ||
      settings.themePreset
  );
  if (catalogMatch?.layoutArchetype) {
    return catalogMatch.layoutArchetype as ThemeLayoutArchetype;
  }

  const rawEventCategory = String(
    (settings as WeddingSettings & { eventCategoryType?: string })
      .eventCategoryType ||
      settings.eventType ||
      'WEDDING'
  )
    .trim()
    .toUpperCase();

  if (
    rawEventCategory === 'MEETING' ||
    rawEventCategory === 'GRADUATION' ||
    rawEventCategory === 'GALA_DINNER'
  ) {
    return 'MODERN_BENTO';
  }

  if (
    themeKey === 'terracotta_rust' ||
    themeKey === 'javanese_kraton' ||
    themeKey === 'wayang_gold'
  ) {
    return 'NUSANTARA_HERITAGE';
  }

  if (
    themeKey === 'sage_botanical' ||
    themeKey === 'blush_rose' ||
    themeKey === 'blubloom_azure'
  ) {
    return 'BOTANICAL_AIRY';
  }

  if (
    settings.profileFrameStyle === 'EDITORIAL_RECT' ||
    themeKey === 'espresso_rustic' ||
    rawEventCategory === 'BIRTHDAY'
  ) {
    return 'POLAROID_MAGAZINE';
  }

  if (themeKey === 'royal_navy' || themeKey === 'midnight_elegance') {
    return 'MODERN_BENTO';
  }

  return 'EDITORIAL_CLASSIC';
}

const INVITATION_THEME_VEIL_RGB: Record<InvitationThemeKey, string> = {
  champagne_gold: '255, 253, 249',
  sage_botanical: '247, 250, 247',
  blush_rose: '255, 247, 249',
  royal_navy: '245, 248, 252',
  terracotta_rust: '253, 248, 245',
  javanese_kraton: '251, 246, 236',
  wayang_gold: '252, 248, 239',
  midnight_elegance: '242, 246, 250',
  espresso_rustic: '250, 244, 239',
  blubloom_azure: '243, 248, 252',
};

interface FloralCornerOrnamentProps {
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  enabled?: boolean;
}

const FloralCornerOrnament: React.FC<FloralCornerOrnamentProps> = ({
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
      ? 'w-16 h-16 sm:w-20 sm:h-20'
      : size === 'lg'
      ? 'w-28 h-28 sm:w-36 sm:h-36'
      : 'w-20 h-20 sm:w-28 sm:h-28';

  const swayClass =
    position === 'top-left' || position === 'bottom-right'
      ? 'animate-floral-sway'
      : 'animate-floral-sway-reverse';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-10 ${posClasses} ${sizeClasses} ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`w-full h-full opacity-85 ${swayClass}`}
      >
        {/* Soft Theme Glow Backdrop */}
        <circle
          cx="24"
          cy="24"
          r="22"
          style={{ fill: 'var(--inv-primary, #D4AF37)' }}
          fillOpacity="0.10"
        />
        {/* Main Curved Botanical Stems */}
        <path
          d="M6 108C8 64 34 32 106 8"
          style={{ stroke: 'var(--inv-mid, #C5A059)' }}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M4 76C18 46 44 24 84 12"
          style={{ stroke: 'var(--inv-primary, #D4AF37)' }}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeDasharray="2 2"
        />
        {/* Delicate Botanical Leaves Along Stem */}
        <path
          d="M22 72C12 64 12 50 24 46C30 56 28 66 22 72Z"
          style={{
            fill: 'var(--inv-leaf-fill, #E6C994)',
            stroke: 'var(--inv-dark, #B68D40)',
          }}
          fillOpacity="0.65"
          strokeWidth="1"
        />
        <path
          d="M42 50C34 38 38 24 52 22C54 34 50 44 42 50Z"
          style={{
            fill: 'var(--inv-soft-bg, #FAF3E3)',
            stroke: 'var(--inv-mid, #C5A059)',
          }}
          strokeWidth="1.1"
        />
        <path
          d="M68 28C64 18 70 10 82 10C82 18 76 25 68 28Z"
          style={{
            fill: 'var(--inv-leaf-fill, #E6C994)',
            stroke: 'var(--inv-dark, #B68D40)',
          }}
          fillOpacity="0.6"
          strokeWidth="1"
        />
        <path
          d="M34 62C46 58 56 64 58 76C46 76 38 70 34 62Z"
          style={{
            fill: 'var(--inv-soft-bg, #FAF3E3)',
            stroke: 'var(--inv-mid, #C5A059)',
          }}
          strokeWidth="1"
        />
        <path
          d="M56 38C68 36 76 42 78 52C67 52 60 46 56 38Z"
          style={{
            fill: 'var(--inv-leaf-fill, #E6C994)',
            stroke: 'var(--inv-dark, #B68D40)',
          }}
          fillOpacity="0.55"
          strokeWidth="1"
        />
        {/* Corner Rose / Jasmine Blossom */}
        <circle
          cx="28"
          cy="28"
          r="11"
          style={{
            fill: 'var(--inv-soft-bg, #FAF3E3)',
            stroke: 'var(--inv-mid, #C5A059)',
          }}
          strokeWidth="1.3"
        />
        <circle
          cx="28"
          cy="28"
          r="6.5"
          style={{
            fill: 'var(--inv-leaf-fill, #E6C994)',
            stroke: 'var(--inv-dark, #B68D40)',
          }}
          fillOpacity="0.75"
          strokeWidth="1"
        />
        <circle
          cx="28"
          cy="28"
          r="2.8"
          style={{ fill: 'var(--inv-text-muted, #9A742B)' }}
        />
        {/* Pearl & Theme Berries */}
        <circle
          cx="16"
          cy="46"
          r="3"
          style={{
            fill: 'var(--inv-card-tint, #FFFDF9)',
            stroke: 'var(--inv-mid, #C5A059)',
          }}
          strokeWidth="1"
        />
        <circle
          cx="48"
          cy="18"
          r="3.2"
          style={{
            fill: 'var(--inv-card-tint, #FFFDF9)',
            stroke: 'var(--inv-mid, #C5A059)',
          }}
          strokeWidth="1"
        />
        <circle
          cx="18"
          cy="88"
          r="2.5"
          style={{ fill: 'var(--inv-primary, #D4AF37)' }}
        />
        <circle
          cx="88"
          cy="16"
          r="2.5"
          style={{ fill: 'var(--inv-primary, #D4AF37)' }}
        />
        <circle
          cx="62"
          cy="56"
          r="2"
          style={{ fill: 'var(--inv-mid, #C5A059)' }}
        />
      </svg>
    </div>
  );
};

const BotanicalCornerSprig: React.FC<FloralCornerOrnamentProps> = (props) => (
  <FloralCornerOrnament {...props} />
);

const NusantaraGoldCornerBracket: React.FC<{
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  enabled?: boolean;
}> = ({ position, enabled = true }) => {
  if (!enabled) return null;
  const posClasses =
    position === 'top-left'
      ? 'top-3 left-3 border-t-2 border-l-2 rounded-tl-xl'
      : position === 'top-right'
      ? 'top-3 right-3 border-t-2 border-r-2 rounded-tr-xl'
      : position === 'bottom-left'
      ? 'bottom-3 left-3 border-b-2 border-l-2 rounded-bl-xl'
      : 'bottom-3 right-3 border-b-2 border-r-2 rounded-br-xl';
  const diamondPos =
    position === 'top-left'
      ? 'top-1.5 left-1.5'
      : position === 'top-right'
      ? 'top-1.5 right-1.5'
      : position === 'bottom-left'
      ? 'bottom-1.5 left-1.5'
      : 'bottom-1.5 right-1.5';
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-10 w-10 h-10 sm:w-14 sm:h-14 border-[#C89D54] ${posClasses}`}
    >
      <span
        className={`absolute w-2.5 h-2.5 rotate-45 bg-[#C89D54]/30 border border-[#8b5a2b] ${diamondPos}`}
      />
    </div>
  );
};

function resolveNaturalEventBadge(
  rawBadge: string | undefined,
  eventType: EventCategoryType,
  lang: 'ID' | 'EN'
): string {
  const naturalByType: Record<EventCategoryType, string> = {
    WEDDING: lang === 'ID' ? 'Undangan Pernikahan' : 'The Wedding Of',
    BIRTHDAY: lang === 'ID' ? 'Perayaan Ulang Tahun' : 'Birthday Celebration',
    GRADUATION: lang === 'ID' ? 'Syukuran Wisuda' : 'Graduation Celebration',
    MEETING:
      lang === 'ID' ? 'Undangan Rapat Resmi' : 'Official Executive Invitation',
    GALA_DINNER:
      lang === 'ID' ? 'Malam Apresiasi & Gala' : 'Royal Gala Dinner',
  };
  const fallback = naturalByType[eventType] || naturalByType.WEDDING;
  if (!rawBadge || !rawBadge.trim()) return fallback;
  const cleaned = rawBadge.trim();
  if (/tema\s*:|theme\s*:|•/i.test(cleaned)) {
    return fallback;
  }
  if (
    lang === 'EN' &&
    /undangan|pernikahan|perayaan|syukuran|mempelai|hari bahagia|malam apresiasi|rapat/i.test(
      cleaned
    )
  ) {
    return fallback;
  }
  if (
    lang === 'ID' &&
    /wedding|celebration|graduation|summit|royal|invitation|matrimony|party|honoree/i.test(
      cleaned
    )
  ) {
    return fallback;
  }
  return cleaned;
}

function localizeDateLabel(
  rawDate: string | undefined,
  lang: 'ID' | 'EN'
): string {
  if (!rawDate || !rawDate.trim()) return '';
  let out = rawDate.trim();
  if (lang === 'EN') {
    const idToEn: Array<[RegExp, string]> = [
      [/\bSenin\b/gi, 'Monday'],
      [/\bSelasa\b/gi, 'Tuesday'],
      [/\bRabu\b/gi, 'Wednesday'],
      [/\bKamis\b/gi, 'Thursday'],
      [/\bJum'?at\b/gi, 'Friday'],
      [/\bSabtu\b/gi, 'Saturday'],
      [/\bMinggu\b/gi, 'Sunday'],
      [/\bJanuari\b/gi, 'January'],
      [/\bFebruari\b/gi, 'February'],
      [/\bMaret\b/gi, 'March'],
      [/\bMei\b/gi, 'May'],
      [/\bJuni\b/gi, 'June'],
      [/\bJuli\b/gi, 'July'],
      [/\bAgustus\b/gi, 'August'],
      [/\bOktober\b/gi, 'October'],
      [/\bDesember\b/gi, 'December'],
      [/\bKuartal\b/gi, 'Quarter'],
    ];
    for (const [pattern, rep] of idToEn) {
      out = out.replace(pattern, rep);
    }
  } else {
    const enToId: Array<[RegExp, string]> = [
      [/\bMonday\b/gi, 'Senin'],
      [/\bTuesday\b/gi, 'Selasa'],
      [/\bWednesday\b/gi, 'Rabu'],
      [/\bThursday\b/gi, 'Kamis'],
      [/\bFriday\b/gi, 'Jumat'],
      [/\bSaturday\b/gi, 'Sabtu'],
      [/\bSunday\b/gi, 'Minggu'],
      [/\bJanuary\b/gi, 'Januari'],
      [/\bFebruary\b/gi, 'Februari'],
      [/\bMarch\b/gi, 'Maret'],
      [/\bMay\b/gi, 'Mei'],
      [/\bJune\b/gi, 'Juni'],
      [/\bJuly\b/gi, 'Juli'],
      [/\bAugust\b/gi, 'Agustus'],
      [/\bOctober\b/gi, 'Oktober'],
      [/\bDecember\b/gi, 'Desember'],
      [/\bQuarter\b/gi, 'Kuartal'],
    ];
    for (const [pattern, rep] of enToId) {
      out = out.replace(pattern, rep);
    }
  }
  return out;
}

function localizeTimeLabel(
  rawTime: string | undefined,
  lang: 'ID' | 'EN'
): string {
  if (!rawTime || !rawTime.trim()) return '';
  let out = rawTime.trim();
  if (lang === 'EN') {
    out = out
      .replace(/\bPukul\s+/gi, '')
      .replace(/\bs\/d\b/gi, '–')
      .replace(/\bSelesai\b/gi, 'Onwards');
  } else {
    out = out.replace(/\bOnwards\b/gi, 'Selesai').replace(/\bFinish\b/gi, 'Selesai');
  }
  return out;
}

function localizeSubtitle(
  rawSubtitle: string | undefined,
  primaryDate: string | undefined,
  primaryVenue: string | undefined,
  lang: 'ID' | 'EN'
): string {
  const cleanDate = localizeDateLabel(primaryDate, lang);
  const fallback = cleanDate
    ? `${cleanDate}${primaryVenue ? ` • ${primaryVenue}` : ''}`
    : primaryVenue || '';

  if (!rawSubtitle || !rawSubtitle.trim()) return fallback;
  const trimmed = rawSubtitle.trim();

  // If subtitle was auto-constructed from theme catalog metadata, replace with clean date & venue
  if (/\([^)]+\)\s*•/.test(trimmed)) {
    return fallback || localizeDateLabel(trimmed, lang);
  }

  let out = localizeDateLabel(trimmed, lang);
  if (lang === 'EN') {
    out = out
      .replace(/Pemberkatan Nikah/gi, 'Holy Matrimony')
      .replace(/Akad Nikah/gi, 'Sacred Nikah')
      .replace(/Resepsi/gi, 'Wedding Reception')
      .replace(/Undangan Pernikahan/gi, 'Wedding Invitation')
      .replace(/Perayaan Ulang Tahun/gi, 'Birthday Celebration')
      .replace(/Syukuran Wisuda/gi, 'Graduation Celebration');
  } else {
    out = out
      .replace(/Holy Matrimony/gi, 'Pemberkatan Nikah')
      .replace(/Wedding Reception/gi, 'Resepsi')
      .replace(/Wedding Invitation/gi, 'Undangan Pernikahan')
      .replace(/Birthday Celebration/gi, 'Perayaan Ulang Tahun')
      .replace(/Graduation Celebration/gi, 'Syukuran Wisuda');
  }
  return out;
}

function localizeRoleTitle(
  rawRole: string | undefined,
  fallback: string,
  lang: 'ID' | 'EN'
): string {
  const cleaned = (rawRole || '').trim();
  if (!cleaned || cleaned === '-') return fallback;

  if (lang === 'ID') {
    if (/^the groom$/i.test(cleaned)) return 'Mempelai Pria';
    if (/^the bride$/i.test(cleaned)) return 'Mempelai Wanita';
    if (/^mempelai pria\s*&\s*wanita$/i.test(cleaned)) return fallback;
    if (/the celebrant.*sweet 17/i.test(cleaned))
      return 'Yang Berulang Tahun • Usia Ke-17';
    if (/sweet 17th birthday celebrant/i.test(cleaned))
      return 'Yang Berulang Tahun Ke-17';
    if (/executive host.*silver jubilee/i.test(cleaned))
      return 'Tuan Rumah Kehormatan • 25 Tahun Perak';
    if (/founder\s*&\s*chairman wijaya kusuma group/i.test(cleaned))
      return 'Pendiri & Komisaris Utama Wijaya Kusuma Group';
    if (/25th silver anniversary appreciation night/i.test(cleaned))
      return 'Malam Apresiasi Perak 25 Tahun';
  } else {
    if (/^mempelai pria(\s*&\s*wanita)?$/i.test(cleaned)) return 'The Groom';
    if (/^mempelai wanita$/i.test(cleaned)) return 'The Bride';
    if (/wisudawan doktor.*cum laude/i.test(cleaned))
      return 'Doctoral Graduate • Cum Laude';
    if (/doktor teknik informatika.*cum laude/i.test(cleaned))
      return 'Doctor of Informatics (Cum Laude)';
    if (/komite eksekutif nasional/i.test(cleaned))
      return 'National Executive Committee';
    if (/dewan direksi.*pimpinan wilayah/i.test(cleaned))
      return 'Board of Directors & Regional Leaders';
    if (/yang berulang tahun/i.test(cleaned)) return 'Birthday Celebrant';
  }
  return cleaned;
}

function localizeParentDescription(
  rawParents: string | undefined,
  lang: 'ID' | 'EN'
): string {
  if (!rawParents || !rawParents.trim()) return '';
  let out = rawParents.trim();
  if (lang === 'EN') {
    out = out
      .replace(/Putra Pertama dari/gi, 'First son of')
      .replace(/Putra Kedua dari/gi, 'Second son of')
      .replace(/Putra Ketiga dari/gi, 'Third son of')
      .replace(/Putra Bungsu dari/gi, 'Youngest son of')
      .replace(/Putra Tunggal dari/gi, 'Only son of')
      .replace(/Putra Tercinta dari/gi, 'Beloved son of')
      .replace(/Putra dari/gi, 'Son of')
      .replace(/Putri Pertama dari/gi, 'First daughter of')
      .replace(/Putri Kedua dari/gi, 'Second daughter of')
      .replace(/Putri Ketiga dari/gi, 'Third daughter of')
      .replace(/Putri Bungsu dari/gi, 'Youngest daughter of')
      .replace(/Putri Tunggal dari/gi, 'Only daughter of')
      .replace(/Putri Tercinta dari/gi, 'Beloved daughter of')
      .replace(/Putri dari/gi, 'Daughter of')
      .replace(/mendiang Bapak/gi, 'the late Mr.')
      .replace(/mendiang Ibu/gi, 'the late Mrs.')
      .replace(/\bBapak\b/gi, 'Mr.')
      .replace(/\bBpk\./gi, 'Mr.')
      .replace(/\bIbu\b/gi, 'Mrs.')
      .replace(
        /Sekretariat Jenderal Korporat\s*•\s*Jakarta Pusat/gi,
        'Corporate General Secretariat • Central Jakarta'
      )
      .replace(
        /Menghormati Seluruh Mitra Strategis\s*&\s*Sahabat Kehormatan/gi,
        'Honoring All Strategic Partners & Distinguished Guests'
      );
  } else {
    out = out
      .replace(/First son of/gi, 'Putra Pertama dari')
      .replace(/Second son of/gi, 'Putra Kedua dari')
      .replace(/Beloved son of/gi, 'Putra Tercinta dari')
      .replace(/\bSon of/gi, 'Putra dari')
      .replace(/First daughter of/gi, 'Putri Pertama dari')
      .replace(/Second daughter of/gi, 'Putri Kedua dari')
      .replace(/Beloved daughter of/gi, 'Putri Tercinta dari')
      .replace(/\bDaughter of/gi, 'Putri dari');
  }
  return out;
}

function localizeOpeningText(
  rawText: string | undefined,
  eventType: EventCategoryType,
  lang: 'ID' | 'EN'
): string {
  const defaultId: Record<EventCategoryType, string> = {
    WEDDING:
      'Dengan penuh rasa syukur ke hadirat Tuhan Yang Maha Pengasih, kami mengundang Bapak/Ibu/Saudara/i untuk hadir memberikan doa restu pada rangkaian acara pernikahan kami.',
    BIRTHDAY:
      'Dengan penuh sukacita, kami mengundang sahabat dan keluarga tercinta untuk merayakan malam spesial ulang tahun bersama kami.',
    GRADUATION:
      'Ungkapan syukur yang mendalam atas pencapaian akademik ini, kami mengundang Bapak/Ibu/Kolega untuk hadir pada acara Syukuran Wisuda.',
    MEETING:
      'Dengan hormat, kami mengundang jajaran Dewan Komisaris, Direksi, dan Pimpinan Wilayah untuk menghadiri Rapat Koordinasi Resmi.',
    GALA_DINNER:
      'Merayakan perjalanan penuh makna, kami mengundang Bapak/Ibu Tamu Kehormatan VVIP pada malam apresiasi Gala Dinner.',
  };
  const defaultEn: Record<EventCategoryType, string> = {
    WEDDING:
      'With grateful hearts and by the grace of God, we cordially invite you to share in our joy and give your blessings at our wedding celebration.',
    BIRTHDAY:
      'With great joy, we warmly invite our dearest family and friends to celebrate a special milestone birthday evening with us.',
    GRADUATION:
      'With deep gratitude for this academic achievement, we cordially invite you to join our Graduation Thanksgiving celebration.',
    MEETING:
      'We respectfully invite the Board of Commissioners, Directors, and Regional Leaders to attend our Official Executive Summit.',
    GALA_DINNER:
      'Celebrating a meaningful journey of excellence, we cordially invite our VVIP Honored Guests to the Royal Gala Dinner.',
  };

  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return lang === 'ID' ? defaultId[eventType] : defaultEn[eventType];
  }
  if (
    lang === 'EN' &&
    /dengan|kami mengundang|bapak\/ibu|syukur|merayakan|menghadiri|putra-putri/i.test(
      trimmed
    )
  ) {
    return defaultEn[eventType];
  }
  if (
    lang === 'ID' &&
    /with grateful|cordially invite|with great joy|respectfully invite/i.test(
      trimmed
    )
  ) {
    return defaultId[eventType];
  }
  return trimmed;
}

function localizeClosingText(
  rawText: string | undefined,
  eventType: EventCategoryType,
  lang: 'ID' | 'EN'
): string {
  const defaultId: Record<EventCategoryType, string> = {
    WEDDING:
      'Merupakan suatu kehormatan dan kebahagiaan bagi kami serta keluarga besar apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu kepada kedua mempelai.',
    BIRTHDAY:
      'Kehadiran dan doa terbaik dari teman-teman serta keluarga adalah kado terindah di hari ulang tahun ini.',
    GRADUATION:
      'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Rekan Akademisi berkenan hadir memberikan doa restu.',
    MEETING:
      'Partisipasi aktif dan kehadiran tepat waktu seluruh delegasi sangat menentukan keberhasilan agenda strategis bersama.',
    GALA_DINNER:
      'Kehadiran Bapak/Ibu merupakan kehormatan tertinggi dalam malam apresiasi dan perayaan istimewa ini.',
  };
  const defaultEn: Record<EventCategoryType, string> = {
    WEDDING:
      'It would be our greatest honor and joy to have your presence and warm blessings as we begin our new life together.',
    BIRTHDAY:
      'Your presence and warm wishes are the most cherished gift on this special birthday celebration.',
    GRADUATION:
      'It is a great honor and privilege to welcome you and receive your warm prayers and best wishes.',
    MEETING:
      'Your active participation and punctual attendance are vital to the success of our strategic summit.',
    GALA_DINNER:
      'Your distinguished presence is our highest honor on this special evening of appreciation.',
  };

  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return lang === 'ID' ? defaultId[eventType] : defaultEn[eventType];
  }
  if (
    lang === 'EN' &&
    /merupakan suatu kehormatan|kehadiran dan doa|partisipasi aktif|berkenan hadir|bapak\/ibu/i.test(
      trimmed
    )
  ) {
    return defaultEn[eventType];
  }
  if (
    lang === 'ID' &&
    /greatest honor|your presence|active participation|distinguished presence/i.test(
      trimmed
    )
  ) {
    return defaultId[eventType];
  }
  return trimmed;
}

function localizeQuote(
  rawVerse: string | undefined,
  rawSource: string | undefined,
  lang: 'ID' | 'EN'
): { verse: string; source: string } {
  let verse = (rawVerse || '').trim();
  let source = (rawSource || '').trim();

  if (lang === 'EN') {
    if (/kenakanlah kasih, sebagai pengikat yang mempersatukan/i.test(verse)) {
      verse =
        'And over all these virtues put on love, which binds them all together in perfect unity.';
    } else if (/bersyukur atas setiap langkah pertumbuhan/i.test(verse)) {
      verse =
        'Grateful for every step of growth, family love, and cherished friendships at seventeen.';
    } else if (/ilmu pengetahuan adalah pelita pengabdian/i.test(verse)) {
      verse =
        'Knowledge is the lamp of service; every degree is a trust to bring greater benefit to the nation.';
    } else if (/sinergi kepemimpinan, transformasi digital/i.test(verse)) {
      verse =
        'Leadership synergy, digital transformation, and governance integrity toward sustainable growth in 2027.';
    } else if (/dua puluh lima tahun berkarya bersama/i.test(verse)) {
      verse =
        'Twenty-five years of creating together in trust, dedication, and priceless partnership.';
    }

    source = source
      .replace(/Kolose\s*3\s*:\s*14/gi, 'Colossians 3 : 14')
      .replace(
        /Syukuran Promosi Doktor ITB\s*—\s*2026/gi,
        'ITB Doctoral Graduation — 2026'
      )
      .replace(
        /Piagam Rakornas Nusantara Global/gi,
        'Nusantara Global Summit Charter'
      );
  } else {
    source = source
      .replace(/Colossians\s*3\s*:\s*14/gi, 'Kolose 3 : 14')
      .replace(
        /Sweet 17th Milestone\s*—\s*Aurelia Valerie/gi,
        'Momen Usia Ke-17 — Aurelia Valerie'
      )
      .replace(
        /25th Silver Jubilee\s*—\s*Wijaya Kusuma/gi,
        'Perayaan 25 Tahun Perak — Wijaya Kusuma'
      );
  }

  return { verse, source };
}

function localizeScheduleEventItem(
  ev: {
    id: string;
    badge: string;
    title: string;
    subtitle: string;
    date: string;
    time: string;
    venue: string;
    address: string;
    mapsUrl: string;
    dresscode: string;
    highlight: boolean;
  },
  idx: number,
  lang: 'ID' | 'EN'
) {
  let badge = (ev.badge || '').trim() || (lang === 'ID' ? `Acara ${idx + 1}` : `Event ${idx + 1}`);
  let title = (ev.title || '').trim();
  let subtitle = (ev.subtitle || '').trim();
  let dresscode = (ev.dresscode || '').trim();

  if (lang === 'ID') {
    badge = badge
      .replace(/SESI 1\s*•\s*CANDLE CEREMONY/gi, 'SESI 1 • PROSESI LILIN')
      .replace(/SESI 2\s*•\s*DINNER & PARTY/gi, 'SESI 2 • JAMUAN & PERAYAAN')
      .replace(/SESI 1\s*•\s*PLENARY SUMMIT/gi, 'SESI 1 • SIDANG PLENO')
      .replace(/SESI 1\s*•\s*RED CARPET/gi, 'SESI 1 • KARPET MERAH')
      .replace(/SESI 2\s*•\s*ROYAL GALA/gi, 'SESI 2 • MALAM PUNCAK GALA');

    title = title
      .replace(/Candle Ceremony & 17 Wishes/gi, 'Prosesi 17 Lilin & Doa Harapan')
      .replace(
        /Birthday Dinner & After Party DJ/gi,
        'Jamuan Malam & Perayaan Ulang Tahun'
      )
      .replace(
        /Plenary Session & Keynote Speech Direktur Utama/gi,
        'Sidang Pleno & Sambutan Utama Direktur Utama'
      )
      .replace(
        /Red Carpet & Welcome Symphony Cocktail/gi,
        'Karpet Merah & Jamuan Penyambutan Simfoni'
      )
      .replace(
        /Royal Gala Fine Dining & Awarding Night/gi,
        'Jamuan Malam Gala & Penganugerahan'
      );

    subtitle = subtitle.replace(
      /Fine Buffet, Games & Live DJ Performance/gi,
      'Jamuan Makan Malam, Permainan & Hiburan Musik'
    );

    dresscode = dresscode
      .replace(
        /Cocktail Attire\s*—\s*Pastel \/ Blush Gold \/ White/gi,
        'Busana Pesta — Nuansa Pastel / Emas / Putih'
      )
      .replace(/Party Chic \/ Semi-Formal/gi, 'Busana Pesta Rapi / Semi-Formal')
      .replace(
        /Executive Business Suit \/ Lounge Suit/gi,
        'Jas Eksekutif / Busana Bisnis Resmi'
      )
      .replace(
        /Black Tie \/ Evening Gown \/ Tuxedo/gi,
        'Jas Resmi / Gaun Malam / Tuksedo'
      )
      .replace(
        /Black Tie \/ National High Couture/gi,
        'Jas Resmi / Busana Adat Nasional'
      )
      .replace(/Batik Keluarga \/ Smart Casual/gi, 'Batik Keluarga / Rapi Sopan')
      .replace(
        /Formal Nuansa Putih \/ Cmpgne\./gi,
        'Busana Formal Nuansa Putih / Champagne'
      );
  } else {
    badge = badge
      .replace(/^Acara\s+(\d+)$/i, 'Event $1')
      .replace(/Keluarga,\s*Warga Gereja/gi, 'Family & Congregation')
      .replace(/Tamu Undangan/gi, 'Invited Guests')
      .replace(/PRA-ACARA\s*•\s*KELUARGA/gi, 'PRE-EVENT • FAMILY')
      .replace(/ACARA UTAMA\s*•\s*PEMBERKATAN/gi, 'MAIN CEREMONY • MATRIMONY')
      .replace(/PUNCAK ACARA\s*•\s*RESEPSI/gi, 'GRAND RECEPTION')
      .replace(/SESI 1\s*•\s*SIDANG WISUDA/gi, 'SESSION 1 • CONVOCATION')
      .replace(/SESI 2\s*•\s*TASYAKURAN/gi, 'SESSION 2 • THANKSGIVING')
      .replace(/SESI 1\s*•\s*PLENARY SUMMIT/gi, 'SESSION 1 • PLENARY SUMMIT')
      .replace(/SESI 2\s*•\s*SIDANG KOMISI/gi, 'SESSION 2 • COMMISSION SESSION')
      .replace(/SESI 1\s*•\s*CANDLE CEREMONY/gi, 'SESSION 1 • CANDLE CEREMONY')
      .replace(/SESI 2\s*•\s*DINNER & PARTY/gi, 'SESSION 2 • DINNER & PARTY')
      .replace(/SESI 1\s*•\s*RED CARPET/gi, 'SESSION 1 • RED CARPET')
      .replace(/SESI 2\s*•\s*ROYAL GALA/gi, 'SESSION 2 • ROYAL GALA');

    title = title
      .replace(
        /Biston & Pertemuan Keluarga Besar/gi,
        'Biston & Extended Family Gathering'
      )
      .replace(/^Biston$/i, 'Biston Blessing Service')
      .replace(/Pemberkatan \/ Akad Nikah Suci/gi, 'Holy Matrimony / Sacred Vows')
      .replace(/Pemberkatan Nikah/gi, 'Holy Matrimony')
      .replace(/Akad Nikah/gi, 'Sacred Nikah Ceremony')
      .replace(/Resepsi Malam Kehormatan/gi, 'Evening Gala Wedding Reception')
      .replace(/Resepsi Pernikahan/gi, 'Wedding Reception')
      .replace(/^Resepsi$/i, 'Wedding Reception')
      .replace(
        /Sidang Terbuka Wisuda & Pengukuhan Doktor/gi,
        'Doctoral Convocation & Conferment Ceremony'
      )
      .replace(
        /Tasyakuran Kelulusan & Jamuan Siang/gi,
        'Graduation Thanksgiving & Luncheon'
      )
      .replace(
        /Plenary Session & Keynote Speech Direktur Utama/gi,
        'Plenary Session & CEO Keynote Address'
      )
      .replace(
        /Sidang Komisi Strategis & Penandatanganan Pakta/gi,
        'Strategic Commission & Pact Signing'
      );

    subtitle = subtitle
      .replace(
        /Ungkapan Syukur & Doa Persiapan Pernikahan/gi,
        'Thanksgiving & Wedding Preparation Prayer'
      )
      .replace(
        /Peneguhan & Pemberkatan Janji Suci Pernikahan/gi,
        'Affirmation & Blessing of Sacred Marriage Vows'
      )
      .replace(
        /Ramah Tamah & Jamuan Kehormatan/gi,
        'Fellowship & Reception Banquet'
      )
      .replace(
        /Silaturahmi & Doa Restu Kedua Keluarga/gi,
        'Fellowship & Blessing of Both Families'
      )
      .replace(/Pengucapan Janji Suci Pernikahan/gi, 'Exchange of Sacred Wedding Vows')
      .replace(
        /Perjamuan Malam & Ramah Tamah Tamu VVIP/gi,
        'Evening Banquet & VVIP Reception'
      )
      .replace(
        /Prosesi Tiup 17 Lilin Kehormatan & Doa Keluarga/gi,
        '17 Candles of Honor Ceremony & Family Blessing'
      )
      .replace(
        /Prosesi Akademik Resmi Senat ITB/gi,
        'Official Academic Senate Convocation'
      )
      .replace(
        /Ramah Tamah Keluarga, Promotor & Kolega/gi,
        'Fellowship with Family, Advisors & Colleagues'
      )
      .replace(
        /Paparan Kinerja 2026 & Cetak Biru Korporasi 2027/gi,
        '2026 Performance Review & 2027 Corporate Blueprint'
      )
      .replace(
        /Konsolidasi Target Regional & Komitmen Kinerja/gi,
        'Regional Target Consolidation & Performance Commitment'
      )
      .replace(
        /Penyambutan Tamu VVIP & Pameran 25 Tahun Karya/gi,
        'VVIP Guest Welcome & 25 Years of Excellence Showcase'
      )
      .replace(
        /Perjamuan 6-Course, Konser Orkestra & Penganugerahan/gi,
        '6-Course Fine Dining, Symphony Concert & Awarding'
      );

    dresscode = dresscode
      .replace(/Busana Formal \/ Batik Rapi/gi, 'Formal Attire / Neat Batik')
      .replace(
        /Formal Nuansa Putih \/ Cmpgne\./gi,
        'Formal White / Champagne Palette'
      )
      .replace(
        /Jas Formal \/ Batik \/ Gaun/gi,
        'Formal Suit / Batik / Evening Dress'
      )
      .replace(/Batik Keluarga \/ Smart Casual/gi, 'Family Batik / Smart Casual')
      .replace(
        /Putih \/ Champagne \/ Kebaya Formal/gi,
        'White / Champagne / Formal Kebaya'
      )
      .replace(
        /Jas Formal \/PDU \/ Gaun Malam \/ Batik Eksekutif/gi,
        'Formal Suit / Ceremonial Uniform / Evening Gown / Executive Batik'
      )
      .replace(
        /PSL \/ Jas Formal \/ Batik Lengan Panjang/gi,
        'Full Business Suit / Long-Sleeved Batik'
      )
      .replace(/Smart Formal \/ Batik Eksekutif/gi, 'Smart Formal / Executive Batik')
      .replace(
        /Batik Korporat Nusantara \/ Formal/gi,
        'Corporate Batik / Formal Business Attire'
      );
  }

  return {
    ...ev,
    badge,
    title,
    subtitle,
    date: localizeDateLabel(ev.date, lang),
    time: localizeTimeLabel(ev.time, lang),
    dresscode,
  };
}

function localizeLoveStoryItem(
  story: {
    id: string;
    dateLabel: string;
    title: string;
    location?: string;
    description: string;
  },
  lang: 'ID' | 'EN'
) {
  let title = (story.title || '').trim();
  let description = (story.description || '').trim();
  const dateLabel = localizeDateLabel(story.dateLabel, lang);

  if (lang === 'ID') {
    title = title
      .replace(/Sweet 17th Milestone/gi, 'Momen Spesial Usia Ke-17')
      .replace(/25th Silver Jubilee Royal Gala/gi, 'Malam Puncak 25 Tahun Perak');
  } else {
    title = title
      .replace(/Pertemuan Pertama/gi, 'First Encounter')
      .replace(/Komitmen Bersama/gi, 'Shared Commitment')
      .replace(/Lamaran Resmi Kedua Keluarga/gi, 'Official Family Engagement')
      .replace(/Ikatan Janji Suci Pernikahan/gi, 'Sacred Bonds of Matrimony')
      .replace(/Ikatan Suci Pernikahan/gi, 'Sacred Bonds of Matrimony')
      .replace(/Kelahiran Sang Buah Hati/gi, 'A Bundle of Joy Born')
      .replace(/Prestasi Musik & Persahabatan/gi, 'Musical Achievements & Friendship')
      .replace(
        /Sarjana Teknik Informatika \(S\.T\.\)/gi,
        'Bachelor of Informatics (B.Eng.)'
      )
      .replace(
        /Magister Sains \(M\.Sc\.\) & Publikasi Riset/gi,
        'Master of Science (M.Sc.) & Research'
      )
      .replace(
        /Promosi Doktor \(Dr\. Cum Laude\)/gi,
        'Doctoral Conferment (Ph.D. Cum Laude)'
      )
      .replace(
        /Integrasi Ekosistem Digital Nasional/gi,
        'National Digital Ecosystem Integration'
      )
      .replace(
        /Ekspansi 34 Wilayah Operasional/gi,
        'Expansion Across 34 Operational Regions'
      )
      .replace(
        /Rakornas & Pakta Strategis 2027/gi,
        'National Summit & 2027 Strategic Pact'
      )
      .replace(
        /Fondasi Pertama Wijaya Kusuma/gi,
        'The First Foundation of Wijaya Kusuma'
      )
      .replace(
        /Transformasi Global & Filantropi/gi,
        'Global Transformation & Philanthropy'
      );

    description = description
      .replace(
        /Awal mula perkenalan yang membawa kami saling mengenal lebih dekat\./gi,
        'The beginning of our acquaintance that brought our hearts closer together.'
      )
      .replace(
        /Menjalani suka duka bersama dan memantapkan hati untuk melangkah ke jenjang serius\./gi,
        'Sharing life’s joys and challenges while strengthening our commitment toward marriage.'
      )
      .replace(
        /Dengan restu Tuhan dan kedua orang tua, kami mengikat janji suci pernikahan\./gi,
        'With God’s grace and our parents’ blessings, we unite in the sacred vows of marriage.'
      )
      .replace(
        /Pertemuan tak terduga dalam penugasan bakti kesehatan bersama yang menumbuhkan kekaguman dan rasa saling menghormati\./gi,
        'An unexpected meeting during a joint medical service mission that blossomed into mutual admiration and respect.'
      )
      .replace(
        /Dengan restu penuh kedua orang tua, Rayhan meminang Clarissa dalam suasana hangat dan khidmat\./gi,
        'With the full blessing of both families, Rayhan proposed to Clarissa in a warm and solemn gathering.'
      )
      .replace(
        /Melangkah bersama dalam ikatan pernikahan suci untuk membangun rumah tangga yang diberkati selamanya\./gi,
        'Stepping forward together in holy matrimony to build a forever blessed home.'
      )
      .replace(
        /Awal kebahagiaan keluarga Bapak Hendrawan & Ibu Clarissa menyambut hadirnya Aurelia Valerie di dunia\./gi,
        'The joyful beginning as Mr. Hendrawan & Mrs. Clarissa welcomed Aurelia Valerie into the world.'
      )
      .replace(
        /Memenangkan kejuaraan piano klasik remaja tingkat nasional dan tumbuh bersama sahabat-sahabat terbaik\./gi,
        'Winning the national youth classical piano championship and growing alongside dearest friends.'
      )
      .replace(
        /Melangkah menuju usia dewasa muda dengan penuh rasa syukur, doa orang tua, dan cita-cita mulia\./gi,
        'Stepping into young adulthood with gratitude, parents’ prayers, and noble aspirations.'
      )
      .replace(
        /Menyelesaikan studi sarjana dengan fokus riset awal pada sistem terdistribusi dan kecerdasan buatan\./gi,
        'Completed undergraduate studies focusing on distributed systems and artificial intelligence.'
      )
      .replace(
        /Melanjutkan riset pascasarjana serta memublikasikan makalah ilmiah pada jurnal internasional bereputasi\./gi,
        'Advanced postgraduate research with scientific publications in reputable international journals.'
      )
      .replace(
        /Meraih gelar akademik tertinggi Doktor dengan predikat Cum Laude berkat doa keluarga dan bimbingan tim promotor\./gi,
        'Achieved the highest academic degree of Doctor (Cum Laude) through family prayers and advisor guidance.'
      )
      .replace(
        /Penyatuan infrastruktur teknologi seluruh entitas anak usaha dalam satu platform terpadu\./gi,
        'Unifying technology infrastructure across all subsidiaries into one integrated platform.'
      )
      .replace(
        /Pencapaian pertumbuhan kinerja positif di seluruh wilayah operasional Indonesia\./gi,
        'Achieving positive performance growth across all operational regions in Indonesia.'
      )
      .replace(
        /Penyelarasan visi jajaran Komisaris, Direksi, dan Pimpinan Wilayah menuju lompatan kinerja 2027\./gi,
        'Aligning the vision of Commissioners, Directors, and Regional Leaders toward the 2027 leap.'
      )
      .replace(
        /Berdirinya Wijaya Kusuma Group dengan komitmen luhur terhadap kualitas, integritas, dan kemitraan\./gi,
        'The founding of Wijaya Kusuma Group with a noble commitment to quality, integrity, and partnership.'
      )
      .replace(
        /Perluasan jejaring mitra internasional sekaligus pendirian Wijaya Kusuma Charity Foundation\./gi,
        'Expanding international partner networks and establishing the Wijaya Kusuma Charity Foundation.'
      )
      .replace(
        /Malam apresiasi tertinggi bagi para sahabat, mitra strategis, dan insan terbaik selama 25 tahun berkarya\./gi,
        'A night of highest appreciation for our partners, friends, and finest talents across 25 years.'
      );
  }

  return {
    ...story,
    dateLabel,
    title,
    description,
  };
}

function localizeGalleryPhotoItem(
  photo: GalleryPhotoItem,
  lang: 'ID' | 'EN'
): GalleryPhotoItem {
  let title = (photo.title || '').trim();
  let caption = (photo.caption || '').trim();
  let category = (photo.category || '').trim();

  if (lang === 'ID') {
    title = title
      .replace(/Golden Sunset Silhouette/gi, 'Siluet Senja Keemasan')
      .replace(/Sacred Promises/gi, 'Janji Suci Pernikahan')
      .replace(/Timeless Elegance/gi, 'Keanggunan Abadi')
      .replace(/Forever Begins Here/gi, 'Selamanya Dimulai di Sini')
      .replace(
        /Eternal Promise\s*—\s*Rayhan & Clarissa/gi,
        'Janji Suci Abadi — Rayhan & Clarissa'
      )
      .replace(/Two Souls One Heart/gi, 'Dua Jiwa Satu Hati')
      .replace(/Grace & Devotion/gi, 'Kasih & Kesetiaan')
      .replace(/Symphony of Blessing/gi, 'Simfoni Doa Restu')
      .replace(
        /Sweet 17th Portrait\s*—\s*Aurelia/gi,
        'Potret Usia Ke-17 — Aurelia'
      )
      .replace(/Golden Candlelight Wishes/gi, 'Cahaya 17 Lilin Harapan')
      .replace(/Blush Rose Editorial/gi, 'Potret Anggun Blush Rose')
      .replace(/Sparkling Soirée Moments/gi, 'Momen Kebersamaan Malam Perayaan')
      .replace(/Keynote & Strategic Vision/gi, 'Sambutan Utama & Visi Strategis')
      .replace(/Executive Boardroom/gi, 'Ruang Sidang Eksekutif')
      .replace(/National Summit Delegation/gi, 'Delegasi Rapat Koordinasi Nasional')
      .replace(
        /25th Silver Jubilee Ballroom/gi,
        'Ballroom Perayaan 25 Tahun Perak'
      )
      .replace(
        /Symphony & Toast of Honor/gi,
        'Simfoni & Malam Kehormatan'
      )
      .replace(/Fine Dining Table Setting/gi, 'Tata Meja Perjamuan Kehormatan')
      .replace(
        /Silver Anniversary Awarding/gi,
        'Malam Penganugerahan 25 Tahun'
      );

    caption = caption.replace(/^The Beginning$/i, 'Awal Kisah Bahagia');

    category = category
      .replace(/^Highlight$/i, 'Sorotan Utama')
      .replace(/^Exclusive$/i, 'Eksklusif')
      .replace(/^Celebration$/i, 'Perayaan')
      .replace(/^Portrait$/i, 'Potret')
      .replace(/^Party$/i, 'Pesta')
      .replace(/^Leadership$/i, 'Kepemimpinan')
      .replace(/^Awarding$/i, 'Penghargaan');
  } else {
    title = title
      .replace(/Pengukuhan Doktor ITB/gi, 'ITB Doctoral Conferment')
      .replace(/Aula Barat Ganesha/gi, 'Ganesha West Hall')
      .replace(
        /Syukuran Bersama Kolega & Promotor/gi,
        'Thanksgiving with Advisors & Colleagues'
      );

    caption = caption
      .replace(/^Momen Bersama$/i, 'Moments Together')
      .replace(
        /Potret utama kedua mempelai dalam balutan cahaya keemasan\./gi,
        'Featured portrait of the couple bathed in golden light.'
      )
      .replace(
        /Langkah bersama menuju janji suci pernikahan\./gi,
        'Walking hand in hand toward sacred marriage vows.'
      )
      .replace(
        /Keanggunan cinta kasih yang mempersatukan\./gi,
        'The elegance of love that unites two hearts.'
      )
      .replace(
        /Doa restu keluarga mengiringi hari bahagia\./gi,
        'Family blessings accompanying our joyful day.'
      )
      .replace(
        /Potret anggun Aurelia Valerie menyambut usia ke-17 tahun\./gi,
        'Graceful portrait of Aurelia Valerie welcoming her 17th birthday.'
      )
      .replace(
        /tujuh belas lilin harapan dan doa terbaik\./gi,
        'Seventeen candles of hope and heartfelt wishes.'
      )
      .replace(
        /Pesona masa remaja yang penuh semangat dan keceriaan\./gi,
        'Youthful charm filled with spirit and joy.'
      )
      .replace(
        /Kebersamaan hangat bersama keluarga dan sahabat tercinta\./gi,
        'Warm togetherness with beloved family and friends.'
      )
      .replace(
        /Momen bersejarah kelulusan Doktor dengan predikat Cum Laude\./gi,
        'Historic moment of Doctoral graduation with Cum Laude honors.'
      )
      .replace(
        /Dedikasi riset dan pengabdian ilmu pengetahuan\./gi,
        'Research dedication and service to science.'
      )
      .replace(
        /Potret resmi wisudawan program Doktor Teknik Informatika\./gi,
        'Official portrait of the Informatics Doctoral graduate.'
      )
      .replace(
        /Ungkapan terima kasih kepada keluarga dan guru besar\./gi,
        'Heartfelt gratitude to family and academic professors.'
      )
      .replace(
        /Forum pimpinan eksekutif Nusantara Global se-Indonesia\./gi,
        'Executive leadership forum of Nusantara Global across Indonesia.'
      )
      .replace(
        /Paparan peta jalan transformasi digital 2027\./gi,
        'Presentation of the 2027 digital transformation roadmap.'
      )
      .replace(
        /Sinergi kepemimpinan lintas divisi dan regional\./gi,
        'Cross-divisional and regional leadership synergy.'
      )
      .replace(
        /Komitmen bersama menuju pertumbuhan berkelanjutan\./gi,
        'Shared commitment toward sustainable growth.'
      )
      .replace(
        /Kemegahan malam perayaan 25 tahun Wijaya Kusuma\./gi,
        'The grandeur of Wijaya Kusuma’s 25th anniversary evening.'
      )
      .replace(
        /Alunan orkestra mengiringi malam apresiasi mitra VVIP\./gi,
        'Symphony orchestra accompanying the VVIP partner appreciation night.'
      )
      .replace(
        /Perjamuan kehormatan berstandar internasional\./gi,
        'International-standard gala fine dining.'
      )
      .replace(
        /Penghargaan tertinggi bagi insan dan mitra berdedikasi\./gi,
        'Highest awards for dedicated talents and strategic partners.'
      );

    category = category
      .replace(/^Momen Bersama$/i, 'Moments Together')
      .replace(/^Wisuda ITB$/i, 'ITB Convocation')
      .replace(/^Akademik$/i, 'Academic')
      .replace(/^Tasyakuran$/i, 'Thanksgiving');
  }

  return {
    ...photo,
    title,
    caption,
    category,
  };
}

const FLOATING_PETALS_DATA = [
  { id: 1, left: '6%', duration: '13s', delay: '0s', size: 14, isSparkle: false },
  { id: 2, left: '14%', duration: '16s', delay: '2.5s', size: 10, isSparkle: true },
  { id: 3, left: '23%', duration: '12s', delay: '1.2s', size: 16, isSparkle: false },
  { id: 4, left: '32%', duration: '18s', delay: '4.5s', size: 11, isSparkle: true },
  { id: 5, left: '41%', duration: '14s', delay: '0.8s', size: 15, isSparkle: false },
  { id: 6, left: '50%', duration: '17s', delay: '6.0s', size: 12, isSparkle: false },
  { id: 7, left: '59%', duration: '11s', delay: '3.2s', size: 10, isSparkle: true },
  { id: 8, left: '68%', duration: '15s', delay: '1.8s', size: 15, isSparkle: false },
  { id: 9, left: '76%', duration: '19s', delay: '5.4s', size: 11, isSparkle: true },
  { id: 10, left: '84%', duration: '13.5s', delay: '2.1s', size: 14, isSparkle: false },
  { id: 11, left: '91%', duration: '16.5s', delay: '7.5s', size: 12, isSparkle: false },
  { id: 12, left: '96%', duration: '12.5s', delay: '4.0s', size: 10, isSparkle: true },
];

const FloatingPetalsAmbient: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
  >
    {FLOATING_PETALS_DATA.map((p) => (
      <div
        key={p.id}
        className="absolute -top-8 animate-float-petal"
        style={{
          left: p.left,
          animationDuration: p.duration,
          animationDelay: p.delay,
        }}
      >
        {p.isSparkle ? (
          <div
            style={{ width: p.size, height: p.size }}
            className="rounded-full bg-gradient-to-br from-[#FFFDF9] via-[#F3D77D] to-[#C5A059] shadow-[0_0_12px_rgba(212,175,55,0.75)] opacity-75"
          />
        ) : (
          <svg
            width={p.size}
            height={p.size}
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-[0_2px_6px_rgba(197,160,89,0.35)]"
          >
            <path
              d="M12 2C6.5 6.5 4 12.5 7.5 18C10 21.5 14 21.5 16.5 18C20 12.5 17.5 6.5 12 2Z"
              fill={`url(#petalGrad-${p.id})`}
              style={{ stroke: 'var(--inv-primary, #D4AF37)' }}
              strokeWidth="0.8"
              strokeOpacity="0.65"
            />
            <defs>
              <linearGradient
                id={`petalGrad-${p.id}`}
                x1="6"
                y1="2"
                x2="18"
                y2="21"
                gradientUnits="userSpaceOnUse"
              >
                <stop style={{ stopColor: 'var(--inv-card-tint, #FFFDF9)' }} />
                <stop
                  offset="0.55"
                  style={{ stopColor: 'var(--inv-soft-bg, #FAF3E3)' }}
                />
                <stop
                  offset="1"
                  style={{ stopColor: 'var(--inv-leaf-fill, #E6C994)' }}
                />
              </linearGradient>
            </defs>
          </svg>
        )}
      </div>
    ))}
  </div>
);

const GoldEmvChipIcon: React.FC<{ className?: string }> = ({ className = 'w-10 h-8' }) => (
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
      fill="url(#emvGoldGrad)"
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
      <linearGradient id="emvGoldGrad" x1="0" y1="0" x2="48" y2="36" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FAF0CA" />
        <stop offset="0.45" stopColor="#D4AF37" />
        <stop offset="0.8" stopColor="#C5A059" />
        <stop offset="1" stopColor="#9A742B" />
      </linearGradient>
    </defs>
  </svg>
);

const EventCrestIcon: React.FC<{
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
          {/* Celebration Crown & Star Sparkles */}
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
          {/* Academic Mortarboard & Laurel Emblem */}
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
          {/* Executive Compass & Diamond Crest */}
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
          {/* Royal 8-Point Gala Star Crest */}
          <path
            d="M14 2.5L16.6 9.8L23.8 6.2L20.2 13.4L27.5 16L20.2 18.6L23.8 25.8L16.6 22.2L14 27.5L11.4 22.2L4.2 25.8L7.8 18.6L0.5 16L7.8 13.4L4.2 6.2L11.4 9.8L14 2.5Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <circle cx="14" cy="15.5" r="3" stroke="currentColor" strokeWidth="1.2" />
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
          {/* Tiny Diamond Star Sparkle Above */}
          <path
            d="M14 2.8L15.1 5.6L17.9 6.7L15.1 7.8L14 10.6L12.9 7.8L10.1 6.7L12.9 5.6L14 2.8Z"
            fill="currentColor"
            fillOpacity="0.85"
          />
          {/* Interlocking Twin Wedding Rings */}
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

const NusantaraCarvingOrnament: React.FC<{
  position?: 'top' | 'bottom';
  className?: string;
}> = ({ position = 'top', className = '' }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none select-none flex items-center justify-center gap-2 ${
      position === 'bottom' ? 'rotate-180' : ''
    } ${className}`}
  >
    <span className="w-10 sm:w-20 h-px bg-gradient-to-r from-transparent via-[#C5A059] to-[#D4AF37]" />
    <svg
      viewBox="0 0 140 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-28 sm:w-36 h-6 text-[#B68D40] shrink-0"
    >
      {/* Ukiran Sulur & Gunungan Kraton Nusantara */}
      <path
        d="M70 2L77 12L70 22L63 12L70 2Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M70 6L74 12L70 18L66 12L70 6Z"
        fill="currentColor"
        fillOpacity="0.8"
      />
      <path
        d="M58 14C48 6 36 6 28 14C34 20 44 18 48 13"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M82 14C92 6 104 6 112 14C106 20 96 18 92 13"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="20" cy="14" r="2.2" fill="currentColor" fillOpacity="0.75" />
      <circle cx="120" cy="14" r="2.2" fill="currentColor" fillOpacity="0.75" />
      <circle cx="10" cy="14" r="1.4" fill="currentColor" fillOpacity="0.5" />
      <circle cx="130" cy="14" r="1.4" fill="currentColor" fillOpacity="0.5" />
    </svg>
    <span className="w-10 sm:w-20 h-px bg-gradient-to-l from-transparent via-[#C5A059] to-[#D4AF37]" />
  </div>
);

const EditorialSectionHeader: React.FC<{
  badge?: string;
  title: string;
  subtitle?: string;
  archetype?: ThemeLayoutArchetype;
}> = ({ badge, title, subtitle, archetype = 'EDITORIAL_CLASSIC' }) => (
  <div className="inv-reveal inv-reveal-up max-w-2xl mx-auto py-3 text-center mb-10 sm:mb-14 relative">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-8 -inset-y-2 rounded-full bg-white/55 blur-2xl -z-10"
    />
    {archetype === 'NUSANTARA_HERITAGE' && (
      <NusantaraCarvingOrnament position="top" className="mb-3" />
    )}
    {badge && badge.trim() !== '' && (
      <p
        className={`text-[10px] sm:text-xs font-bold uppercase tracking-[0.28em] text-[#9A742B] mb-2.5 sm:mb-3.5 ${
          archetype === 'POLAROID_MAGAZINE'
            ? 'inline-block px-3 py-1 rounded-md border border-dashed border-[#D4AF37]/70 bg-white/90 shadow-2xs'
            : archetype === 'MODERN_BENTO'
            ? 'inline-block px-3.5 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40'
            : ''
        }`}
      >
        {badge}
      </p>
    )}
    <h2 className="font-editorial text-2xl sm:text-4xl md:text-5xl font-bold text-stone-900 leading-tight drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)]">
      {title}
    </h2>
    {subtitle && subtitle.trim() !== '' && (
      <p className="text-xs sm:text-sm text-stone-600 mt-3 sm:mt-4 max-w-xl mx-auto leading-relaxed">
        {subtitle}
      </p>
    )}
    {archetype === 'NUSANTARA_HERITAGE' ? (
      <NusantaraCarvingOrnament position="bottom" className="mt-4 sm:mt-5" />
    ) : (
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2.5 mt-4 sm:mt-5"
      >
        <span className="w-12 sm:w-20 h-px bg-gradient-to-r from-transparent via-[#C5A059] to-[#D4AF37]" />
        <svg
          viewBox="0 0 24 12"
          fill="none"
          className="w-5 h-2.5 text-[#B68D40] shrink-0"
        >
          <path
            d="M12 1L14.5 6L12 11L9.5 6L12 1Z"
            fill="currentColor"
            fillOpacity="0.85"
          />
          <circle cx="4" cy="6" r="1.4" fill="currentColor" fillOpacity="0.6" />
          <circle cx="20" cy="6" r="1.4" fill="currentColor" fillOpacity="0.6" />
        </svg>
        <span className="w-12 sm:w-20 h-px bg-gradient-to-l from-transparent via-[#C5A059] to-[#D4AF37]" />
      </div>
    )}
  </div>
);

interface SmoothMediaImgProps {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  darkSurface?: boolean;
  showSpinner?: boolean;
  crossOrigin?: '' | 'anonymous' | 'use-credentials';
  loading?: 'eager' | 'lazy';
}

const SmoothMediaImg: React.FC<SmoothMediaImgProps> = ({
  src,
  alt,
  className = '',
  style,
  darkSurface = false,
  showSpinner = true,
  crossOrigin,
  loading,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    const safety = window.setTimeout(() => setLoaded(true), 4500);
    return () => window.clearTimeout(safety);
  }, [src]);

  if (!src) return null;

  return (
    <>
      {!loaded && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 z-[5] flex items-center justify-center pointer-events-none ${
            darkSurface
              ? 'bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950 animate-pulse'
              : 'bg-gradient-to-br from-[#F2E9D8] via-[#FAF6EE] to-[#E6D6B8] animate-pulse'
          }`}
        >
          {showSpinner && (
            <Loader2
              className={`w-5 h-5 animate-spin ${
                darkSurface ? 'text-[#F2D06B]/85' : 'text-[#B68D40]/85'
              }`}
            />
          )}
        </div>
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        crossOrigin={crossOrigin}
        loading={loading}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`${className} transition-opacity duration-500 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        style={style}
      />
    </>
  );
};

interface AdaptiveVideoLayerProps {
  videoUrl?: string;
  posterUrl?: string;
  focusY?: number;
  desktopMode?: 'HIGHLIGHT_COVER' | 'CINEMA_BLUR';
  className?: string;
}

const AdaptiveVideoLayer: React.FC<AdaptiveVideoLayerProps> = ({
  videoUrl,
  posterUrl,
  focusY = 28,
  desktopMode = 'HIGHLIGHT_COVER',
  className = '',
}) => {
  const [isReady, setIsReady] = useState(false);
  const [posterReady, setPosterReady] = useState(!posterUrl);
  if (!videoUrl || videoUrl.trim() === '') return null;
  const clampedFocusY = Math.min(100, Math.max(0, focusY));

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
    >
      {!posterReady && !isReady && (
        <div className="absolute inset-0 bg-gradient-to-br from-[#F2E9D8] via-[#FAF6EE] to-[#E6D6B8] animate-pulse pointer-events-none" />
      )}
      {posterUrl ? (
        <img
          src={posterUrl}
          alt=""
          aria-hidden="true"
          onLoad={() => setPosterReady(true)}
          onError={() => setPosterReady(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 pointer-events-none ${
            posterReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ objectPosition: `50% ${clampedFocusY}%` }}
        />
      ) : null}
      {desktopMode === 'CINEMA_BLUR' && (
        <video
          src={videoUrl}
          poster={posterUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className={`hidden md:block absolute inset-0 w-full h-full object-cover scale-110 blur-xl transition-opacity duration-700 pointer-events-none ${
            isReady ? 'opacity-55' : 'opacity-0'
          }`}
          style={{ objectPosition: `50% ${clampedFocusY}%` }}
        />
      )}
      <video
        src={videoUrl}
        poster={posterUrl}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        onCanPlay={() => setIsReady(true)}
        className={`relative z-10 w-full h-full transition-opacity duration-700 pointer-events-none ${
          isReady ? 'opacity-100' : 'opacity-0'
        } ${
          desktopMode === 'CINEMA_BLUR'
            ? 'object-cover md:object-contain'
            : 'object-cover'
        }`}
        style={{ objectPosition: `50% ${clampedFocusY}%` }}
      />
    </div>
  );
};

interface BackgroundSlideshowLayerProps {
  slides: BackgroundSlideItem[];
  transitionStyle?: 'CROSSFADE' | 'ZOOM_DISSOLVE' | 'SMOOTH_SLIDE';
  transitionDurationMs?: number;
  slideIntervalSeconds?: number;
  fallbackAdjust?: PhotoAdjustment;
  altLabel?: string;
}

const BackgroundSlideshowLayer: React.FC<BackgroundSlideshowLayerProps> = ({
  slides,
  transitionStyle = 'CROSSFADE',
  transitionDurationMs = 1400,
  slideIntervalSeconds = 6,
  fallbackAdjust,
  altLabel = 'Background',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1 || slideIntervalSeconds <= 0) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, slideIntervalSeconds * 1000);
    return () => clearInterval(timer);
  }, [slides.length, slideIntervalSeconds]);

  if (!slides || slides.length === 0) {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#FAF8F5] via-[#F5E6C8]/60 to-[#E8D5B5]/50"
      />
    );
  }

  if (slides.length === 1) {
    const slide = slides[0];
    const effectiveAdj = slide.adjustment || fallbackAdjust;
    const isContain = effectiveAdj?.fitMode === 'contain';
    return (
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
        {isContain && (
          <img
            src={slide.imageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center blur-2xl scale-110 opacity-65 pointer-events-none"
          />
        )}
        <SmoothMediaImg
          src={slide.imageUrl}
          alt={slide.title || altLabel}
          darkSurface
          showSpinner={false}
          className={`relative z-10 w-full h-full object-center transition-all ease-out ${
            isContain ? 'object-contain' : 'object-cover animate-ken-burns'
          }`}
          style={{
            ...getPhotoAdjustStyle(effectiveAdj),
            transitionDuration: `${transitionDurationMs}ms`,
          }}
        />
      </div>
    );
  }

  const safeIndex = activeIndex % slides.length;

  if (transitionStyle === 'SMOOTH_SLIDE') {
    return (
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="flex w-full h-full transition-transform will-change-transform"
          style={{
            transform: `translate3d(-${safeIndex * 100}%, 0, 0)`,
            transitionDuration: `${transitionDurationMs}ms`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {slides.map((slide, idx) => {
            const isSlideActive = idx === safeIndex;
            const effectiveAdj = slide.adjustment || fallbackAdjust;
            const isContain = effectiveAdj?.fitMode === 'contain';
            return (
              <div
                key={slide.id || `${slide.imageUrl}-${idx}`}
                className="relative w-full h-full shrink-0 overflow-hidden"
              >
                {isContain && (
                  <img
                    src={slide.imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center blur-2xl scale-110 opacity-65 pointer-events-none"
                  />
                )}
                <img
                  src={slide.imageUrl}
                  alt={slide.title || `${altLabel} ${idx + 1}`}
                  className={`relative z-10 w-full h-full object-center ${
                    isContain
                      ? 'object-contain'
                      : `object-cover ${isSlideActive ? 'animate-ken-burns' : ''}`
                  }`}
                  style={getPhotoAdjustStyle(effectiveAdj)}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
      {slides.map((slide, idx) => {
        const isSlideActive = idx === safeIndex;
        const effectiveAdj = slide.adjustment || fallbackAdjust;
        const isContain = effectiveAdj?.fitMode === 'contain';
        return (
          <div
            key={slide.id || `${slide.imageUrl}-${idx}`}
            style={{
              transitionDuration: `${transitionDurationMs}ms`,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className={`absolute inset-0 w-full h-full overflow-hidden transition-all will-change-[opacity,transform,filter] ${
              isSlideActive
                ? 'opacity-100 scale-100 blur-0 z-10'
                : transitionStyle === 'ZOOM_DISSOLVE'
                ? 'opacity-0 scale-105 blur-xs z-0'
                : 'opacity-0 scale-[1.02] z-0'
            }`}
          >
            {isContain && (
              <img
                src={slide.imageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center blur-2xl scale-110 opacity-65 pointer-events-none"
              />
            )}
            <img
              src={slide.imageUrl}
              alt={slide.title || `${altLabel} ${idx + 1}`}
              className={`relative z-10 w-full h-full object-center ${
                isContain
                  ? 'object-contain'
                  : `object-cover ${isSlideActive ? 'animate-ken-burns' : ''}`
              }`}
              style={getPhotoAdjustStyle(effectiveAdj)}
            />
          </div>
        );
      })}
    </div>
  );
};

function resolveExternalMusicEmbed(rawUrl?: string): {
  provider: 'SPOTIFY' | 'YOUTUBE' | null;
  embedUrl: string | null;
} {
  const url = (rawUrl || '').trim();
  if (!url) return { provider: null, embedUrl: null };
  const spotifyMatch = url.match(
    /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|playlist|album)\/([a-zA-Z0-9]+)/i
  );
  if (spotifyMatch) {
    return {
      provider: 'SPOTIFY',
      embedUrl: `https://open.spotify.com/embed/${spotifyMatch[1].toLowerCase()}/${spotifyMatch[2]}?utm_source=generator&theme=0`,
    };
  }
  const ytMatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|music\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{6,})/i
  );
  if (ytMatch) {
    return {
      provider: 'YOUTUBE',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
    };
  }
  return { provider: null, embedUrl: null };
}

export const PublicInvitationView: React.FC<PublicInvitationViewProps> = ({
  clientId,
  settings,
  guests,
  wishes,
  guestParamName,
  guestParamCode,
  autoCheckInParam,
  isAdminLoggedIn,
  defaultOpened = false,
  externalLang,
  onOpenAdminPortal,
  onOpenLandingPage,
  onTrackAnalytics,
  onSubmitRsvp,
  onCheckInGuest,
}) => {
  const [isOpened, setIsOpened] = useState(
    Boolean(defaultOpened || autoCheckInParam)
  );
  const [isClassicOverrideFor3D, setIsClassicOverrideFor3D] = useState(false);
  const [isCinema3DStageInView, setIsCinema3DStageInView] = useState(false);
  const [isOpeningTransition, setIsOpeningTransition] = useState(false);
  const [isCoverMediaReady, setIsCoverMediaReady] = useState(true);
  const [showCoverPreloader, setShowCoverPreloader] = useState(false);
  const [canMountPageVideo, setCanMountPageVideo] = useState(
    Boolean(defaultOpened || autoCheckInParam)
  );
  const [lang, setLang] = useState<'ID' | 'EN'>(
    externalLang || settings.defaultLanguage || 'ID'
  );
  const [shareCopiedToast, setShareCopiedToast] = useState(false);
  const hasTrackedPageViewRef = useRef(false);
  const motionStylePreset = settings.motionStylePreset || 'AUTO';
  const motionSfxEnabled = settings.motionSfxEnabled !== false;
  const isMotionActive = motionStylePreset !== 'OFF';
  const invitationContainerRef = useRef<HTMLDivElement>(null);
  const coverStageRef = useRef<HTMLDivElement>(null);
  useMotionCoverEntrance(coverStageRef, !isOpened && isMotionActive);
  useMotionSectionChoreography(
    invitationContainerRef,
    isOpened && !isOpeningTransition && isMotionActive
  );

  // Defer mounting heavy 15MB+ background video until opening curtain settles completely
  useEffect(() => {
    if (!isOpened || isOpeningTransition) {
      setCanMountPageVideo(false);
      return;
    }
    const timer = window.setTimeout(() => setCanMountPageVideo(true), 320);
    return () => window.clearTimeout(timer);
  }, [isOpened, isOpeningTransition]);

  useEffect(() => {
    if (externalLang) {
      setLang(externalLang);
    }
  }, [externalLang]);

  useEffect(() => {
    if (!externalLang && settings.defaultLanguage) {
      setLang(settings.defaultLanguage);
    }
  }, [externalLang, settings.defaultLanguage]);

  const [isPlayingMusic, setIsPlayingMusic] = useState(() =>
    weddingMusicPlayer.getStatus()
  );
  const [musicVolume, setMusicVolume] = useState(() =>
    weddingMusicPlayer.getVolume()
  );
  const [isMusicMuted, setIsMusicMuted] = useState(() =>
    weddingMusicPlayer.getMuted()
  );
  const [currentTrack, setCurrentTrack] = useState<MusicTrackItem | null>(() =>
    weddingMusicPlayer.getCurrentTrack()
  );
  const [playlist, setPlaylist] = useState<MusicTrackItem[]>(() =>
    getEffectiveMusicPlaylist(settings)
  );
  const [isMusicPopoverOpen, setIsMusicPopoverOpen] = useState(false);
  const externalEmbed = useMemo(
    () =>
      resolveExternalMusicEmbed(
        settings.musicExternalUrl || currentTrack?.url
      ),
    [settings.musicExternalUrl, currentTrack?.url]
  );
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);
  const [showQrisModal, setShowQrisModal] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<GalleryPhotoItem | null>(null);

  const showLoveStory = settings.showLoveStorySection !== false;
  const showGallery = settings.showGallerySection !== false;
  const effectiveLoveStory = useMemo(
    () =>
      getEffectiveLoveStory(settings).map((item) =>
        localizeLoveStoryItem(item, lang)
      ),
    [settings, lang]
  );
  const effectiveGalleryPhotos = useMemo(
    () =>
      getEffectiveGalleryPhotos(settings).map((photo) =>
        localizeGalleryPhotoItem(photo, lang)
      ),
    [settings, lang]
  );

  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [isGalleryHovered, setIsGalleryHovered] = useState(false);
  const galleryThumbStripRef = useRef<HTMLDivElement | null>(null);
  const galleryThumbBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const safeGalleryIdx =
    effectiveGalleryPhotos.length > 0
      ? activeGalleryIdx % effectiveGalleryPhotos.length
      : 0;

  const galleryAspectRatio = settings.galleryAspectRatio || '16:9';
  const galleryStageRatioMeta = useMemo(() => {
    switch (galleryAspectRatio) {
      case '3:2':
        return {
          stageClass: 'w-full aspect-[3/2]',
          thumbClass: 'aspect-[3/2]',
          stripClass: 'w-full',
          forceContain: false,
        };
      case '4:3':
        return {
          stageClass: 'w-full max-w-4xl mx-auto aspect-[4/3]',
          thumbClass: 'aspect-[4/3]',
          stripClass: 'w-full max-w-4xl mx-auto',
          forceContain: false,
        };
      case '1:1':
        return {
          stageClass: 'w-full max-w-[540px] mx-auto aspect-square',
          thumbClass: 'aspect-square',
          stripClass: 'w-full max-w-[600px] mx-auto',
          forceContain: false,
        };
      case '4:5':
        return {
          stageClass: 'w-full max-w-[460px] mx-auto aspect-[4/5]',
          thumbClass: 'aspect-[4/5]',
          stripClass: 'w-full max-w-[540px] mx-auto',
          forceContain: false,
        };
      case '9:16':
        return {
          stageClass: 'w-full max-w-[360px] mx-auto aspect-[9/16]',
          thumbClass: 'aspect-[9/16]',
          stripClass: 'w-full max-w-[460px] mx-auto',
          forceContain: false,
        };
      case 'auto':
        return {
          stageClass: 'w-full aspect-[4/3] sm:aspect-[16/10]',
          thumbClass: 'aspect-[4/3]',
          stripClass: 'w-full',
          forceContain: true,
        };
      case '16:9':
      default:
        return {
          stageClass: 'w-full aspect-[16/9]',
          thumbClass: 'aspect-[16/10]',
          stripClass: 'w-full',
          forceContain: false,
        };
    }
  }, [galleryAspectRatio]);

  const goPrevGalleryPhoto = () => {
    if (effectiveGalleryPhotos.length <= 1) return;
    setActiveGalleryIdx(
      (prev) =>
        (prev - 1 + effectiveGalleryPhotos.length) %
        effectiveGalleryPhotos.length
    );
  };

  const goNextGalleryPhoto = () => {
    if (effectiveGalleryPhotos.length <= 1) return;
    setActiveGalleryIdx((prev) => (prev + 1) % effectiveGalleryPhotos.length);
  };

  // Smoothly keep the active thumbnail centered in the single-row strip without scrolling the page vertically
  useEffect(() => {
    const strip = galleryThumbStripRef.current;
    const activeBtn = galleryThumbBtnRefs.current[safeGalleryIdx];
    if (!strip || !activeBtn) return;
    const stripRect = strip.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const targetLeft =
      strip.scrollLeft +
      (btnRect.left - stripRect.left) -
      strip.clientWidth / 2 +
      btnRect.width / 2;
    strip.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [safeGalleryIdx, effectiveGalleryPhotos.length]);

  const gallerySlideSeconds =
    typeof (settings as WeddingSettings & { gallerySlideDurationSeconds?: number })
      .gallerySlideDurationSeconds === 'number'
      ? Math.max(
          0,
          Math.min(
            30,
            Number(
              (settings as WeddingSettings & { gallerySlideDurationSeconds?: number })
                .gallerySlideDurationSeconds
            )
          )
        )
      : 6;
  const galleryTransitionMs =
    typeof (settings as WeddingSettings & { galleryTransitionDurationMs?: number })
      .galleryTransitionDurationMs === 'number'
      ? Math.max(
          300,
          Math.min(
            4000,
            Number(
              (settings as WeddingSettings & { galleryTransitionDurationMs?: number })
                .galleryTransitionDurationMs
            )
          )
        )
      : 1400;
  const galleryTransitionStyle: 'CROSSFADE' | 'ZOOM_DISSOLVE' | 'SMOOTH_SLIDE' =
    ((settings as WeddingSettings & {
      galleryTransitionStyle?: 'CROSSFADE' | 'ZOOM_DISSOLVE' | 'SMOOTH_SLIDE';
    }).galleryTransitionStyle as
      | 'CROSSFADE'
      | 'ZOOM_DISSOLVE'
      | 'SMOOTH_SLIDE') || 'CROSSFADE';

  useEffect(() => {
    if (
      !showGallery ||
      effectiveGalleryPhotos.length <= 1 ||
      selectedPhoto ||
      isGalleryHovered ||
      gallerySlideSeconds <= 0
    ) {
      return;
    }
    const timer = setInterval(() => {
      setActiveGalleryIdx((prev) => (prev + 1) % effectiveGalleryPhotos.length);
    }, gallerySlideSeconds * 1000);
    return () => clearInterval(timer);
  }, [
    showGallery,
    effectiveGalleryPhotos.length,
    selectedPhoto,
    safeGalleryIdx,
    isGalleryHovered,
    gallerySlideSeconds,
  ]);

  const lastPlaylistSigRef = useRef<string>('');
  useEffect(() => {
    weddingMusicPlayer.syncFromSettings(settings, { probeMetadata: false });
    const syncPlayerState = () => {
      const nextPlaying = weddingMusicPlayer.getStatus();
      const nextVol = weddingMusicPlayer.getVolume();
      const nextMuted = weddingMusicPlayer.getMuted();
      const nextTrack = weddingMusicPlayer.getCurrentTrack();
      const rawPlaylist = weddingMusicPlayer.getPlaylist();
      const nextSig = rawPlaylist
        .map((t) => `${t.id}::${t.url}::${t.title}`)
        .join('|');

      setIsPlayingMusic((prev) => (prev === nextPlaying ? prev : nextPlaying));
      setMusicVolume((prev) => (prev === nextVol ? prev : nextVol));
      setIsMusicMuted((prev) => (prev === nextMuted ? prev : nextMuted));
      setCurrentTrack((prev) =>
        prev?.id === nextTrack?.id && prev?.url === nextTrack?.url
          ? prev
          : nextTrack
      );
      if (nextSig !== lastPlaylistSigRef.current) {
        lastPlaylistSigRef.current = nextSig;
        setPlaylist([...rawPlaylist]);
      }
    };
    syncPlayerState();
    return weddingMusicPlayer.subscribe(syncPlayerState);
  }, [settings]);

  useEffect(() => {
    if (!isOpened) {
      weddingMusicPlayer.stop();
      setIsPlayingMusic(false);
    }
    return () => {
      weddingMusicPlayer.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      (!isOpened && !isOpeningTransition) ||
      settings.invitationModerationMode === 'MAINTENANCE'
    ) {
      weddingMusicPlayer.stop();
      setIsPlayingMusic(false);
    }
  }, [isOpened, isOpeningTransition, settings.invitationModerationMode]);

  const videoFocusY =
    typeof settings.videoFocusY === 'number'
      ? Math.min(100, Math.max(0, settings.videoFocusY))
      : 28;
  const videoDesktopMode = settings.videoDesktopMode || 'HIGHLIGHT_COVER';

  const coverBgUrl = (settings.coverBgUrl || '').trim();
  const heroPrewedUrl = (settings.heroPrewedUrl || '').trim();
  const pageBgUrl = (settings.pageBgUrl || '').trim();

  const coverAdj = settings.photoAdjustments?.coverBgUrl;
  const heroAdj = settings.photoAdjustments?.heroPrewedUrl;
  const pageBgAdj = settings.photoAdjustments?.pageBgUrl;

  const rawCoverSlides = (
    settings as WeddingSettings & { coverSlides?: BackgroundSlideItem[] }
  ).coverSlides;
  const rawHeroSlides = (
    settings as WeddingSettings & { heroSlides?: BackgroundSlideItem[] }
  ).heroSlides;
  const rawPageSlides = (
    settings as WeddingSettings & { pageSlides?: BackgroundSlideItem[] }
  ).pageSlides;

  const coverSlidesList = useMemo<BackgroundSlideItem[]>(() => {
    if (Array.isArray(rawCoverSlides)) {
      const valid = rawCoverSlides.filter(
        (s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim() !== ''
      );
      if (valid.length > 0) return valid;
    }
    if (coverBgUrl) {
      return [{ id: 'cover_default', imageUrl: coverBgUrl, adjustment: coverAdj }];
    }
    return [];
  }, [rawCoverSlides, coverBgUrl, coverAdj]);

  const heroSlidesList = useMemo<BackgroundSlideItem[]>(() => {
    if (Array.isArray(rawHeroSlides)) {
      const valid = rawHeroSlides.filter(
        (s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim() !== ''
      );
      if (valid.length > 0) return valid;
    }
    if (heroPrewedUrl) {
      return [{ id: 'hero_default', imageUrl: heroPrewedUrl, adjustment: heroAdj }];
    }
    return [];
  }, [rawHeroSlides, heroPrewedUrl, heroAdj]);

  const pageSlidesList = useMemo<BackgroundSlideItem[]>(() => {
    if (Array.isArray(rawPageSlides)) {
      const valid = rawPageSlides.filter(
        (s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim() !== ''
      );
      if (valid.length > 0) return valid;
    }
    if (pageBgUrl) {
      return [{ id: 'page_default', imageUrl: pageBgUrl, adjustment: pageBgAdj }];
    }
    return [];
  }, [rawPageSlides, pageBgUrl, pageBgAdj]);

  const overlayOpacity = Math.min(96, Math.max(40, settings.bgOverlayOpacity ?? 88));
  const blurClass =
    settings.bgBlurIntensity === 'none'
      ? 'backdrop-blur-none'
      : settings.bgBlurIntensity === 'md'
      ? 'backdrop-blur-md'
      : settings.bgBlurIntensity === 'lg'
      ? 'backdrop-blur-xl'
      : 'backdrop-blur-[2px]';

  const eventType = settings.eventType || 'WEDDING';
  const isWeddingEvent = eventType === 'WEDDING';
  const catalogThemeMatch = useMemo(
    () =>
      findCatalogThemePreset(
        (settings as WeddingSettings & { selectedCatalogThemeId?: string })
          .selectedCatalogThemeId ||
          settings.activeClientId ||
          settings.themePreset
      ),
    [settings]
  );
  const activeThemeKey = resolveInvitationThemePreset(
    settings.themePreset,
    (settings as WeddingSettings & { selectedCatalogThemeId?: string })
      .selectedCatalogThemeId || settings.activeClientId
  );
  const activeVeilRgb = INVITATION_THEME_VEIL_RGB[activeThemeKey];
  const layoutArchetype = resolveThemeLayoutArchetype(settings, activeThemeKey);
  const isCinema3DTheme = layoutArchetype === 'CINEMA_3D';
  const isCinema3DActive = isCinema3DTheme && !isClassicOverrideFor3D;
  const activeCinema3DWorld = useMemo(
    () => (isCinema3DTheme ? resolveCinema3DWorld(settings) : undefined),
    [isCinema3DTheme, settings]
  );
  const effectiveFrameStyle =
    settings.profileFrameStyle || catalogThemeMatch?.frameStyle || 'ARCH_DOME';
  const showFloral =
    settings.showFloralOrnaments !== false &&
    (layoutArchetype === 'BOTANICAL_AIRY' ||
      Boolean(
        (settings as WeddingSettings & { showFloralCorners?: boolean })
          .showFloralCorners
      ) ||
      Boolean(catalogThemeMatch?.showFloralCorners));
  const showPetals = settings.showFloatingPetals !== false;
  const hasSecondProfile =
    typeof settings.showSecondProfile === 'boolean'
      ? settings.showSecondProfile
      : isWeddingEvent ||
        Boolean(
          settings.brideFullName &&
            settings.brideFullName.trim() !== '' &&
            settings.brideFullName.trim() !== '-'
        );

  const initialsMonogram = hasSecondProfile
    ? `${(settings.groomNickname || settings.groomFullName || 'A')
        .trim()
        .charAt(0)
        .toUpperCase()}&${(settings.brideNickname || settings.brideFullName || 'S')
        .trim()
        .charAt(0)
        .toUpperCase()}`
    : (settings.groomNickname || settings.groomFullName || 'E')
        .trim()
        .slice(0, 2)
        .toUpperCase();

  const eventMeta = useMemo(() => {
    switch (eventType) {
      case 'BIRTHDAY':
        return {
          coverBadge:
            lang === 'ID' ? 'Undangan Ulang Tahun' : 'Birthday Celebration',
          heroBadge:
            lang === 'ID' ? 'Perayaan Ulang Tahun' : 'Birthday Party',
          profileSectionTitle:
            lang === 'ID' ? 'Profil Yang Berulang Tahun' : 'The Celebrant',
          primaryRoleBadge:
            settings.eventHostRoleLabel ||
            (lang === 'ID' ? 'Yang Berulang Tahun' : 'Birthday Celebrant'),
          secondaryRoleBadge:
            lang === 'ID' ? 'Co-Host / Keluarga' : 'Co-Host / Family',
          scheduleTitle:
            lang === 'ID' ? 'Susunan Acara Perayaan' : 'Party Schedule',
          storyTitle:
            lang === 'ID' ? 'Milestone & Perjalanan Hidup' : 'Life Milestones',
          rsvpTitle:
            lang === 'ID'
              ? 'Konfirmasi Kehadiran & Ucapan Selamat'
              : 'RSVP & Birthday Wishes',
          wishesTitle:
            lang === 'ID' ? 'Ucapan & Doa Ulang Tahun' : 'Birthday Wishes',
        };
      case 'GRADUATION':
        return {
          coverBadge:
            lang === 'ID'
              ? 'Syukuran Wisuda & Kelulusan'
              : 'Graduation Celebration',
          heroBadge:
            lang === 'ID' ? 'Perayaan Kelulusan' : 'Graduation Ceremony',
          profileSectionTitle:
            lang === 'ID' ? 'Profil Wisudawan' : 'The Graduate',
          primaryRoleBadge:
            settings.eventHostRoleLabel ||
            (lang === 'ID' ? 'Wisudawan / Lulusan' : 'The Graduate'),
          secondaryRoleBadge:
            lang === 'ID' ? 'Keluarga / Pendamping' : 'Family / Co-Host',
          scheduleTitle:
            lang === 'ID'
              ? 'Jadwal Acara Syukuran'
              : 'Graduation Event Schedule',
          storyTitle:
            lang === 'ID'
              ? 'Perjalanan Akademik & Pencapaian'
              : 'Academic Journey',
          rsvpTitle:
            lang === 'ID'
              ? 'Konfirmasi Kehadiran & Ucapan'
              : 'RSVP & Congratulatory Wishes',
          wishesTitle:
            lang === 'ID'
              ? 'Ucapan Selamat & Sukses'
              : 'Congratulatory Wishes',
        };
      case 'MEETING':
        return {
          coverBadge:
            lang === 'ID'
              ? 'Undangan Rapat & Agenda Resmi'
              : 'Official Meeting Invitation',
          heroBadge:
            lang === 'ID'
              ? 'Agenda Resmi & Konferensi'
              : 'Official Meeting & Forum',
          profileSectionTitle:
            lang === 'ID'
              ? 'Penyelenggara & Pimpinan Acara'
              : 'Host & Keynote Speaker',
          primaryRoleBadge:
            settings.eventHostRoleLabel ||
            (lang === 'ID' ? 'Pimpinan / Penyelenggara' : 'Keynote / Host'),
          secondaryRoleBadge:
            lang === 'ID' ? 'Narasumber / Co-Host' : 'Co-Host / Speaker',
          scheduleTitle:
            lang === 'ID'
              ? 'Susunan Agenda & Waktu'
              : 'Meeting Agenda & Schedule',
          storyTitle:
            lang === 'ID'
              ? 'Latar Belakang & Pokok Bahasan'
              : 'Background & Highlights',
          rsvpTitle:
            lang === 'ID'
              ? 'Registrasi Kehadiran Peserta'
              : 'Participant Attendance Registration',
          wishesTitle:
            lang === 'ID'
              ? 'Daftar Konfirmasi & Catatan Peserta'
              : 'Attendance Notes',
        };
      case 'GALA_DINNER':
        return {
          coverBadge:
            lang === 'ID'
              ? 'Undangan Eksklusif Gala Dinner'
              : 'Exclusive Gala Dinner Invitation',
          heroBadge:
            lang === 'ID'
              ? 'Malam Apresiasi & Gala Dinner'
              : 'Gala Dinner & Soirée',
          profileSectionTitle:
            lang === 'ID' ? 'Tuan Rumah & Penyelenggara' : 'Event Hosts',
          primaryRoleBadge:
            settings.eventHostRoleLabel ||
            (lang === 'ID' ? 'Host Utama' : 'Primary Host'),
          secondaryRoleBadge:
            lang === 'ID' ? 'Co-Host Kehormatan' : 'Co-Host',
          scheduleTitle:
            lang === 'ID'
              ? 'Rundown Malam Gala Dinner'
              : 'Gala Dinner Rundown',
          storyTitle:
            lang === 'ID' ? 'Sorotan & Sejarah Acara' : 'Event Highlights',
          rsvpTitle:
            lang === 'ID'
              ? 'Reservasi Kursi (RSVP) & Konfirmasi'
              : 'Table Reservation & RSVP',
          wishesTitle:
            lang === 'ID' ? 'Buku Tamu Kehormatan' : 'VIP Guestbook',
        };
      case 'WEDDING':
      default:
        return {
          coverBadge:
            lang === 'ID' ? 'Undangan Pernikahan' : 'The Wedding Celebration',
          heroBadge:
            lang === 'ID' ? 'Pernikahan Suci' : 'Holy Matrimony & Reception',
          profileSectionTitle:
            lang === 'ID' ? 'Profil Mempelai' : 'The Happy Couple',
          primaryRoleBadge:
            lang === 'ID' ? 'Mempelai Pria' : 'The Groom',
          secondaryRoleBadge:
            lang === 'ID' ? 'Mempelai Wanita' : 'The Bride',
          scheduleTitle:
            lang === 'ID' ? 'Rangkaian Acara' : 'Event Schedule',
          storyTitle:
            lang === 'ID' ? 'Kisah Perjalanan Cinta' : 'Our Love Story',
          rsvpTitle:
            lang === 'ID'
              ? 'Konfirmasi Kehadiran & Ucapan'
              : 'RSVP & Best Wishes',
          wishesTitle:
            lang === 'ID' ? 'Buku Tamu & Doa Restu' : 'Guestbook & Wishes',
        };
    }
  }, [eventType, lang, settings.eventHostRoleLabel]);

  const displayTitleShort = hasSecondProfile
    ? `${settings.groomNickname} & ${settings.brideNickname}`
    : settings.groomNickname || settings.groomFullName;
  const displayTitleFull = hasSecondProfile
    ? `${settings.groomFullName} & ${settings.brideFullName}`
    : settings.groomFullName;

  const coverBadgeLabel = resolveNaturalEventBadge(
    settings.coverBadgeText,
    eventType,
    lang
  );
  const sanitizedHeroBadge = resolveNaturalEventBadge(
    settings.heroBadgeText,
    eventType,
    lang
  );
  const coverGreetingLabel =
    lang === 'EN'
      ? settings.coverGreetingLabel &&
        !/kepada\s*yth/i.test(settings.coverGreetingLabel)
        ? settings.coverGreetingLabel.trim()
        : 'Dear Honored Guest'
      : settings.coverGreetingLabel?.trim() || 'Kepada Yth.';
  const coverApology =
    lang === 'EN'
      ? '* We apologize for any error in rank, name, title, or position.'
      : settings.coverApologyNote !== undefined
      ? settings.coverApologyNote.trim()
      : '* Mohon maaf bila ada kesalahan dalam penulisan pangkat/nama/gelar/jabatan.';
  const coverButtonLabel =
    lang === 'EN'
      ? settings.coverButtonLabel &&
        !/buka\s*undangan/i.test(settings.coverButtonLabel)
        ? settings.coverButtonLabel.trim()
        : 'Open Invitation'
      : settings.coverButtonLabel?.trim() || 'Buka Undangan';
  const countdownLabel =
    lang === 'EN'
      ? isWeddingEvent
        ? 'Counting Down to the Wedding'
        : 'Counting Down to the Event'
      : settings.countdownSectionLabel?.trim() ||
        (isWeddingEvent ? 'Menuju Hari Bahagia' : 'Menuju Hari Pelaksanaan');
  const profileTitle =
    lang === 'EN'
      ? eventMeta.profileSectionTitle
      : settings.profileSectionTitle?.trim() || eventMeta.profileSectionTitle;
  const scheduleTitle =
    lang === 'EN'
      ? eventMeta.scheduleTitle
      : settings.scheduleSectionTitle?.trim() || eventMeta.scheduleTitle;
  const storyTitle =
    lang === 'EN'
      ? eventMeta.storyTitle
      : settings.storySectionTitle?.trim() || eventMeta.storyTitle;
  const rsvpTitle =
    lang === 'EN'
      ? eventMeta.rsvpTitle
      : settings.rsvpSectionTitle?.trim() || eventMeta.rsvpTitle;
  const rsvpSubtitle =
    lang === 'EN'
      ? 'Your presence and warm wishes mean the world to us.'
      : settings.rsvpSectionSubtitle?.trim() ||
        'Kehadiran dan doa restu Anda sangat berarti bagi kami.';
  const rsvpMessageLabel =
    lang === 'EN'
      ? isWeddingEvent
        ? 'Warm Wishes & Blessings'
        : 'Wishes & Attendance Notes'
      : settings.rsvpMessageLabel?.trim() ||
        (isWeddingEvent ? 'Ucapan & Doa Restu' : 'Ucapan / Catatan Kehadiran');
  const wishesTitle =
    lang === 'EN'
      ? eventMeta.wishesTitle
      : settings.wishesSectionTitle?.trim() || eventMeta.wishesTitle;
  const closingBadge =
    settings.closingBadgeText !== undefined &&
    settings.closingBadgeText.trim() !== '' &&
    !/^(thank\s*you\s*&\s*blessing|terima\s*kasih\s*&\s*doa\s*restu)$/i.test(
      settings.closingBadgeText.trim()
    )
      ? settings.closingBadgeText.trim()
      : lang === 'ID'
      ? 'Terima Kasih & Doa Restu'
      : 'Thank You & Blessing';
  const closingSignature =
    lang === 'EN'
      ? 'With love & gratitude,'
      : settings.closingSignatureLabel?.trim() ||
        (isWeddingEvent ? 'Kami yang berbahagia,' : 'Hormat kami,');

  const activeClientId = clientId || settings.activeClientId || 'client-utama';

  // Lookup matched guest from DB if ?code= or ?to= matches (21-char Base62 hash token, INV-xxxx, or guest name)
  const matchedGuest = useMemo(() => {
    if (guestParamCode?.trim()) {
      const byCodeOrHash = matchGuestWithinSingleClient(
        guestParamCode,
        activeClientId,
        guests
      );
      if (byCodeOrHash) return byCodeOrHash;
    }
    if (guestParamName?.trim()) {
      const byNameOrHash = matchGuestWithinSingleClient(
        guestParamName,
        activeClientId,
        guests
      );
      if (byNameOrHash) return byNameOrHash;
    }
    const cleanCode = (guestParamCode || '').trim().toLowerCase();
    const cleanName = (guestParamName || '').trim().toLowerCase();
    if (!cleanCode && !cleanName) return null;
    const exactMatch = guests.find(
      (g) =>
        (cleanCode && g.invitationCode.trim().toLowerCase() === cleanCode) ||
        (cleanName && g.guestName.trim().toLowerCase() === cleanName)
    );
    if (exactMatch) return exactMatch;
    if (cleanName.length >= 3) {
      const partial =
        guests.find((g) => {
          if (isGlobalVirtualGuest(g)) return false;
          const gName = g.guestName.trim().toLowerCase();
          return gName.includes(cleanName) || cleanName.includes(gName);
        }) || null;
      if (partial) return partial;
    }
    const globalVirtual = guests.find((g) => isGlobalVirtualGuest(g));
    if (globalVirtual) return globalVirtual;
    return null;
  }, [guests, guestParamCode, guestParamName, activeClientId]);

  const [selectedGuestFromSearch, setSelectedGuestFromSearch] =
    useState<WeddingGuest | null>(null);
  const [coverGuestSearch, setCoverGuestSearch] = useState('');
  const [verifiedGuestByCode, setVerifiedGuestByCode] = useState<WeddingGuest | null>(
    null
  );
  const [showCheckInQrModal, setShowCheckInQrModal] = useState(
    Boolean(autoCheckInParam)
  );
  const [isCheckingInGuest, setIsCheckingInGuest] = useState(false);
  const [checkInSuccessGuest, setCheckInSuccessGuest] =
    useState<WeddingGuest | null>(null);
  const [checkInSearchQuery, setCheckInSearchQuery] = useState('');
  const hasAutoCheckedInRef = useRef(false);

  // Restore saved guest pass from localStorage ONLY if guest scans general venue QR (?checkin=venue)
  useEffect(() => {
    if (!autoCheckInParam) return;
    if (matchedGuest || selectedGuestFromSearch || verifiedGuestByCode) return;
    if (typeof window === 'undefined') return;
    try {
      const rawPass = localStorage.getItem(
        `meplanner_guest_pass_${activeClientId}`
      );
      if (!rawPass) return;
      const parsed = JSON.parse(rawPass) as {
        guestId?: string;
        invitationCode?: string;
        guestName?: string;
      };
      const found = guests.find(
        (g) =>
          (parsed.guestId && g.id === parsed.guestId) ||
          (parsed.invitationCode &&
            g.invitationCode.trim().toLowerCase() ===
              parsed.invitationCode.trim().toLowerCase()) ||
          (parsed.guestName &&
            g.guestName.trim().toLowerCase() ===
              parsed.guestName.trim().toLowerCase())
      );
      if (found) {
        setVerifiedGuestByCode(found);
      }
    } catch {
      // Ignore storage parse error
    }
  }, [
    autoCheckInParam,
    activeClientId,
    guests,
    matchedGuest,
    selectedGuestFromSearch,
    verifiedGuestByCode,
  ]);

  // Reset selected/verified guest if client database changes and guest is no longer in list
  useEffect(() => {
    if (
      selectedGuestFromSearch &&
      !guests.some((g) => g.id === selectedGuestFromSearch.id)
    ) {
      setSelectedGuestFromSearch(null);
    }
    if (
      verifiedGuestByCode &&
      !guests.some((g) => g.id === verifiedGuestByCode.id)
    ) {
      setVerifiedGuestByCode(null);
    }
  }, [guests, selectedGuestFromSearch, verifiedGuestByCode]);

  const effectiveMatchedGuest =
    checkInSuccessGuest ||
    selectedGuestFromSearch ||
    verifiedGuestByCode ||
    matchedGuest;

  // Save matched guest pass in localStorage for seamless 1-scan venue check-in
  useEffect(() => {
    if (
      !effectiveMatchedGuest ||
      isGlobalVirtualGuest(effectiveMatchedGuest) ||
      typeof window === 'undefined'
    ) {
      return;
    }
    try {
      localStorage.setItem(
        `meplanner_guest_pass_${activeClientId}`,
        JSON.stringify({
          guestId: effectiveMatchedGuest.id,
          invitationCode: effectiveMatchedGuest.invitationCode,
          guestName: effectiveMatchedGuest.guestName,
        })
      );
    } catch {
      // Ignore storage quota
    }
  }, [activeClientId, effectiveMatchedGuest]);

  // RSVP Form State
  const [rsvpName, setRsvpName] = useState('');
  const [rsvpInstitution, setRsvpInstitution] = useState('');
  const [rsvpPhone, setRsvpPhone] = useState('');
  const [rsvpStatus, setRsvpStatus] = useState<RsvpStatus | ''>('');
  const [rsvpPax, setRsvpPax] = useState<number>(2);
  const [rsvpSession, setRsvpSession] =
    useState<WeddingGuest['sessionChoice']>('Pemberkatan & Resepsi');
  const [rsvpMessage, setRsvpMessage] = useState('');
  const [isSubmittingRsvp, setIsSubmittingRsvp] = useState(false);
  const [rsvpSubmittedSuccess, setRsvpSubmittedSuccess] = useState(false);
  const [rsvpTurnstileToken, setRsvpTurnstileToken] = useState('');
  const [rsvpTurnstileResetKey, setRsvpTurnstileResetKey] = useState(0);
  const [rsvpTurnstileError, setRsvpTurnstileError] = useState('');

  // Interactive 2-Step Digital Envelope / Gift Proceed Modal State
  const [activeGiftProceedModal, setActiveGiftProceedModal] = useState<{
    kind: 'ACCOUNT' | 'QRIS' | 'PHYSICAL_GIFT';
    accountId: string;
    bankName: string;
    accountNumber: string;
    accountHolder?: string;
    branchOrNote?: string;
    accType?: 'BANK' | 'EWALLET' | 'CRYPTO' | 'PAYPAL' | 'QRIS';
    cryptoNetwork?: string;
    paypalDirectUrl?: string;
  } | null>(null);
  const [giftProceedStep, setGiftProceedStep] = useState<'FORM' | 'PROCEED'>('FORM');
  const [giftSenderInput, setGiftSenderInput] = useState<string>('');
  const [giftNominalInput, setGiftNominalInput] = useState<string>('');
  const [giftRsvpChoice, setGiftRsvpChoice] = useState<RsvpStatus | ''>('');
  const [giftPaxInput, setGiftPaxInput] = useState<number>(1);
  const [giftSessionInput, setGiftSessionInput] = useState<string>('');
  const [giftNoteInput, setGiftNoteInput] = useState<string>('');
  const [giftFormError, setGiftFormError] = useState<string>('');
  const [isSubmittingGiftRecord, setIsSubmittingGiftRecord] = useState(false);
  const [activeGiftOrderRef, setActiveGiftOrderRef] = useState<string>('');
  const [giftCloudSaved, setGiftCloudSaved] = useState(false);
  const [giftTransferRefInput, setGiftTransferRefInput] = useState<string>('');
  const [isConfirmingGiftTransfer, setIsConfirmingGiftTransfer] = useState(false);
  const [giftTransferConfirmed, setGiftTransferConfirmed] = useState(false);
  const [gatewayGiftAmount, setGatewayGiftAmount] = useState<number>(100000);
  const [gatewayGiftName, setGatewayGiftName] = useState<string>('');
  const [gatewayGiftMessage, setGatewayGiftMessage] = useState<string>('');
  const [isLaunchingGiftGateway, setIsLaunchingGiftGateway] = useState(false);
  const [gatewayGiftError, setGatewayGiftError] = useState<string>('');
  const [activeGatewayTx, setActiveGatewayTx] = useState<{
    orderId: string;
    guestName: string;
    amount: number;
    amountDisplay: string;
    redirectUrl?: string;
    status: 'PENDING' | 'CONFIRMED_BY_GUEST' | 'PAID_VERIFIED' | 'CANCELLED';
    paymentType?: string | null;
    verifiedAt?: string | null;
  } | null>(null);
  const [isCheckingGatewayStatus, setIsCheckingGatewayStatus] = useState(false);
  const [unlockedGiftAccountIds, setUnlockedGiftAccountIds] = useState<
    Record<string, boolean>
  >({});

  const checkGatewayTxStatus = async (orderId: string) => {
    if (!orderId) return;
    setIsCheckingGatewayStatus(true);
    try {
      const res = await fetch(
        `/api/gift/status?orderRef=${encodeURIComponent(orderId)}&clientId=${encodeURIComponent(
          activeClientId || 'client-utama'
        )}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        transaction?: {
          orderRef: string;
          status: 'PENDING' | 'CONFIRMED_BY_GUEST' | 'PAID_VERIFIED' | 'CANCELLED';
          guestName: string;
          amount: number;
          amountDisplay: string;
          gatewayPaymentType?: string | null;
          verifiedAt?: string | null;
        };
      } | null;
      if (data?.success && data.transaction) {
        const tx = data.transaction;
        setActiveGatewayTx((prev) => ({
          orderId: tx.orderRef,
          guestName: tx.guestName,
          amount: tx.amount,
          amountDisplay: tx.amountDisplay,
          redirectUrl: prev?.orderId === tx.orderRef ? prev.redirectUrl : undefined,
          status: tx.status,
          paymentType: tx.gatewayPaymentType || null,
          verifiedAt: tx.verifiedAt || null,
        }));
      }
    } catch {
      // Ignore transient network poll failures
    } finally {
      setIsCheckingGatewayStatus(false);
    }
  };

  // Auto-resume live waiting tracker if guest returns from Mayar via ?giftRef=GIFT-...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const giftRef = params.get('giftRef')?.trim();
      if (giftRef && giftRef.length >= 6) {
        void checkGatewayTxStatus(giftRef);
      }
    } catch {
      // Ignore malformed URLs
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClientId]);

  // Poll server every 3s while waiting for Mayar / gateway payment confirmation
  useEffect(() => {
    if (!activeGatewayTx || activeGatewayTx.status !== 'PENDING') return;
    const timer = window.setInterval(() => {
      void checkGatewayTxStatus(activeGatewayTx.orderId);
    }, 3000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGatewayTx?.orderId, activeGatewayTx?.status, activeClientId]);

  const maskGiftDestination = (raw: string, isCrypto?: boolean): string => {
    const clean = String(raw || '').trim();
    if (!clean) return '••••••••';
    if (isCrypto && clean.length > 10) {
      return `${clean.slice(0, 4)} •••• •••• ${clean.slice(-4)}`;
    }
    if (clean.length <= 5) return '••••••••';
    return `•••• •••• ${clean.slice(-4)}`;
  };

  const guestCheckInHash = useMemo(() => {
    if (effectiveMatchedGuest && !isGlobalVirtualGuest(effectiveMatchedGuest)) {
      return (
        effectiveMatchedGuest.invitationToken ||
        computeGuestInvitationHash(activeClientId, effectiveMatchedGuest)
      );
    }
    if (
      guestParamCode?.trim() &&
      !(effectiveMatchedGuest && isGlobalVirtualGuest(effectiveMatchedGuest))
    ) {
      return guestParamCode.trim();
    }
    return '';
  }, [effectiveMatchedGuest, activeClientId, guestParamCode]);

  const workspaceGlobalShareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://meplan.biz.id';
    const globalKey = resolveWorkspaceGlobalShareKey(activeClientId, settings);
    return `${origin}/${encodeURIComponent(globalKey)}`;
  }, [activeClientId, settings]);

  const guestCheckInUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://meplan.biz.id';
    if (guestCheckInHash) {
      return `${origin}/${encodeURIComponent(guestCheckInHash)}?checkin=1`;
    }
    const cleanName = (guestParamName || rsvpName || '').trim();
    if (cleanName) {
      return `${origin}/?to=${encodeURIComponent(cleanName)}&checkin=1`;
    }
    return `${workspaceGlobalShareUrl}?checkin=venue`;
  }, [guestCheckInHash, guestParamName, rsvpName, workspaceGlobalShareUrl]);

  // Story 9:16 card is designed to be shared on IG Story / WA Status -> always point QR
  // to the workspace's encrypted Global Invitation URL (Undangan Umum) when enabled.
  const storyCardUsesGlobalUrl = isWorkspaceGlobalShareEnabled(settings);
  const storyCardQrUrl = storyCardUsesGlobalUrl
    ? workspaceGlobalShareUrl
    : guestCheckInUrl;

  const handleTriggerGuestCheckIn = async (targetGuest?: WeddingGuest) => {
    if (!onCheckInGuest || isCheckingInGuest) return;
    const g = targetGuest || effectiveMatchedGuest;
    const nameToUse = (
      g?.guestName ||
      guestParamName ||
      rsvpName ||
      checkInSearchQuery
    ).trim();
    if (!g && !nameToUse) return;

    setIsCheckingInGuest(true);
    try {
      const res = await onCheckInGuest({
        guestId: g?.id,
        invitationCode: g?.invitationCode || guestParamCode || undefined,
        hashToken: guestCheckInHash || undefined,
        guestName: nameToUse || 'Tamu Kehormatan',
        pax: g?.confirmedPax || g?.pax || rsvpPax || 2,
      });
      if (res) {
        setCheckInSuccessGuest(res);
        setSelectedGuestFromSearch(res);
      }
      setShowCheckInQrModal(true);
    } finally {
      setIsCheckingInGuest(false);
    }
  };

  // Automatically execute check-in when opened via ?checkin=1 or ?checkin=venue
  useEffect(() => {
    if (!autoCheckInParam || hasAutoCheckedInRef.current) return;
    setIsOpened(true);
    setShowCheckInQrModal(true);
    if (effectiveMatchedGuest || guestParamName?.trim()) {
      hasAutoCheckedInRef.current = true;
      if (effectiveMatchedGuest?.attendanceStatus !== 'Hadir di Lokasi') {
        void handleTriggerGuestCheckIn(effectiveMatchedGuest || undefined);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCheckInParam, effectiveMatchedGuest, guestParamName]);

  const isGlobalInviteLink = isGlobalVirtualGuest(effectiveMatchedGuest);

  const resolvedGuestDisplayName = isGlobalInviteLink
    ? lang === 'ID'
      ? 'Bapak/Ibu/Saudara/i Tamu Kehormatan'
      : 'Honored Guest'
    : effectiveMatchedGuest?.guestName ||
      (guestParamName
        ? guestParamName.trim()
        : lang === 'ID'
        ? 'Bapak/Ibu/Saudara/i Tamu Kehormatan'
        : 'Honored Guest');

  const heroGuestDisplayName = isGlobalInviteLink
    ? lang === 'ID'
      ? 'Tamu Kehormatan'
      : 'Honored Guest'
    : effectiveMatchedGuest?.guestName ||
      (guestParamName
        ? guestParamName.trim()
        : lang === 'ID'
        ? 'Tamu Kehormatan'
        : 'Honored Guest');

  const guestRawInstitution = (
    effectiveMatchedGuest?.institution ||
    matchedGuest?.institution ||
    ''
  ).trim();

  const hasCustomGuestInstitution =
    Boolean(guestRawInstitution) &&
    guestRawInstitution !== '-' &&
    guestRawInstitution.toLowerCase() !== 'di tempat' &&
    guestRawInstitution.toLowerCase() !== 'in place';

  const guestLocationLabel = lang === 'ID' ? 'di Tempat' : 'In Place';

  const editorialTopHeaderLabel =
    eventType === 'BIRTHDAY'
      ? lang === 'ID'
        ? 'PERAYAAN ULANG TAHUN'
        : 'BIRTHDAY CELEBRATION'
      : eventType === 'GRADUATION'
      ? lang === 'ID'
        ? 'SYUKURAN WISUDA & KELULUSAN'
        : 'GRADUATION CELEBRATION'
      : eventType === 'MEETING'
      ? lang === 'ID'
        ? 'AGENDA RAPAT & KONFERENSI'
        : 'EXECUTIVE SUMMIT'
      : eventType === 'GALA_DINNER'
      ? lang === 'ID'
        ? 'MALAM APRESIASI & GALA'
        : 'ROYAL GALA DINNER'
      : lang === 'ID'
      ? 'PERNIKAHAN DARI'
      : 'THE WEDDING OF';

  const allScheduleEvents = useMemo(
    () => getEffectiveScheduleEvents(settings),
    [settings]
  );

  const mainScheduleEvent = useMemo(
    () =>
      allScheduleEvents.find((ev) => ev.isMainEvent) ||
      allScheduleEvents.find((ev) =>
        /pemberkatan|akad|utama|resepsi/i.test(`${ev.title} ${ev.badge}`)
      ) ||
      allScheduleEvents[1] ||
      allScheduleEvents[0] ||
      null,
    [allScheduleEvents]
  );

  const countdownEvents = useMemo(
    () => allScheduleEvents.filter((ev) => ev.enableCountdown),
    [allScheduleEvents]
  );

  const [selectedCountdownEventId, setSelectedCountdownEventId] = useState<string>('');

  const activeCountdownEvent = useMemo(() => {
    if (countdownEvents.length === 0) return null;
    if (selectedCountdownEventId) {
      const found = countdownEvents.find((e) => e.id === selectedCountdownEventId);
      if (found) return found;
    }
    return (
      countdownEvents.find((e) => e.isMainEvent) ||
      countdownEvents.find((e) =>
        /pemberkatan|akad|utama/i.test(e.title + ' ' + e.badge)
      ) ||
      countdownEvents[0]
    );
  }, [countdownEvents, selectedCountdownEventId]);

  const localizedPrimaryDate = useMemo(
    () =>
      localizeDateLabel(
        mainScheduleEvent?.dateLabel ||
          activeCountdownEvent?.dateLabel ||
          settings.event2DateLabel,
        lang
      ),
    [
      mainScheduleEvent?.dateLabel,
      activeCountdownEvent?.dateLabel,
      settings.event2DateLabel,
      lang,
    ]
  );

  const localizedSubtitle = useMemo(
    () =>
      localizeSubtitle(
        settings.subtitle,
        mainScheduleEvent?.dateLabel ||
          activeCountdownEvent?.dateLabel ||
          settings.event2DateLabel,
        mainScheduleEvent?.venue ||
          activeCountdownEvent?.venue ||
          settings.event2Venue,
        lang
      ),
    [
      settings.subtitle,
      mainScheduleEvent?.dateLabel,
      mainScheduleEvent?.venue,
      activeCountdownEvent?.dateLabel,
      activeCountdownEvent?.venue,
      settings.event2DateLabel,
      settings.event2Venue,
      lang,
    ]
  );

  const primaryEventOnlySubtitle = useMemo(() => {
    const primary = mainScheduleEvent || activeCountdownEvent;
    if (!primary) return localizedSubtitle;
    const rawTitle = (primary.title || '').trim();
    const localizedDate = localizeDateLabel(primary.dateLabel || '', lang);
    const shortDate = localizedDate.replace(/^[A-Za-zÀ-ÿ]+,\s*/, '').trim();
    const rawAddressFirst = (primary.address || '').split(',')[0]?.trim() || '';
    const shortCity = rawAddressFirst
      .replace(/^(Kota|Kab\.|Kabupaten)\s+/i, '')
      .trim();
    const locationPart = shortCity || (primary.venue || '').trim();
    const parts: string[] = [];
    if (rawTitle && shortDate) {
      parts.push(`${rawTitle}: ${shortDate}`);
    } else if (shortDate) {
      parts.push(shortDate);
    } else if (rawTitle) {
      parts.push(rawTitle);
    }
    if (locationPart) parts.push(locationPart);
    return parts.join(' • ') || localizedSubtitle;
  }, [mainScheduleEvent, activeCountdownEvent, localizedSubtitle, lang]);

  const localizedOpeningText = useMemo(
    () => localizeOpeningText(settings.invitationOpeningText, eventType, lang),
    [settings.invitationOpeningText, eventType, lang]
  );

  const localizedClosingText = useMemo(
    () => localizeClosingText(settings.invitationClosingText, eventType, lang),
    [settings.invitationClosingText, eventType, lang]
  );

  const localizedQuote = useMemo(
    () => localizeQuote(settings.quoteVerse, settings.quoteSource, lang),
    [settings.quoteVerse, settings.quoteSource, lang]
  );

  const localizedPrimaryRole = useMemo(
    () =>
      localizeRoleTitle(
        settings.eventHostRoleLabel ||
          (settings.groomRankAndTitle &&
          settings.groomRankAndTitle !== 'Mempelai Pria'
            ? settings.groomRankAndTitle
            : ''),
        eventMeta.primaryRoleBadge,
        lang
      ),
    [
      settings.eventHostRoleLabel,
      settings.groomRankAndTitle,
      eventMeta.primaryRoleBadge,
      lang,
    ]
  );

  const localizedSecondaryRole = useMemo(
    () =>
      localizeRoleTitle(
        settings.brideTitle && settings.brideTitle !== 'Mempelai Wanita'
          ? settings.brideTitle
          : '',
        eventMeta.secondaryRoleBadge,
        lang
      ),
    [settings.brideTitle, eventMeta.secondaryRoleBadge, lang]
  );

  const localizedGroomParents = useMemo(
    () => localizeParentDescription(settings.groomParents, lang),
    [settings.groomParents, lang]
  );

  const localizedBrideParents = useMemo(
    () => localizeParentDescription(settings.brideParents, lang),
    [settings.brideParents, lang]
  );

  // Countdown state to Active Countdown Event
  const [countdown, setCountdown] = useState({
    days: 62,
    hours: 10,
    minutes: 0,
    seconds: 0,
  });

  useEffect(() => {
    const targetIso =
      activeCountdownEvent?.datetime ||
      settings.weddingDatetime ||
      '2026-12-19T09:00:00+07:00';
    const updateTimer = () => {
      const target = new Date(targetIso).getTime();
      const now = Date.now();
      const diff = Math.max(0, target - now);
      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeCountdownEvent, settings.weddingDatetime]);

  const isGroupInvitation = useMemo(() => {
    if (effectiveMatchedGuest) {
      return isGroupGuest(effectiveMatchedGuest);
    }
    return isGroupInvitationName(guestParamName);
  }, [effectiveMatchedGuest, guestParamName]);

  useEffect(() => {
    if (effectiveMatchedGuest) {
      if (isGroupInvitation) {
        // Group invite (e.g. "Alumni Megamendung"): leave personal name empty so each member enters their own name
        setRsvpName('');
        setRsvpInstitution('');
        setRsvpPhone('');
        setRsvpPax(1);
      } else {
        setRsvpName(effectiveMatchedGuest.guestName);
        const rawGuestInst = (effectiveMatchedGuest.institution || '').trim();
        setRsvpInstitution(
          rawGuestInst &&
            rawGuestInst !== '-' &&
            rawGuestInst.toLowerCase() !== 'di tempat'
            ? rawGuestInst
            : ''
        );
        setRsvpPhone(effectiveMatchedGuest.phone || '');
        setRsvpPax(effectiveMatchedGuest.confirmedPax || effectiveMatchedGuest.pax || 2);
        if (
          effectiveMatchedGuest.rsvpStatus &&
          effectiveMatchedGuest.rsvpStatus !== 'Belum Konfirmasi'
        ) {
          setRsvpStatus(effectiveMatchedGuest.rsvpStatus);
        }
        if (effectiveMatchedGuest.wishes && !rsvpMessage) {
          setRsvpMessage(effectiveMatchedGuest.wishes);
        }
      }
    } else if (guestParamName) {
      if (!isGroupInvitationName(guestParamName)) {
        setRsvpName(guestParamName.trim());
      } else {
        setRsvpName('');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveMatchedGuest, guestParamName, isGroupInvitation]);

  const visibleEvents = useMemo(() => {
    if (settings.showScheduleSection === false) return [];
    return allScheduleEvents
      .filter((ev) => ev.showOnInvitation !== false)
      .map((ev, idx) =>
        localizeScheduleEventItem(
          {
            id: ev.id,
            badge: ev.badge || (lang === 'ID' ? `Acara ${idx + 1}` : `Session ${idx + 1}`),
            title: ev.title,
            subtitle: ev.subtitle,
            date: ev.dateLabel,
            time: ev.timeLabel,
            venue: ev.venue,
            address: ev.address,
            mapsUrl: (ev.mapsUrl || '').trim(),
            dresscode: ev.dresscode,
            highlight:
              ev.isMainEvent !== undefined
                ? Boolean(ev.isMainEvent)
                : idx === 1 || /pemberkatan|akad|utama/i.test(ev.title + ' ' + ev.badge),
          },
          idx,
          lang
        )
      );
  }, [allScheduleEvents, settings.showScheduleSection, lang]);

  const sessionOptions = useMemo<{ value: string; label: string }[]>(() => {
    const rawOptions: { value: string; label: string }[] = [];
    const mainEvents = visibleEvents.filter((ev) => ev.highlight);
    const activeMainEvents =
      mainEvents.length > 0
        ? mainEvents
        : visibleEvents.length > 0
          ? [visibleEvents[visibleEvents.length - 1]]
          : [];

    if (activeMainEvents.length === 0) {
      rawOptions.push({
        value: 'Sesi Utama',
        label: lang === 'ID' ? 'Acara Utama' : 'Main Event',
      });
    } else {
      activeMainEvents.forEach((ev) => {
        const cleanTitle = (ev.title || '').trim() || (lang === 'ID' ? 'Acara Utama' : 'Main Event');
        const shortDate = (ev.date || '').replace(/^[A-Za-zÀ-ÿ]+,\s*/i, '').trim();
        rawOptions.push({
          value: cleanTitle,
          label: shortDate ? `${cleanTitle} • ${shortDate}` : cleanTitle,
        });
      });
    }

    const deduped: { value: string; label: string }[] = [];
    const seen = new Set<string>();
    for (const opt of rawOptions) {
      if (!seen.has(opt.value)) {
        seen.add(opt.value);
        deduped.push(opt);
      }
    }

    return deduped;
  }, [visibleEvents, lang]);

  useEffect(() => {
    if (sessionOptions.length === 0) return;
    const existsInOptions = sessionOptions.some((opt) => opt.value === rsvpSession);
    if (!existsInOptions) {
      setRsvpSession(sessionOptions[0]?.value || 'Sesi Utama');
    }
  }, [sessionOptions, rsvpSession]);

  const emitAnalytics = (
    type: InvitationInteractionType,
    detail?: string,
    overrideGuestName?: string,
    overrideCode?: string
  ) => {
    if (!onTrackAnalytics) return;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : undefined;
    const devPlatform =
      typeof window !== 'undefined'
        ? `${navigator.platform || 'Web'} • ${window.screen?.width || 0}x${
            window.screen?.height || 0
          }`
        : undefined;
    onTrackAnalytics({
      type,
      guestName:
        overrideGuestName ||
        effectiveMatchedGuest?.guestName ||
        (guestParamName ? guestParamName.trim() : 'Tamu Umum / Katalog'),
      invitationCode:
        overrideCode ||
        effectiveMatchedGuest?.invitationCode ||
        guestParamCode ||
        undefined,
      detail,
      deviceInfo: formatForensicUserAgent(ua, devPlatform),
    });
  };

  useEffect(() => {
    if (hasTrackedPageViewRef.current) return;
    hasTrackedPageViewRef.current = true;
    emitAnalytics(
      'PAGE_VIEW',
      `Membuka halaman tautan undangan (${
        guestParamName
          ? `?to=${guestParamName}`
          : guestParamCode
          ? `?code=${guestParamCode}`
          : 'Tautan Umum'
      })`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenInvitation = () => {
    const resolvedGuestForOpen = effectiveMatchedGuest;
    emitAnalytics(
      'OPEN_COVER',
      'Klik tombol "Buka Undangan" pada sampul pembuka',
      resolvedGuestForOpen?.guestName,
      resolvedGuestForOpen?.invitationCode
    );
    if (weddingMusicPlayer.getVolume() <= 5) {
      weddingMusicPlayer.setVolume(
        settings.musicVolume && settings.musicVolume > 5 ? settings.musicVolume : 80
      );
    }
    const initialTrackId = currentTrack?.id || playlist[0]?.id;
    if (initialTrackId) {
      weddingMusicPlayer.playTrack(initialTrackId);
    } else {
      weddingMusicPlayer.start();
    }
    setIsPlayingMusic(true);
    playMotionSfx('whoosh', {
      volume: 0.2,
      muted: !motionSfxEnabled || isMusicMuted,
    });
    playMotionSfx('kilau', {
      volume: 0.16,
      muted: !motionSfxEnabled || isMusicMuted,
      delayMs: 420,
    });
    setIsOpeningTransition(true);
  };

  const googleCalendarUrl = useMemo(() => {
    const calTarget = activeCountdownEvent || mainScheduleEvent;
    const evTitle = calTarget?.title || eventMeta.coverBadge;
    const title = `${eventMeta.coverBadge}: ${displayTitleShort} (${evTitle})`;
    const rawIso =
      calTarget?.datetime ||
      settings.weddingDatetime ||
      '2026-12-19T09:00:00+07:00';
    const parsedStart = new Date(rawIso);
    const start = Number.isNaN(parsedStart.getTime())
      ? new Date('2026-12-19T09:00:00+07:00')
      : parsedStart;
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    const fmt = (d: Date) =>
      d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const dates = `${fmt(start)}/${fmt(end)}`;
    const location = calTarget
      ? `${calTarget.venue}, ${calTarget.address}`
      : `${settings.event2Venue || ''}, ${settings.event2Address || ''}`;
    const details = `${eventMeta.coverBadge} ${displayTitleFull} — ${evTitle} (${
      calTarget?.dateLabel || settings.event2DateLabel
    } • ${calTarget?.timeLabel || settings.event2TimeLabel}).`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      title
    )}&dates=${dates}&details=${encodeURIComponent(
      details
    )}&location=${encodeURIComponent(location)}`;
  }, [
    activeCountdownEvent,
    mainScheduleEvent,
    settings,
    eventMeta.coverBadge,
    displayTitleShort,
    displayTitleFull,
  ]);

  useEffect(() => {
    if (!isOpened) return;
    const rootEl = invitationContainerRef.current ?? document;

    // Immediately scroll to top on first open (unless URL has explicit section hash)
    if (typeof window !== 'undefined' && !window.location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    const revealVisibleNow = (nodes: Element[]) => {
      const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
      nodes.forEach((el) => {
        if (el.classList.contains('inv-revealed')) return;
        const rect = el.getBoundingClientRect();
        // Reveal if in viewport, comfortably below fold, or already scrolled past (e.g. anchor jump)
        if (rect.top < vh * 1.25) {
          el.classList.add('inv-revealed');
        }
      });
    };

    const elements = Array.from(rootEl.querySelectorAll('.inv-reveal'));
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('inv-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top < (window.innerHeight || 900) * 1.15) {
            entry.target.classList.add('inv-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '260px 0px 260px 0px' }
    );

    const observeAll = () => {
      const currentNodes = Array.from(rootEl.querySelectorAll('.inv-reveal'));
      revealVisibleNow(currentNodes);
      currentNodes.forEach((el) => {
        if (!el.classList.contains('inv-revealed')) {
          observer.observe(el);
        }
      });
    };

    observeAll();
    const rafId = window.requestAnimationFrame(observeAll);
    const timerId = window.setTimeout(observeAll, 240);

    let scrollTicking = false;
    const onScrollOrHash = () => {
      if (scrollTicking) return;
      scrollTicking = true;
      window.requestAnimationFrame(() => {
        scrollTicking = false;
        const pending = Array.from(rootEl.querySelectorAll('.inv-reveal:not(.inv-revealed)'));
        if (pending.length === 0) return;
        revealVisibleNow(pending);
      });
    };
    window.addEventListener('scroll', onScrollOrHash, { passive: true });
    window.addEventListener('hashchange', onScrollOrHash);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      observer.disconnect();
      window.removeEventListener('scroll', onScrollOrHash);
      window.removeEventListener('hashchange', onScrollOrHash);
    };
  }, [
    isOpened,
    showLoveStory,
    showGallery,
    visibleEvents.length,
    settings.showCoupleSection,
    settings.showRsvpSection,
    settings.showGiftSection,
  ]);

  useEffect(() => {
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (activeGiftProceedModal) setActiveGiftProceedModal(null);
      if (showCheckInQrModal) setShowCheckInQrModal(false);
      if (showQrisModal) setShowQrisModal(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [activeGiftProceedModal, showCheckInQrModal, showQrisModal]);

  const handleSharePublicLink = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? effectiveMatchedGuest
          ? `${window.location.origin}/${computeGuestInvitationHash(
              activeClientId,
              effectiveMatchedGuest
            )}`
          : window.location.href
        : '';
    const coupleNames = `${settings.groomNickname || 'Eko'} & ${
      settings.brideNickname || 'Selo'
    }`;
    emitAnalytics(
      'COPY_LINK',
      `Membagikan / menyalin tautan undangan (${coupleNames})`
    );
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Undangan Pernikahan ${coupleNames}`,
          text: `Undangan Pernikahan ${coupleNames} — ${
            mainScheduleEvent?.dateLabel ||
            activeCountdownEvent?.dateLabel ||
            settings.event2DateLabel
          }`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopiedToast(true);
      setTimeout(() => setShareCopiedToast(false), 2500);
    }
  };

  const effectiveLiveStreams = useMemo(
    () => getEffectiveLiveStreamChannels(settings),
    [settings]
  );
  const [selectedLiveStreamId, setSelectedLiveStreamId] = useState<string>('');
  const activeLiveStream = useMemo(() => {
    if (effectiveLiveStreams.length === 0) return null;
    if (selectedLiveStreamId) {
      const found = effectiveLiveStreams.find((c) => c.id === selectedLiveStreamId);
      if (found) return found;
    }
    return effectiveLiveStreams.find((c) => c.isPrimary) || effectiveLiveStreams[0];
  }, [effectiveLiveStreams, selectedLiveStreamId]);

  const STORY_VIDEO_DURATION_SEC = 15;
  const [storyBgSelection, setStoryBgSelection] = useState<string>('auto');
  const [storyVideoAudioMode, setStoryVideoAudioMode] = useState<'music' | 'silent'>('music');
  const [isStoryMediaReady, setIsStoryMediaReady] = useState(true);
  const [isExportingStoryPng, setIsExportingStoryPng] = useState(false);
  const [isRecordingStoryVideo, setIsRecordingStoryVideo] = useState(false);
  const [canRecordStoryVideo, setCanRecordStoryVideo] = useState(false);
  const [storyFeedbackMsg, setStoryFeedbackMsg] = useState('');
  const storyPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const storyPreviewImgRef = useRef<HTMLImageElement | null>(null);
  const storyRecordBtnLabelRef = useRef<HTMLSpanElement | null>(null);
  const storyRecordProgressBarRef = useRef<HTMLDivElement | null>(null);

  const storyMusicTrack = useMemo(() => {
    const candidate = currentTrack?.url
      ? currentTrack
      : playlist.find((t) => t.url && !extractYouTubeStreamId(t.url)) || null;
    if (candidate?.url && !extractYouTubeStreamId(candidate.url)) {
      return candidate;
    }
    const extUrl = (settings.musicExternalUrl || '').trim();
    if (extUrl && !extractYouTubeStreamId(extUrl)) {
      return {
        id: 'external',
        title: settings.musicTitle || 'Musik Undangan',
        artist: settings.musicArtist || '',
        url: extUrl,
      };
    }
    return null;
  }, [
    currentTrack,
    playlist,
    settings.musicExternalUrl,
    settings.musicTitle,
    settings.musicArtist,
  ]);

  const effectiveStoryAudioEnabled =
    storyVideoAudioMode === 'music' && Boolean(storyMusicTrack?.url);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasRecorder =
      typeof MediaRecorder !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function';
    setCanRecordStoryVideo(hasRecorder);
  }, []);

  const storyVideoUrl = (
    settings.pageVideoUrl?.trim() ||
    settings.coverVideoUrl?.trim() ||
    ''
  ).trim();

  const storyHeroPhotoUrl = (
    heroSlidesList[0]?.imageUrl ||
    heroPrewedUrl ||
    coverSlidesList[0]?.imageUrl ||
    coverBgUrl ||
    effectiveGalleryPhotos[0]?.imageUrl ||
    settings.groomPhotoUrl ||
    ''
  ).trim();

  const storyBgOptions = useMemo(() => {
    const opts: Array<{
      id: string;
      kind: 'video' | 'photo' | 'classic';
      label: string;
      url: string;
      posterUrl?: string;
    }> = [];
    if (storyVideoUrl) {
      opts.push({
        id: 'video',
        kind: 'video',
        label: lang === 'ID' ? 'Video' : 'Video',
        url: storyVideoUrl,
        posterUrl: storyHeroPhotoUrl || undefined,
      });
    }
    if (storyHeroPhotoUrl) {
      opts.push({
        id: 'hero',
        kind: 'photo',
        label: lang === 'ID' ? 'Foto Utama' : 'Hero Photo',
        url: storyHeroPhotoUrl,
      });
    }
    const seen = new Set<string>(storyHeroPhotoUrl ? [storyHeroPhotoUrl] : []);
    let galAdded = 0;
    for (const g of effectiveGalleryPhotos) {
      const u = (g.imageUrl || '').trim();
      if (!u || seen.has(u)) continue;
      seen.add(u);
      galAdded += 1;
      opts.push({
        id: `gal_${galAdded}`,
        kind: 'photo',
        label: `${lang === 'ID' ? 'Foto' : 'Photo'} ${galAdded + 1}`,
        url: u,
      });
      if (galAdded >= 4) break;
    }
    opts.push({
      id: 'classic',
      kind: 'classic',
      label: lang === 'ID' ? 'Hitam' : 'Dark',
      url: '',
    });
    return opts;
  }, [storyVideoUrl, storyHeroPhotoUrl, effectiveGalleryPhotos, lang]);

  const activeStoryBg = useMemo(() => {
    if (storyBgSelection !== 'auto') {
      const found = storyBgOptions.find((o) => o.id === storyBgSelection);
      if (found) return found;
    }
    // Auto default: Video if uploaded, otherwise Hero/Cover Photo (never plain black if media exists)
    return storyBgOptions[0] || { id: 'classic', kind: 'classic' as const, label: 'Hitam', url: '' };
  }, [storyBgSelection, storyBgOptions]);

  useEffect(() => {
    if (activeStoryBg.kind === 'classic' || !activeStoryBg.url) {
      setIsStoryMediaReady(true);
      return;
    }
    if (activeStoryBg.kind === 'photo') {
      const el = storyPreviewImgRef.current;
      if (el && el.complete && el.naturalWidth > 0) {
        setIsStoryMediaReady(true);
        return;
      }
    } else if (activeStoryBg.kind === 'video') {
      const vid = storyPreviewVideoRef.current;
      if (vid && vid.readyState >= 2) {
        setIsStoryMediaReady(true);
        return;
      }
    }
    setIsStoryMediaReady(false);
    const safety = window.setTimeout(
      () => setIsStoryMediaReady(true),
      activeStoryBg.kind === 'video' ? 3500 : 4000
    );
    return () => window.clearTimeout(safety);
  }, [activeStoryBg.id, activeStoryBg.kind, activeStoryBg.url]);

  const loadCorsImage = (src: string, timeoutMs = 8000): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let settled = false;
      const done = (val: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(val);
      };
      const timer = window.setTimeout(() => done(null), timeoutMs);
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    });

  const drawStoryOverlay = (
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    hasMediaBg: boolean,
    qrImg: HTMLImageElement | null
  ) => {
    const s = W / 1080;
    ctx.save();
    ctx.scale(s, s);

    if (hasMediaBg) {
      // Editorial Cinema Scrim: keeps top title & bottom cards razor-sharp while letting couple faces glow in center
      const scrim = ctx.createLinearGradient(0, 0, 0, 1920);
      scrim.addColorStop(0, 'rgba(15, 11, 8, 0.78)');
      scrim.addColorStop(0.28, 'rgba(15, 11, 8, 0.34)');
      scrim.addColorStop(0.5, 'rgba(15, 11, 8, 0.24)');
      scrim.addColorStop(0.74, 'rgba(15, 11, 8, 0.74)');
      scrim.addColorStop(1, 'rgba(12, 9, 7, 0.92)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, 1080, 1920);
    } else {
      const glowGrad = ctx.createRadialGradient(540, 820, 80, 540, 820, 720);
      glowGrad.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
      glowGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, 1080, 1920);
    }

    // 2. Gold Double-Border Frame (#D4AF37)
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.strokeRect(56, 56, 1080 - 112, 1920 - 112);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.48)';
    ctx.lineWidth = 2;
    ctx.strokeRect(76, 76, 1080 - 152, 1920 - 152);

    // 3. Top Header Badge
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F2D06B';
    ctx.font = '700 28px Georgia, "Times New Roman", serif';
    ctx.fillText(editorialTopHeaderLabel.toUpperCase(), 540, 210);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(360, 244);
    ctx.lineTo(720, 244);
    ctx.stroke();

    // 4. Couple / Event Title (displayTitleShort)
    ctx.fillStyle = '#FFFDF9';
    ctx.font = 'bold 78px Georgia, "Times New Roman", serif';
    ctx.fillText(displayTitleShort, 540, 355, 880);

    // 5. Subtitle (displayTitleFull)
    ctx.fillStyle = '#F5E7C8';
    ctx.font = 'italic 28px Georgia, "Times New Roman", serif';
    if (displayTitleFull.length > 42) {
      const splitIdx = displayTitleFull.indexOf('&');
      if (splitIdx > 0 && splitIdx < displayTitleFull.length - 2) {
        const line1 = displayTitleFull.slice(0, splitIdx + 1).trim();
        const line2 = displayTitleFull.slice(splitIdx + 1).trim();
        ctx.fillText(line1, 540, 412, 880);
        ctx.fillText(line2, 540, 450, 880);
      } else {
        ctx.fillText(displayTitleFull, 540, 425, 880);
      }
    } else {
      ctx.fillText(displayTitleFull, 540, 425, 880);
    }

    // 6. Schedule Date & Venue Box (placed cleanly in lower half so photo center stays open!)
    const boxY = hasMediaBg ? 820 : 540;
    ctx.fillStyle = hasMediaBg ? 'rgba(18, 13, 10, 0.62)' : 'rgba(255, 253, 249, 0.06)';
    ctx.fillRect(140, boxY, 800, 245);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(140, boxY, 800, 245);

    ctx.fillStyle = '#F2D06B';
    ctx.font = 'bold 25px Georgia, "Times New Roman", serif';
    ctx.fillText(
      (
        mainScheduleEvent?.title ||
        visibleEvents[0]?.title ||
        scheduleTitle ||
        (lang === 'ID' ? 'Acara Utama' : 'Main Event')
      ).toUpperCase(),
      540,
      boxY + 56,
      740
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 36px Georgia, "Times New Roman", serif';
    ctx.fillText(
      localizedPrimaryDate ||
        localizeDateLabel(settings.event1DateLabel, lang) ||
        '',
      540,
      boxY + 115,
      740
    );

    ctx.fillStyle = '#F5E7C8';
    ctx.font = '600 25px sans-serif';
    ctx.fillText(
      localizeTimeLabel(
        mainScheduleEvent?.timeLabel || settings.event1TimeLabel || '',
        lang
      ),
      540,
      boxY + 162,
      740
    );

    ctx.fillStyle = '#FAF3E3';
    ctx.font = 'bold 27px Georgia, "Times New Roman", serif';
    ctx.fillText(
      mainScheduleEvent?.venue || settings.event1Venue || '',
      540,
      boxY + 212,
      740
    );

    // 7. Personalized Guest Box (TO: heroGuestDisplayName)
    const guestY = hasMediaBg ? 1095 : 855;
    ctx.fillStyle = hasMediaBg ? 'rgba(24, 18, 12, 0.72)' : 'rgba(212, 175, 55, 0.12)';
    ctx.fillRect(160, guestY, 760, 195);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(160, guestY, 760, 195);

    ctx.fillStyle = '#F2D06B';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(
      lang === 'ID' ? 'KEPADA YTH.:' : 'TO HONORED GUEST:',
      540,
      guestY + 54
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 36px Georgia, "Times New Roman", serif';
    ctx.fillText(heroGuestDisplayName, 540, guestY + 112, 720);

    ctx.fillStyle = 'rgba(245, 231, 200, 0.9)';
    ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
    ctx.fillText(
      hasCustomGuestInstitution
        ? `${guestRawInstitution} • ${guestLocationLabel}`
        : guestLocationLabel,
      540,
      guestY + 160,
      700
    );

    // 8. White QR Frame + QR Image + Footer
    const qrBoxY = hasMediaBg ? 1325 : 1135;
    const qrBoxSize = hasMediaBg ? 280 : 320;
    const qrBoxX = (1080 - qrBoxSize) / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

    if (qrImg) {
      const pad = 18;
      ctx.drawImage(
        qrImg,
        qrBoxX + pad,
        qrBoxY + pad,
        qrBoxSize - pad * 2,
        qrBoxSize - pad * 2
      );
    }

    ctx.fillStyle = '#F5E7C8';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(
      storyCardUsesGlobalUrl
        ? lang === 'ID'
          ? 'PINDAI KODE QR UNTUK MEMBUKA UNDANGAN DIGITAL'
          : 'SCAN QR CODE TO OPEN DIGITAL INVITATION'
        : lang === 'ID'
        ? 'PINDAI KODE QR CHECK-IN DI MEJA PENERIMA TAMU'
        : 'SCAN CHECK-IN QR CODE AT RECEPTION DESK',
      540,
      qrBoxY + qrBoxSize + 54
    );

    ctx.fillStyle = '#F2D06B';
    ctx.font = 'bold 25px Georgia, "Times New Roman", serif';
    ctx.fillText(
      lang === 'ID' ? 'Undangan Digital MEPlan' : 'MEPlan Digital Invitation',
      540,
      1768
    );

    ctx.fillStyle = 'rgba(250, 243, 227, 0.72)';
    ctx.font = '500 21px sans-serif';
    ctx.fillText(
      lang === 'ID'
        ? W >= 1080
          ? 'Kartu Story Instagram Resmi 9:16 • 1080×1920 HD'
          : 'Kartu Story Instagram Resmi 9:16 • Video HD'
        : W >= 1080
        ? '9:16 Official Instagram Story Card • 1080×1920 HD'
        : '9:16 Official Instagram Story Card • HD Video',
      540,
      1806
    );
    ctx.restore();
  };

  const drawStoryFrame = (
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    bgSource: HTMLImageElement | HTMLVideoElement | null,
    qrImg: HTMLImageElement | null
  ) => {
    const s = W / 1080;
    ctx.save();
    ctx.scale(s, s);

    // 1. Base luxury dark background (visible in classic mode or as safe underlay)
    const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1920);
    bgGrad.addColorStop(0, '#1c1917');
    bgGrad.addColorStop(0.5, '#141210');
    bgGrad.addColorStop(1, '#0c0a09');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1920);

    // 1b. Uploaded Photo or Video Frame with face-safe object-cover crop (focusY = 26%)
    let drewMedia = false;
    if (bgSource) {
      const srcW =
        bgSource instanceof HTMLVideoElement
          ? bgSource.videoWidth
          : bgSource.naturalWidth;
      const srcH =
        bgSource instanceof HTMLVideoElement
          ? bgSource.videoHeight
          : bgSource.naturalHeight;
      if (srcW > 0 && srcH > 0) {
        const targetRatio = 1080 / 1920;
        const srcRatio = srcW / srcH;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcRatio > targetRatio) {
          sw = srcH * targetRatio;
          sx = (srcW - sw) * 0.5;
        } else {
          sh = srcW / targetRatio;
          sy = (srcH - sh) * 0.26;
        }
        ctx.drawImage(bgSource, sx, sy, sw, sh, 0, 0, 1080, 1920);
        drewMedia = true;
      }
    }
    ctx.restore();
    drawStoryOverlay(ctx, W, H, drewMedia, qrImg);
  };

  const handleDownloadIgStoryPng = async () => {
    if (typeof document === 'undefined' || isExportingStoryPng) return;
    setIsExportingStoryPng(true);
    setStoryFeedbackMsg('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const qrDataUrl = renderQRCodeToDataUrl({
        text: storyCardQrUrl,
        size: 280,
        colorDark: '#1c1917',
        colorLight: '#ffffff',
        correctLevel: 'M',
      });

      let bgSource: HTMLImageElement | HTMLVideoElement | null = null;
      if (activeStoryBg.kind === 'video') {
        const liveVid = storyPreviewVideoRef.current;
        if (liveVid && liveVid.readyState >= 2 && liveVid.videoWidth > 0) {
          bgSource = liveVid;
        } else if (storyHeroPhotoUrl) {
          bgSource = await loadCorsImage(storyHeroPhotoUrl);
        }
      } else if (activeStoryBg.kind === 'photo' && activeStoryBg.url) {
        bgSource = await loadCorsImage(activeStoryBg.url);
      }

      const qrImg = await loadCorsImage(qrDataUrl);

      try {
        drawStoryFrame(ctx, 1080, 1920, bgSource, qrImg);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        const safeSlug =
          displayTitleShort.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') ||
          'Event';
        link.download = `Story-Instagram-${safeSlug}.png`;
        link.href = pngUrl;
        link.click();
      } catch {
        // Fallback if canvas tainted by third-party non-CORS host
        const fallbackImg =
          activeStoryBg.kind === 'video' && storyHeroPhotoUrl
            ? await loadCorsImage(storyHeroPhotoUrl)
            : null;
        drawStoryFrame(ctx, 1080, 1920, fallbackImg, qrImg);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `Story-Instagram-${displayTitleShort.replace(/[^a-zA-Z0-9]+/g, '-') || 'Event'}.png`;
        link.href = pngUrl;
        link.click();
      }

      setStoryFeedbackMsg(
        lang === 'ID'
          ? 'Kartu Story 9:16 HD berhasil diunduh!'
          : '9:16 HD Story Card downloaded!'
      );
      window.setTimeout(() => setStoryFeedbackMsg(''), 3500);
    } finally {
      setIsExportingStoryPng(false);
    }
  };

  const handleRecordIgStoryVideo = async () => {
    if (
      typeof document === 'undefined' ||
      !storyVideoUrl ||
      !canRecordStoryVideo ||
      isRecordingStoryVideo
    ) {
      return;
    }
    const durationSec = STORY_VIDEO_DURATION_SEC;
    const durationMs = durationSec * 1000;
    const wantMusicAudio = effectiveStoryAudioEnabled && Boolean(storyMusicTrack?.url);

    // Unlock Web Audio synchronously inside user gesture (critical on iOS Safari / Android Chrome)
    let audioCtx: AudioContext | null = null;
    if (wantMusicAudio && typeof window !== 'undefined') {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtxCtor) {
        try {
          audioCtx = new AudioCtxCtor();
          void audioCtx.resume();
        } catch {
          audioCtx = null;
        }
      }
    }

    setIsRecordingStoryVideo(true);
    setStoryFeedbackMsg(
      lang === 'ID'
        ? wantMusicAudio
          ? `Menyiapkan rekaman Story Video ${durationSec} detik dengan musik...`
          : `Menyiapkan rekaman Story Video ${durationSec} detik (tanpa suara)...`
        : wantMusicAudio
        ? `Preparing ${durationSec}s Story Video with music...`
        : `Preparing ${durationSec}s silent Story Video...`
    );

    let recAudio: HTMLAudioElement | null = null;
    let combinedStream: MediaStream | null = null;
    let countdownTimer: number | null = null;
    let raf = 0;
    const pausedBackgroundVideos: HTMLVideoElement[] = [];

    try {
      const vid = storyPreviewVideoRef.current;
      if (!vid || vid.readyState < 2 || vid.videoWidth <= 0) {
        await handleDownloadIgStoryPng();
        return;
      }

      // Pause any other <video> elements on the page (e.g. fixed full-screen background video)
      // so the GPU hardware decoder/encoder focuses 100% on recording without stuttering
      document.querySelectorAll('video').forEach((otherVid) => {
        if (otherVid !== vid && !otherVid.paused) {
          try {
            otherVid.pause();
            pausedBackgroundVideos.push(otherVid);
          } catch {
            // ignore
          }
        }
      });

      const qrDataUrl = renderQRCodeToDataUrl({
        text: storyCardQrUrl,
        size: 280,
        colorDark: '#1c1917',
        colorLight: '#ffffff',
        correctLevel: 'M',
      });
      const qrImg = await loadCorsImage(qrDataUrl);

      const W = 720;
      const H = 1280;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      // Pre-render the entire static scrim, gold borders, typography & QR ONCE onto an offscreen canvas!
      // Each video frame then needs only 2 GPU drawImage blits (<1ms) instead of redrawing text 450x.
      const overlayCanvas = document.createElement('canvas');
      overlayCanvas.width = W;
      overlayCanvas.height = H;
      const overlayCtx = overlayCanvas.getContext('2d');
      if (!overlayCtx) return;
      drawStoryOverlay(overlayCtx, W, H, true, qrImg);

      // Pre-compute face-safe 9:16 cover crop coordinates ONCE
      const srcW = vid.videoWidth;
      const srcH = vid.videoHeight;
      const targetRatio = W / H;
      const srcRatio = srcW / srcH;
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (srcRatio > targetRatio) {
        sw = srcH * targetRatio;
        sx = (srcW - sw) * 0.5;
      } else {
        sh = srcW / targetRatio;
        sy = (srcH - sh) * 0.26;
      }

      // Optional: stream wedding music track into MediaRecorder without double-echoing on speakers
      let audioDest: MediaStreamAudioDestinationNode | null = null;
      let audioGain: GainNode | null = null;
      if (wantMusicAudio && audioCtx && storyMusicTrack?.url) {
        try {
          const el = document.createElement('audio');
          el.crossOrigin = 'anonymous';
          el.preload = 'auto';
          el.loop = true;
          el.src = storyMusicTrack.url;
          recAudio = el;

          await new Promise<void>((resolve, reject) => {
            const timeoutId = window.setTimeout(
              () => reject(new Error('audio_timeout')),
              6000
            );
            const onReady = () => {
              window.clearTimeout(timeoutId);
              el.removeEventListener('canplay', onReady);
              el.removeEventListener('loadeddata', onReady);
              el.removeEventListener('error', onErr);
              resolve();
            };
            const onErr = () => {
              window.clearTimeout(timeoutId);
              el.removeEventListener('canplay', onReady);
              el.removeEventListener('loadeddata', onReady);
              el.removeEventListener('error', onErr);
              reject(new Error('audio_error'));
            };
            if (el.readyState >= 2) {
              onReady();
              return;
            }
            el.addEventListener('canplay', onReady);
            el.addEventListener('loadeddata', onReady);
            el.addEventListener('error', onErr);
            el.load();
          });

          // If visitor is currently playing this track, start from their current listening position
          const activePlayTime = weddingMusicPlayer.getStatus()
            ? weddingMusicPlayer.getCurrentTime()
            : 0;
          if (
            activePlayTime > 1 &&
            Number.isFinite(el.duration) &&
            el.duration > durationSec + 2
          ) {
            try {
              el.currentTime = Math.min(activePlayTime, el.duration - durationSec - 1);
            } catch {
              // ignore seek errors on streaming media
            }
          }

          await audioCtx.resume();
          const sourceNode = audioCtx.createMediaElementSource(el);
          const gainNode = audioCtx.createGain();
          const destNode = audioCtx.createMediaStreamDestination();
          sourceNode.connect(gainNode);
          gainNode.connect(destNode);
          audioGain = gainNode;
          audioDest = destNode;
        } catch {
          // Graceful fallback to silent video if audio CORS/network fails
          if (recAudio) {
            try {
              recAudio.pause();
              recAudio.src = '';
            } catch {
              // ignore
            }
            recAudio = null;
          }
          audioDest = null;
          audioGain = null;
        }
      }

      const videoStream = canvas.captureStream(30);
      const hasAudioTrack = Boolean(
        audioDest && audioDest.stream.getAudioTracks().length > 0
      );
      const streamTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (hasAudioTrack && audioDest) {
        streamTracks.push(...audioDest.stream.getAudioTracks());
      }
      combinedStream = new MediaStream(streamTracks);

      // Constrained Baseline Level 3.2/3.1 (avc1.42E020 / 42E01F): supports 720x1280@30fps natively
      // AND uses zero B-frames so PTS/DTS stay strictly monotonic (no flicker/backwards-jump glitches).
      const mimeCandidates = hasAudioTrack
        ? [
            'video/mp4;codecs=avc1.42E020,mp4a.40.2',
            'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
            'video/mp4;codecs=avc1,mp4a.40.2',
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
          ]
        : [
            'video/mp4;codecs=avc1.42E020',
            'video/mp4;codecs=avc1.42E01F',
            'video/mp4;codecs=avc1',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm',
          ];

      const supportedMimes = mimeCandidates.filter((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      if (supportedMimes.length === 0) {
        await handleDownloadIgStoryPng();
        return;
      }

      let recorder: MediaRecorder | null = null;
      let chosenMime = '';
      for (const candidateMime of supportedMimes) {
        try {
          recorder = new MediaRecorder(combinedStream, {
            mimeType: candidateMime,
            videoBitsPerSecond: 4_500_000,
            ...(hasAudioTrack ? { audioBitsPerSecond: 128_000 } : {}),
          });
          chosenMime = candidateMime;
          break;
        } catch {
          recorder = null;
        }
      }

      // Last-resort fallback: video-only stream if muxing audio caused constructor error
      let recordedWithAudio = hasAudioTrack;
      if (!recorder && hasAudioTrack) {
        recordedWithAudio = false;
        combinedStream = videoStream;
        const videoOnlyMime = [
          'video/mp4;codecs=avc1.42E020',
          'video/mp4;codecs=avc1.42E01F',
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ].find((m) => MediaRecorder.isTypeSupported(m));
        if (videoOnlyMime) {
          recorder = new MediaRecorder(videoStream, {
            mimeType: videoOnlyMime,
            videoBitsPerSecond: 4_500_000,
          });
          chosenMime = videoOnlyMime;
        }
      }

      if (!recorder || !chosenMime) {
        await handleDownloadIgStoryPng();
        return;
      }

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder!.onstop = () => {
          resolve(new Blob(chunks, { type: chosenMime.split(';')[0] }));
        };
      });

      const drawCompositeFrame = () => {
        ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, W, H);
        ctx.drawImage(overlayCanvas, 0, 0);
      };

      let stopped = false;
      const paintLoop = () => {
        if (stopped) return;
        drawCompositeFrame();
        raf = window.requestAnimationFrame(paintLoop);
      };

      vid.loop = true;
      try {
        await vid.play();
      } catch {
        // continue using current video frame
      }

      // Start fast 2-blit paint loop + warm up video & audio pipelines (~150ms) BEFORE starting recorder
      // so the first encoded frame & audio packet are 100% locked with zero startup stutter.
      drawCompositeFrame();
      raf = window.requestAnimationFrame(paintLoop);

      if (recordedWithAudio && recAudio && audioCtx && audioGain) {
        const t0 = audioCtx.currentTime;
        audioGain.gain.cancelScheduledValues(t0);
        audioGain.gain.setValueAtTime(0.001, t0);
        audioGain.gain.linearRampToValueAtTime(0.95, t0 + 0.4);
        audioGain.gain.setValueAtTime(0.95, t0 + Math.max(1, durationSec - 1.3));
        audioGain.gain.linearRampToValueAtTime(0.001, t0 + durationSec + 0.1);
        try {
          await recAudio.play();
        } catch {
          recordedWithAudio = false;
        }
      }

      await new Promise((r) => window.setTimeout(r, 150));

      setStoryFeedbackMsg(
        lang === 'ID'
          ? recordedWithAudio
            ? `Merekam Story Video ${durationSec} detik dengan musik... jangan tutup halaman.`
            : `Merekam Story Video ${durationSec} detik (tanpa suara)... jangan tutup halaman.`
          : recordedWithAudio
          ? `Recording ${durationSec}s Story Video with music... please keep page open.`
          : `Recording ${durationSec}s silent Story Video... please keep page open.`
      );

      // Update countdown label & progress bar via direct DOM refs (ZERO React re-renders during recording!)
      const startedAt = Date.now();
      countdownTimer = window.setInterval(() => {
        const elapsedMs = Date.now() - startedAt;
        const remainSec = Math.max(1, Math.ceil((durationMs - elapsedMs) / 1000));
        const pct = Math.min(100, Math.max(4, Math.round((elapsedMs / durationMs) * 100)));
        if (storyRecordBtnLabelRef.current) {
          storyRecordBtnLabelRef.current.textContent =
            lang === 'ID'
              ? `Merekam Video... ${remainSec} dtk`
              : `Recording Video... ${remainSec}s`;
        }
        if (storyRecordProgressBarRef.current) {
          storyRecordProgressBarRef.current.style.width = `${pct}%`;
        }
      }, 200);

      // Start WITHOUT tiny 250ms timeslice -> outputs a single clean contiguous MP4 with valid mvhd duration!
      recorder.start();

      await new Promise((r) => window.setTimeout(r, durationMs));
      stopped = true;
      window.cancelAnimationFrame(raf);
      if (countdownTimer !== null) {
        window.clearInterval(countdownTimer);
        countdownTimer = null;
      }
      if (recAudio) {
        try {
          recAudio.pause();
        } catch {
          // ignore
        }
      }
      recorder.stop();

      const blob = await donePromise;
      const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      const safeSlug =
        displayTitleShort.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') ||
        'Event';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Story-Video-${safeSlug}-15s.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      setStoryFeedbackMsg(
        lang === 'ID'
          ? `Story Video 15 detik (${recordedWithAudio ? 'dengan musik' : 'tanpa suara'}, .${ext}) berhasil disimpan!`
          : `15s Story Video (${recordedWithAudio ? 'with music' : 'silent'}, .${ext}) downloaded!`
      );
      window.setTimeout(() => setStoryFeedbackMsg(''), 4500);
    } catch {
      await handleDownloadIgStoryPng();
    } finally {
      if (raf) window.cancelAnimationFrame(raf);
      if (countdownTimer !== null) window.clearInterval(countdownTimer);
      if (recAudio) {
        try {
          recAudio.pause();
          recAudio.src = '';
        } catch {
          // ignore
        }
      }
      if (combinedStream) {
        combinedStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
      }
      if (audioCtx) {
        try {
          await audioCtx.close();
        } catch {
          // ignore
        }
      }
      pausedBackgroundVideos.forEach((bgVid) => {
        try {
          void bgVid.play();
        } catch {
          // ignore
        }
      });
      setIsRecordingStoryVideo(false);
    }
  };

  const renderDeveloperCreditBar = (compact = false) => {
    if (settings.showFooterCredit === false) return null;
    const rawDevUrl = settings.developerCreditUrl?.trim() || '';
    const developerUrl =
      !rawDevUrl || /github\.com\/omeko11/i.test(rawDevUrl)
        ? 'https://github.com/omeko42'
        : rawDevUrl;
    const rawBizEmail = settings.contactBusinessEmail?.trim();
    const businessEmail =
      rawBizEmail && rawBizEmail.toLowerCase() !== 'e98.bisnis@gmail.com'
        ? rawBizEmail
        : 'support@meplan.biz.id';
    const brandLogoUrl = (
      (settings as WeddingSettings & { brandLogoUrl?: string }).brandLogoUrl || ''
    ).trim();
    const whiteLabelName = (
      (settings as WeddingSettings & { whiteLabelBrandName?: string })
        .whiteLabelBrandName || ''
    ).trim();
    const whiteLabelUrl = (
      (settings as WeddingSettings & { whiteLabelBrandUrl?: string })
        .whiteLabelBrandUrl || ''
    ).trim();

    return (
      <div
        className={`${
          compact ? 'mt-3 pt-3' : 'mt-5 pt-4 border-t border-[#D4AF37]/25'
        } flex flex-col items-center justify-center gap-2 text-center`}
      >
        {(whiteLabelName || brandLogoUrl) && (
          <div className="mb-1.5 inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-[#FAF3E3] via-[#FFFDF9] to-[#F3E5C8] border border-[#D4AF37]/60 shadow-2xs">
            {brandLogoUrl && (
              <img
                src={brandLogoUrl}
                alt={whiteLabelName || 'Official Partner Logo'}
                className="w-6 h-6 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
              />
            )}
            <div className="text-left">
              <span className="block text-[9px] font-extrabold uppercase tracking-widest text-[#9A742B]">
                {lang === 'ID'
                  ? 'Mitra / Penyelenggara Acara Resmi'
                  : 'Official Event Organizer / Partner'}
              </span>
              {whiteLabelUrl ? (
                <a
                  href={whiteLabelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-stone-900 hover:text-[#8B6914] underline decoration-[#D4AF37]/60 underline-offset-2"
                >
                  {whiteLabelName ||
                    (lang === 'ID'
                      ? 'Mitra Resmi WO / EO'
                      : 'Official WO / EO Partner')}
                </a>
              ) : (
                <span className="text-xs font-bold text-stone-900">
                  {whiteLabelName ||
                    (lang === 'ID'
                      ? 'Mitra Resmi WO / EO'
                      : 'Official WO / EO Partner')}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-2.5">
          <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium tracking-wide text-stone-600 flex-wrap">
            {onOpenLandingPage ? (
              <button
                type="button"
                onClick={onOpenLandingPage}
                title="MEPlan.biz.id"
                className="inline-flex items-center gap-1.5 text-stone-800 hover:text-[#8B6914] transition-colors cursor-pointer"
              >
                <WeddingRingsIcon
                  className="w-3.5 h-3.5 shrink-0 opacity-90"
                  logoUrl={brandLogoUrl}
                />
                <span className="font-semibold tracking-tight">MEPlan</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-stone-800">
                <WeddingRingsIcon
                  className="w-3.5 h-3.5 shrink-0 opacity-90"
                  logoUrl={brandLogoUrl}
                />
                <span className="font-semibold tracking-tight">MEPlan</span>
              </span>
            )}
            <span className="text-stone-400">&middot;</span>
            <span>&copy; 2026 MEPlan.biz.id</span>
          </p>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void handleSharePublicLink()}
              title={
                lang === 'ID'
                  ? 'Bagikan atau salin tautan undangan ini'
                  : 'Share or copy this invitation link'
              }
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFDF9] hover:bg-[#FAF3E3] border border-[#E7DCC8] text-stone-700 hover:text-[#8B6914] text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer"
            >
              {shareCopiedToast ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span className="text-emerald-700">
                    {lang === 'ID' ? 'Disalin' : 'Copied'}
                  </span>
                </>
              ) : (
                <span>{lang === 'ID' ? 'Bagikan' : 'Share'}</span>
              )}
            </button>

            {onOpenLandingPage && (
              <button
                type="button"
                onClick={onOpenLandingPage}
                title="Katalog Tema MEPlan"
                className="px-3 py-1 rounded-full bg-[#FAF6EE] hover:bg-[#F3E5C8] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer"
              >
                {lang === 'ID' ? 'Katalog' : 'Themes'}
              </button>
            )}

            <a
              href="https://github.com/omeko42"
              target="_blank"
              rel="noopener noreferrer"
              title="Contribute"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white hover:bg-[#FAF6EE] border border-stone-200/90 text-stone-600 hover:text-stone-900 text-[10px] sm:text-[11px] font-medium transition-colors"
            >
              <span>Contribute</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
            </a>

            <a
              href="/#affiliate"
              title="Program Affiliate MEPlan"
              className="px-2.5 py-1 rounded-full bg-white hover:bg-[#FAF6EE] border border-stone-200/90 text-stone-500 hover:text-[#8B6914] text-[10px] sm:text-[11px] font-medium transition-colors"
            >
              Affiliate
            </a>
          </div>
        </div>
      </div>
    );
  };

  const handleToggleMusic = () => {
    const nextState = weddingMusicPlayer.toggle();
    setIsPlayingMusic(nextState);
  };

  const handleCopyAccount = (id: string, numberStr: string) => {
    navigator.clipboard.writeText(numberStr);
    playMotionSfx('klik', { volume: 0.16, muted: !motionSfxEnabled || isMusicMuted });
    setCopiedAccountId(id);
    setTimeout(() => setCopiedAccountId(null), 2500);
  };

  const hasPersonalGuestHash = Boolean(
    effectiveMatchedGuest || (guestParamName && guestParamName.trim() !== '')
  );

  const handleOpenGiftProceedModal = (target: {
    kind: 'ACCOUNT' | 'QRIS' | 'PHYSICAL_GIFT';
    accountId: string;
    bankName: string;
    accountNumber: string;
    accountHolder?: string;
    branchOrNote?: string;
    accType?: 'BANK' | 'EWALLET' | 'CRYPTO' | 'PAYPAL' | 'QRIS';
    cryptoNetwork?: string;
    paypalDirectUrl?: string;
  }) => {
    const prefilledName = isGroupInvitation
      ? rsvpName.trim()
      : effectiveMatchedGuest?.guestName ||
        (guestParamName ? guestParamName.trim() : rsvpName.trim());
    setGiftSenderInput(prefilledName);
    setGiftNominalInput('');
    setGiftRsvpChoice(
      !isGroupInvitation &&
        effectiveMatchedGuest?.rsvpStatus &&
        effectiveMatchedGuest.rsvpStatus !== 'Belum Konfirmasi'
        ? effectiveMatchedGuest.rsvpStatus
        : ''
    );
    setGiftPaxInput(
      isGroupInvitation
        ? 1
        : Math.max(1, Number(effectiveMatchedGuest?.confirmedPax || effectiveMatchedGuest?.pax) || 1)
    );
    setGiftSessionInput(sessionOptions[0]?.value || rsvpSession || 'Resepsi');
    setGiftNoteInput('');
    setGiftFormError('');
    setActiveGiftOrderRef('');
    setGiftCloudSaved(false);
    setGiftTransferRefInput('');
    setGiftTransferConfirmed(false);
    setGiftProceedStep('FORM');
    setActiveGiftProceedModal(target);
  };

  const handleConfirmAndProceedGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGiftProceedModal || isSubmittingGiftRecord) return;

    const finalSender = giftSenderInput.trim();

    if (!finalSender) {
      setGiftFormError(
        lang === 'ID'
          ? 'Mohon isi nama lengkap pengirim terlebih dahulu.'
          : 'Please enter the sender full name first.'
      );
      return;
    }

    const cleanNominal = giftNominalInput.trim();
    if (!cleanNominal) {
      setGiftFormError(
        activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
          ? lang === 'ID'
            ? 'Mohon isi nama bingkisan atau estimasi kado.'
            : 'Please enter the gift description.'
          : lang === 'ID'
            ? 'Mohon isi atau pilih nominal tanda kasih terlebih dahulu.'
            : 'Please enter or select the gift amount first.'
      );
      return;
    }

    let numericAmount = 0;
    if (
      activeGiftProceedModal.kind !== 'PHYSICAL_GIFT' &&
      activeGiftProceedModal.accType !== 'CRYPTO' &&
      activeGiftProceedModal.accType !== 'PAYPAL'
    ) {
      numericAmount = Number(cleanNominal.replace(/\D/g, '')) || 0;
      if (numericAmount < 10000) {
        setGiftFormError(
          lang === 'ID'
            ? 'Nominal tanda kasih minimal Rp 10.000.'
            : 'Minimum gift amount is Rp 10,000.'
        );
        return;
      }
    }

    if (!giftRsvpChoice) {
      setGiftFormError(
        lang === 'ID'
          ? 'Mohon pilih Status Kehadiran terlebih dahulu (Hadir / Berhalangan Hadir / Masih Ragu).'
          : 'Please select your Attendance Status first (Attending / Unable to Attend / Tentative).'
      );
      return;
    }

    setGiftFormError('');
    setIsSubmittingGiftRecord(true);
    if (!rsvpName.trim() && finalSender) {
      setRsvpName(finalSender);
    }

    const mappedChannel =
      activeGiftProceedModal.kind === 'QRIS'
        ? 'QRIS'
        : activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
          ? 'PHYSICAL_GIFT'
          : activeGiftProceedModal.accType === 'CRYPTO'
            ? 'CRYPTO'
            : activeGiftProceedModal.accType === 'PAYPAL'
              ? 'PAYPAL'
              : activeGiftProceedModal.accType === 'EWALLET'
                ? 'EWALLET'
                : 'BANK_TRANSFER';

    // Persist gift transaction to Supabase Cloud BEFORE displaying QRIS / account details
    let recordedOrderRef = '';
    let savedToCloud = false;
    try {
      const res = await fetch('/api/gift/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE',
          clientId: activeClientId,
          guestName: finalSender,
          invitationCode: effectiveMatchedGuest?.invitationCode,
          channel: mappedChannel,
          providerLabel: activeGiftProceedModal.bankName,
          accountNumber: activeGiftProceedModal.accountNumber,
          amount: numericAmount,
          amountDisplay: cleanNominal,
          currency:
            mappedChannel === 'PHYSICAL_GIFT'
              ? 'ITEM'
              : mappedChannel === 'CRYPTO'
                ? 'USDT'
                : mappedChannel === 'PAYPAL'
                  ? 'USD'
                  : 'IDR',
          note: giftNoteInput.trim() || undefined,
          rsvpStatus: giftRsvpChoice || undefined,
          pax: giftRsvpChoice === 'Hadir' ? Math.max(1, Number(giftPaxInput) || 1) : undefined,
          sessionChoice: giftRsvpChoice === 'Hadir' ? giftSessionInput || undefined : undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        orderRef?: string;
        cloudSaved?: boolean;
      } | null;
      if (res.ok && data?.success && data.orderRef) {
        recordedOrderRef = data.orderRef;
        savedToCloud = Boolean(data.cloudSaved);
        playMotionSfx('ding', { volume: 0.18, muted: !motionSfxEnabled || isMusicMuted });
        if (isMotionActive) {
          launchCelebrationCanvasBurst(
            resolveMotionPalette(layoutArchetype, motionStylePreset).dustColors
          );
        }
        if (giftRsvpChoice) {
          setRsvpStatus(giftRsvpChoice);
          if (giftRsvpChoice === 'Hadir') {
            setRsvpPax(Math.max(1, Number(giftPaxInput) || 1));
          }
        }
      }
    } catch {
      // Fallback: continue showing QRIS/account even if offline so guest isn't blocked
    } finally {
      setIsSubmittingGiftRecord(false);
    }

    setActiveGiftOrderRef(recordedOrderRef);
    setGiftCloudSaved(savedToCloud);
    setUnlockedGiftAccountIds((prev) => ({
      ...prev,
      [activeGiftProceedModal.accountId]: true,
    }));

    const refPrefix = recordedOrderRef ? `[${recordedOrderRef}] ` : '';
    const extraNote = giftNoteInput.trim() ? ` (${giftNoteInput.trim()})` : '';
    if (activeGiftProceedModal.kind === 'QRIS') {
      emitAnalytics(
        'CLICK_QRIS',
        `${refPrefix}TRANSAKSI QRIS • Nominal: ${cleanNominal}${extraNote} • Penerima: ${
          activeGiftProceedModal.accountHolder || displayTitleShort
        }`,
        finalSender,
        effectiveMatchedGuest?.invitationCode
      );
    } else if (activeGiftProceedModal.kind === 'PHYSICAL_GIFT') {
      navigator.clipboard?.writeText(
        `${
          activeGiftProceedModal.accountHolder
            ? `${activeGiftProceedModal.accountHolder} — `
            : ''
        }${activeGiftProceedModal.accountNumber}`
      );
      setCopiedAccountId(activeGiftProceedModal.accountId);
      setTimeout(() => setCopiedAccountId(null), 3500);
      emitAnalytics(
        'CLICK_GIFT_COPY',
        `${refPrefix}KIRIM KADO FISIK • Bingkisan: ${cleanNominal}${extraNote}`,
        finalSender,
        effectiveMatchedGuest?.invitationCode
      );
    } else {
      navigator.clipboard?.writeText(activeGiftProceedModal.accountNumber);
      setCopiedAccountId(activeGiftProceedModal.accountId);
      setTimeout(() => setCopiedAccountId(null), 3500);
      emitAnalytics(
        'CLICK_GIFT_COPY',
        `${refPrefix}TRANSAKSI ${activeGiftProceedModal.bankName} (${activeGiftProceedModal.accountNumber}) • Nominal: ${cleanNominal}${extraNote}`,
        finalSender,
        effectiveMatchedGuest?.invitationCode
      );
    }

    setGiftProceedStep('PROCEED');
  };

  const handleConfirmGuestGiftTransfer = async () => {
    if (!activeGiftOrderRef || isConfirmingGiftTransfer || giftTransferConfirmed) {
      return;
    }
    setIsConfirmingGiftTransfer(true);
    try {
      const res = await fetch('/api/gift/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONFIRM_TRANSFER',
          clientId: activeClientId,
          orderRef: activeGiftOrderRef,
          referenceNo: giftTransferRefInput.trim() || undefined,
        }),
      });
      if (res.ok) {
        setGiftTransferConfirmed(true);
      }
    } finally {
      setIsConfirmingGiftTransfer(false);
    }
  };

  const handleRsvpFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.disableRsvpSubmission) return;
    if (!rsvpName.trim()) return;
    if (!rsvpStatus) {
      setRsvpTurnstileError(
        lang === 'ID'
          ? 'Mohon pilih Status Kehadiran terlebih dahulu (Hadir / Berhalangan Hadir / Masih Ragu).'
          : 'Please select your Attendance Status first.'
      );
      return;
    }
    if (TURNSTILE_PUBLIC_SITE_KEY && !rsvpTurnstileToken) {
      setRsvpTurnstileError(
        lang === 'ID'
          ? 'Mohon centang kotak verifikasi di atas terlebih dahulu.'
          : 'Please complete the verification check above first.'
      );
      return;
    }
    setRsvpTurnstileError('');
    setIsSubmittingRsvp(true);
    try {
      const ua =
        typeof navigator !== 'undefined' ? navigator.userAgent : undefined;
      const devPlatform =
        typeof window !== 'undefined'
          ? `${navigator.platform || 'Web'} • ${window.screen?.width || 0}x${
              window.screen?.height || 0
            } • ${Intl.DateTimeFormat().resolvedOptions().timeZone || 'WIB'}`
          : undefined;

      emitAnalytics(
        'SUBMIT_RSVP',
        `Mengirim konfirmasi RSVP (${rsvpStatus}) & doa restu`,
        rsvpName.trim(),
        effectiveMatchedGuest?.invitationCode || guestParamCode || undefined
      );

      await onSubmitRsvp({
        guestName: rsvpName.trim(),
        invitationCode:
          effectiveMatchedGuest?.invitationCode || guestParamCode || undefined,
        institution: rsvpInstitution.trim(),
        relation: effectiveMatchedGuest?.guestType || 'Tamu Undangan',
        phone: rsvpPhone.trim(),
        rsvpStatus,
        pax: rsvpStatus === 'Hadir' ? Number(rsvpPax) || 1 : 0,
        sessionChoice: rsvpSession,
        message: rsvpMessage.trim(),
        originalUrlGuestParam: guestParamName || undefined,
        originalUrlCodeParam: guestParamCode || undefined,
        matchedGuestRecordName:
          effectiveMatchedGuest?.guestName ||
          matchedGuest?.guestName ||
          undefined,
        userAgent: ua,
        devicePlatform: devPlatform,
        turnstileToken: rsvpTurnstileToken || undefined,
      });
      setRsvpSubmittedSuccess(true);
      playMotionSfx('ding', { volume: 0.18, muted: !motionSfxEnabled || isMusicMuted });
      if (isMotionActive) {
        launchCelebrationCanvasBurst(
          resolveMotionPalette(layoutArchetype, motionStylePreset).dustColors
        );
      }
      setRsvpMessage('');
      setRsvpTurnstileToken('');
      setRsvpTurnstileResetKey((k) => k + 1);
    } catch (err) {
      setRsvpTurnstileError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'ID'
            ? 'Maaf, pesan belum terkirim. Silakan centang ulang verifikasi dan coba lagi.'
            : 'Sorry, we could not send your message. Please verify again and retry.'
      );
      setRsvpTurnstileToken('');
      setRsvpTurnstileResetKey((k) => k + 1);
    } finally {
      setIsSubmittingRsvp(false);
    }
  };

  const publicVisibleWishes = useMemo(() => {
    const autoHide = settings.autoHideFlaggedWishes !== false;
    const guestById = new Map(guests.map((g) => [g.id, g]));
    const guestByCode = new Map(
      guests
        .filter((g) => g.invitationCode)
        .map((g) => [g.invitationCode.toLowerCase(), g])
    );
    return wishes
      .filter((w) => {
        const msg = (w.message || '').trim();
        if (!msg) return false;
        if (/^(Konfirmasi hadir \(|Konfirmasi kehadiran:)/i.test(msg)) return false;
        if (w.moderationStatus === 'HIDDEN') return false;
        if (w.moderationStatus === 'APPROVED') return true;
        if (autoHide) {
          if (w.moderationStatus === 'FLAGGED') return false;
          const analysis = analyzeWishModeration(
            w,
            settings.moderationBlockedKeywords
          );
          if (analysis.isNegative) return false;
        }
        return true;
      })
      .map((w) => {
        const linked =
          (w.guestId ? guestById.get(w.guestId) : undefined) ||
          (w.invitationCode
            ? guestByCode.get(w.invitationCode.toLowerCase())
            : undefined);
        if (!linked || isGroupGuest(linked)) return w;
        const liveRsvp = linked.rsvpStatus || w.rsvpStatus;
        return {
          ...w,
          guestName: linked.guestName || w.guestName,
          rsvpStatus: liveRsvp,
          pax:
            liveRsvp === 'Hadir'
              ? Number(linked.confirmedPax || linked.pax || w.pax) || 1
              : 0,
        };
      });
  }, [
    wishes,
    guests,
    settings.autoHideFlaggedWishes,
    settings.moderationBlockedKeywords,
  ]);

  const filteredPublicWishes = useMemo(() => {
    const q = coverGuestSearch.trim().toLowerCase();
    if (!q) return publicVisibleWishes;
    return publicVisibleWishes.filter(
      (w) =>
        w.guestName.toLowerCase().includes(q) ||
        (w.institution || '').toLowerCase().includes(q) ||
        w.message.toLowerCase().includes(q)
    );
  }, [publicVisibleWishes, coverGuestSearch]);

  const coverFeatureImageUrl =
    coverSlidesList[0]?.imageUrl ||
    heroSlidesList[0]?.imageUrl ||
    coverBgUrl ||
    heroPrewedUrl ||
    settings.groomPhotoUrl;
  const heroFeatureImageUrl =
    heroSlidesList[0]?.imageUrl ||
    heroPrewedUrl ||
    coverSlidesList[0]?.imageUrl ||
    coverBgUrl ||
    settings.groomPhotoUrl;

  // Wait for primary cover image + fonts before revealing cover (max 1.4s cap so it never blocks!)
  useEffect(() => {
    if (isOpened || isCoverMediaReady) return;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setIsCoverMediaReady(true);
      window.setTimeout(() => setShowCoverPreloader(false), 380);
    };

    const safetyTimer = window.setTimeout(finish, 1400);
    const tasks: Promise<unknown>[] = [];

    if (coverFeatureImageUrl) {
      tasks.push(
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = coverFeatureImageUrl;
        })
      );
    }
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      tasks.push(
        Promise.race([
          document.fonts.ready,
          new Promise((r) => window.setTimeout(r, 700)),
        ])
      );
    }

    if (tasks.length === 0) {
      finish();
    } else {
      void Promise.all(tasks).then(() => finish());
    }

    return () => {
      settled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [coverFeatureImageUrl, isOpened, isCoverMediaReady]);
  const [giftCategoryFilter, setGiftCategoryFilter] = useState<
    'ALL' | 'BANK' | 'QRIS' | 'GLOBAL_CRYPTO' | 'WISHLIST'
  >('ALL');

  // ============================================================================
  // 0. SUPERADMIN MODERATION: MAINTENANCE / PAUSED VIEW MODE
  // ============================================================================
  if (settings.invitationModerationMode === 'MAINTENANCE') {
    return (
      <div
        data-inv-theme={activeThemeKey}
        data-inv-archetype={layoutArchetype}
        className="min-h-[100dvh] relative flex flex-col justify-between pt-16 sm:pt-20 overflow-x-clip overflow-y-auto bg-[#FFFDF9] text-stone-800 select-none"
      >
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          {settings.coverVideoUrl?.trim() ? (
            <AdaptiveVideoLayer
              videoUrl={settings.coverVideoUrl}
              posterUrl={coverSlidesList[0]?.imageUrl || coverBgUrl}
              focusY={videoFocusY}
              desktopMode={videoDesktopMode}
            />
          ) : (
            <BackgroundSlideshowLayer
              slides={coverSlidesList}
              transitionStyle={galleryTransitionStyle}
              transitionDurationMs={galleryTransitionMs}
              slideIntervalSeconds={gallerySlideSeconds}
              fallbackAdjust={coverAdj}
              altLabel="Background"
            />
          )}
        </div>
        <div
          className={`fixed inset-0 pointer-events-none bg-white/35 backdrop-blur-[2px] ${blurClass}`}
          style={{
            backgroundColor: `rgba(${activeVeilRgb}, ${(overlayOpacity / 100).toFixed(2)})`,
          }}
        />
        <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#FFFDF9]/85 via-white/45 to-[#FFFDF9]/95" />
        <header className="fixed top-0 inset-x-0 z-40 bg-white/80 backdrop-blur-xl border-b border-[#D4AF37]/25 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 px-3.5 sm:px-8 py-2.5 sm:py-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-[#D4AF37]/40 shadow-2xs min-w-0">
              <Shield className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#8B6914] truncate">
                {lang === 'ID'
                  ? 'Moderasi Undangan Aktif'
                  : 'Invitation Moderation Active'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                weddingMusicPlayer.stop();
                setIsPlayingMusic(false);
                onOpenAdminPortal();
              }}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white border border-stone-300 text-[11px] font-bold text-stone-700 hover:text-[#8B6914] shadow-2xs shrink-0"
            >
              <Lock className="w-3 h-3 text-[#B68D40]" />
              <span>
                {isAdminLoggedIn
                  ? lang === 'ID'
                    ? 'Kembali ke Dasbor'
                    : 'Back to Dashboard'
                  : lang === 'ID'
                  ? 'Portal Admin'
                  : 'Admin Portal'}
              </span>
            </button>
          </div>
        </header>

        <div className="relative z-10 max-w-xl mx-auto px-4 py-6 text-center my-auto w-full">
          <div className="w-full rounded-3xl bg-white/90 backdrop-blur-2xl border border-white/95 shadow-[0_25px_70px_rgba(160,130,85,0.18)] p-6 sm:p-10 space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#FAF3E3] border-2 border-[#D4AF37]/50 flex items-center justify-center text-[#9A742B]">
              <EventCrestIcon eventType={eventType} className="w-8 h-8" />
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <Clock className="w-3.5 h-3.5" />{' '}
              {lang === 'ID'
                ? 'Mode Penyesuaian / Segera Hadir'
                : 'Maintenance Mode / Coming Soon'}
            </span>
            <h1 className="font-serif text-2xl sm:text-4xl font-bold text-stone-900">
              {displayTitleShort}
            </h1>
            <p className="text-xs sm:text-sm text-stone-700 leading-relaxed max-w-md mx-auto">
              {settings.invitationMaintenanceMessage ||
                (lang === 'ID'
                  ? 'Mohon maaf, halaman undangan digital sedang dalam penyesuaian data oleh mempelai & tim pengelola. Silakan kunjungi kembali beberapa saat lagi.'
                  : 'We apologize, this digital invitation page is currently being updated by the hosts and event management team. Please check back shortly.')}
            </p>
            {renderDeveloperCreditBar(false)}
          </div>
        </div>
        <div className="h-4" />
      </div>
    );
  }

  // ============================================================================
  // 1. COVER PEMBUKA (LIGHT AIRY EDITORIAL VEIL & ARCHETYPE-ADAPTIVE COVER GATE)
  // ============================================================================
  const coverPrimaryDate = localizedPrimaryDate;
  const coverPrimaryVenue =
    mainScheduleEvent?.venue ||
    activeCountdownEvent?.venue ||
    settings.event2Venue ||
    (settings.groomOrigin && settings.groomOrigin.trim() !== '-'
      ? settings.groomOrigin
      : '');

  const motionCurtainNode = (
    <MotionCurtainTransition
      active={isOpeningTransition}
      archetype={layoutArchetype}
      preset={motionStylePreset}
      coupleLabel={displayTitleShort}
      subtitleLabel={coverPrimaryDate || undefined}
      onMidpoint={() => {
        startTransition(() => {
          setIsOpened(true);
        });
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }}
      onComplete={() => {
        setIsOpeningTransition(false);
      }}
    />
  );

  return (
    <>
      {!isOpened ? (
      <div
        ref={coverStageRef}
        data-inv-theme={activeThemeKey}
        data-inv-archetype={layoutArchetype}
        className={`min-h-[100dvh] relative flex flex-col justify-between pt-16 sm:pt-20 overflow-x-clip overflow-y-auto bg-[#FFFDF9] text-stone-900 select-none ${
          isOpeningTransition ? 'pointer-events-none' : ''
        }`}
      >
        {/* Smooth Luxury Cover Preloader Skeleton (fades out once cover photo & fonts finish loading) */}
        {showCoverPreloader && (
          <div
            aria-live="polite"
            aria-label={lang === 'ID' ? 'Memuat undangan...' : 'Loading invitation...'}
            className={`fixed inset-0 z-[80] bg-[#FAF8F5] flex flex-col items-center justify-center px-4 transition-opacity duration-300 ${
              isCoverMediaReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <div className="w-full max-w-md rounded-[2.25rem] bg-white border border-[#D4AF37]/35 shadow-[0_24px_65px_rgba(160,130,85,0.14)] p-7 sm:p-9 space-y-5 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FAF3E3] border border-[#D4AF37]/40 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#B68D40]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#9A742B]">
                  {editorialTopHeaderLabel}
                </p>
                <p className="font-editorial text-xl sm:text-2xl font-bold text-stone-900">
                  {displayTitleShort}
                </p>
                <p className="text-xs text-stone-500">
                  {lang === 'ID'
                    ? 'Memuat tampilan & foto undangan...'
                    : 'Loading invitation media...'}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2 max-w-[240px] mx-auto">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-12 rounded-xl bg-[#F5EFE3] border border-[#E7DCC8] animate-pulse"
                  />
                ))}
              </div>
              <div className="h-11 w-44 mx-auto rounded-full bg-[#EFE5D1] animate-pulse" />
            </div>
          </div>
        )}
        <MotionAmbientCanvas
          archetype={layoutArchetype}
          preset={motionStylePreset}
          intensity="cover"
          paused={isOpeningTransition}
        />
        {showPetals && !isOpeningTransition && <FloatingPetalsAmbient />}

        {/* Cover Gate Background Layer + Light Airy Editorial Veil */}
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          {settings.coverVideoUrl?.trim() ? (
            <AdaptiveVideoLayer
              videoUrl={settings.coverVideoUrl}
              posterUrl={coverSlidesList[0]?.imageUrl || coverBgUrl}
              focusY={videoFocusY}
              desktopMode={videoDesktopMode}
            />
          ) : (
            <BackgroundSlideshowLayer
              slides={coverSlidesList}
              transitionStyle={galleryTransitionStyle}
              transitionDurationMs={galleryTransitionMs}
              slideIntervalSeconds={gallerySlideSeconds}
              fallbackAdjust={coverAdj}
              altLabel="Cover Background"
            />
          )}
        </div>
        <div
          className={`fixed inset-0 pointer-events-none bg-white/35 backdrop-blur-[2px] ${blurClass}`}
          style={{
            backgroundColor: `rgba(${activeVeilRgb}, ${(overlayOpacity / 100).toFixed(2)})`,
          }}
        />
        <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#FFFDF9]/85 via-white/45 to-[#FFFDF9]/95" />

        {/* Subtle Top Bar — MEPlan Brand Logo (or Custom EO White-Label Logo) */}
        <header className="fixed top-0 inset-x-0 z-40 bg-white/85 backdrop-blur-xl border-b border-[#D4AF37]/25 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 px-3.5 sm:px-8 py-2.5 sm:py-3">
            <div className="inline-flex items-center gap-2 min-w-0">
              <WeddingRingsIcon
                className="w-7 h-7 shrink-0"
                logoUrl={(settings as any).brandLogoUrl}
              />
              <span className="font-sans text-sm font-bold tracking-tight text-stone-900 truncate">
                {(settings as any).whiteLabelBrandName?.trim() || (
                  <>
                    ME<span className="text-[#8B6914]">Plan</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ID' ? 'EN' : 'ID'))}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/90 hover:bg-[#FAF3E3] backdrop-blur-md border border-[#D4AF37]/45 text-[10px] sm:text-[11px] font-bold text-[#8B6914] transition-all shadow-2xs"
                title={
                  lang === 'ID'
                    ? 'Ganti Bahasa (Bahasa Indonesia / Inggris)'
                    : 'Switch Language (Indonesian / English)'
                }
              >
                <Globe className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
                <span>{lang}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  weddingMusicPlayer.stop();
                  setIsPlayingMusic(false);
                  onOpenAdminPortal();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white backdrop-blur-md border border-stone-300/70 text-[10px] sm:text-[11px] font-bold text-stone-700 hover:text-[#8B6914] transition-all shadow-2xs shrink-0"
                title={
                  isAdminLoggedIn
                    ? lang === 'ID'
                      ? 'Buka Ruang Kerja Planner'
                      : 'Open Planner Workspace'
                    : lang === 'ID'
                    ? 'Masuk ke Portal Planner'
                    : 'Sign In to Planner Portal'
                }
              >
                <Lock className="w-3.5 h-3.5 text-[#B68D40]" />
                <span className="hidden sm:inline">Planner</span>
              </button>
            </div>
          </div>
        </header>

        {/* Center Cover Invitation Gate Card — Distinct per Layout Archetype */}
        <div
          data-mf-cover-card
          className="relative z-10 max-w-2xl mx-auto px-3.5 sm:px-5 py-4 sm:py-6 text-center flex flex-col items-center my-auto w-full"
        >
          {layoutArchetype === 'EDITORIAL_CLASSIC' ||
          layoutArchetype === 'CINEMA_3D' ? (
            /* ARCHETYPE 5 & 6 (EDITORIAL_CLASSIC / CINEMA_3D): FULL-BLEED DARK-OVERLAY EDITORIAL CINEMA COVER */
            <div className="w-full relative overflow-hidden rounded-[2.25rem] sm:rounded-[2.75rem] min-h-[520px] sm:min-h-[600px] bg-stone-950 border border-[#D4AF37]/40 shadow-[0_25px_70px_rgba(0,0,0,0.32)] flex flex-col justify-between p-6 sm:p-10 text-center text-white">
              <div className="absolute inset-0 w-full h-full">
                {settings.coverVideoUrl?.trim() ? (
                  <AdaptiveVideoLayer
                    videoUrl={settings.coverVideoUrl}
                    posterUrl={coverFeatureImageUrl}
                    focusY={videoFocusY}
                    desktopMode={videoDesktopMode}
                  />
                ) : coverSlidesList.length > 0 ? (
                  <BackgroundSlideshowLayer
                    slides={coverSlidesList}
                    transitionStyle={galleryTransitionStyle}
                    transitionDurationMs={galleryTransitionMs}
                    slideIntervalSeconds={gallerySlideSeconds}
                    fallbackAdjust={coverAdj}
                    altLabel="Editorial Classic Cover"
                  />
                ) : (
                  coverFeatureImageUrl && (
                    <SmoothMediaImg
                      src={coverFeatureImageUrl}
                      alt={displayTitleShort}
                      darkSurface
                      className="absolute inset-0 w-full h-full object-cover object-center"
                      style={getPhotoAdjustStyle(coverAdj || heroAdj)}
                    />
                  )
                )}
              </div>
              <div className="absolute inset-0 bg-gradient-to-b from-stone-950/65 via-stone-950/45 to-stone-950/90 z-10 pointer-events-none" />

              {/* Top Uppercase Editorial Label */}
              <div className="relative z-20 pt-1 flex flex-col items-center gap-2">
                {layoutArchetype === 'CINEMA_3D' && activeCinema3DWorld && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-950/65 backdrop-blur-md border border-[#D4AF37]/60 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F9E8BE] shadow-md">
                    <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                    <span>
                      {lang === 'ID'
                        ? `3D Cinema Tour • ${activeCinema3DWorld.nameId}`
                        : `3D Cinema Tour • ${activeCinema3DWorld.nameEn}`}
                    </span>
                  </span>
                )}
                <p className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-[#FAF3E3] font-semibold">
                  {editorialTopHeaderLabel}
                </p>
              </div>

              {/* Center Editorial Content */}
              <div className="relative z-20 my-auto space-y-4 sm:space-y-5 max-w-lg mx-auto py-4">
                <h1 className="font-editorial italic text-4xl sm:text-6xl font-bold tracking-wide text-white drop-shadow-md leading-tight break-words">
                  <MotionWords text={displayTitleShort} delay={0.1} stagger={0.07} disabled={!isMotionActive} />
                </h1>

                <p className="text-xs sm:text-base text-white/90 font-medium tracking-wide">
                  {primaryEventOnlySubtitle ||
                    (coverPrimaryDate
                      ? `${coverPrimaryDate}${coverPrimaryVenue ? ` • ${coverPrimaryVenue}` : ''}`
                      : '')}
                </p>

                {/* 4 Frosted-Glass Countdown Boxes or Editorial Celebration Pill */}
                {countdown.days + countdown.hours + countdown.minutes + countdown.seconds > 0 ? (
                  <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5 pt-2 max-w-[280px] sm:max-w-[360px] mx-auto">
                    {[
                      {
                        val: countdown.days,
                        label: lang === 'ID' ? 'Hari' : 'Days',
                      },
                      {
                        val: countdown.hours,
                        label: lang === 'ID' ? 'Jam' : 'Hrs',
                      },
                      {
                        val: countdown.minutes,
                        label: lang === 'ID' ? 'Menit' : 'Min',
                      },
                      {
                        val: countdown.seconds,
                        label: lang === 'ID' ? 'Detik' : 'Sec',
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl bg-stone-950/45 backdrop-blur-md border border-white/25 py-2.5 sm:py-3.5 px-1.5 text-center shadow-lg"
                      >
                        <div className="text-base sm:text-2xl font-extrabold text-white leading-none tabular-nums">
                          {String(item.val).padStart(2, '0')}
                        </div>
                        <div className="text-[10px] sm:text-xs text-[#FAF3E3] font-medium mt-1">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="pt-2">
                    <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-stone-950/50 backdrop-blur-md border border-[#D4AF37]/50 text-[#FAF3E3] text-xs font-semibold tracking-wider uppercase shadow-md">
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>
                        {lang === 'ID'
                          ? 'Hari Bahagia Telah Tiba'
                          : 'The Celebration Has Begun'}
                      </span>
                    </span>
                  </div>
                )}

                {/* Frosted-Glass Guest Box (Kepada Yth / To) */}
                <div className="pt-2 flex justify-center">
                  <div className="inline-flex flex-col items-center max-w-full">
                    <div className="px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 shadow-lg">
                      <p className="text-[10px] uppercase tracking-[0.22em] text-[#FAF3E3] font-semibold">
                        {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                      </p>
                      <p className="text-sm sm:text-base font-bold text-white mt-0.5 break-words">
                        {heroGuestDisplayName}
                      </p>
                      {hasCustomGuestInstitution && (
                        <p className="text-[11px] sm:text-xs font-normal italic text-white/75 mt-0.5 break-words">
                          {guestRawInstitution}
                        </p>
                      )}
                      <p className="text-[10px] sm:text-[11px] font-normal text-white/65 mt-0.5">
                        {guestLocationLabel}
                      </p>
                    </div>
                    {coverApology && coverApology !== '-' && (
                      <p className="w-0 min-w-full mt-1.5 text-[9px] sm:text-[9.5px] italic text-white/75 leading-snug text-center">
                        {coverApology}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Open Invitation Button */}
              <div className="relative z-20 pt-3 flex flex-col items-center gap-2.5">
                {coverPrimaryDate && (
                  <p className="text-[11px] sm:text-xs text-white/80 font-medium">
                    {coverPrimaryDate}
                    {coverPrimaryVenue ? ` • ${coverPrimaryVenue}` : ''}
                  </p>
                )}
                <button
                  type="button"
                  data-mf-cover-cta
                  onClick={handleOpenInvitation}
                  className="w-full sm:w-auto group relative z-10 inline-flex items-center justify-center gap-2.5 px-7 sm:px-8 py-3.5 sm:py-4 rounded-full bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] text-white font-bold text-sm sm:text-base shadow-[0_12px_30px_rgba(197,160,89,0.42)] hover:shadow-[0_15px_35px_rgba(197,160,89,0.6)] hover:scale-[1.02] active:scale-[0.99] transition-all"
                >
                  <BookOpen className="w-4 h-4 transition-transform group-hover:rotate-6" />
                  <span>{coverButtonLabel}</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`w-full backdrop-blur-2xl p-5 sm:p-10 relative overflow-hidden ${
                layoutArchetype === 'POLAROID_MAGAZINE'
                  ? 'rounded-3xl bg-[#FFFDF9]/95 border border-stone-200/90 shadow-[0_25px_70px_rgba(160,130,85,0.18)]'
                  : layoutArchetype === 'BOTANICAL_AIRY'
                  ? 'rounded-t-[10rem] sm:rounded-t-[13rem] rounded-b-[2.5rem] bg-white/90 border-4 border-white shadow-[0_25px_70px_rgba(94,140,106,0.16)] pt-10 sm:pt-14'
                  : layoutArchetype === 'NUSANTARA_HERITAGE'
                  ? 'rounded-3xl bg-[radial-gradient(ellipse_at_top,_#f0d8b8,_#fdf8f0_70%)] border-y-4 border-double border-[#C89D54] border-x-2 border-x-[#C89D54]/80 shadow-[0_25px_70px_rgba(139,90,43,0.20)]'
                  : 'rounded-3xl bg-white/95 border border-stone-200/90 shadow-[0_25px_70px_rgba(40,75,122,0.14)] p-5 sm:p-8'
              }`}
            >
              <FloralCornerOrnament position="top-left" enabled={showFloral} />
              <FloralCornerOrnament position="top-right" enabled={showFloral} />
              <FloralCornerOrnament position="bottom-left" enabled={showFloral} />
              <FloralCornerOrnament position="bottom-right" enabled={showFloral} />
              <NusantaraGoldCornerBracket
                position="top-left"
                enabled={layoutArchetype === 'NUSANTARA_HERITAGE'}
              />
              <NusantaraGoldCornerBracket
                position="top-right"
                enabled={layoutArchetype === 'NUSANTARA_HERITAGE'}
              />
              <NusantaraGoldCornerBracket
                position="bottom-left"
                enabled={layoutArchetype === 'NUSANTARA_HERITAGE'}
              />
              <NusantaraGoldCornerBracket
                position="bottom-right"
                enabled={layoutArchetype === 'NUSANTARA_HERITAGE'}
              />

              <div className="absolute -top-20 -left-20 w-44 h-44 rounded-full bg-[#D4AF37]/15 blur-2xl pointer-events-none" />
              <div className="absolute -bottom-20 -right-20 w-44 h-44 rounded-full bg-[#D4AF37]/15 blur-2xl pointer-events-none" />

              {layoutArchetype === 'POLAROID_MAGAZINE' ? (
                /* ARCHETYPE 1: EDITORIAL MAGAZINE COVER WITH POLAROID FRAME & STAMP BADGE */
                <div className="relative z-10">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200/90">
                    <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.24em] text-[#8B6914]">
                      <EventCrestIcon eventType={eventType} className="w-4 h-4 text-[#B68D40]" />
                      <span>{coverBadgeLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border-2 border-dashed border-[#D4AF37]/80 bg-[#FAF3E3] text-[#8B6914] text-[10px] sm:text-xs font-extrabold uppercase tracking-widest rotate-2 shadow-2xs">
                      <Calendar className="w-3 h-3 text-[#B68D40]" />
                      <span>{coverPrimaryDate}</span>
                    </span>
                  </div>

                  {/* Editorial Magazine Title Masthead */}
                  <h1 className="font-editorial text-3xl sm:text-5xl font-bold tracking-tight text-stone-900 uppercase leading-tight mb-4 break-words">
                    <MotionWords text={displayTitleShort} delay={0.1} stagger={0.07} disabled={!isMotionActive} />
                  </h1>

                  {/* Thick White Polaroid Photo Frame in Center of Cover */}
                  {coverFeatureImageUrl && (
                    <div className="p-3 sm:p-4 pb-6 sm:pb-7 bg-white rounded-2xl shadow-xl border border-stone-200/90 max-w-[270px] sm:max-w-[310px] mx-auto mb-5 -rotate-1 hover:rotate-0 transition-transform duration-500">
                      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#FAF8F5]">
                        <img
                          src={coverFeatureImageUrl}
                          alt={displayTitleShort}
                          className="w-full h-full object-cover object-center"
                          style={getPhotoAdjustStyle(coverAdj || heroAdj)}
                        />
                      </div>
                      <p className="font-script text-xl sm:text-2xl text-[#8B6914] mt-3 -rotate-1 leading-none">
                        {displayTitleShort}
                      </p>
                      {coverPrimaryVenue && (
                        <p className="text-[10px] sm:text-[11px] uppercase tracking-widest text-stone-700 font-bold mt-1.5 truncate">
                          {coverPrimaryVenue}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* ARCHETYPES 2–4 HEADER & TITLE */
                <div className="relative z-10">
                  {layoutArchetype === 'NUSANTARA_HERITAGE' && (
                    <NusantaraCarvingOrnament position="top" className="mb-4" />
                  )}

                  {layoutArchetype === 'BOTANICAL_AIRY' && coverFeatureImageUrl ? (
                    <div className="w-28 h-36 sm:w-36 sm:h-44 mx-auto rounded-t-[6rem] rounded-b-2xl border-4 border-white ring-2 ring-[#D4AF37]/40 shadow-lg overflow-hidden mb-5 bg-[#FAF8F5]">
                      <img
                        src={coverFeatureImageUrl}
                        alt={displayTitleShort}
                        className="w-full h-full object-cover object-center"
                        style={getPhotoAdjustStyle(coverAdj || heroAdj)}
                      />
                    </div>
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-full bg-gradient-to-br from-white/95 via-[#FAF6EE] to-[#F3E7D3] border-2 border-[#D4AF37]/45 flex items-center justify-center shadow-[0_10px_30px_rgba(197,160,89,0.22)] mb-5 sm:mb-6">
                      <EventCrestIcon
                        eventType={eventType}
                        className="w-8 h-8 sm:w-10 sm:h-10 text-[#B68D40]"
                      />
                    </div>
                  )}

                  <div className="mb-3.5 sm:mb-4">
                    <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[10px] sm:text-xs uppercase tracking-[0.22em] text-[#8B6914] font-bold">
                      {coverBadgeLabel}
                    </span>
                  </div>

                  <h1
                    className={`${
                      layoutArchetype === 'MODERN_BENTO'
                        ? 'font-editorial text-3xl sm:text-5xl font-bold tracking-tight'
                        : 'font-script text-4xl sm:text-6xl font-normal tracking-normal'
                    } text-stone-900 leading-normal mb-3 sm:mb-4 break-words py-2`}
                  >
                    <MotionWords text={displayTitleShort} delay={0.1} stagger={0.07} disabled={!isMotionActive} />
                  </h1>

                  {layoutArchetype === 'NUSANTARA_HERITAGE' && (
                    <NusantaraCarvingOrnament position="bottom" className="mb-4" />
                  )}

                  {layoutArchetype === 'MODERN_BENTO' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left mb-5">
                      <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/90 p-3 flex items-center gap-2.5 shadow-2xs">
                        <Calendar className="w-4 h-4 text-[#B68D40] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A742B]">
                            {lang === 'ID' ? 'Tanggal Acara' : 'Event Date'}
                          </p>
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {coverPrimaryDate}
                          </p>
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/90 p-3 flex items-center gap-2.5 shadow-2xs">
                        <MapPin className="w-4 h-4 text-[#B68D40] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A742B]">
                            {lang === 'ID' ? 'Lokasi Utama' : 'Primary Venue'}
                          </p>
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {coverPrimaryVenue || (lang === 'ID' ? 'Lokasi Acara' : 'Venue')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-stone-700 font-medium tracking-wide mb-6 sm:mb-8">
                      {coverPrimaryDate}
                      {coverPrimaryVenue ? ` • ${coverPrimaryVenue}` : ''}
                    </p>
                  )}
                </div>
              )}

              {/* Personalized Guest Card (Bright Crystal White Card) */}
              <div className="w-full rounded-2xl bg-white/90 backdrop-blur-xl border border-[#D4AF37]/40 p-5 sm:p-7 shadow-xl mb-6 sm:mb-8 relative z-10">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.18em] sm:tracking-[0.22em] text-stone-700 font-semibold mb-2.5 sm:mb-3">
                  {coverGreetingLabel}
                </p>

                <h2 className="font-serif text-base sm:text-2xl font-bold text-stone-900 break-words leading-snug">
                  {effectiveMatchedGuest?.guestName || resolvedGuestDisplayName}
                </h2>

                {hasCustomGuestInstitution && (
                  <p className="text-xs sm:text-sm text-stone-900/75 italic font-normal mt-1.5 break-words">
                    {guestRawInstitution}
                  </p>
                )}

                <p className="text-[11px] sm:text-xs text-stone-900/60 font-normal mt-1 break-words">
                  {guestLocationLabel}
                </p>

                {coverApology && coverApology !== '-' && (
                  <p className="text-[10px] sm:text-[11px] text-stone-600 mt-3.5 sm:mt-4 italic">
                    {coverApology}
                  </p>
                )}
              </div>

              {/* Open Invitation Button */}
              <button
                type="button"
                data-mf-cover-cta
                onClick={handleOpenInvitation}
                className="w-full sm:w-auto group relative z-10 inline-flex items-center justify-center gap-2.5 px-7 sm:px-8 py-3.5 sm:py-4 rounded-full bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] text-white font-bold text-sm sm:text-base shadow-[0_12px_30px_rgba(197,160,89,0.38)] hover:shadow-[0_15px_35px_rgba(197,160,89,0.55)] hover:scale-[1.02] active:scale-[0.99] transition-all"
              >
                <BookOpen className="w-4 h-4 transition-transform group-hover:rotate-6" />
                <span>{coverButtonLabel}</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Footer Note + Developer Credit */}
        <div className="relative z-10 text-center pb-5 sm:pb-6 px-3.5 sm:px-5">
          <div className="max-w-xl mx-auto rounded-2xl bg-[#FFFDF9]/90 backdrop-blur-md border border-[#E7DCC8] px-4 py-3 shadow-sm">
            {localizedSubtitle && (
              <p className="text-[11px] text-stone-700 font-medium mb-1">
                {localizedSubtitle}
              </p>
            )}
            {renderDeveloperCreditBar(true)}
          </div>
        </div>
      </div>
      ) : (
    <div
      ref={invitationContainerRef}
      data-inv-theme={activeThemeKey}
      data-inv-archetype={layoutArchetype}
      className="min-h-screen relative bg-[#FFFDF9] text-stone-800 pt-14 sm:pt-16 pb-28 sm:pb-24 overflow-x-clip selection:bg-[#D4AF37]/25 selection:text-stone-900"
    >
      <MotionScrollProgressBar preset={motionStylePreset} />
      <MotionAmbientCanvas
        archetype={layoutArchetype}
        preset={motionStylePreset}
        intensity="page"
        paused={isOpeningTransition}
      />
      {showPetals && !isOpeningTransition && <FloatingPetalsAmbient />}

      {/* FIXED CUSTOM WALLPAPER / PAGE BACKGROUND LAYER WITH ADJUSTABLE PEARL VEIL */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        {settings.pageVideoUrl?.trim() && canMountPageVideo ? (
          <AdaptiveVideoLayer
            videoUrl={settings.pageVideoUrl}
            posterUrl={pageSlidesList[0]?.imageUrl || pageBgUrl || coverFeatureImageUrl}
            focusY={videoFocusY}
            desktopMode={videoDesktopMode}
          />
        ) : (
          <BackgroundSlideshowLayer
            slides={
              pageSlidesList.length > 0
                ? pageSlidesList
                : coverSlidesList
            }
            transitionStyle={galleryTransitionStyle}
            transitionDurationMs={galleryTransitionMs}
            slideIntervalSeconds={gallerySlideSeconds}
            fallbackAdjust={pageBgAdj}
            altLabel="Page Wallpaper"
          />
        )}
        <div
          className={`absolute inset-0 z-20 ${
            settings.pageVideoUrl?.trim() ? '' : blurClass
          }`}
          style={{
            backgroundColor: `rgba(${activeVeilRgb}, ${(overlayOpacity / 100).toFixed(2)})`,
          }}
        />
      </div>

      {/* TOP FLOATING GLASS NAVIGATION — ARCHETYPE-ADAPTIVE */}
      <header
        className={`fixed top-0 inset-x-0 z-40 backdrop-blur-xl transition-all ${
          layoutArchetype === 'NUSANTARA_HERITAGE'
            ? 'bg-[#fdf8f0]/95 border-b-2 border-double border-[#C89D54] shadow-[0_4px_25px_rgba(139,90,43,0.12)]'
            : layoutArchetype === 'POLAROID_MAGAZINE'
            ? 'bg-[#F7F3EE]/95 border-b border-stone-300/90 shadow-2xs'
            : layoutArchetype === 'BOTANICAL_AIRY'
            ? 'bg-[#F6FAF7]/90 border-b border-emerald-200/70 shadow-2xs'
            : layoutArchetype === 'MODERN_BENTO'
            ? 'bg-white/95 border-b border-stone-200/95 shadow-2xs'
            : 'bg-white/85 border-b border-[#D4AF37]/25 shadow-[0_4px_25px_rgba(180,150,100,0.08)]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <WeddingRingsIcon
                className="w-7 h-7 sm:w-8 sm:h-8"
                logoUrl={(settings as any).brandLogoUrl}
              />
            </div>
            <div className="min-w-0 truncate">
              <p
                className={`font-editorial text-sm sm:text-base font-bold truncate ${
                  layoutArchetype === 'NUSANTARA_HERITAGE'
                    ? 'text-[#6b4226]'
                    : 'text-stone-900'
                }`}
              >
                {displayTitleShort}
              </p>
              <p className="hidden sm:block text-[10px] text-[#9A742B] font-medium truncate">
                {(settings as any).whiteLabelBrandName?.trim() || 'MEPlan'} &bull; {localizedPrimaryDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            {/* Button 1: Individual Play/Pause Pill with Spinning Vinyl & Equalizer Bars */}
            <button
              type="button"
              onClick={handleToggleMusic}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-[#D4AF37]/45 bg-white/90 shadow-2xs text-xs font-bold transition-all ${
                isPlayingMusic
                  ? 'bg-[#FAF3E3] text-[#8B6914]'
                  : 'text-stone-600 hover:bg-stone-50'
              }`}
              title={
                isPlayingMusic
                  ? lang === 'ID'
                    ? 'Jeda Musik'
                    : 'Pause Music'
                  : lang === 'ID'
                  ? 'Putar Musik'
                  : 'Play Music'
              }
            >
              {isPlayingMusic ? (
                <span className="relative inline-flex items-center justify-center w-4 h-4 rounded-full bg-gradient-to-br from-[#D4AF37] via-[#8B6914] to-stone-900 animate-spin-vinyl shrink-0 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FAF3E3]" />
                </span>
              ) : (
                <Play className="w-3.5 h-3.5 text-[#B68D40]" />
              )}
              <span className="hidden sm:inline max-w-[130px] truncate">
                {currentTrack?.title ||
                  settings.musicTitle ||
                  (lang === 'ID' ? 'Musik' : 'Music')}
              </span>
              {isPlayingMusic && (
                <span
                  aria-hidden="true"
                  className="inline-flex items-end gap-0.5 h-3 ml-0.5 shrink-0"
                >
                  <span className="w-0.5 h-3 rounded-full bg-[#B68D40] animate-eq-1" />
                  <span className="w-0.5 h-3 rounded-full bg-[#D4AF37] animate-eq-2" />
                  <span className="w-0.5 h-3 rounded-full bg-[#9A742B] animate-eq-3" />
                </span>
              )}
            </button>

            {/* Button 2: Individual Playlist & Volume Pill */}
            <button
              type="button"
              onClick={() => setIsMusicPopoverOpen((v) => !v)}
              className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full border border-[#D4AF37]/45 text-xs font-bold shadow-2xs transition-all ${
                isMusicPopoverOpen
                  ? 'bg-[#B68D40] text-white'
                  : 'bg-white/90 hover:bg-[#FAF3E3] text-[#8B6914]'
              }`}
              title={
                lang === 'ID'
                  ? 'Buka Daftar Lagu & Pengaturan Volume'
                  : 'Open Playlist & Volume Settings'
              }
            >
              <ListMusic className="w-3.5 h-3.5" />
              <span className="text-[10px] font-extrabold">{playlist.length}</span>
            </button>

            {/* Popover: Playlist, Play/Pause, Next/Prev & Volume Control */}
            {isMusicPopoverOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl bg-white border-2 border-[#D4AF37] shadow-[0_20px_50px_rgba(0,0,0,0.28)] p-3.5 z-50 text-left"
                style={{ backgroundColor: '#FFFFFF' }}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200 bg-white">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A742B]">
                      {lang === 'ID'
                        ? 'Pemutar Musik & Daftar Lagu'
                        : 'Music Player & Playlist'}
                    </p>
                    <p className="text-xs font-bold text-stone-900 truncate">
                      {currentTrack?.title ||
                        settings.musicTitle ||
                        (lang === 'ID' ? 'Belum ada lagu' : 'No track selected')}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {currentTrack?.artist || settings.musicArtist || 'Instrumental'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMusicPopoverOpen(false)}
                    className="p-1.5 rounded-lg bg-stone-100 text-stone-500 hover:text-stone-800 hover:bg-stone-200 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Official Spotify / YouTube External Embed Player (when configured) */}
                {externalEmbed.embedUrl && (
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between gap-1.5 mb-1.5 px-0.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                        {lang === 'ID'
                          ? `Koneksi Resmi ${externalEmbed.provider}`
                          : `Official ${externalEmbed.provider} Player`}
                      </span>
                      {settings.musicExternalUrl && (
                        <a
                          href={settings.musicExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B68D40] hover:underline"
                        >
                          <span>
                            {lang === 'ID' ? 'Buka Aplikasi' : 'Open App'}
                          </span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                    <iframe
                      src={externalEmbed.embedUrl}
                      title={`Official ${externalEmbed.provider} Embed Player`}
                      width="100%"
                      height={externalEmbed.provider === 'SPOTIFY' ? 152 : 160}
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                      className="rounded-xl border border-[#D4AF37]/40 mb-2.5"
                    />
                  </div>
                )}

                {/* Transport Controls: Prev / Play-Pause / Next */}
                <div className="flex items-center justify-center gap-3 py-2.5 bg-white">
                  <button
                    type="button"
                    onClick={() => weddingMusicPlayer.prevTrack()}
                    disabled={playlist.length <= 1}
                    className="p-2 rounded-full border border-stone-200 bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 disabled:opacity-40 transition-all"
                    title={lang === 'ID' ? 'Lagu Sebelumnya' : 'Previous Track'}
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMusic}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-all"
                  >
                    {isPlayingMusic ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />{' '}
                        {lang === 'ID' ? 'Jeda' : 'Pause'}
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />{' '}
                        {lang === 'ID' ? 'Putar' : 'Play'}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => weddingMusicPlayer.nextTrack()}
                    disabled={playlist.length <= 1}
                    className="p-2 rounded-full border border-stone-200 bg-[#FAF8F5] hover:bg-[#FAF3E3] text-stone-700 disabled:opacity-40 transition-all"
                    title={lang === 'ID' ? 'Lagu Berikutnya' : 'Next Track'}
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Volume Control */}
                <div className="bg-[#FAF8F5] rounded-xl p-2.5 border border-stone-200 mb-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-stone-700 mb-1">
                    <button
                      type="button"
                      onClick={() => weddingMusicPlayer.toggleMute()}
                      className="inline-flex items-center gap-1 text-[#8B6914] hover:underline"
                    >
                      {isMusicMuted || musicVolume === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#B68D40]" />
                      )}
                      <span>
                        {isMusicMuted
                          ? lang === 'ID'
                            ? 'Senyap'
                            : 'Muted'
                          : 'Volume'}
                      </span>
                    </button>
                    <span className="text-[11px] font-extrabold text-[#8B6914]">
                      {isMusicMuted ? '0%' : `${musicVolume}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={isMusicMuted ? 0 : musicVolume}
                    onChange={(e) =>
                      weddingMusicPlayer.setVolume(parseInt(e.target.value, 10))
                    }
                    className="w-full accent-[#B68D40] cursor-pointer"
                  />
                </div>

                {/* Track List */}
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 bg-white">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500 px-1">
                    {lang === 'ID'
                      ? `Daftar Lagu (${playlist.length})`
                      : `Tracklist (${playlist.length})`}
                  </p>
                  {playlist.map((track, idx) => {
                    const isCurrent = currentTrack?.id === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => weddingMusicPlayer.playTrack(track.id)}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-all border ${
                          isCurrent
                            ? 'bg-[#FAF3E3] border-[#D4AF37] text-[#8B6914] font-bold shadow-2xs'
                            : 'bg-[#FAF8F5] border-stone-200/80 hover:bg-[#FAF3E3]/60 text-stone-800'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-[10px] font-mono text-stone-500 w-4 shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{track.title}</p>
                            <p className="text-[10px] text-stone-500 truncate">
                              {track.artist}
                            </p>
                          </div>
                        </div>
                        {isCurrent && isPlayingMusic ? (
                          <Music className="w-3.5 h-3.5 text-[#B68D40] animate-pulse shrink-0" />
                        ) : (
                          <Play className="w-3 h-3 text-stone-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 pt-2 border-t border-stone-200/80 text-[9.5px] leading-snug text-stone-500">
                  {lang === 'ID' ? (
                    <>
                      <span className="font-bold text-[#8B6914]">Info Musik:</span> Lagu bawaan menggunakan instrumen <span className="font-semibold">NCS (NoCopyrightSounds)</span> bebas royalti. Penggunaan lagu kustom merupakan pilihan &amp; tanggung jawab penyelenggara acara.
                    </>
                  ) : (
                    <>
                      <span className="font-bold text-[#8B6914]">Music Info:</span> Default tracks use royalty-free <span className="font-semibold">NCS (NoCopyrightSounds)</span> instrumentals. Custom audio tracks are the sole choice and responsibility of the event host.
                    </>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ID' ? 'EN' : 'ID'))}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/90 hover:bg-[#FAF3E3] border border-[#D4AF37]/45 text-[11px] sm:text-xs font-bold text-[#8B6914] transition-all shadow-2xs"
              title={
                lang === 'ID'
                  ? 'Ganti Bahasa (Bahasa Indonesia / Inggris)'
                  : 'Switch Language (Indonesian / English)'
              }
            >
              <Globe className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
              <span>{lang}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                weddingMusicPlayer.stop();
                setIsPlayingMusic(false);
                onOpenAdminPortal();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-[#FAF3E3] border border-[#D4AF37]/35 text-xs font-bold text-stone-700 hover:text-[#8B6914] transition-all shadow-2xs"
              title={
                isAdminLoggedIn
                  ? lang === 'ID'
                    ? 'Buka Ruang Kerja Planner'
                    : 'Open Planner Workspace'
                  : lang === 'ID'
                  ? 'Masuk ke Portal Planner'
                  : 'Sign In to Planner Portal'
              }
            >
              <Lock className="w-3.5 h-3.5 text-[#B68D40]" />
              <span className="hidden sm:inline">Planner</span>
            </button>
          </div>
        </div>
      </header>

      {/* HERO PREWEDDING BANNER & LIVE COUNTDOWN — 5 CLASSIC ARCHETYPES OR INTERACTIVE 3D CINEMA FLYTHROUGH */}
      {isCinema3DActive && activeCinema3DWorld ? (
        <Invitation3DFlythrough
          settings={settings}
          lang={lang}
          world={activeCinema3DWorld}
          editorialTopHeaderLabel={editorialTopHeaderLabel}
          displayTitleShort={displayTitleShort}
          displayTitleFull={displayTitleFull}
          guestDisplayName={heroGuestDisplayName}
          guestInstitution={hasCustomGuestInstitution ? guestRawInstitution : undefined}
          guestLocationLabel={guestLocationLabel}
          localizedPrimaryDate={localizedPrimaryDate}
          countdown={countdown}
          visibleEvents={visibleEvents}
          loveStory={effectiveLoveStory}
          galleryPhotos={effectiveGalleryPhotos}
          groomPhotoUrl={settings.groomPhotoUrl || ''}
          bridePhotoUrl={settings.bridePhotoUrl || ''}
          heroPhotoUrl={storyHeroPhotoUrl}
          showSecondProfile={hasSecondProfile}
          quoteVerse={settings.quoteVerse}
          quoteSource={settings.quoteSource}
          openingText={settings.invitationOpeningText}
          closingText={settings.invitationClosingText}
          googleCalendarUrl={googleCalendarUrl}
          onJumpToInteractive={() => {
            const target =
              document.getElementById('rsvp') ||
              document.getElementById('story-instagram');
            target?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSwitchToClassicMode={() => {
            setIsClassicOverrideFor3D(true);
            setIsCinema3DStageInView(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCinema3DInViewChange={setIsCinema3DStageInView}
        />
      ) : (
        <>
          {isCinema3DTheme && (
            <div className="relative z-20 pt-3 px-4 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setIsClassicOverrideFor3D(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-stone-950 text-[#F9E8BE] border border-[#D4AF37]/60 text-xs font-extrabold shadow-lg hover:scale-[1.02] transition-all cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>
                  {lang === 'ID'
                    ? 'Kembali ke Mode Undangan 3D Cinema'
                    : 'Return to 3D Cinema Invitation'}
                </span>
              </button>
            </div>
          )}
      <section
        id="pembuka"
        className="relative z-10 overflow-hidden pt-4 sm:pt-8 pb-10 sm:pb-14 px-3 sm:px-4"
      >
        <div className="max-w-5xl mx-auto">
          {layoutArchetype === 'NUSANTARA_HERITAGE' ? (
            /* ============================================================================
               A. NUSANTARA_HERITAGE (CULTURE: JAVANESE / WAYANG / SUNDANESE)
               Kraton Batik Parchment Hero + Top Royal Serif Names + Gunungan Arch Medallion
               ============================================================================ */
            <div className="inv-reveal inv-reveal-up relative overflow-hidden rounded-3xl sm:rounded-[2.5rem] bg-[radial-gradient(ellipse_at_top,_#f0d8b8,_#fdf8f0_70%)] border-y-4 border-double border-[#C89D54] border-x-2 border-x-[#C89D54]/80 py-10 sm:py-14 px-5 sm:px-12 text-center shadow-[0_25px_70px_rgba(139,90,43,0.18)]">
              <NusantaraGoldCornerBracket position="top-left" />
              <NusantaraGoldCornerBracket position="top-right" />
              <NusantaraGoldCornerBracket position="bottom-left" />
              <NusantaraGoldCornerBracket position="bottom-right" />

              <div className="relative z-20 max-w-3xl mx-auto">
                {/* 1. Top Javanese Aksara & Gunungan/Carving Crest */}
                <p className="text-sm sm:text-base font-serif text-[#8b5a2b] tracking-[0.22em] mb-1.5">
                  ꧋ ꧁༺ ꦩꦠꦸꦂꦤꦸꦮꦸꦤ꧀ ༻꧂ ꧋
                </p>
                <NusantaraCarvingOrnament position="top" className="mb-3" />

                {/* 2. Event Title in Spaced Uppercase Serif */}
                <p className="text-[11px] sm:text-xs font-serif font-extrabold uppercase tracking-[0.32em] text-[#8b5a2b] mb-3">
                  {isWeddingEvent
                    ? lang === 'ID'
                      ? 'PAWIWAHAN AGENG • UNDANGAN PERNIKAHAN'
                      : 'ROYAL HERITAGE • THE WEDDING OF'
                    : sanitizedHeroBadge}
                </p>

                {/* 3. Couple / Host Short Names in Grand Javanese Royal Gold Serif at the Top */}
                <h1 className="text-4xl sm:text-6xl font-editorial italic font-bold text-[#6b4226] tracking-wide leading-tight mb-2 break-words">
                  <MotionWords text={displayTitleShort} delay={0.55} stagger={0.075} disabled={!isMotionActive} />
                </h1>
                {displayTitleFull !== displayTitleShort && (
                  <p className="text-xs sm:text-sm font-semibold text-[#8b5a2b]/90 mb-3 break-words">
                    {displayTitleFull}
                  </p>
                )}

                {/* Personalized Kraton Guest Badge */}
                <div className="mb-4">
                  <div className="inline-block px-5 py-2.5 rounded-2xl bg-[#fdf8f0]/90 border border-[#C89D54] shadow-2xs">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-[#8b5a2b] font-semibold">
                      {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                    </p>
                    <p className="text-sm sm:text-base font-bold text-[#6b4226] mt-0.5">
                      {heroGuestDisplayName}
                    </p>
                    {hasCustomGuestInstitution && (
                      <p className="text-[11px] sm:text-xs font-normal italic text-[#6b4226]/75 mt-0.5">
                        {guestRawInstitution}
                      </p>
                    )}
                    <p className="text-[10px] sm:text-[11px] font-normal text-[#6b4226]/60 mt-0.5">
                      {guestLocationLabel}
                    </p>
                  </div>
                </div>

                <NusantaraCarvingOrnament position="bottom" className="mb-6" />

                {/* 4. Centerpiece Javanese Gunungan / Arch Portrait Medallion */}
                {(Boolean(heroFeatureImageUrl) ||
                  heroSlidesList.length > 0 ||
                  Boolean(settings.heroVideoUrl?.trim())) && (
                  <div className="max-w-xs sm:max-w-sm mx-auto my-6 aspect-[4/5] rounded-t-full rounded-b-2xl overflow-hidden border-4 border-double border-[#C89D54] shadow-xl relative bg-[#f5e9d6]">
                    {settings.heroVideoUrl?.trim() ? (
                      <AdaptiveVideoLayer
                        videoUrl={settings.heroVideoUrl}
                        posterUrl={heroFeatureImageUrl}
                        focusY={videoFocusY}
                        desktopMode={videoDesktopMode}
                      />
                    ) : (
                      <BackgroundSlideshowLayer
                        slides={heroSlidesList}
                        transitionStyle={galleryTransitionStyle}
                        transitionDurationMs={galleryTransitionMs}
                        slideIntervalSeconds={gallerySlideSeconds}
                        fallbackAdjust={heroAdj}
                        altLabel="Nusantara Gunungan Medallion"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-20 z-10 bg-gradient-to-t from-[#6b4226]/55 to-transparent pointer-events-none" />
                  </div>
                )}

                <p className="max-w-2xl mx-auto text-xs sm:text-base text-[#6b4226]/90 leading-relaxed mb-6">
                  {localizedOpeningText}
                </p>

                {/* 5. Traditional Date & Venue Plaque */}
                <div className="bg-[#f5e9d6] border border-[#d5be97] rounded-2xl p-4 sm:p-5 max-w-lg mx-auto mb-8 shadow-sm">
                  <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.25em] text-[#8b5a2b] mb-1">
                    {lang === 'ID' ? 'Wanci & Sasana Pawiwahan' : 'Sacred Date & Venue'}
                  </p>
                  <p className="font-editorial text-base sm:text-xl font-bold text-[#6b4226]">
                    {localizedPrimaryDate}
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-[#8b5a2b] mt-1">
                    {mainScheduleEvent?.venue ||
                      activeCountdownEvent?.venue ||
                      settings.event2Venue}
                  </p>
                </div>

                {/* Kraton Countdown */}
                {activeCountdownEvent && (
                  <div className="max-w-xl mx-auto mb-8 space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-[#f5e9d6] border border-[#C89D54] text-[#6b4226] text-[10px] sm:text-xs font-bold">
                      <Clock className="w-3.5 h-3.5 text-[#8b5a2b]" />
                      <span>{countdownLabel}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
                      {[
                        { label: lang === 'ID' ? 'Hari' : 'Days', value: countdown.days },
                        { label: lang === 'ID' ? 'Jam' : 'Hours', value: countdown.hours },
                        { label: lang === 'ID' ? 'Menit' : 'Minutes', value: countdown.minutes },
                        { label: lang === 'ID' ? 'Detik' : 'Seconds', value: countdown.seconds },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl bg-[#fdf8f0] border-2 border-[#C89D54] outline outline-1 outline-offset-2 outline-[#8b5a2b]/30 p-2.5 sm:p-4 shadow-md"
                        >
                          <div className="font-editorial text-xl sm:text-4xl font-bold text-[#6b4226]">
                            {String(item.value).padStart(2, '0')}
                          </div>
                          <div className="text-[10px] sm:text-xs uppercase tracking-widest text-[#8b5a2b] font-semibold mt-0.5">
                            {item.label}
                          </div>
                        </div>
                      ))}
                    </div>
                    {settings.showSaveToCalendarButton !== false && (
                      <div className="pt-2 flex justify-center">
                        <a
                          href={googleCalendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 py-1 text-[#6b4226] hover:text-[#4e2f1a] text-xs font-bold underline-offset-4 hover:underline transition-colors"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#8b5a2b]" />
                          <span>{lang === 'ID' ? 'Simpan ke Kalender' : 'Save to Calendar'}</span>
                          <ExternalLink className="w-3 h-3 text-[#8b5a2b]" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {settings.showQuoteSection !== false && localizedQuote.verse && (
                  <div className="max-w-2xl mx-auto rounded-2xl bg-[#f5e9d6]/90 border-2 border-[#C89D54]/80 p-5 sm:p-7 shadow-2xs">
                    <p className="font-editorial italic text-xs sm:text-base text-[#6b4226] leading-relaxed mb-2">
                      &ldquo;{localizedQuote.verse}&rdquo;
                    </p>
                    {localizedQuote.source && (
                      <p className="text-[11px] sm:text-xs font-bold tracking-widest uppercase text-[#8b5a2b]">
                        — {localizedQuote.source} —
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : layoutArchetype === 'MODERN_BENTO' ? (
            /* ============================================================================
               B. MODERN_BENTO (VISUAL JOURNEY / EXECUTIVE SUMMIT / CUM LAUDE)
               Desktop Split-Screen 12-Col Hero (Left 7 Cols Cinema Photo + Right 5 Cols Editorial Bento)
               ============================================================================ */
            <div className="inv-reveal inv-reveal-up grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-lg">
              {/* Left 7 Cols: Full-Height Cinema Photo with Overlaid Names & Date at Bottom-Left */}
              <div className="lg:col-span-7 min-h-[420px] lg:min-h-[560px] relative flex flex-col justify-end p-6 sm:p-10 text-left overflow-hidden bg-stone-900">
                <div className="absolute inset-0 w-full h-full">
                  {settings.heroVideoUrl?.trim() ? (
                    <AdaptiveVideoLayer
                      videoUrl={settings.heroVideoUrl}
                      posterUrl={heroFeatureImageUrl}
                      focusY={videoFocusY}
                      desktopMode={videoDesktopMode}
                    />
                  ) : heroSlidesList.length > 0 ? (
                    <BackgroundSlideshowLayer
                      slides={heroSlidesList}
                      transitionStyle={galleryTransitionStyle}
                      transitionDurationMs={galleryTransitionMs}
                      slideIntervalSeconds={gallerySlideSeconds}
                      fallbackAdjust={heroAdj}
                      altLabel="Modern Bento Split-Screen Hero"
                    />
                  ) : (
                    <img
                      src={heroFeatureImageUrl}
                      alt={displayTitleFull}
                      className="absolute inset-0 w-full h-full object-cover object-center"
                    />
                  )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-900/35 to-transparent pointer-events-none z-10" />

                <div className="relative z-20 max-w-xl">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/35 text-white text-[10px] font-bold tracking-[0.22em] uppercase mb-3">
                    <EventCrestIcon eventType={eventType} className="w-3.5 h-3.5 text-[#F3D77D]" />
                    <span>{sanitizedHeroBadge}</span>
                  </span>

                  <h1 className="font-editorial italic text-3xl sm:text-5xl font-bold text-white drop-shadow-md tracking-wide leading-tight mb-1.5 break-words">
                    <MotionWords text={displayTitleShort} delay={0.55} stagger={0.075} disabled={!isMotionActive} />
                  </h1>
                  {displayTitleFull !== displayTitleShort && (
                    <p className="text-xs sm:text-sm font-medium text-white/85 mb-3 break-words">
                      {displayTitleFull}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/25 text-white/95 text-xs font-semibold">
                      <Calendar className="w-3.5 h-3.5 text-[#F3D77D] shrink-0" />
                      <span>{localizedPrimaryDate}</span>
                    </div>
                    <div className="inline-flex flex-wrap items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/25 text-white text-xs sm:text-sm font-bold">
                      <span className="text-[10px] uppercase tracking-wider text-[#FAF3E3]">
                        {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                      </span>
                      <span>{heroGuestDisplayName}</span>
                      {hasCustomGuestInstitution && (
                        <span className="text-[10px] sm:text-xs font-normal italic text-white/75">
                          • {guestRawInstitution}
                        </span>
                      )}
                      <span className="text-[10px] sm:text-[11px] font-normal text-white/65">
                        • {guestLocationLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Clean White Editorial Column */}
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between bg-white text-left space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200/80">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                      <EventCrestIcon eventType={eventType} className="w-3.5 h-3.5 text-[#B68D40]" />
                      <span>{sanitizedHeroBadge}</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold text-stone-400 uppercase tracking-widest">
                      {initialsMonogram}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mb-5">
                    {localizedOpeningText}
                  </p>

                  {/* 4-Box Bento Countdown */}
                  {activeCountdownEvent && (
                    <div className="space-y-2.5 mb-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#9A742B] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{countdownLabel}</span>
                        </span>
                        {settings.showSaveToCalendarButton !== false && (
                          <a
                            href={googleCalendarUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] font-bold text-[#8B6914] hover:underline inline-flex items-center gap-1"
                          >
                            <span>{lang === 'ID' ? 'Simpan Kalender' : 'Save Date'}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { label: lang === 'ID' ? 'Hari' : 'Days', value: countdown.days },
                          { label: lang === 'ID' ? 'Jam' : 'Hours', value: countdown.hours },
                          { label: lang === 'ID' ? 'Menit' : 'Minutes', value: countdown.minutes },
                          { label: lang === 'ID' ? 'Detik' : 'Seconds', value: countdown.seconds },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="rounded-2xl bg-[#FAF8F5] border border-stone-200/95 border-b-2 border-b-[#D4AF37]/60 p-2.5 text-center shadow-2xs"
                          >
                            <div className="font-editorial text-lg sm:text-2xl font-bold text-[#9A742B]">
                              {String(item.value).padStart(2, '0')}
                            </div>
                            <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                              {item.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Primary Venue Card */}
                  <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/90 p-3.5 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/45 flex items-center justify-center text-[#8B6914] shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#9A742B]">
                        {lang === 'ID' ? 'Lokasi Utama' : 'Primary Venue'}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-stone-900 truncate mt-0.5">
                        {mainScheduleEvent?.venue ||
                          activeCountdownEvent?.venue ||
                          settings.event2Venue}
                      </p>
                      <p className="text-[11px] text-stone-600 line-clamp-1">
                        {mainScheduleEvent?.address ||
                          activeCountdownEvent?.address ||
                          settings.event2Address}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Quote in Right Bento Column */}
                {settings.showQuoteSection !== false && localizedQuote.verse && (
                  <div className="rounded-2xl bg-[#FAF6EE]/95 border border-[#D4AF37]/35 p-4">
                    <p className="font-editorial italic text-xs text-stone-700 leading-relaxed mb-1.5">
                      &ldquo;{localizedQuote.verse}&rdquo;
                    </p>
                    {localizedQuote.source && (
                      <p className="text-[10px] font-bold tracking-widest uppercase text-[#9A742B]">
                        — {localizedQuote.source}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : layoutArchetype === 'POLAROID_MAGAZINE' ? (
            /* ============================================================================
               C. POLAROID_MAGAZINE (TIMELESS SNAPSHOT / SNAP PHOTO / PHOTOVIT / PEPPY)
               Editorial Magazine / Scrapbook Collage Hero + Headline ABOVE Tilted Polaroid
               ============================================================================ */
            <div className="inv-reveal inv-reveal-up bg-[#F7F3EE] p-6 sm:p-10 rounded-3xl border border-stone-200/90 shadow-[0_22px_60px_rgba(28,25,23,0.12)] text-center relative overflow-hidden">
              {/* Top Magazine Masthead Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b-2 border-stone-900/15">
                <span className="text-[10px] sm:text-xs font-mono font-extrabold uppercase tracking-[0.22em] text-stone-700">
                  {lang === 'ID' ? 'EDISI NO. 01' : 'ISSUE NO. 01'} &bull;{' '}
                  {sanitizedHeroBadge}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border-2 border-dashed border-[#8B6914]/70 bg-white text-[#8B6914] text-[10px] sm:text-xs font-mono font-extrabold uppercase tracking-widest rotate-1 shadow-2xs">
                  <Calendar className="w-3 h-3 text-[#B68D40]" />
                  <span>{localizedPrimaryDate}</span>
                </span>
              </div>

              {/* Large Editorial Magazine Headline ABOVE the Photo */}
              <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.35em] text-[#8B6914] mb-2">
                {lang === 'ID' ? 'EDISI SPESIAL PERAYAAN' : 'THE CELEBRATION OF'}
              </p>
              <h1 className="max-w-3xl mx-auto font-editorial text-4xl sm:text-6xl font-bold text-stone-900 tracking-tight uppercase leading-tight mb-2 break-words">
                <MotionWords text={displayTitleShort} delay={0.55} stagger={0.075} disabled={!isMotionActive} />
              </h1>
              {displayTitleFull !== displayTitleShort && (
                <p className="text-xs sm:text-sm font-semibold text-stone-600 mb-3 break-words">
                  {displayTitleFull}
                </p>
              )}
              <div className="mb-4">
                <div className="inline-block px-5 py-2.5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs">
                  <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#8B6914] font-bold">
                    {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-stone-900 mt-0.5">
                    {heroGuestDisplayName}
                  </p>
                  {hasCustomGuestInstitution && (
                    <p className="text-[11px] sm:text-xs font-normal italic text-stone-900/75 mt-0.5">
                      {guestRawInstitution}
                    </p>
                  )}
                  <p className="text-[10px] sm:text-[11px] font-normal text-stone-900/60 mt-0.5">
                    {guestLocationLabel}
                  </p>
                </div>
              </div>

              {/* Centerpiece Tilted Polaroid Photo Frame */}
              {(Boolean(heroFeatureImageUrl) ||
                heroSlidesList.length > 0 ||
                Boolean(settings.heroVideoUrl?.trim())) && (
                <div className="max-w-md mx-auto my-6 bg-white p-3.5 sm:p-4 pb-10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.12)] border border-stone-200 rotate-[-1.5deg] relative z-20">
                  <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#FAF8F5]">
                    {settings.heroVideoUrl?.trim() ? (
                      <AdaptiveVideoLayer
                        videoUrl={settings.heroVideoUrl}
                        posterUrl={heroFeatureImageUrl}
                        focusY={videoFocusY}
                        desktopMode={videoDesktopMode}
                      />
                    ) : (
                      <BackgroundSlideshowLayer
                        slides={heroSlidesList}
                        transitionStyle={galleryTransitionStyle}
                        transitionDurationMs={galleryTransitionMs}
                        slideIntervalSeconds={gallerySlideSeconds}
                        fallbackAdjust={heroAdj}
                        altLabel="Polaroid Magazine Snapshot"
                      />
                    )}
                  </div>
                  <div className="pt-4 px-2 flex items-center justify-between gap-2">
                    <p className="font-script text-2xl sm:text-3xl text-[#8B6914] leading-none">
                      {displayTitleShort}
                    </p>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-stone-500">
                      {mainScheduleEvent?.venue ||
                        activeCountdownEvent?.venue ||
                        settings.event2Venue}
                    </span>
                  </div>
                </div>
              )}

              <p className="max-w-2xl mx-auto text-xs sm:text-base text-stone-600 leading-relaxed mt-6 mb-8">
                {localizedOpeningText}
              </p>

              {/* Polaroid Capsule Countdown */}
              {activeCountdownEvent && (
                <div className="max-w-xl mx-auto mb-8 space-y-4">
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white border border-stone-300 text-stone-800 text-[10px] sm:text-xs font-bold">
                    <Clock className="w-3.5 h-3.5 text-[#B68D40]" />
                    <span>{countdownLabel}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
                    {[
                      { label: lang === 'ID' ? 'Hari' : 'Days', value: countdown.days },
                      { label: lang === 'ID' ? 'Jam' : 'Hours', value: countdown.hours },
                      { label: lang === 'ID' ? 'Menit' : 'Minutes', value: countdown.minutes },
                      { label: lang === 'ID' ? 'Detik' : 'Seconds', value: countdown.seconds },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-full bg-white border-2 border-stone-200/90 py-3 sm:py-4 px-2 shadow-md"
                      >
                        <div className="font-editorial text-xl sm:text-4xl font-bold text-stone-900">
                          {String(item.value).padStart(2, '0')}
                        </div>
                        <div className="text-[10px] sm:text-xs uppercase tracking-widest text-stone-500 font-semibold mt-0.5">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  {settings.showSaveToCalendarButton !== false && (
                    <div className="pt-2 flex justify-center">
                      <a
                        href={googleCalendarUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 py-1 text-stone-800 hover:text-[#8B6914] text-xs font-bold underline-offset-4 hover:underline transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#B68D40]" />
                        <span>{lang === 'ID' ? 'Simpan ke Kalender' : 'Save to Calendar'}</span>
                        <ExternalLink className="w-3 h-3 text-[#B68D40]" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {settings.showQuoteSection !== false && localizedQuote.verse && (
                <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-stone-200 p-5 sm:p-7 shadow-2xs">
                  <p className="font-editorial italic text-xs sm:text-base text-stone-700 leading-relaxed mb-2">
                    &ldquo;{localizedQuote.verse}&rdquo;
                  </p>
                  {localizedQuote.source && (
                    <p className="text-[11px] sm:text-xs font-bold tracking-widest uppercase text-[#9A742B]">
                      — {localizedQuote.source} —
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : layoutArchetype === 'BOTANICAL_AIRY' ? (
            /* ============================================================================
               D. BOTANICAL_AIRY (SEREIN / BLUBLOOM / MILDNESS / GARDEN PARTY)
               Pastel Watercolor & Tall Cathedral Arch Hero + Botanical Corner Sprigs
               ============================================================================ */
            <div className="inv-reveal inv-reveal-up relative overflow-hidden bg-gradient-to-b from-white via-[#F6FAF7] to-white p-6 sm:p-12 rounded-[2.5rem] border border-emerald-200/70 text-center shadow-[0_24px_65px_rgba(94,140,106,0.14)]">
              <FloralCornerOrnament position="top-left" enabled={showFloral} />
              <FloralCornerOrnament position="top-right" enabled={showFloral} />
              <FloralCornerOrnament position="bottom-left" enabled={showFloral} />
              <FloralCornerOrnament position="bottom-right" enabled={showFloral} />

              <div className="relative z-20 max-w-3xl mx-auto">
                {/* Soft Pastel Pill Badge at the Very Top */}
                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/90 border border-emerald-300/70 text-[#8B6914] text-[10px] sm:text-xs font-bold tracking-[0.22em] uppercase shadow-2xs mb-4">
                  <Sparkles className="w-3.5 h-3.5 text-[#B68D40]" />
                  <span>{sanitizedHeroBadge}</span>
                </div>

                {/* Couple Short Names in Romantic Script / Serif ABOVE Cathedral Arch */}
                <h1 className="max-w-3xl mx-auto font-editorial italic text-4xl sm:text-6xl font-bold text-stone-900 tracking-wide leading-tight mb-2 break-words">
                  <MotionWords text={displayTitleShort} delay={0.55} stagger={0.075} disabled={!isMotionActive} />
                </h1>
                {displayTitleFull !== displayTitleShort && (
                  <p className="text-xs sm:text-sm font-semibold text-stone-600 mb-3 break-words">
                    {displayTitleFull}
                  </p>
                )}
                <div className="mb-4">
                  <div className="inline-block px-5 py-2.5 rounded-2xl bg-white/95 border border-emerald-300/70 shadow-2xs">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-[#8B6914] font-semibold">
                      {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                    </p>
                    <p className="text-sm sm:text-base font-bold text-stone-900 mt-0.5">
                      {heroGuestDisplayName}
                    </p>
                    {hasCustomGuestInstitution && (
                      <p className="text-[11px] sm:text-xs font-normal italic text-stone-900/75 mt-0.5">
                        {guestRawInstitution}
                      </p>
                    )}
                    <p className="text-[10px] sm:text-[11px] font-normal text-stone-900/60 mt-0.5">
                      {guestLocationLabel}
                    </p>
                  </div>
                </div>

                {/* Tall Cathedral Arch Photo */}
                {(Boolean(heroFeatureImageUrl) ||
                  heroSlidesList.length > 0 ||
                  Boolean(settings.heroVideoUrl?.trim())) && (
                  <div className="relative max-w-xs sm:max-w-sm mx-auto my-6 aspect-[3/4] rounded-t-[10rem] rounded-b-3xl overflow-hidden border-4 border-white shadow-lg bg-[#FAF8F5]">
                    <BotanicalCornerSprig position="bottom-left" size="sm" enabled={showFloral} />
                    <BotanicalCornerSprig position="bottom-right" size="sm" enabled={showFloral} />
                    {settings.heroVideoUrl?.trim() ? (
                      <AdaptiveVideoLayer
                        videoUrl={settings.heroVideoUrl}
                        posterUrl={heroFeatureImageUrl}
                        focusY={videoFocusY}
                        desktopMode={videoDesktopMode}
                      />
                    ) : (
                      <BackgroundSlideshowLayer
                        slides={heroSlidesList}
                        transitionStyle={galleryTransitionStyle}
                        transitionDurationMs={galleryTransitionMs}
                        slideIntervalSeconds={gallerySlideSeconds}
                        fallbackAdjust={heroAdj}
                        altLabel="Botanical Cathedral Arch"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-20 z-10 bg-gradient-to-t from-white/80 to-transparent pointer-events-none" />
                  </div>
                )}

                <p className="max-w-2xl mx-auto text-xs sm:text-base text-stone-600 leading-relaxed mb-8">
                  {localizedOpeningText}
                </p>

                {/* Airy Pill Countdown */}
                {activeCountdownEvent && (
                  <div className="max-w-xl mx-auto mb-8 space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/90 border border-emerald-200/80 text-[#8B6914] text-[10px] sm:text-xs font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{countdownLabel}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
                      {[
                        { label: lang === 'ID' ? 'Hari' : 'Days', value: countdown.days },
                        { label: lang === 'ID' ? 'Jam' : 'Hours', value: countdown.hours },
                        { label: lang === 'ID' ? 'Menit' : 'Minutes', value: countdown.minutes },
                        { label: lang === 'ID' ? 'Detik' : 'Seconds', value: countdown.seconds },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-full bg-white/95 backdrop-blur-md border-2 border-white ring-1 ring-[#D4AF37]/35 py-3.5 sm:py-5 px-2 shadow-[0_10px_28px_rgba(94,140,106,0.12)]"
                        >
                          <div className="font-editorial text-xl sm:text-4xl font-bold text-[#9A742B]">
                            {String(item.value).padStart(2, '0')}
                          </div>
                          <div className="text-[10px] sm:text-xs uppercase tracking-widest text-stone-500 font-semibold mt-0.5">
                            {item.label}
                          </div>
                        </div>
                      ))}
                    </div>
                    {settings.showSaveToCalendarButton !== false && (
                      <div className="pt-2 flex justify-center">
                        <a
                          href={googleCalendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 py-1 text-[#8B6914] hover:text-[#6b4e0d] text-xs font-bold underline-offset-4 hover:underline transition-colors"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#B68D40]" />
                          <span>{lang === 'ID' ? 'Simpan ke Kalender' : 'Save to Calendar'}</span>
                          <ExternalLink className="w-3 h-3 text-[#B68D40]" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {settings.showQuoteSection !== false && localizedQuote.verse && (
                  <div className="max-w-2xl mx-auto rounded-3xl bg-white/90 border border-emerald-200/70 p-5 sm:p-7 shadow-2xs">
                    <p className="font-editorial italic text-xs sm:text-base text-stone-700 leading-relaxed mb-2">
                      &ldquo;{localizedQuote.verse}&rdquo;
                    </p>
                    {localizedQuote.source && (
                      <p className="text-[11px] sm:text-xs font-bold tracking-widest uppercase text-[#9A742B]">
                        — {localizedQuote.source} —
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ============================================================================
               E. EDITORIAL_CLASSIC (LIGHT LUXURY / CHAMPAGNE SYMPHONY / GOLDEN JUBILEE)
               Full-Bleed Dark-Overlay Editorial Cinema Hero (1:1 Match with Landing iPhone Mockup)
               + Clean Ivory Opening & Quote Card Below
               ============================================================================ */
            <div className="space-y-6">
              {/* 1. Flagship Full-Bleed Editorial Hero Card */}
              <div className="inv-reveal inv-reveal-up relative overflow-hidden rounded-[2.25rem] sm:rounded-[2.75rem] min-h-[540px] sm:min-h-[640px] bg-stone-950 border border-[#D4AF37]/40 shadow-[0_25px_70px_rgba(0,0,0,0.28)] flex flex-col justify-between p-6 sm:p-12 text-center text-white">
                <div className="absolute inset-0 w-full h-full">
                  {settings.heroVideoUrl?.trim() ? (
                    <AdaptiveVideoLayer
                      videoUrl={settings.heroVideoUrl}
                      posterUrl={heroFeatureImageUrl}
                      focusY={videoFocusY}
                      desktopMode={videoDesktopMode}
                    />
                  ) : heroSlidesList.length > 0 ? (
                    <BackgroundSlideshowLayer
                      slides={heroSlidesList}
                      transitionStyle={galleryTransitionStyle}
                      transitionDurationMs={galleryTransitionMs}
                      slideIntervalSeconds={gallerySlideSeconds}
                      fallbackAdjust={heroAdj}
                      altLabel="Editorial Classic Hero"
                    />
                  ) : (
                    heroFeatureImageUrl && (
                      <SmoothMediaImg
                        src={heroFeatureImageUrl}
                        alt={displayTitleShort}
                        darkSurface
                        className="absolute inset-0 w-full h-full object-cover object-center"
                        style={getPhotoAdjustStyle(heroAdj || coverAdj)}
                      />
                    )
                  )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-b from-stone-950/65 via-stone-950/45 to-stone-950/90 z-10 pointer-events-none" />

                {/* Top Uppercase Editorial Label */}
                <div className="relative z-20 pt-2">
                  <p className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-[#FAF3E3] font-semibold">
                    {editorialTopHeaderLabel}
                  </p>
                </div>

                {/* Center Editorial Content */}
                <div className="relative z-20 my-auto space-y-4 sm:space-y-5 max-w-2xl mx-auto py-6">
                  <h1 className="font-editorial italic text-4xl sm:text-6xl font-bold tracking-wide text-white drop-shadow-md leading-tight break-words">
                    <MotionWords text={displayTitleShort} delay={0.55} stagger={0.075} disabled={!isMotionActive} />
                  </h1>

                  <p className="text-xs sm:text-base text-white/90 font-medium tracking-wide">
                    {primaryEventOnlySubtitle ||
                      (localizedPrimaryDate
                        ? `${localizedPrimaryDate} • ${mainScheduleEvent?.venue || ''}`
                        : '')}
                  </p>

                  {/* 4 Frosted-Glass Live Countdown Boxes or Editorial Celebration Pill */}
                  {activeCountdownEvent &&
                    (countdown.days + countdown.hours + countdown.minutes + countdown.seconds > 0 ? (
                      <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5 pt-2 max-w-[280px] sm:max-w-[360px] mx-auto">
                        {[
                          {
                            val: countdown.days,
                            label: lang === 'ID' ? 'Hari' : 'Days',
                          },
                          {
                            val: countdown.hours,
                            label: lang === 'ID' ? 'Jam' : 'Hrs',
                          },
                          {
                            val: countdown.minutes,
                            label: lang === 'ID' ? 'Menit' : 'Min',
                          },
                          {
                            val: countdown.seconds,
                            label: lang === 'ID' ? 'Detik' : 'Sec',
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="rounded-2xl bg-stone-950/45 backdrop-blur-md border border-white/25 py-2.5 sm:py-3.5 px-1.5 text-center shadow-lg"
                          >
                            <div className="text-base sm:text-2xl font-extrabold text-white leading-none tabular-nums">
                              {String(item.val).padStart(2, '0')}
                            </div>
                            <div className="text-[10px] sm:text-xs text-[#FAF3E3] font-medium mt-1">
                              {item.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="pt-2">
                        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-stone-950/50 backdrop-blur-md border border-[#D4AF37]/50 text-[#FAF3E3] text-xs font-semibold tracking-wider uppercase shadow-md">
                          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>
                            {lang === 'ID'
                              ? 'Hari Bahagia Telah Tiba'
                              : 'The Celebration Has Begun'}
                          </span>
                        </span>
                      </div>
                    ))}

                  {/* Frosted-Glass Guest Box (Kepada Yth / To) */}
                  <div className="pt-2 flex justify-center">
                    <div className="inline-flex flex-col items-center max-w-full">
                      <div className="px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-2xl bg-stone-950/45 backdrop-blur-md border border-white/25 shadow-lg">
                        <p className="text-[10px] uppercase tracking-[0.22em] text-[#FAF3E3] font-semibold">
                          {lang === 'ID' ? 'Kepada Yth:' : 'To:'}
                        </p>
                        <p className="text-sm sm:text-base font-bold text-white mt-0.5 break-words">
                          {heroGuestDisplayName}
                        </p>
                        {hasCustomGuestInstitution && (
                          <p className="text-[11px] sm:text-xs font-normal italic text-white/80 mt-0.5 break-words">
                            {guestRawInstitution}
                          </p>
                        )}
                        <p className="text-[10px] sm:text-[11px] font-normal text-white/70 mt-0.5">
                          {guestLocationLabel}
                        </p>
                      </div>
                      {coverApology && coverApology !== '-' && (
                        <p className="w-0 min-w-full mt-1.5 text-[9px] sm:text-[9.5px] italic text-white/80 leading-snug text-center drop-shadow-xs">
                          {coverApology}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Date & Save to Calendar Pill */}
                <div className="relative z-20 pt-4 flex flex-col items-center gap-3">
                  <p className="text-[11px] sm:text-xs text-white/90 font-medium drop-shadow-xs">
                    {localizedPrimaryDate}
                    {mainScheduleEvent?.venue || activeCountdownEvent?.venue
                      ? ` • ${mainScheduleEvent?.venue || activeCountdownEvent?.venue}`
                      : ''}
                  </p>
                  {settings.showSaveToCalendarButton !== false && (
                    <a
                      href={googleCalendarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 py-1 text-[#F6E299] hover:text-white text-xs font-semibold tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] underline-offset-4 hover:underline transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#F3D77D]" />
                      <span>{lang === 'ID' ? 'Simpan ke Kalender' : 'Save to Calendar'}</span>
                      <ExternalLink className="w-3 h-3 text-[#F3D77D]" />
                    </a>
                  )}
                </div>
              </div>

              {/* 2. Clean Ivory Editorial Opening & Quote Card */}
              <div className="inv-reveal inv-reveal-up relative overflow-hidden rounded-3xl sm:rounded-[2.25rem] bg-[#FFFDF9] border border-[#D4AF37]/45 outline outline-1 -outline-offset-8 outline-[#D4AF37]/25 p-6 sm:p-10 text-center shadow-[0_18px_50px_rgba(160,130,85,0.14)]">
                <div className="relative z-20 max-w-3xl mx-auto">
                  <p className="text-[10px] sm:text-xs font-bold tracking-[0.25em] uppercase text-[#8B6914] mb-3">
                    {sanitizedHeroBadge}
                  </p>

                  {displayTitleFull !== displayTitleShort && (
                    <p className="font-editorial text-sm sm:text-lg font-bold text-stone-900 mb-3 break-words">
                      {displayTitleFull}
                    </p>
                  )}

                  <p className="max-w-2xl mx-auto text-xs sm:text-base text-stone-600 leading-relaxed mb-5">
                    {localizedOpeningText}
                  </p>

                  {settings.showQuoteSection !== false && localizedQuote.verse && (
                    <div className="max-w-2xl mx-auto rounded-2xl bg-[#FAF6EE]/95 border border-[#D4AF37]/35 p-5 sm:p-6 shadow-2xs">
                      <p className="font-editorial italic text-xs sm:text-base text-stone-700 leading-relaxed mb-2">
                        &ldquo;{localizedQuote.verse}&rdquo;
                      </p>
                      {localizedQuote.source && (
                        <p className="text-[11px] sm:text-xs font-bold tracking-widest uppercase text-[#9A742B]">
                          — {localizedQuote.source} —
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION: PROFIL MEMPELAI / HOST (ARCHETYPE-DISTINCT PROFILE CARDS) */}
      {settings.showCoupleSection !== false && (
        <section id="mempelai" className="relative z-10 py-10 sm:py-16 px-3 sm:px-4 max-w-5xl mx-auto">
          <MotionSectionArtDivider archetype={layoutArchetype} preset={motionStylePreset} />
          <EditorialSectionHeader
            badge={
              eventType === 'WEDDING'
                ? lang === 'ID'
                  ? 'Mempelai Berbahagia'
                  : 'The Happy Couple'
                : lang === 'ID'
                ? 'Profil Utama'
                : 'Featured Hosts'
            }
            title={profileTitle}
            archetype={layoutArchetype}
          />

          <div
            className={
              hasSecondProfile
                ? 'relative grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 md:gap-10 items-stretch'
                : 'relative max-w-lg mx-auto'
            }
          >
            {/* Primary Host / Groom Card */}
            <div
              className={`inv-reveal inv-reveal-up relative h-full min-w-0 overflow-hidden p-5 sm:p-8 flex flex-col justify-between transition-all ${
                layoutArchetype === 'NUSANTARA_HERITAGE'
                  ? 'rounded-3xl bg-[#fdf8f0]/95 border-2 border-[#C89D54] outline outline-1 outline-offset-4 outline-[#8b5a2b]/35 text-center items-center shadow-[0_18px_50px_rgba(139,90,43,0.15)]'
                  : layoutArchetype === 'MODERN_BENTO'
                  ? 'rounded-3xl bg-white border border-stone-200/95 text-center sm:text-left shadow-[0_18px_50px_rgba(40,75,122,0.10)]'
                  : layoutArchetype === 'POLAROID_MAGAZINE'
                  ? 'rounded-2xl bg-white border border-stone-200/95 text-center items-center shadow-[0_18px_45px_rgba(28,25,23,0.12)]'
                  : 'rounded-3xl bg-[#FFFDF9]/95 border border-[#E7DCC8] text-center items-center shadow-[0_18px_50px_rgba(175,145,95,0.12)]'
              }`}
            >
              <FloralCornerOrnament position="top-left" size="sm" enabled={showFloral} />
              <FloralCornerOrnament position="top-right" size="sm" enabled={showFloral} />

              {layoutArchetype === 'NUSANTARA_HERITAGE' && (
                <NusantaraCarvingOrnament position="top" className="mb-3" />
              )}

              {layoutArchetype === 'MODERN_BENTO' ? (
                /* MODERN BENTO: Horizontal / Editorial Magazine Profile Layout */
                <div className="w-full relative z-10 flex flex-col h-full justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200/80">
                      <span className="px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                        {localizedPrimaryRole}
                      </span>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-stone-400">
                        {lang === 'ID' ? 'PROFIL • 01' : 'PROFILE • 01'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                      {settings.showProfilePhotos !== false && (
                        <div className="w-36 h-44 sm:w-40 sm:h-48 rounded-2xl overflow-hidden border border-stone-200 shadow-md bg-stone-100 shrink-0 relative">
                          <SmoothMediaImg
                            src={settings.groomPhotoUrl}
                            alt={settings.groomFullName}
                            className="w-full h-full object-cover object-center"
                            style={getPhotoAdjustStyle(settings.photoAdjustments?.groomPhotoUrl)}
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 mb-1.5 leading-snug break-words">
                          {settings.groomFullName}
                        </h3>
                        {(settings.groomUnit || settings.groomOrigin) &&
                          (settings.groomUnit || settings.groomOrigin).trim() !== '-' && (
                            <p className="text-xs sm:text-sm text-[#9A742B] font-semibold mb-3">
                              {settings.groomUnit || settings.groomOrigin}
                            </p>
                          )}
                        {localizedGroomParents &&
                          localizedGroomParents.trim() !== '' &&
                          localizedGroomParents.trim() !== '-' && (
                            <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/90 p-3 text-xs text-stone-600 leading-relaxed">
                              {localizedGroomParents}
                            </div>
                          )}
                      </div>
                    </div>
                  </div>

                  {Boolean(
                    settings.groomUnit &&
                      settings.groomUnit.trim() !== '' &&
                      settings.groomOrigin &&
                      settings.groomOrigin.trim() !== '' &&
                      settings.groomOrigin.trim() !== '-'
                  ) && (
                    <div className="pt-3 mt-4 border-t border-stone-200/80 w-full flex items-center justify-center sm:justify-start gap-2 text-xs text-stone-500 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-[#B68D40]" />
                      <span>{settings.groomOrigin}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* POLAROID_MAGAZINE / NUSANTARA_HERITAGE / BOTANICAL_AIRY / EDITORIAL_CLASSIC */
                <>
                  <div className="flex flex-col items-center w-full relative z-10">
                    {settings.showProfilePhotos !== false && (
                      <div className="relative mb-5 sm:mb-6 shrink-0">
                        <FloralCornerOrnament
                          position="bottom-left"
                          size="sm"
                          className="-bottom-3 -left-6 opacity-90"
                          enabled={showFloral}
                        />
                        <FloralCornerOrnament
                          position="bottom-right"
                          size="sm"
                          className="-bottom-3 -right-6 opacity-90"
                          enabled={showFloral}
                        />
                        {layoutArchetype === 'POLAROID_MAGAZINE' ? (
                          <div className="w-44 sm:w-52 p-2.5 pb-4 bg-white rounded-2xl border border-stone-200 shadow-[0_14px_32px_rgba(28,25,23,0.14)] rotate-[-1deg]">
                            <div className="w-full aspect-[4/5] rounded-xl overflow-hidden bg-stone-100 relative">
                              <SmoothMediaImg
                                src={settings.groomPhotoUrl}
                                alt={settings.groomFullName}
                                className="w-full h-full object-cover object-center"
                                style={getPhotoAdjustStyle(
                                  settings.photoAdjustments?.groomPhotoUrl
                                )}
                              />
                            </div>
                            <div className="pt-2.5 px-1 flex items-center justify-between gap-1 border-b border-dashed border-stone-200/80 pb-1">
                              <span className="font-script text-xl sm:text-2xl text-[#8B6914] leading-none truncate">
                                {settings.groomNickname || settings.groomFullName}
                              </span>
                              <Camera className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`${
                              layoutArchetype === 'NUSANTARA_HERITAGE'
                                ? 'w-36 h-48 sm:w-48 sm:h-64 rounded-2xl border-2 border-[#8b5a2b]/65 outline outline-1 outline-offset-4 outline-[#C89D54] shadow-xl'
                                : effectiveFrameStyle === 'CIRCLE'
                                ? 'w-36 h-36 sm:w-48 sm:h-48 rounded-full border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                                : effectiveFrameStyle === 'EDITORIAL_RECT'
                                ? 'w-40 h-52 sm:w-52 sm:h-64 rounded-[2rem] border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                                : 'w-36 h-48 sm:w-48 sm:h-64 rounded-t-full rounded-b-3xl border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                            } overflow-hidden bg-stone-100 relative`}
                          >
                            <SmoothMediaImg
                              src={settings.groomPhotoUrl}
                              alt={settings.groomFullName}
                              className="w-full h-full object-cover object-center"
                              style={getPhotoAdjustStyle(
                                settings.photoAdjustments?.groomPhotoUrl
                              )}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    <span className="px-3.5 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[11px] font-bold uppercase tracking-wider mb-3.5 sm:mb-4">
                      {localizedPrimaryRole}
                    </span>
                    <h3 className="font-editorial text-xl sm:text-3xl font-bold text-stone-900 mb-2 sm:mb-2.5 leading-snug break-words">
                      {settings.groomFullName}
                    </h3>
                    {(settings.groomUnit || settings.groomOrigin) &&
                      (settings.groomUnit || settings.groomOrigin).trim() !== '-' && (
                        <p className="text-xs sm:text-sm text-[#9A742B] font-semibold mb-3.5 sm:mb-4 min-h-[1.25rem]">
                          {settings.groomUnit || settings.groomOrigin}
                        </p>
                      )}
                    {localizedGroomParents &&
                      localizedGroomParents.trim() !== '' &&
                      localizedGroomParents.trim() !== '-' && (
                        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mb-5">
                          {localizedGroomParents}
                        </p>
                      )}
                  </div>
                  {Boolean(
                    settings.groomUnit &&
                      settings.groomUnit.trim() !== '' &&
                      settings.groomOrigin &&
                      settings.groomOrigin.trim() !== '' &&
                      settings.groomOrigin.trim() !== '-'
                  ) && (
                    <div className="pt-3 border-t border-stone-200/80 w-full flex items-center justify-center gap-2 text-xs text-stone-500 font-medium mt-auto relative z-10">
                      <MapPin className="w-3.5 h-3.5 text-[#B68D40]" />
                      <span>{settings.groomOrigin}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {hasSecondProfile && (
              <>
                {/* Calligraphic / Nusantara Ornament Separator Between Groom & Bride */}
                <div
                  aria-hidden="true"
                  className="flex md:hidden items-center justify-center -my-1"
                >
                  {layoutArchetype === 'NUSANTARA_HERITAGE' ? (
                    <span className="font-serif text-sm font-bold text-[#8b5a2b] px-4 py-1.5 rounded-full bg-[#fdf8f0] border-2 border-[#C89D54] shadow-sm tracking-widest">
                      ꧋ ꧁༺ &amp; ༻꧂ ꧋
                    </span>
                  ) : (
                    <span className="font-script text-4xl text-[#B68D40] px-4 py-1 rounded-full bg-white/90 border border-[#D4AF37]/45 shadow-sm">
                      &amp;
                    </span>
                  )}
                </div>
                <div
                  aria-hidden="true"
                  className="hidden md:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
                >
                  {layoutArchetype === 'NUSANTARA_HERITAGE' ? (
                    <span className="px-3.5 py-2 rounded-full bg-[#fdf8f0] border-2 border-[#C89D54] outline outline-1 outline-offset-2 outline-[#8b5a2b]/40 shadow-[0_10px_30px_rgba(139,90,43,0.25)] flex items-center justify-center font-serif text-xs font-bold text-[#8b5a2b] whitespace-nowrap">
                      ꧁༺ &amp; ༻꧂
                    </span>
                  ) : (
                    <span className="w-12 h-12 rounded-full bg-[#FFFDF9] border border-[#D4AF37]/60 shadow-[0_8px_24px_rgba(197,160,89,0.24)] flex items-center justify-center font-script text-3xl text-[#B68D40]">
                      &amp;
                    </span>
                  )}
                </div>

                {/* Secondary Host / Bride Card */}
                <div
                  className={`inv-reveal inv-reveal-up relative h-full min-w-0 overflow-hidden p-5 sm:p-8 flex flex-col justify-between transition-all ${
                    layoutArchetype === 'NUSANTARA_HERITAGE'
                      ? 'rounded-3xl bg-[#fdf8f0]/95 border-2 border-[#C89D54] outline outline-1 outline-offset-4 outline-[#8b5a2b]/35 text-center items-center shadow-[0_18px_50px_rgba(139,90,43,0.15)]'
                      : layoutArchetype === 'MODERN_BENTO'
                      ? 'rounded-3xl bg-white border border-stone-200/95 text-center sm:text-left shadow-[0_18px_50px_rgba(40,75,122,0.10)]'
                      : layoutArchetype === 'POLAROID_MAGAZINE'
                      ? 'rounded-2xl bg-white border border-stone-200/95 text-center items-center shadow-[0_18px_45px_rgba(28,25,23,0.12)]'
                      : 'rounded-3xl bg-[#FFFDF9]/95 border border-[#E7DCC8] text-center items-center shadow-[0_18px_50px_rgba(175,145,95,0.12)]'
                  }`}
                >
                  <FloralCornerOrnament position="top-left" size="sm" enabled={showFloral} />
                  <FloralCornerOrnament position="top-right" size="sm" enabled={showFloral} />

                  {layoutArchetype === 'NUSANTARA_HERITAGE' && (
                    <NusantaraCarvingOrnament position="top" className="mb-3" />
                  )}

                  {layoutArchetype === 'MODERN_BENTO' ? (
                    /* MODERN BENTO: Horizontal / Editorial Magazine Profile Layout */
                    <div className="w-full relative z-10 flex flex-col h-full justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200/80">
                          <span className="px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                            {localizedSecondaryRole}
                          </span>
                          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-stone-400">
                            {lang === 'ID' ? 'PROFIL • 02' : 'PROFILE • 02'}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                          {settings.showProfilePhotos !== false && (
                            <div className="w-36 h-44 sm:w-40 sm:h-48 rounded-2xl overflow-hidden border border-stone-200 shadow-md bg-stone-100 shrink-0 relative">
                              <SmoothMediaImg
                                src={settings.bridePhotoUrl}
                                alt={settings.brideFullName}
                                className="w-full h-full object-cover object-center"
                                style={getPhotoAdjustStyle(
                                  settings.photoAdjustments?.bridePhotoUrl
                                )}
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 mb-1.5 leading-snug break-words">
                              {settings.brideFullName}
                            </h3>
                            {settings.brideOrigin && settings.brideOrigin.trim() !== '-' && (
                              <p className="text-xs sm:text-sm text-[#9A742B] font-semibold mb-3">
                                {settings.brideOrigin}
                              </p>
                            )}
                            {localizedBrideParents &&
                              localizedBrideParents.trim() !== '' &&
                              localizedBrideParents.trim() !== '-' && (
                                <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/90 p-3 text-xs text-stone-600 leading-relaxed">
                                  {localizedBrideParents}
                                </div>
                              )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* POLAROID_MAGAZINE / NUSANTARA_HERITAGE / BOTANICAL_AIRY / EDITORIAL_CLASSIC */
                    <div className="flex flex-col items-center w-full relative z-10">
                      {settings.showProfilePhotos !== false && (
                        <div className="relative mb-5 sm:mb-6 shrink-0">
                          <FloralCornerOrnament
                            position="bottom-left"
                            size="sm"
                            className="-bottom-3 -left-6 opacity-90"
                            enabled={showFloral}
                          />
                          <FloralCornerOrnament
                            position="bottom-right"
                            size="sm"
                            className="-bottom-3 -right-6 opacity-90"
                            enabled={showFloral}
                          />
                          {layoutArchetype === 'POLAROID_MAGAZINE' ? (
                            <div className="w-44 sm:w-52 p-2.5 pb-4 bg-white rounded-2xl border border-stone-200 shadow-[0_14px_32px_rgba(28,25,23,0.14)] rotate-[1deg]">
                              <div className="w-full aspect-[4/5] rounded-xl overflow-hidden bg-stone-100 relative">
                                <SmoothMediaImg
                                  src={settings.bridePhotoUrl}
                                  alt={settings.brideFullName}
                                  className="w-full h-full object-cover object-center"
                                  style={getPhotoAdjustStyle(
                                    settings.photoAdjustments?.bridePhotoUrl
                                  )}
                                />
                              </div>
                              <div className="pt-2.5 px-1 flex items-center justify-between gap-1 border-b border-dashed border-stone-200/80 pb-1">
                                <span className="font-script text-xl sm:text-2xl text-[#8B6914] leading-none truncate">
                                  {settings.brideNickname || settings.brideFullName}
                                </span>
                                <Camera className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`${
                                layoutArchetype === 'NUSANTARA_HERITAGE'
                                  ? 'w-36 h-48 sm:w-48 sm:h-64 rounded-2xl border-2 border-[#8b5a2b]/65 outline outline-1 outline-offset-4 outline-[#C89D54] shadow-xl'
                                  : effectiveFrameStyle === 'CIRCLE'
                                  ? 'w-36 h-36 sm:w-48 sm:h-48 rounded-full border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                                  : effectiveFrameStyle === 'EDITORIAL_RECT'
                                  ? 'w-40 h-52 sm:w-52 sm:h-64 rounded-[2rem] border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                                  : 'w-36 h-48 sm:w-48 sm:h-64 rounded-t-full rounded-b-3xl border-4 border-[#D4AF37] ring-4 ring-[#FAF3E3] shadow-lg'
                              } overflow-hidden bg-stone-100 relative`}
                            >
                              <SmoothMediaImg
                                src={settings.bridePhotoUrl}
                                alt={settings.brideFullName}
                                className="w-full h-full object-cover object-center"
                                style={getPhotoAdjustStyle(
                                  settings.photoAdjustments?.bridePhotoUrl
                                )}
                              />
                            </div>
                          )}
                        </div>
                      )}
                      <span className="px-3.5 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[11px] font-bold uppercase tracking-wider mb-3.5 sm:mb-4">
                        {localizedSecondaryRole}
                      </span>
                      <h3 className="font-editorial text-xl sm:text-3xl font-bold text-stone-900 mb-2 sm:mb-2.5 leading-snug break-words">
                        {settings.brideFullName}
                      </h3>
                      {settings.brideOrigin && settings.brideOrigin.trim() !== '-' && (
                        <p className="text-xs sm:text-sm text-[#9A742B] font-semibold mb-3.5 sm:mb-4 min-h-[1.25rem]">
                          {settings.brideOrigin}
                        </p>
                      )}
                      {localizedBrideParents &&
                        localizedBrideParents.trim() !== '' &&
                        localizedBrideParents.trim() !== '-' && (
                          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mb-5">
                            {localizedBrideParents}
                          </p>
                        )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* SECTION: JADWAL & LOKASI ACARA + INTEGRASI GOOGLE MAPS (SYMMETRICAL CARDS) */}
      {visibleEvents.length > 0 && (
        <section id="acara" className="relative z-10 py-10 sm:py-16 px-3 sm:px-4 max-w-5xl mx-auto">
          <MotionSectionArtDivider archetype={layoutArchetype} preset={motionStylePreset} />
          <EditorialSectionHeader
            badge={lang === 'ID' ? 'Agenda & Waktu' : 'Date & Venue'}
            title={scheduleTitle}
            subtitle={localizedSubtitle}
            archetype={layoutArchetype}
          />

          <div
            className={`grid grid-cols-1 gap-4 sm:gap-6 items-stretch ${
              visibleEvents.length === 1
                ? 'max-w-2xl mx-auto'
                : visibleEvents.length === 2 || visibleEvents.length === 4
                  ? 'md:grid-cols-2 w-full'
                  : 'lg:grid-cols-3 w-full'
            }`}
          >
            {visibleEvents.map((ev, idx) => {
              const hasDresscode =
                Boolean(ev.dresscode) &&
                ev.dresscode.trim() !== '' &&
                ev.dresscode.trim() !== '-';
              const hasMapsUrl =
                Boolean(ev.mapsUrl) &&
                ev.mapsUrl.trim() !== '' &&
                ev.mapsUrl.trim() !== '#';

              return (
                <div
                  key={idx}
                  className={`inv-reveal inv-reveal-up relative h-full min-w-0 overflow-hidden rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-all ${
                    layoutArchetype === 'NUSANTARA_HERITAGE'
                      ? 'bg-[#FFFDF9]/95 border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30 shadow-[0_18px_50px_rgba(175,145,95,0.16)]'
                      : ev.highlight
                      ? 'bg-gradient-to-b from-[#FFFDF9] via-[#FFFDF9] to-[#FAF3E3]/90 border-2 border-[#D4AF37]/60 shadow-[0_20px_55px_rgba(197,160,89,0.20)]'
                      : 'bg-[#FFFDF9]/95 border border-[#E7DCC8] shadow-[0_15px_45px_rgba(175,145,95,0.12)]'
                  }`}
                >
                  <FloralCornerOrnament position="top-right" size="sm" enabled={showFloral} />
                  <div className="flex flex-col flex-1 relative z-10">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-bold uppercase tracking-wider">
                          {ev.badge}
                        </span>
                        {ev.highlight && (
                          <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white text-[10px] font-bold uppercase tracking-wider shadow-2xs">
                            {lang === 'ID' ? 'Acara Utama' : 'Main Event'}
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 mb-1">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-stone-500 mb-4 sm:mb-5 min-h-[2rem]">
                      {ev.subtitle}
                    </p>

                    <div className="space-y-3 text-xs sm:text-sm border-t border-stone-200/70 pt-4 mb-5 sm:mb-6">
                      <div className="flex items-start gap-2.5">
                        <Calendar className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                        <span className="font-bold text-stone-800">{ev.date}</span>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <Clock className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                        <span className="text-stone-700 font-medium">{ev.time}</span>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-stone-800">{ev.venue}</p>
                          <p className="text-xs text-stone-500 mt-0.5">{ev.address}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {(hasDresscode || hasMapsUrl) && (
                    <div className="space-y-3 pt-3 border-t border-stone-200/70 mt-auto relative z-10">
                      {hasDresscode && (
                        <div className="text-[11px] text-stone-500 break-words">
                          <span className="font-bold text-[#8B6914]">
                            {lang === 'ID' ? 'Busana:' : 'Dresscode:'}
                          </span>{' '}
                          {ev.dresscode}
                        </div>
                      )}
                      {hasMapsUrl && (
                        <a
                          href={ev.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            emitAnalytics(
                              'CLICK_MAPS',
                              `Membuka lokasi Google Maps: ${ev.title} (${ev.venue})`
                            )
                          }
                          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'ID' ? 'Buka Google Maps' : 'Open Google Maps'}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* LIVE STREAMING ACARA CARD (MULTI-PLATFORM TAB SWITCHER WHEN ENABLED IN SETTINGS) */}
          {(settings as any).showLiveStreaming !== false &&
            activeLiveStream &&
            (() => {
              const streamUrl = activeLiveStream.url;
              const streamPlatform = activeLiveStream.platform || 'YouTube Live';
              const streamMeta = getPlatformStyleMeta(streamPlatform);
              const rawYtId = extractYouTubeStreamId(streamUrl);
              const ytVideoId =
                rawYtId === 'jfKfPfyJRdk' ? 'LXb3EKWsInQ' : rawYtId;
              return (
                <div
                  className={`mt-6 sm:mt-8 ${
                    visibleEvents.length === 1 ? 'max-w-2xl mx-auto' : 'w-full'
                  }`}
                >
                  <div
                    className={`inv-reveal inv-reveal-up relative overflow-hidden rounded-3xl p-5 sm:p-7 flex flex-col gap-4 sm:gap-5 ${
                      layoutArchetype === 'NUSANTARA_HERITAGE'
                        ? 'bg-[#FFFDF9]/95 border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30 shadow-[0_18px_50px_rgba(175,145,95,0.16)]'
                        : 'bg-gradient-to-r from-white/95 via-[#FFFDF9]/95 to-[#FAF3E3]/85 border border-[#D4AF37]/50 shadow-[0_16px_45px_rgba(175,145,95,0.14)]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5 text-left min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold uppercase tracking-wider">
                            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                            <span>
                              {lang === 'ID'
                                ? `SIARAN LANGSUNG • ${streamPlatform}`
                                : `LIVE • ${streamPlatform}`}
                            </span>
                          </span>
                          {activeLiveStream.label && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-bold">
                              {activeLiveStream.label}
                            </span>
                          )}
                        </div>
                        <h3 className="font-editorial text-lg sm:text-xl font-bold text-stone-900">
                          {lang === 'EN'
                            ? 'Live Event Streaming'
                            : (settings.liveStreamingLabel?.trim() || 'Siaran Langsung Acara').replace(
                                /^[^A-Za-z0-9]+/,
                                ''
                              ) || 'Siaran Langsung Acara'}
                        </h3>
                        <p className="text-xs text-stone-600 leading-relaxed">
                          {lang === 'ID'
                            ? 'Bagi Bapak/Ibu/Saudara/i yang berhalangan hadir secara langsung, silakan menyaksikan momen bahagia kami secara virtual melalui siaran langsung resmi berikut.'
                            : 'For family and friends who are unable to attend in person, please join and witness our joyful moment virtually via the official stream below.'}
                        </p>
                      </div>

                      <a
                        href={streamUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto shrink-0 py-3 px-5 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition-all"
                      >
                        <span>
                          {ytVideoId
                            ? lang === 'ID'
                              ? `Buka di ${streamMeta.shortLabel}`
                              : `Open in ${streamMeta.shortLabel}`
                            : lang === 'ID'
                            ? `Tonton di ${streamPlatform}`
                            : `Watch on ${streamPlatform}`}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>

                    {/* MULTI-PLATFORM TAB / PILL SWITCHER (SHOWN WHEN > 1 STREAM CHANNEL CONFIGURED) */}
                    {effectiveLiveStreams.length > 1 && (
                      <div
                        role="tablist"
                        aria-label={lang === 'ID' ? 'Pilih Platform Siaran Langsung' : 'Select Live Stream Platform'}
                        className="flex flex-wrap items-center gap-2"
                      >
                        {effectiveLiveStreams.map((ch) => {
                          const isSelected = ch.id === activeLiveStream.id;
                          const tabMeta = getPlatformStyleMeta(ch.platform);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              role="tab"
                              aria-selected={isSelected}
                              onClick={() => setSelectedLiveStreamId(ch.id)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                isSelected
                                  ? tabMeta.activeTabClass
                                  : 'bg-white/90 hover:bg-[#FAF3E3] text-stone-700 border-stone-200'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isSelected ? 'bg-white' : tabMeta.dotClass
                                }`}
                              />
                              <span>{tabMeta.shortLabel}</span>
                              {ch.label && (
                                <span
                                  className={`text-[10px] font-semibold ${
                                    isSelected ? 'text-white/85' : 'text-stone-500'
                                  }`}
                                >
                                  &bull; {ch.label}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {ytVideoId ? (
                      <div
                        key={activeLiveStream.id}
                        className="relative z-10 isolate w-full aspect-video rounded-2xl overflow-hidden border border-[#D4AF37]/45 bg-stone-950 shadow-md"
                      >
                        <iframe
                          src={`https://www.youtube.com/embed/${ytVideoId}?rel=0`}
                          title={`Live Streaming — ${displayTitleShort} (${streamPlatform})`}
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          loading="lazy"
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-stone-900 text-white p-4 sm:p-5 border border-[#D4AF37]/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-3 text-center sm:text-left min-w-0">
                          <span className="w-10 h-10 rounded-full bg-rose-600/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                            <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                              {lang === 'ID'
                                ? `Siaran Resmi ${streamPlatform}${activeLiveStream.label ? ` • ${activeLiveStream.label}` : ''}`
                                : `${streamPlatform} Official Broadcast${activeLiveStream.label ? ` • ${activeLiveStream.label}` : ''}`}
                            </p>
                            <p className="text-[11px] text-stone-300 mt-0.5 break-words">
                              {lang === 'ID'
                                ? `Buka aplikasi ${streamPlatform} untuk menonton siaran langsung.`
                                : `Open the ${streamPlatform} app to watch the live broadcast.`}
                            </p>
                          </div>
                        </div>
                        <a
                          href={streamUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`w-full sm:w-auto px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-all shadow-sm ${streamMeta.ctaClass}`}
                        >
                          <span>
                            {lang === 'ID'
                              ? `Tonton di ${streamPlatform}`
                              : `Watch on ${streamPlatform}`}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
        </section>
      )}

      {/* SECTION: LOVE STORY & GALERI PREWEDDING (CONDITIONAL & SYMMETRICAL) */}
      {(showLoveStory || showGallery) && (
        <section id="galeri" className="relative z-10 py-10 sm:py-16 px-3 sm:px-4 max-w-5xl mx-auto">
          <MotionSectionArtDivider archetype={layoutArchetype} preset={motionStylePreset} />
          <EditorialSectionHeader
            badge={lang === 'ID' ? 'Momen Berharga' : 'Precious Moments'}
            title={
              settings.showLoveStorySection && settings.showGallerySection
                ? `${storyTitle} & ${
                    lang === 'EN'
                      ? 'Photo Gallery'
                      : settings.gallerySectionTitle?.trim() || 'Galeri'
                  }`
                : settings.showLoveStorySection
                ? storyTitle
                : lang === 'EN'
                ? 'Photo Gallery'
                : settings.gallerySectionTitle?.trim() || 'Galeri Momen'
            }
            archetype={layoutArchetype}
          />

          {/* Love Story Timeline Cards with Connected Vertical Golden Timeline */}
          {showLoveStory &&
            (effectiveLoveStory.length > 0 ? (
              <div className="mb-8 sm:mb-10 space-y-4">
                <div className="relative">
                  {/* Decorative Vertical Golden Timeline Connector Line */}
                  <div
                    aria-hidden="true"
                    className="hidden md:block absolute left-1/2 top-4 bottom-4 w-px bg-gradient-to-b from-transparent via-[#D4AF37]/60 to-transparent -translate-x-1/2 pointer-events-none"
                  />
                  <div
                    className={`grid grid-cols-1 gap-4 sm:gap-5 items-stretch ${
                      effectiveLoveStory.length === 1
                        ? 'max-w-lg mx-auto'
                        : effectiveLoveStory.length === 3
                        ? 'md:grid-cols-3'
                        : 'sm:grid-cols-2'
                    }`}
                  >
                    {effectiveLoveStory.map((story, i) => (
                      <div
                        key={story.id || i}
                        className={`inv-reveal inv-reveal-up relative h-full min-w-0 overflow-hidden rounded-3xl bg-[#FFFDF9]/95 p-5 sm:p-6 shadow-[0_14px_40px_rgba(175,145,95,0.10)] flex flex-col justify-between ${
                          layoutArchetype === 'NUSANTARA_HERITAGE'
                            ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                            : 'border border-[#E7DCC8]'
                        }`}
                      >
                        <FloralCornerOrnament
                          position="bottom-right"
                          size="sm"
                          enabled={showFloral}
                        />
                        <div className="relative z-10">
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#C5A059] to-[#9A742B] text-white text-[10px] font-extrabold flex items-center justify-center shadow-2xs">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A742B] bg-[#FAF3E3] px-3 py-0.5 rounded-full border border-[#D4AF37]/35">
                                {story.dateLabel}
                              </span>
                            </div>
                          </div>
                          <h3 className="font-editorial text-lg font-bold text-stone-900 mb-1.5">
                            {story.title}
                          </h3>
                          <p className="text-xs text-stone-600 leading-relaxed">
                            {story.description}
                          </p>
                        </div>
                        {story.location && (
                          <div className="pt-3 mt-4 border-t border-stone-200/60 text-[11px] text-stone-500 flex items-center gap-1.5 relative z-10">
                            <MapPin className="w-3 h-3 text-[#B68D40]" />
                            <span>{story.location}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="inv-reveal inv-reveal-up max-w-xl mx-auto mb-8 sm:mb-10 rounded-3xl bg-white/85 backdrop-blur-xl border border-[#D4AF37]/35 p-6 text-center shadow-[0_14px_40px_rgba(175,145,95,0.10)]">
                <Heart className="w-6 h-6 text-[#C5A059] mx-auto mb-2" />
                <p className="font-editorial font-bold text-stone-800 text-base">
                  {storyTitle}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {lang === 'ID'
                    ? 'Belum ada momen perjalanan yang ditambahkan.'
                    : 'No story moments have been added yet.'}
                </p>
              </div>
            ))}

          {/* Smooth Auto-Sliding Photo Gallery Carousel + Interactive Thumbnail Strip */}
          {showGallery &&
            (effectiveGalleryPhotos.length > 0 ? (
              <div
                className={`inv-reveal inv-reveal-up rounded-[2rem] bg-[#FFFDF9]/95 p-3 sm:p-5 shadow-[0_24px_65px_rgba(160,130,85,0.16)] space-y-3.5 ${
                  layoutArchetype === 'NUSANTARA_HERITAGE'
                    ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                    : 'border border-[#E7DCC8]'
                }`}
                onMouseEnter={() => setIsGalleryHovered(true)}
                onMouseLeave={() => setIsGalleryHovered(false)}
              >
                <div
                  className={`group/stage relative ${galleryStageRatioMeta.stageClass} rounded-2xl sm:rounded-3xl overflow-hidden border border-[#D4AF37]/35 bg-[#FAF8F5] shadow-[0_18px_50px_rgba(160,130,85,0.16)] select-none`}
                  onTouchStart={(e) => {
                    setTouchStartX(e.touches[0]?.clientX ?? null);
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartX === null || effectiveGalleryPhotos.length <= 1) return;
                    const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                    const diff = touchStartX - endX;
                    if (Math.abs(diff) > 40) {
                      if (diff > 0) {
                        goNextGalleryPhoto();
                      } else {
                        goPrevGalleryPhoto();
                      }
                    }
                    setTouchStartX(null);
                  }}
                >
                  {/* Adaptive Transition Stage: CROSSFADE / ZOOM_DISSOLVE / SMOOTH_SLIDE */}
                  <div
                    className={
                      galleryTransitionStyle === 'SMOOTH_SLIDE'
                        ? 'flex w-full h-full transition-transform will-change-transform'
                        : 'relative w-full h-full'
                    }
                    style={
                      galleryTransitionStyle === 'SMOOTH_SLIDE'
                        ? {
                            transform: `translate3d(-${safeGalleryIdx * 100}%, 0, 0)`,
                            transitionDuration: `${galleryTransitionMs}ms`,
                            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                          }
                        : undefined
                    }
                  >
                    {effectiveGalleryPhotos.map((photo, idx) => {
                      const isSlideActive = idx === safeGalleryIdx;
                      const slideFitMode = photo.adjustment?.fitMode;
                      const isContainMode =
                        galleryStageRatioMeta.forceContain || slideFitMode === 'contain';
                      const adjustStyle = getPhotoAdjustStyle(photo.adjustment);
                      return (
                        <div
                          key={photo.id || idx}
                          onClick={() => setSelectedPhoto(photo)}
                          style={
                            galleryTransitionStyle !== 'SMOOTH_SLIDE'
                              ? {
                                  transitionDuration: `${galleryTransitionMs}ms`,
                                  transitionTimingFunction:
                                    'cubic-bezier(0.22, 1, 0.36, 1)',
                                }
                              : undefined
                          }
                          className={
                            galleryTransitionStyle === 'SMOOTH_SLIDE'
                              ? 'relative w-full h-full shrink-0 overflow-hidden cursor-pointer group bg-[#FAF8F5]'
                              : `absolute inset-0 w-full h-full overflow-hidden cursor-pointer group bg-[#FAF8F5] transition-all will-change-[opacity,transform,filter] ${
                                  isSlideActive
                                    ? 'opacity-100 scale-100 blur-0 z-10 pointer-events-auto'
                                    : galleryTransitionStyle === 'ZOOM_DISSOLVE'
                                    ? 'opacity-0 scale-105 blur-xs z-0 pointer-events-none'
                                    : 'opacity-0 scale-[1.02] z-0 pointer-events-none'
                                }`
                          }
                        >
                          {/* Ultra-Smooth Ambient Blurred Backdrop */}
                          <img
                            src={photo.imageUrl}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover object-center blur-3xl scale-125 opacity-60 transition-all duration-1000 pointer-events-none"
                          />
                          <SmoothMediaImg
                            src={photo.imageUrl}
                            alt={photo.title}
                            className={`relative z-10 w-full h-full transition-transform duration-1000 ease-out ${
                              isContainMode
                                ? 'object-contain object-center'
                                : `object-cover ${isSlideActive ? 'animate-ken-burns' : ''}`
                            }`}
                            style={
                              isContainMode
                                ? {
                                    ...adjustStyle,
                                    WebkitMaskImage:
                                      'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
                                    maskImage:
                                      'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
                                  }
                                : {
                                    objectPosition: '50% 25%',
                                    ...adjustStyle,
                                  }
                            }
                          />
                          {/* Dark Cinematic Bottom Scrim for High-Contrast Caption Legibility */}
                          <div className="absolute inset-x-0 bottom-0 h-36 sm:h-40 z-10 bg-gradient-to-t from-stone-950/90 via-stone-950/50 to-transparent pointer-events-none" />

                          {/* Top Category Pill */}
                          {photo.category && photo.category.trim() !== '' && (
                            <div className="absolute top-3.5 sm:top-5 left-3.5 sm:left-5 z-20 flex items-center gap-2 pointer-events-none">
                              <span className="px-3 py-1 rounded-full bg-stone-950/60 backdrop-blur-md border border-white/25 text-[#FAF3E3] text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm">
                                {photo.category}
                              </span>
                            </div>
                          )}

                          {/* Photo Title & Caption Centered Above the Bottom Dots */}
                          <div
                            className={`absolute bottom-12 sm:bottom-14 left-4 sm:left-8 right-4 sm:right-8 z-20 text-center text-white pointer-events-none transition-all duration-700 ${
                              isSlideActive
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-2'
                            }`}
                          >
                            <h3 className="font-editorial text-base sm:text-2xl font-bold text-white drop-shadow-sm truncate">
                              {photo.title}
                            </h3>
                            {photo.caption && (
                              <p className="text-[11px] sm:text-sm text-stone-200 font-medium mt-0.5 line-clamp-1 drop-shadow-xs">
                                {photo.caption}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Top-Right Photo Index Pill (e.g. 3 / 6) */}
                  {effectiveGalleryPhotos.length > 1 && (
                    <div className="absolute top-3.5 sm:top-5 right-3.5 sm:right-5 z-20 pointer-events-none">
                      <span
                        title={
                          lang === 'ID'
                            ? `Foto ${safeGalleryIdx + 1} dari ${effectiveGalleryPhotos.length} • Rasio ${galleryAspectRatio}`
                            : `Photo ${safeGalleryIdx + 1} of ${effectiveGalleryPhotos.length} • Ratio ${galleryAspectRatio}`
                        }
                        className="px-2.5 py-1 rounded-full bg-stone-950/60 backdrop-blur-md border border-white/25 text-[#FAF3E3] text-[10px] sm:text-xs font-bold tracking-wide shadow-sm"
                      >
                        {safeGalleryIdx + 1} / {effectiveGalleryPhotos.length}
                      </span>
                    </div>
                  )}

                  {/* Main Stage Prev / Next Looping Navigation Arrows */}
                  {effectiveGalleryPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label={lang === 'ID' ? 'Foto sebelumnya' : 'Previous photo'}
                        onClick={(e) => {
                          e.stopPropagation();
                          goPrevGalleryPhoto();
                        }}
                        className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-stone-950/45 hover:bg-stone-950/75 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all opacity-90 sm:opacity-75 group-hover/stage:opacity-100 hover:scale-105 active:scale-95 cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label={lang === 'ID' ? 'Foto berikutnya' : 'Next photo'}
                        onClick={(e) => {
                          e.stopPropagation();
                          goNextGalleryPhoto();
                        }}
                        className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-stone-950/45 hover:bg-stone-950/75 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all opacity-90 sm:opacity-75 group-hover/stage:opacity-100 hover:scale-105 active:scale-95 cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}

                  {/* Centered Small Dots Overlaid on Bottom of Photo */}
                  <div
                    className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-stone-950/60 backdrop-blur-md border border-white/20 shadow-md"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {effectiveGalleryPhotos.map((photo, idx) => {
                      const isActive = idx === safeGalleryIdx;
                      return (
                        <button
                          key={photo.id || idx}
                          type="button"
                          aria-label={`Pilih foto ${idx + 1}: ${photo.title}`}
                          onClick={() => setActiveGalleryIdx(idx)}
                          title={photo.title}
                          className={`rounded-full transition-all duration-500 cursor-pointer focus:outline-none ${
                            isActive
                              ? 'w-3 h-3 sm:w-3.5 sm:h-3.5 bg-[#D4AF37] ring-2 ring-white/50 scale-110'
                              : 'w-2 h-2 sm:w-2.5 sm:h-2.5 bg-white/45 hover:bg-white/80 hover:scale-110'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Single-Row Looping Interactive Thumbnail Carousel (Zero Empty Grid Gaps!) */}
                {effectiveGalleryPhotos.length > 1 && (
                  <div className={`relative ${galleryStageRatioMeta.stripClass} flex items-center gap-1.5 sm:gap-2.5 pt-0.5`}>
                    <button
                      type="button"
                      aria-label={lang === 'ID' ? 'Geser galeri ke kiri' : 'Slide thumbnails left'}
                      onClick={goPrevGalleryPhoto}
                      className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FAF6EE] hover:bg-[#F3E5C8] border border-[#D4AF37]/45 text-[#8B6914] flex items-center justify-center shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div
                      ref={galleryThumbStripRef}
                      className="flex-1 min-w-0 flex flex-nowrap items-center gap-2 sm:gap-3 overflow-x-auto scroll-smooth py-1 px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {effectiveGalleryPhotos.map((photo, idx) => {
                        const isActive = idx === safeGalleryIdx;
                        const isCompactList = effectiveGalleryPhotos.length <= 4;
                        return (
                          <button
                            key={`thumb-${photo.id || idx}`}
                            ref={(el) => {
                              galleryThumbBtnRefs.current[idx] = el;
                            }}
                            type="button"
                            onClick={() => setActiveGalleryIdx(idx)}
                            onDoubleClick={() => setSelectedPhoto(photo)}
                            title={`${photo.title} (Klik untuk melihat, klik 2x untuk memperbesar)`}
                            className={`group relative ${galleryStageRatioMeta.thumbClass} ${
                              isCompactList
                                ? 'flex-1 min-w-0'
                                : 'w-[calc(33.333%-5.5px)] sm:w-[calc(25%-9px)] shrink-0'
                            } rounded-xl sm:rounded-2xl overflow-hidden transition-all duration-500 ease-out cursor-pointer ${
                              isActive
                                ? 'ring-2 ring-[#D4AF37] border-2 border-white shadow-[0_8px_22px_rgba(197,160,89,0.32)] scale-[1.02]'
                                : 'border border-white/80 opacity-75 hover:opacity-100 hover:scale-[1.01]'
                            }`}
                          >
                            {galleryStageRatioMeta.forceContain && (
                              <img
                                src={photo.imageUrl}
                                alt=""
                                aria-hidden="true"
                                className="absolute inset-0 w-full h-full object-cover blur-xl scale-125 opacity-65 pointer-events-none"
                              />
                            )}
                            <img
                              src={photo.imageUrl}
                              alt={photo.title}
                              className={`relative z-10 w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                                galleryStageRatioMeta.forceContain
                                  ? 'object-contain object-center'
                                  : 'object-cover'
                              }`}
                              style={
                                galleryStageRatioMeta.forceContain
                                  ? getPhotoAdjustStyle(photo.adjustment)
                                  : {
                                      objectPosition: '50% 25%',
                                      ...getPhotoAdjustStyle(photo.adjustment),
                                    }
                              }
                            />
                            <div
                              className={`absolute inset-0 z-10 transition-opacity duration-500 ${
                                isActive
                                  ? 'bg-gradient-to-t from-stone-950/80 via-stone-950/20 to-transparent'
                                  : 'bg-gradient-to-t from-stone-950/65 via-transparent to-transparent group-hover:from-stone-950/75'
                              }`}
                            />
                            <span className="absolute top-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded-full bg-stone-950/55 text-[9px] font-bold text-[#FAF3E3] leading-none">
                              {idx + 1}
                            </span>
                            <span className="absolute bottom-1.5 left-2 right-2 z-20 text-[10px] font-semibold text-white truncate drop-shadow-xs text-left hidden sm:block">
                              {photo.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      aria-label={lang === 'ID' ? 'Geser galeri ke kanan' : 'Slide thumbnails right'}
                      onClick={goNextGalleryPhoto}
                      className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FAF6EE] hover:bg-[#F3E5C8] border border-[#D4AF37]/45 text-[#8B6914] flex items-center justify-center shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="inv-reveal inv-reveal-up max-w-xl mx-auto rounded-3xl bg-white/85 backdrop-blur-xl border border-[#D4AF37]/35 p-6 text-center shadow-[0_14px_40px_rgba(175,145,95,0.10)]">
                <Sparkles className="w-6 h-6 text-[#C5A059] mx-auto mb-2" />
                <p className="font-editorial font-bold text-stone-800 text-base">
                  {lang === 'ID' ? 'Galeri Momen Bahagia' : 'Moments of Happiness'}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {lang === 'ID'
                    ? 'Belum ada foto prewedding yang ditambahkan ke galeri.'
                    : 'No prewedding photos have been added to the gallery yet.'}
                </p>
              </div>
            ))}
        </section>
      )}
        </>
      )}

      {/* SECTION: STORY INSTAGRAM 9:16 HD PNG GENERATOR & FILTER AR */}
      {(settings as any).showIgStorySection !== false && (
        <section
          id="story-instagram"
          className="relative z-10 py-8 sm:py-12 px-3 sm:px-4 max-w-5xl mx-auto"
        >
          <div
            className={`inv-reveal inv-reveal-up rounded-3xl bg-[#FFFDF9]/95 p-5 sm:p-8 shadow-[0_18px_50px_rgba(175,145,95,0.14)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center ${
              layoutArchetype === 'NUSANTARA_HERITAGE'
                ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                : 'border border-[#E7DCC8]'
            }`}
          >
            {/* Left 5 Cols: Live 9:16 Vertical Story Card Preview (Photo / Video / Classic) */}
            <div className="lg:col-span-5 flex flex-col items-center gap-3">
              <div className="w-64 sm:w-72 aspect-[9/16] rounded-3xl bg-gradient-to-b from-stone-900 via-stone-950 to-black p-4 pb-5 border-2 border-[#D4AF37] shadow-xl flex flex-col items-center justify-between text-center relative overflow-hidden">
                {/* Live Uploaded Video or Photo Background with Shimmer + Spinner while Loading */}
                {activeStoryBg.kind === 'video' && activeStoryBg.url ? (
                  <>
                    {activeStoryBg.posterUrl ? (
                      <img
                        src={activeStoryBg.posterUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 z-0 w-full h-full object-cover pointer-events-none"
                        style={{ objectPosition: '50% 26%' }}
                      />
                    ) : null}
                    {!isOpeningTransition ? (
                      <video
                        ref={storyPreviewVideoRef}
                        src={activeStoryBg.url}
                        poster={activeStoryBg.posterUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        crossOrigin="anonymous"
                        preload="metadata"
                        onLoadedData={() => setIsStoryMediaReady(true)}
                        onCanPlay={() => setIsStoryMediaReady(true)}
                        onError={() => setIsStoryMediaReady(true)}
                        className={`absolute inset-0 z-0 w-full h-full object-cover transition-opacity duration-500 pointer-events-none ${
                          isStoryMediaReady ? 'opacity-100' : 'opacity-0'
                        }`}
                        style={{ objectPosition: '50% 26%' }}
                      />
                    ) : null}
                    {!isStoryMediaReady && (
                      <div className="absolute inset-x-0 top-[34%] z-20 flex justify-center pointer-events-none">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-950/85 border border-[#D4AF37]/60 text-[#FAF3E3] text-[10px] font-bold shadow-lg">
                          <Loader2 className="w-3 h-3 animate-spin text-[#F2D06B]" />
                          <span>{lang === 'ID' ? 'Memuat video...' : 'Loading video...'}</span>
                        </span>
                      </div>
                    )}
                    <div
                      className="absolute inset-0 z-[1] pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to bottom, rgba(15,11,8,0.74) 0%, rgba(15,11,8,0.22) 38%, rgba(15,11,8,0.68) 74%, rgba(12,9,7,0.92) 100%)',
                      }}
                    />
                  </>
                ) : activeStoryBg.kind === 'photo' && activeStoryBg.url ? (
                  <>
                    {!isStoryMediaReady && (
                      <>
                        <div className="absolute inset-0 z-0 bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950 animate-pulse pointer-events-none" />
                        <div className="absolute inset-x-0 top-[34%] z-20 flex justify-center pointer-events-none">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-950/85 border border-[#D4AF37]/60 text-[#FAF3E3] text-[10px] font-bold shadow-lg">
                            <Loader2 className="w-3 h-3 animate-spin text-[#F2D06B]" />
                            <span>{lang === 'ID' ? 'Memuat foto...' : 'Loading photo...'}</span>
                          </span>
                        </div>
                      </>
                    )}
                    <img
                      ref={storyPreviewImgRef}
                      src={activeStoryBg.url}
                      alt={displayTitleShort}
                      crossOrigin="anonymous"
                      onLoad={() => setIsStoryMediaReady(true)}
                      onError={() => setIsStoryMediaReady(true)}
                      className={`absolute inset-0 z-0 w-full h-full object-cover transition-opacity duration-500 pointer-events-none ${
                        isStoryMediaReady ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{ objectPosition: '50% 26%' }}
                    />
                    <div
                      className="absolute inset-0 z-[1] pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to bottom, rgba(15,11,8,0.74) 0%, rgba(15,11,8,0.20) 38%, rgba(15,11,8,0.68) 74%, rgba(12,9,7,0.92) 100%)',
                      }}
                    />
                  </>
                ) : null}

                <div className="absolute inset-2 rounded-2xl border border-[#D4AF37]/50 pointer-events-none z-10" />
                <div className="relative z-10 pt-2 space-y-1 px-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[#F2D06B] drop-shadow-sm">
                    {editorialTopHeaderLabel}
                  </p>
                  <div className="w-12 h-px bg-[#D4AF37]/70 mx-auto" />
                  <h4 className="font-editorial text-lg sm:text-xl font-bold text-[#FFFDF9] leading-tight pt-0.5 break-words drop-shadow">
                    {displayTitleShort}
                  </h4>
                  <p className="text-[9px] sm:text-[10px] italic text-[#F5E7C8] leading-snug break-words drop-shadow-sm">
                    {displayTitleFull}
                  </p>
                </div>

                <div className="relative z-10 w-full space-y-1.5 mt-auto mb-2 px-1">
                  <div className="w-full rounded-xl bg-stone-950/65 border border-[#D4AF37]/45 px-2.5 py-1.5 space-y-0.5">
                    <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#F2D06B] break-words leading-snug">
                      {mainScheduleEvent?.title || visibleEvents[0]?.title || scheduleTitle}
                    </p>
                    <p className="text-[10px] font-bold text-white break-words leading-snug">
                      {localizedPrimaryDate}
                    </p>
                    <p className="text-[8.5px] text-stone-200 break-words leading-snug">
                      {mainScheduleEvent?.venue || visibleEvents[0]?.venue || settings.event1Venue}
                    </p>
                  </div>

                  <div className="w-full rounded-xl bg-stone-950/75 border border-[#D4AF37]/70 px-2.5 py-1.5 space-y-0.5">
                    <p className="text-[8px] font-extrabold uppercase tracking-widest text-[#F2D06B]">
                      {lang === 'ID' ? 'Kepada Yth:' : 'To: Honored Guest'}
                    </p>
                    <p className="text-[11px] sm:text-xs font-bold text-white break-words leading-snug">
                      {heroGuestDisplayName}
                    </p>
                    {hasCustomGuestInstitution && (
                      <p className="text-[8.5px] italic text-white/80 break-words leading-tight">
                        {guestRawInstitution}
                      </p>
                    )}
                    <p className="text-[8.5px] text-white/75 leading-tight">
                      {guestLocationLabel}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (storyCardUsesGlobalUrl) {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        void navigator.clipboard.writeText(storyCardQrUrl);
                      }
                      setStoryFeedbackMsg(
                        lang === 'ID'
                          ? `Link Undangan Umum disalin (${storyCardQrUrl.replace(/^https?:\/\//, '')})`
                          : `Public invitation link copied`
                      );
                      window.setTimeout(() => setStoryFeedbackMsg(''), 3500);
                    } else {
                      setShowCheckInQrModal(true);
                    }
                  }}
                  title={
                    storyCardUsesGlobalUrl
                      ? 'Klik untuk menyalin link Undangan Umum pada QR ini'
                      : 'Klik untuk membuka E-Ticket QR Check-In Lokasi'
                  }
                  className="relative z-10 flex flex-col items-center gap-1 pb-1.5 group cursor-pointer"
                >
                  <div className="p-1.5 rounded-xl bg-white border border-[#D4AF37] group-hover:scale-105 transition-transform shadow-sm">
                    <QrCodeCanvas
                      text={storyCardQrUrl}
                      size={50}
                      colorDark="#1c1917"
                      colorLight="#ffffff"
                      correctLevel="M"
                    />
                  </div>
                  <span className="text-[7.5px] font-extrabold uppercase tracking-wider text-[#F2D06B] drop-shadow-sm">
                    {storyCardUsesGlobalUrl
                      ? lang === 'ID'
                        ? 'Pindai QR Buka Undangan'
                        : 'Scan QR to Open Invite'
                      : lang === 'ID'
                      ? 'QR E-Ticket Check-In Lokasi'
                      : 'Venue Check-In QR Pass'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right 7 Cols: Story Instagram Generator Controls & Background Picker */}
            <div className="lg:col-span-7 space-y-4 text-center lg:text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                <Camera className="w-3.5 h-3.5 text-[#8B6914]" />
                <span>
                  {lang === 'ID'
                    ? 'Kartu Story Instagram & Undangan Digital'
                    : 'Instagram Story & E-Invitation Card'}
                </span>
              </div>

              <h3 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900">
                {lang === 'ID'
                  ? 'Bagikan Momen ke Story Instagram (Format 9:16 HD)'
                  : 'Share to Instagram Story (9:16 HD Card)'}
              </h3>

              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                {storyCardUsesGlobalUrl
                  ? lang === 'ID'
                    ? 'Pilih latar foto atau video prewedding favorit Anda, lalu unduh kartu 9:16 HD lengkap dengan QR Undangan Umum yang langsung membuka undangan digital saat dipindai di Story Instagram atau Status WhatsApp.'
                    : 'Choose your favorite prewedding photo or video backdrop, then download a 9:16 HD Story card complete with a Public Invitation QR that opens your digital invitation directly on Instagram Stories or WhatsApp Status.'
                  : lang === 'ID'
                  ? 'Pilih latar foto atau video prewedding favorit Anda, lalu unduh kartu 9:16 HD lengkap dengan nama tamu dan QR Check-In untuk langsung dibagikan ke Story Instagram atau Status WhatsApp.'
                  : 'Choose your favorite prewedding photo or video backdrop, then download your personalized 9:16 HD card complete with guest name and Check-In QR for Instagram Stories or WhatsApp Status.'}
              </p>

              {/* Background Selector Thumbnails */}
              {storyBgOptions.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    {lang === 'ID' ? 'Pilih Latar Story:' : 'Choose Story Backdrop:'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                    {storyBgOptions.map((opt) => {
                      const isSelected = activeStoryBg.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStoryBgSelection(opt.id)}
                          className={`group relative flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#C5A059] bg-[#FAF3E3] text-[#7A5912] ring-2 ring-[#D4AF37]/30 shadow-xs'
                              : 'border-stone-200 bg-white text-stone-600 hover:border-[#D4AF37]/60'
                          }`}
                        >
                          <span className="w-7 h-7 rounded-lg overflow-hidden bg-stone-900 flex items-center justify-center shrink-0 relative">
                            {opt.kind === 'video' ? (
                              <>
                                {opt.posterUrl ? (
                                  <img
                                    src={opt.posterUrl}
                                    alt=""
                                    className="w-full h-full object-cover opacity-75"
                                  />
                                ) : null}
                                <Film className="w-3.5 h-3.5 text-[#F2D06B] absolute" />
                              </>
                            ) : opt.kind === 'photo' && opt.url ? (
                              <img
                                src={opt.url}
                                alt=""
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full bg-gradient-to-b from-stone-800 to-black border border-[#D4AF37]/40 rounded-lg" />
                            )}
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {storyVideoUrl && canRecordStoryVideo && activeStoryBg.kind === 'video' && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    {lang === 'ID'
                      ? 'Audio Story Video (15 dtk):'
                      : 'Story Video Audio (15s):'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                    {storyMusicTrack?.url && (
                      <button
                        type="button"
                        disabled={isRecordingStoryVideo}
                        onClick={() => setStoryVideoAudioMode('music')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-60 ${
                          storyVideoAudioMode === 'music'
                            ? 'border-[#C5A059] bg-[#FAF3E3] text-[#7A5912] ring-2 ring-[#D4AF37]/30'
                            : 'border-stone-200 bg-white text-stone-600 hover:border-[#D4AF37]/60'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'ID' ? 'Pakai Musik Undangan' : 'Include Music'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isRecordingStoryVideo}
                      onClick={() => setStoryVideoAudioMode('silent')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-60 ${
                        !effectiveStoryAudioEnabled
                          ? 'border-[#C5A059] bg-[#FAF3E3] text-[#7A5912] ring-2 ring-[#D4AF37]/30'
                          : 'border-stone-200 bg-white text-stone-600 hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <VolumeX className="w-3.5 h-3.5 shrink-0" />
                      <span>{lang === 'ID' ? 'Tanpa Suara' : 'Silent (No Audio)'}</span>
                    </button>
                  </div>
                  {effectiveStoryAudioEnabled && storyMusicTrack?.title && (
                    <p className="text-[11px] text-stone-500 truncate max-w-full">
                      {lang === 'ID' ? 'Lagu aktif:' : 'Active track:'}{' '}
                      <span className="font-semibold text-stone-700">
                        {storyMusicTrack.title}
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isExportingStoryPng || isRecordingStoryVideo}
                  onClick={() => void handleDownloadIgStoryPng()}
                  className="w-full sm:w-auto py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-65"
                >
                  {isExportingStoryPng ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isExportingStoryPng
                      ? lang === 'ID'
                        ? 'Menyiapkan PNG HD...'
                        : 'Preparing HD PNG...'
                      : lang === 'ID'
                      ? 'Unduh Story Foto (PNG 1080×1920)'
                      : 'Download Story Photo (PNG 1080×1920)'}
                  </span>
                </button>

                {storyVideoUrl && canRecordStoryVideo && activeStoryBg.kind === 'video' && (
                  <button
                    type="button"
                    disabled={isRecordingStoryVideo || isExportingStoryPng}
                    onClick={() => void handleRecordIgStoryVideo()}
                    className="w-full sm:w-auto py-3.5 px-5 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#FAF3E3] border border-[#D4AF37]/45 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-65"
                  >
                    {isRecordingStoryVideo ? (
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#D4AF37]" />
                    ) : (
                      <Film className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                    )}
                    <span ref={storyRecordBtnLabelRef}>
                      {isRecordingStoryVideo
                        ? lang === 'ID'
                          ? `Merekam Video... ${STORY_VIDEO_DURATION_SEC} dtk`
                          : `Recording Video... ${STORY_VIDEO_DURATION_SEC}s`
                        : lang === 'ID'
                        ? `Rekam Story Video (${STORY_VIDEO_DURATION_SEC} dtk)`
                        : `Record Story Video (${STORY_VIDEO_DURATION_SEC}s)`}
                    </span>
                  </button>
                )}

                {Boolean((settings as any).igFilterUrl?.trim()) && (
                  <a
                    href={(settings as any).igFilterUrl?.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto py-3.5 px-5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span>
                      {lang === 'ID'
                        ? 'Buka Filter AR Instagram'
                        : 'Open Instagram AR Filter'}
                    </span>
                  </a>
                )}
              </div>

              {storyFeedbackMsg && (
                <div
                  className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border inline-flex flex-col gap-2 max-w-full ${
                    isRecordingStoryVideo
                      ? 'text-amber-900 bg-[#FAF3E3] border-[#D4AF37]/60'
                      : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <div className="inline-flex items-center gap-1.5">
                    {isRecordingStoryVideo ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#9A742B]" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{storyFeedbackMsg}</span>
                  </div>
                  {isRecordingStoryVideo && (
                    <div className="w-full h-1.5 rounded-full bg-[#D4AF37]/25 overflow-hidden">
                      <div
                        ref={storyRecordProgressBarRef}
                        className="h-full rounded-full bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#9A742B] transition-[width] duration-200"
                        style={{ width: '4%' }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION: KONFIRMASI KEHADIRAN (RSVP) & BUKU TAMU REAL-TIME (100% SYMMETRICAL EQUAL-SIZE CARDS) */}
      {settings.showRsvpSection !== false && (
        <section id="rsvp" className="relative z-10 py-10 sm:py-16 px-3 sm:px-4 max-w-5xl mx-auto">
          <MotionSectionArtDivider archetype={layoutArchetype} preset={motionStylePreset} />
          <EditorialSectionHeader
            badge={lang === 'ID' ? 'RSVP & Buku Tamu' : 'RSVP & Guestbook'}
            title={rsvpTitle}
            subtitle={rsvpSubtitle}
            archetype={layoutArchetype}
          />

          {/* Equal 2-Column Grid with items-stretch and fixed matched desktop height */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-stretch">
            {/* Left Card: RSVP Form (Flexible height so Turnstile & Submit button are NEVER clipped) */}
            <form
              onSubmit={handleRsvpFormSubmit}
              className={`inv-reveal inv-reveal-up h-full lg:min-h-[660px] min-w-0 rounded-3xl bg-[#FFFDF9]/95 p-5 sm:p-7 shadow-[0_18px_50px_rgba(175,145,95,0.12)] flex flex-col justify-between text-xs sm:text-sm ${
                layoutArchetype === 'NUSANTARA_HERITAGE'
                  ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                  : 'border border-[#E7DCC8]'
              }`}
            >
              <div className="space-y-3.5 sm:space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200/80 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Users className="w-5 h-5 text-[#B68D40] shrink-0" />
                    <h3 className="font-editorial text-base sm:text-lg font-bold text-stone-900 truncate">
                      {lang === 'ID' ? 'Form RSVP Kehadiran' : 'RSVP Attendance Form'}
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#9A742B] font-semibold shrink-0">
                    {lang === 'ID' ? 'RSVP' : 'RSVP'}
                  </span>
                </div>

                {rsvpSubmittedSuccess && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-2.5 text-xs font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {lang === 'ID'
                          ? 'Terima kasih atas konfirmasi & doa restu Anda!'
                          : 'Thank you for your RSVP & warm wishes!'}
                      </p>
                      <p className="text-emerald-700 mt-0.5">
                        {lang === 'ID'
                          ? 'Data kehadiran dan ucapan Anda telah tersimpan di buku tamu.'
                          : 'Your attendance and message have been recorded in our guestbook.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="relative">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-stone-700 truncate">
                      {lang === 'ID'
                        ? 'Nama Lengkap / Gelar *'
                        : 'Full Name / Title *'}
                    </label>
                    {isGroupInvitation && (
                      <span className="text-[10px] font-semibold text-[#9A742B] truncate max-w-[180px]">
                        {effectiveMatchedGuest?.guestName || guestParamName
                          ? `${lang === 'ID' ? 'Grup: ' : 'Group: '}${
                              effectiveMatchedGuest?.guestName || guestParamName
                            }`
                          : lang === 'ID'
                            ? 'Undangan Umum / Status'
                            : 'Open Public Invite'}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={rsvpName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRsvpName(val);
                      if (
                        selectedGuestFromSearch &&
                        val.trim().toLowerCase() !==
                          selectedGuestFromSearch.guestName.trim().toLowerCase()
                      ) {
                        setSelectedGuestFromSearch(null);
                      }
                    }}
                    placeholder={
                      lang === 'ID'
                        ? 'Contoh: Bpk. Budi Santoso'
                        : 'Example: Mr. John Doe'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {lang === 'ID' ? 'Instansi / Kerabat' : 'Institution / Relation'}
                    </label>
                    <input
                      type="text"
                      value={rsvpInstitution}
                      onChange={(e) => setRsvpInstitution(e.target.value)}
                      placeholder={
                        lang === 'ID' ? 'Keluarga / Rekan Kerja' : 'Family / Colleague'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {lang === 'ID'
                        ? 'No. WhatsApp (Opsional)'
                        : 'WhatsApp Number (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={rsvpPhone}
                      onChange={(e) => setRsvpPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {lang === 'ID' ? 'Status Kehadiran *' : 'Attendance Status *'}
                    </label>
                    <select
                      required
                      value={rsvpStatus}
                      onChange={(e) => {
                        setRsvpStatus(e.target.value as RsvpStatus | '');
                        if (e.target.value) setRsvpTurnstileError('');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none"
                    >
                      <option value="" disabled>
                        {lang === 'ID' ? 'Pilih Status...' : 'Select Status...'}
                      </option>
                      <option value="Hadir">
                        {lang === 'ID' ? 'Hadir' : 'Will Attend'}
                      </option>
                      <option value="Tidak Hadir">
                        {lang === 'ID'
                          ? 'Berhalangan Hadir'
                          : 'Unable to Attend'}
                      </option>
                      <option value="Masih Ragu">
                        {lang === 'ID' ? 'Masih Ragu' : 'Tentative'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {lang === 'ID' ? 'Jumlah Orang' : 'Number of Guests (Pax)'}
                    </label>
                    <select
                      value={Math.max(1, Number(rsvpPax) || 1)}
                      onChange={(e) => setRsvpPax(Number(e.target.value))}
                      disabled={rsvpStatus !== 'Hadir'}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none disabled:opacity-50"
                    >
                      {Array.from(
                        new Set([
                          1,
                          2,
                          3,
                          4,
                          5,
                          6,
                          7,
                          8,
                          9,
                          10,
                          12,
                          15,
                          20,
                          25,
                          30,
                          Math.max(1, Number(effectiveMatchedGuest?.pax) || 1),
                          Math.max(1, Number(effectiveMatchedGuest?.confirmedPax) || 1),
                          Math.max(1, Number(rsvpPax) || 1),
                        ])
                      )
                        .filter((n) => n > 0)
                        .sort((a, b) => a - b)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n} {lang === 'ID' ? 'Orang' : 'Pax'}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-stone-700 truncate">
                      {lang === 'ID' ? 'Sesi Kehadiran' : 'Event Session'}
                    </label>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <span
                        title={
                          lang === 'ID'
                            ? 'Sesi acara utama yang dihadiri'
                            : 'Primary event session'
                        }
                        className="text-[10px] font-semibold text-[#9A742B] whitespace-nowrap truncate shrink-0"
                      >
                        {lang === 'ID' ? 'Sesi Utama' : 'Main Session'}
                      </span>
                      <InfoTooltip
                        text={
                          lang === 'ID'
                            ? 'Sesi kehadiran mengikuti jadwal acara utama.'
                            : 'Attendance session follows the main event schedule.'
                        }
                      />
                    </span>
                  </div>
                  <select
                    value={rsvpSession}
                    onChange={(e) =>
                      setRsvpSession(e.target.value as WeddingGuest['sessionChoice'])
                    }
                    disabled={rsvpStatus !== 'Hadir'}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none disabled:opacity-50"
                  >
                    {sessionOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {rsvpMessageLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={rsvpMessage}
                    onChange={(e) => setRsvpMessage(e.target.value)}
                    placeholder={
                      lang === 'ID'
                        ? 'Tuliskan doa restu dan harapan terbaik Anda...'
                        : 'Write your heartfelt wishes and prayers...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200 text-stone-900 focus:border-[#C5A059] focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="pt-4 mt-auto space-y-3">
                {TURNSTILE_PUBLIC_SITE_KEY && !settings.disableRsvpSubmission && (
                  <div className="space-y-1.5 relative z-0 isolate max-w-full overflow-x-auto">
                    <TurnstileWidget
                      siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                      action="public_form"
                      onToken={(tok) => {
                        setRsvpTurnstileToken(tok);
                        if (tok) setRsvpTurnstileError('');
                      }}
                      onError={() => setRsvpTurnstileToken('')}
                      resetKey={rsvpTurnstileResetKey}
                      theme="light"
                    />
                    {rsvpTurnstileError && (
                      <p className="text-[11px] font-semibold text-rose-600">
                        {rsvpTurnstileError}
                      </p>
                    )}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={
                    isSubmittingRsvp ||
                    Boolean(settings.disableRsvpSubmission) ||
                    !rsvpStatus
                  }
                  className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {settings.disableRsvpSubmission
                      ? lang === 'ID'
                        ? 'Konfirmasi Ditutup'
                        : 'RSVP Closed'
                      : isSubmittingRsvp
                      ? lang === 'ID'
                        ? 'Mengirim...'
                        : 'Sending...'
                      : !rsvpStatus
                      ? lang === 'ID'
                        ? 'Pilih Kehadiran Dulu'
                        : 'Select Attendance First'
                      : lang === 'ID'
                      ? 'Kirim RSVP & Ucapan'
                      : 'Send RSVP & Wishes'}
                  </span>
                </button>
              </div>
            </form>

            {/* Right Card: Live Guestbook Wishes Feed (Matches Left Card height cleanly) */}
            <div
              className={`inv-reveal inv-reveal-up h-full lg:min-h-[660px] lg:max-h-[760px] min-w-0 overflow-hidden rounded-3xl bg-[#FFFDF9]/95 p-5 sm:p-7 shadow-[0_18px_50px_rgba(175,145,95,0.12)] flex flex-col justify-between ${
                layoutArchetype === 'NUSANTARA_HERITAGE'
                  ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                  : 'border border-[#E7DCC8]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-stone-200/80 shrink-0 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MessageSquareHeart className="w-5 h-5 text-[#B68D40] shrink-0" />
                  <h3 className="font-editorial text-base sm:text-lg font-bold text-stone-900 truncate">
                    {wishesTitle} ({publicVisibleWishes.length})
                  </h3>
                </div>
                <span className="text-[11px] text-[#9A742B] font-semibold shrink-0">
                  {lang === 'ID' ? 'Doa Restu' : 'Wishes'}
                </span>
              </div>

              {/* Search Bar in Buku Tamu & Doa Restu Card */}
              <div className="mb-3 relative shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#B68D40] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={coverGuestSearch}
                    onChange={(e) => {
                      setCoverGuestSearch(e.target.value);
                    }}
                    placeholder={
                      lang === 'ID'
                        ? `Cari nama tamu atau ucapan di Buku Tamu...`
                        : `Search guest name or wishes in Guestbook...`
                    }
                    className="w-full pl-8 pr-7 py-2 rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/40 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#8B6914]"
                  />
                  {coverGuestSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverGuestSearch('');
                      }}
                      className="absolute right-2 inset-y-0 my-auto w-6 h-6 flex items-center justify-center text-stone-400 hover:text-stone-700"
                      title="Reset pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 max-h-[380px] lg:max-h-none overflow-y-auto space-y-3 pr-1">
                {filteredPublicWishes.length === 0 ? (
                  <div className="h-full min-h-[240px] sm:min-h-[280px] rounded-2xl border border-dashed border-[#D4AF37]/40 bg-[#FAF8F5]/80 p-5 sm:p-6 flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 flex items-center justify-center text-[#B68D40] mb-3">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <h4 className="font-serif text-base font-bold text-stone-800 mb-1">
                      {coverGuestSearch.trim()
                        ? lang === 'ID'
                          ? 'Ucapan Tidak Ditemukan'
                          : 'No Matching Wishes Found'
                        : lang === 'ID'
                        ? 'Belum Ada Ucapan & Doa'
                        : 'No Wishes Yet'}
                    </h4>
                    <p className="text-xs text-stone-500 max-w-xs leading-relaxed">
                      {coverGuestSearch.trim()
                        ? lang === 'ID'
                          ? `Tidak ada ucapan untuk pencarian "${coverGuestSearch}". Silakan pilih nama Anda dari daftar untuk mengisi form RSVP.`
                          : `No wishes matched "${coverGuestSearch}". Select your name from the suggestions to fill the RSVP form.`
                        : lang === 'ID'
                        ? 'Jadilah yang pertama menuliskan doa dan ucapan hangat untuk kedua mempelai.'
                        : 'Be the first to share your warm wishes and prayers for the couple.'}
                    </p>
                  </div>
                ) : (
                  filteredPublicWishes.map((w) => (
                    <div
                      key={w.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                        w.isPinned
                          ? 'bg-[#FAF6EE] border-[#D4AF37]/50'
                          : 'bg-white/90 border-stone-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-bold text-xs sm:text-sm text-stone-900 break-words">
                              {w.guestName}
                            </h4>
                            {w.isPinned && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40 text-[10px] font-bold">
                                <Pin className="w-2.5 h-2.5" />{' '}
                                {lang === 'ID' ? 'Disematkan' : 'Pinned'}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            w.rsvpStatus === 'Hadir'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : w.rsvpStatus === 'Tidak Hadir'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : w.rsvpStatus === 'Masih Ragu'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-stone-100 text-stone-600 border border-stone-200'
                          }`}
                        >
                          {lang === 'ID'
                            ? w.rsvpStatus === 'Tidak Hadir'
                              ? 'Berhalangan'
                              : w.rsvpStatus === 'Hadir' || w.rsvpStatus === 'Masih Ragu'
                              ? w.rsvpStatus
                              : 'Belum Konfirmasi'
                            : w.rsvpStatus === 'Hadir'
                            ? 'Attending'
                            : w.rsvpStatus === 'Tidak Hadir'
                            ? 'Unable to Attend'
                            : w.rsvpStatus === 'Masih Ragu'
                            ? 'Tentative'
                            : 'Unconfirmed'}{' '}
                          {w.rsvpStatus === 'Hadir'
                            ? `(${w.pax} ${lang === 'ID' ? 'Orang' : 'Pax'})`
                            : ''}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-stone-700 leading-relaxed break-words">
                        &ldquo;{w.message}&rdquo;
                      </p>

                      {w.replyFromCouple && (
                        <div className="mt-3 pl-3 border-l-2 border-[#D4AF37] bg-[#FAF8F5] p-2.5 rounded-r-xl text-xs text-stone-600">
                          <span className="font-bold text-[#8B6914] block mb-0.5">
                            {lang === 'ID' ? 'Balasan Mempelai:' : "Couple's Reply:"}
                          </span>
                          {w.replyFromCouple}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 mt-4 border-t border-stone-200/80 flex items-center justify-between gap-2 text-[11px] text-stone-500 shrink-0">
                <span className="truncate">
                  {lang === 'ID'
                    ? 'Terima kasih atas doa restunya'
                    : 'Thank you for your warm wishes'}
                </span>
                <span className="font-semibold text-[#9A742B] shrink-0">
                  {filteredPublicWishes.length}{' '}
                  {lang === 'ID' ? 'Doa Restu' : 'Wishes'}
                </span>
              </div>
            </div>
          </div>

          {/* KARTU E-TICKET & QR CODE CHECK-IN KEHADIRAN (DAVIDSHIMJS/QRCODEJS ENGINE) */}
          <div
            className={`inv-reveal inv-reveal-up mt-5 sm:mt-6 rounded-3xl bg-[#FFFDF9]/95 p-4 sm:p-6 shadow-[0_18px_50px_rgba(175,145,95,0.12)] flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 ${
              layoutArchetype === 'NUSANTARA_HERITAGE'
                ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                : 'border border-[#E7DCC8]'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowCheckInQrModal(true)}
                className="p-2.5 rounded-2xl bg-white border-2 border-[#D4AF37]/60 shadow-sm hover:scale-[1.02] transition-transform cursor-pointer shrink-0"
                title="Klik untuk memperbesar QR Code Check-In"
              >
                <QrCodeCanvas
                  text={guestCheckInUrl}
                  size={104}
                  colorDark="#1c1917"
                  colorLight="#ffffff"
                  correctLevel="M"
                  centerBadgeText="VIP"
                />
              </button>

              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 flex-wrap justify-center sm:justify-start">
                  {effectiveMatchedGuest?.attendanceStatus ===
                  'Hadir di Lokasi' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'ID'
                          ? 'Sudah Check-In'
                          : 'Checked-In'}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                      <QrCode className="w-3 h-3" />
                      <span>
                        {lang === 'ID'
                          ? 'QR Kehadiran'
                          : 'Check-In QR'}
                      </span>
                    </span>
                  )}
                </div>

                <h4 className="font-editorial text-base sm:text-lg font-bold text-stone-900 break-words">
                  {resolvedGuestDisplayName}
                </h4>
                <p className="text-xs text-stone-600 leading-relaxed max-w-xl">
                  {lang === 'ID'
                    ? 'Tunjukkan QR ini di meja penerima tamu saat tiba di lokasi acara.'
                    : 'Please show this QR code at the reception desk upon arrival.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-col items-center justify-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowCheckInQrModal(true)}
                className="flex-1 sm:w-44 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {effectiveMatchedGuest?.attendanceStatus === 'Hadir di Lokasi'
                    ? lang === 'ID'
                      ? 'Lihat Bukti Check-In'
                      : 'View Check-In Pass'
                    : lang === 'ID'
                    ? 'Buka QR & Check-In'
                    : 'Open QR & Check-In'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const dataUrl = renderQRCodeToDataUrl({
                    text: guestCheckInUrl,
                    size: 512,
                    colorDark: '#1c1917',
                    colorLight: '#ffffff',
                    correctLevel: 'M',
                  });
                  const a = document.createElement('a');
                  a.href = dataUrl;
                  a.download = `QR-CheckIn-${(
                    effectiveMatchedGuest?.invitationCode ||
                    resolvedGuestDisplayName ||
                    'Tamu'
                  ).replace(/[^a-zA-Z0-9_-]+/g, '-')}.png`;
                  a.click();
                }}
                className="flex-1 sm:w-44 py-2 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ID' ? 'Simpan QR (PNG)' : 'Save QR (PNG)'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* SECTION: AMPLOP DIGITAL & TANDA KASIH (LUXURY PEARL & CHAMPAGNE GOLD LIGHT CARDS) */}
      {settings.showGiftSection !== false && (
        <section id="gift" className="relative z-10 py-10 sm:py-16 px-3 sm:px-4 max-w-5xl mx-auto">
          <MotionSectionArtDivider archetype={layoutArchetype} preset={motionStylePreset} />
          <div id="amplop" className="scroll-mt-20" />
          <div
            className={`inv-reveal inv-reveal-up relative min-w-0 overflow-hidden rounded-3xl bg-[#FFFDF9]/95 p-5 sm:p-8 text-center shadow-[0_18px_50px_rgba(175,145,95,0.12)] ${
              layoutArchetype === 'NUSANTARA_HERITAGE'
                ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
                : 'border border-[#E7DCC8]'
            }`}
          >
            <FloralCornerOrnament position="top-left" size="sm" enabled={showFloral} />
            <FloralCornerOrnament position="top-right" size="sm" enabled={showFloral} />

            {layoutArchetype === 'NUSANTARA_HERITAGE' && (
              <NusantaraCarvingOrnament position="top" className="mb-3" />
            )}

            <div className="w-16 h-px bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mx-auto mb-3 relative z-10" />
            <span className="text-[11px] uppercase tracking-[0.25em] text-[#9A742B] font-bold relative z-10">
              {lang === 'ID' ? 'Tanda Kasih' : 'Wedding Gift'}
            </span>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 mt-1 mb-2 relative z-10">
              {lang === 'ID'
                ? settings.giftSectionTitle?.trim() ||
                  'Amplop Digital & Tanda Kasih'
                : 'Digital Envelope & Wedding Gift'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mx-auto mb-5 leading-relaxed relative z-10">
              {lang === 'ID'
                ? settings.giftSectionSubtitle?.trim() ||
                  'Doa restu Anda merupakan karunia terindah bagi kami. Apabila berkenan memberikan tanda kasih, dapat melalui pilihan berikut:'
                : 'Your prayers and blessings are our greatest gift. If you wish to share a token of love, you may use the options below:'}
            </p>

            {/* Segmented Gift Category Filter Tabs (hidden when Mayar/Gateway Exclusive Mode is active) */}
            {!(
              settings.giftGatewayConfig?.enabled &&
              settings.giftGatewayConfig?.hideManualChannels
            ) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-[#FAF8F5] border border-[#E7DCC8] max-w-2xl mx-auto mb-6 relative z-10 shadow-2xs">
              {[
                {
                  id: 'ALL' as const,
                  label: lang === 'ID' ? 'Semua' : 'All Methods',
                },
                {
                  id: 'BANK' as const,
                  label: lang === 'ID' ? 'Rekening Bank' : 'Bank Transfer',
                },
                {
                  id: 'QRIS' as const,
                  label: 'QRIS',
                },
                ...((settings.bankAccounts || []).some(
                  (acc) => acc.type === 'CRYPTO' || acc.type === 'PAYPAL'
                )
                  ? [
                      {
                        id: 'GLOBAL_CRYPTO' as const,
                        label:
                          lang === 'ID' ? 'Global & Kripto' : 'Global & Crypto',
                      },
                    ]
                  : []),
                ...(Array.isArray(settings.giftWishlistItems) &&
                settings.giftWishlistItems.length > 0
                  ? [
                      {
                        id: 'WISHLIST' as const,
                        label:
                          lang === 'ID' ? 'Daftar Kado' : 'Gift Registry',
                      },
                    ]
                  : []),
              ].map((tab) => {
                const isSelected = giftCategoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGiftCategoryFilter(tab.id)}
                    className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] text-white shadow-sm'
                        : 'bg-white/80 hover:bg-[#FAF3E3] text-stone-700 hover:text-[#8B6914] border border-stone-200/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            )}

            {(() => {
              const hideManualGiftChannels = Boolean(
                settings.giftGatewayConfig?.enabled &&
                  settings.giftGatewayConfig?.hideManualChannels
              );
              const filteredAccounts = settings.bankAccounts.filter((acc) => {
                const accType = acc.type || 'BANK';
                if (giftCategoryFilter === 'BANK') {
                  return accType === 'BANK' || accType === 'EWALLET';
                }
                if (giftCategoryFilter === 'GLOBAL_CRYPTO') {
                  return (
                    accType === 'CRYPTO' ||
                    accType === 'PAYPAL' ||
                    accType === 'EWALLET'
                  );
                }
                return true;
              });
              const displayedBankAccounts =
                filteredAccounts.length > 0
                  ? filteredAccounts
                  : settings.bankAccounts;
              const giftUnifiedWidthClass =
                displayedBankAccounts.length >= 3
                  ? 'w-full'
                  : 'max-w-3xl mx-auto';

              return (
                <>
                  {/* Third-Party Payment Gateway Card (Midtrans / Xendit / Konvert.id / Levelwise / Mayar / Saweria) */}
                  {settings.giftGatewayConfig?.enabled &&
                    giftCategoryFilter !== 'WISHLIST' && (
                      <div className="max-w-2xl mx-auto mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F3E9D2] border border-[#D4AF37]/50 text-left shadow-xs relative z-10 space-y-3">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-bold uppercase tracking-wider">
                              {settings.giftGatewayConfig.provider === 'KONVERT_ID'
                                ? 'Konvert.id'
                                : settings.giftGatewayConfig.provider === 'LEVELWISE'
                                  ? 'Levelwise'
                                  : settings.giftGatewayConfig.provider === 'MIDTRANS'
                                    ? 'Midtrans'
                                    : settings.giftGatewayConfig.provider === 'XENDIT'
                                      ? 'Xendit'
                                      : settings.giftGatewayConfig.provider === 'MAYAR'
                                        ? 'Mayar'
                                        : settings.giftGatewayConfig.provider === 'SAWERIA'
                                          ? 'Saweria'
                                          : 'Pembayaran Instan'}
                            </span>
                            <h3 className="text-sm sm:text-base font-bold text-stone-900 mt-1.5">
                              {settings.giftGatewayConfig.label?.trim() ||
                                (lang === 'ID'
                                  ? 'Kirim Tanda Kasih Instan'
                                  : 'Send Instant Digital Gift')}
                            </h3>
                            <p className="text-xs text-stone-600 mt-0.5">
                              {settings.giftGatewayConfig.description?.trim() ||
                                (lang === 'ID'
                                  ? 'Mendukung QRIS, Virtual Account Bank, E-Wallet (GoPay, OVO, DANA, ShopeePay) & Kartu.'
                                  : 'Supports QRIS, Virtual Account, E-Wallets, and Cards.')}
                            </p>
                          </div>
                        </div>

                        {settings.giftGatewayConfig.mode === 'API_CHECKOUT' &&
                        (settings.giftGatewayConfig.provider === 'MIDTRANS' ||
                          settings.giftGatewayConfig.provider === 'XENDIT' ||
                          settings.giftGatewayConfig.provider === 'MAYAR') ? (
                          activeGatewayTx ? (
                            <div className="space-y-3 pt-1">
                              {activeGatewayTx.status === 'PAID_VERIFIED' ? (
                                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="inline-flex items-center gap-2 font-extrabold text-emerald-800 text-xs sm:text-sm">
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                      <span>
                                        {lang === 'ID'
                                          ? 'Pembayaran Berhasil & Tercatat'
                                          : 'Payment Verified & Recorded'}
                                      </span>
                                    </div>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800">
                                      {activeGatewayTx.orderId}
                                    </span>
                                  </div>
                                  <div className="text-xs text-emerald-900 space-y-0.5">
                                    <p>
                                      {lang === 'ID' ? 'Terima kasih' : 'Thank you'},{' '}
                                      <strong>{activeGatewayTx.guestName}</strong>.
                                    </p>
                                    <p>
                                      {lang === 'ID'
                                        ? 'Tanda kasih sebesar'
                                        : 'Your gift of'}{' '}
                                      <strong>{activeGatewayTx.amountDisplay}</strong>{' '}
                                      {activeGatewayTx.paymentType
                                        ? `(${activeGatewayTx.paymentType}) `
                                        : ''}
                                      {lang === 'ID'
                                        ? 'telah berhasil diterima dan tercatat otomatis di Buku Kas Mempelai.'
                                        : 'has been received and recorded automatically.'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveGatewayTx(null);
                                      setGatewayGiftMessage('');
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition-colors"
                                  >
                                    {lang === 'ID'
                                      ? 'Kirim Tanda Kasih Lagi'
                                      : 'Send Another Gift'}
                                  </button>
                                </div>
                              ) : activeGatewayTx.status === 'CANCELLED' ? (
                                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2.5">
                                  <p className="text-xs font-extrabold">
                                    {lang === 'ID'
                                      ? `Transaksi ${activeGatewayTx.orderId} dibatalkan atau kedaluwarsa.`
                                      : `Transaction ${activeGatewayTx.orderId} expired or cancelled.`}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setActiveGatewayTx(null)}
                                    className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs cursor-pointer"
                                  >
                                    {lang === 'ID'
                                      ? 'Buat Pembayaran Baru'
                                      : 'Try Again'}
                                  </button>
                                </div>
                              ) : (
                                <div className="p-4 rounded-2xl bg-white border border-[#D4AF37]/60 space-y-3 shadow-2xs">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-extrabold">
                                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                                      <span>
                                        {lang === 'ID'
                                          ? 'Menunggu Pembayaran...'
                                          : 'Waiting for Payment...'}
                                      </span>
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 font-mono text-[10px] font-bold text-stone-700">
                                      {activeGatewayTx.orderId}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-stone-100 py-2.5">
                                    <div>
                                      <p className="text-[11px] text-stone-500">
                                        {lang === 'ID' ? 'Pengirim' : 'Sender'}
                                      </p>
                                      <p className="text-xs sm:text-sm font-extrabold text-stone-900">
                                        {activeGatewayTx.guestName}
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-[11px] text-stone-500">
                                        {lang === 'ID' ? 'Nominal' : 'Amount'}
                                      </p>
                                      <p className="text-sm sm:text-base font-extrabold text-[#8B6914]">
                                        {activeGatewayTx.amountDisplay}
                                      </p>
                                    </div>
                                  </div>

                                  <p className="text-[11px] text-stone-600 leading-relaxed">
                                    {lang === 'ID'
                                      ? 'Selesaikan pembayaran di halaman Mayar. Status transaksi di halaman ini ditunggu otomatis setiap 3 detik hingga berhasil dan tercatat.'
                                      : 'Complete payment on the checkout page. This page automatically checks status every 3 seconds until verified.'}
                                  </p>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {activeGatewayTx.redirectUrl && (
                                      <a
                                        href={activeGatewayTx.redirectUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex-1 min-w-[160px] py-2.5 px-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
                                      >
                                        <span>
                                          {lang === 'ID'
                                            ? 'Buka Halaman Bayar'
                                            : 'Open Payment Page'}
                                        </span>
                                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isCheckingGatewayStatus}
                                      onClick={() =>
                                        void checkGatewayTxStatus(
                                          activeGatewayTx.orderId
                                        )
                                      }
                                      className="py-2.5 px-3.5 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] text-[#8B6914] border border-[#D4AF37]/45 font-bold text-xs cursor-pointer disabled:opacity-50"
                                    >
                                      {isCheckingGatewayStatus
                                        ? lang === 'ID'
                                          ? 'Mengecek...'
                                          : 'Checking...'
                                        : lang === 'ID'
                                          ? 'Cek Status'
                                          : 'Check Status'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActiveGatewayTx(null)}
                                      className="py-2.5 px-3 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 font-semibold text-xs cursor-pointer"
                                    >
                                      {lang === 'ID' ? 'Ubah' : 'Change'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                          <div className="space-y-3 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                settings.giftGatewayConfig.presetAmounts || [
                                  50000, 100000, 250000, 500000,
                                ]
                              ).map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => setGatewayGiftAmount(amt)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                    gatewayGiftAmount === amt
                                      ? 'bg-stone-900 text-white border-stone-900'
                                      : 'bg-white text-stone-700 border-stone-200 hover:border-[#C5A059]'
                                  }`}
                                >
                                  Rp {amt.toLocaleString('id-ID')}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="number"
                                min={10000}
                                step={10000}
                                value={gatewayGiftAmount || ''}
                                onChange={(e) =>
                                  setGatewayGiftAmount(Number(e.target.value) || 0)
                                }
                                placeholder="Nominal (Rp)"
                                className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-900"
                              />
                              <input
                                type="text"
                                value={
                                  gatewayGiftName ||
                                  effectiveMatchedGuest?.guestName ||
                                  (guestParamName ? guestParamName.trim() : '')
                                }
                                onChange={(e) => {
                                  setGatewayGiftName(e.target.value);
                                  if (gatewayGiftError) setGatewayGiftError('');
                                }}
                                placeholder={
                                  lang === 'ID'
                                    ? 'Nama lengkap pengirim *'
                                    : 'Sender full name *'
                                }
                                className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                              />
                            </div>

                            <input
                              type="text"
                              value={gatewayGiftMessage}
                              onChange={(e) => setGatewayGiftMessage(e.target.value)}
                              placeholder={
                                lang === 'ID'
                                  ? 'Pesan / doa singkat (opsional)'
                                  : 'Short message / wishes (optional)'
                              }
                              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                            />

                            {gatewayGiftError && (
                              <p className="text-xs font-semibold text-rose-600">
                                {gatewayGiftError}
                              </p>
                            )}

                            <button
                              type="button"
                              disabled={isLaunchingGiftGateway}
                              onClick={async () => {
                                setGatewayGiftError('');
                                const resolvedSenderName =
                                  gatewayGiftName.trim() ||
                                  effectiveMatchedGuest?.guestName ||
                                  (guestParamName ? guestParamName.trim() : '');
                                if (!resolvedSenderName) {
                                  setGatewayGiftError(
                                    lang === 'ID'
                                      ? 'Mohon isi nama pengirim terlebih dahulu agar tercatat di buku kado.'
                                      : 'Please enter the sender name first.'
                                  );
                                  return;
                                }
                                if (!gatewayGiftAmount || gatewayGiftAmount < 10000) {
                                  setGatewayGiftError(
                                    'Nominal minimal Rp 10.000.'
                                  );
                                  return;
                                }
                                setIsLaunchingGiftGateway(true);
                                try {
                                  const res = await fetch('/api/gift/checkout', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      clientId: activeClientId,
                                      invitationCode:
                                        effectiveMatchedGuest?.invitationCode,
                                      provider: settings.giftGatewayConfig?.provider,
                                      amount: gatewayGiftAmount,
                                      guestName: resolvedSenderName,
                                      message: gatewayGiftMessage.trim() || undefined,
                                      coupleLabel: `${settings.groomNickname} & ${settings.brideNickname}`,
                                      returnUrl:
                                        typeof window !== 'undefined'
                                          ? window.location.href
                                          : undefined,
                                    }),
                                  });
                                  const data = await res.json().catch(() => ({}));
                                  if (!res.ok || !data?.redirectUrl) {
                                    setGatewayGiftError(
                                      data?.error ||
                                        'Gagal membuka halaman pembayaran.'
                                    );
                                    return;
                                  }
                                  setActiveGatewayTx({
                                    orderId: String(data.orderId || ''),
                                    guestName: resolvedSenderName,
                                    amount: gatewayGiftAmount,
                                    amountDisplay: `Rp ${gatewayGiftAmount.toLocaleString('id-ID')}`,
                                    redirectUrl: String(data.redirectUrl),
                                    status: 'PENDING',
                                    paymentType: null,
                                  });
                                  window.open(
                                    data.redirectUrl,
                                    '_blank',
                                    'noopener,noreferrer'
                                  );
                                } catch {
                                  setGatewayGiftError(
                                    'Gagal menghubungi layanan pembayaran.'
                                  );
                                } finally {
                                  setIsLaunchingGiftGateway(false);
                                }
                              }}
                              className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                            >
                              <ExternalLink className="w-4 h-4 text-[#D4AF37] shrink-0" />
                              <span>
                                {isLaunchingGiftGateway
                                  ? 'Menyiapkan Pembayaran...'
                                  : `Kirim & Bayar (Rp ${gatewayGiftAmount.toLocaleString('id-ID')})`}
                              </span>
                            </button>
                          </div>
                          )
                        ) : settings.giftGatewayConfig.paymentLinkUrl?.trim() ? (
                          <div className="space-y-2.5 pt-1">
                            <input
                              type="text"
                              value={
                                gatewayGiftName ||
                                effectiveMatchedGuest?.guestName ||
                                (guestParamName ? guestParamName.trim() : '')
                              }
                              onChange={(e) => {
                                setGatewayGiftName(e.target.value);
                                if (gatewayGiftError) setGatewayGiftError('');
                              }}
                              placeholder={
                                lang === 'ID'
                                  ? 'Nama lengkap pengirim (wajib diisi) *'
                                  : 'Sender full name (required) *'
                              }
                              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                            />
                            {gatewayGiftError && (
                              <p className="text-xs font-semibold text-rose-600">
                                {gatewayGiftError}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const resolvedSenderName =
                                  gatewayGiftName.trim() ||
                                  effectiveMatchedGuest?.guestName ||
                                  (guestParamName ? guestParamName.trim() : '');
                                if (!resolvedSenderName) {
                                  setGatewayGiftError(
                                    lang === 'ID'
                                      ? 'Mohon isi nama lengkap pengirim terlebih dahulu agar tercatat.'
                                      : 'Please enter the sender name first.'
                                  );
                                  return;
                                }
                                setGatewayGiftError('');
                                const targetUrl = /^https?:\/\//i.test(
                                  settings.giftGatewayConfig!.paymentLinkUrl!.trim()
                                )
                                  ? settings.giftGatewayConfig!.paymentLinkUrl!.trim()
                                  : `https://${settings.giftGatewayConfig!.paymentLinkUrl!.trim()}`;
                                try {
                                  await fetch('/api/gift/record', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      action: 'CREATE',
                                      clientId: activeClientId,
                                      guestName: resolvedSenderName,
                                      invitationCode:
                                        effectiveMatchedGuest?.invitationCode,
                                      channel: 'PAYMENT_LINK',
                                      providerLabel:
                                        settings.giftGatewayConfig?.label?.trim() ||
                                        settings.giftGatewayConfig?.provider ||
                                        'Tautan Pembayaran',
                                      amount: 0,
                                      amountDisplay: 'Via Tautan Pembayaran',
                                      currency: 'IDR',
                                    }),
                                  });
                                } catch {
                                  // Continue opening payment link
                                }
                                window.open(targetUrl, '_blank', 'noopener,noreferrer');
                              }}
                              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:opacity-95 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4 shrink-0" />
                              <span>
                                {settings.giftGatewayConfig.label?.trim() ||
                                  'Catat & Buka Halaman Pembayaran'}
                              </span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )}

                  {!hideManualGiftChannels &&
                    giftCategoryFilter !== 'QRIS' &&
                    giftCategoryFilter !== 'WISHLIST' &&
                    displayedBankAccounts.length > 0 && (
                      <div
                        className={`grid grid-cols-1 gap-4 mb-6 text-left items-stretch relative z-10 ${giftUnifiedWidthClass} ${
                          displayedBankAccounts.length === 1
                            ? 'md:grid-cols-1'
                            : displayedBankAccounts.length === 2
                              ? 'md:grid-cols-2'
                              : 'md:grid-cols-3'
                        }`}
                      >
                        {displayedBankAccounts.map((acc) => {
                  const isCopied = copiedAccountId === acc.id;
                  const accType = acc.type || 'BANK';
                  const isCrypto = accType === 'CRYPTO';
                  const isPaypal = accType === 'PAYPAL';
                  const isEwallet = accType === 'EWALLET';

                  const rawPaypalCandidate =
                    acc.branchOrNote &&
                    /^(https?:\/\/|paypal\.me\/)/i.test(acc.branchOrNote.trim())
                      ? acc.branchOrNote.trim()
                      : acc.accountNumber &&
                        /^(https?:\/\/|paypal\.me\/)/i.test(acc.accountNumber.trim())
                      ? acc.accountNumber.trim()
                      : '';
                  const paypalDirectUrl = rawPaypalCandidate
                    ? /^https?:\/\//i.test(rawPaypalCandidate)
                      ? rawPaypalCandidate
                      : `https://${rawPaypalCandidate}`
                    : '';

                  return (
                    <div
                      key={acc.id}
                      className="relative h-full min-w-0 overflow-hidden rounded-2xl p-4 sm:p-5 flex flex-col justify-between bg-gradient-to-br from-[#FFFDF9] via-[#FAF3E3] to-[#F3E5C8] border border-[#D4AF37]/50 text-stone-900 shadow-lg transition-all"
                    >
                      {/* Subtle Metallic Card Watermark Circle */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-gradient-to-br from-[#D4AF37]/20 to-transparent blur-md"
                      />

                      <div className="relative z-10">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap mb-2.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                              isCrypto
                                ? 'bg-amber-100/80 text-amber-900 border-amber-300'
                                : isPaypal
                                ? 'bg-sky-100/80 text-sky-900 border-sky-300'
                                : isEwallet
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-[#FAF3E3] text-[#8B6914] border-[#D4AF37]/40'
                            }`}
                          >
                            {isCrypto
                              ? lang === 'ID'
                                ? 'DOMPET KRIPTO'
                                : 'CRYPTO WALLET'
                              : isPaypal
                              ? 'PAYPAL'
                              : isEwallet
                              ? lang === 'ID'
                                ? 'DOMPET DIGITAL'
                                : 'E-WALLET'
                              : lang === 'ID'
                              ? 'TRANSFER BANK'
                              : 'BANK TRANSFER'}
                          </span>

                          {isCrypto && (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-amber-300/80 text-[10px] font-mono font-bold text-amber-900">
                              {acc.cryptoNetwork ||
                                acc.branchOrNote ||
                                'USDT • TRC20 / BEP20 / ERC20'}
                            </span>
                          )}
                        </div>

                        {/* Luxury Metallic VIP Card Row: EMV Smart Chip + Bank/Issuer Name */}
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <GoldEmvChipIcon className="w-10 h-7 drop-shadow-2xs" />
                          <span className="font-editorial text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#8B6914] text-right">
                            {acc.bankName || (isPaypal ? 'PayPal' : 'Bank')}
                          </span>
                        </div>

                        {(() => {
                          const isUnlocked = Boolean(
                            unlockedGiftAccountIds[acc.id]
                          );
                          const displayDestination = isUnlocked
                            ? acc.accountNumber
                            : maskGiftDestination(acc.accountNumber, isCrypto);
                          return (
                            <>
                              {isCrypto ? (
                                <div className="rounded-xl bg-white/90 border border-amber-200/90 px-3 py-2 mb-1.5 flex items-center justify-between gap-2">
                                  <p className="font-mono text-xs sm:text-sm font-bold text-stone-900 break-all leading-snug">
                                    {displayDestination}
                                  </p>
                                  {!isUnlocked && (
                                    <Lock className="w-3.5 h-3.5 text-[#8B6914] shrink-0" />
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 mb-1">
                                  <p className="font-mono text-base sm:text-lg font-extrabold text-stone-900 tracking-[0.12em] drop-shadow-[0_1px_0_rgba(255,255,255,0.95)] break-all">
                                    {displayDestination}
                                  </p>
                                  {!isUnlocked && (
                                    <Lock className="w-3.5 h-3.5 text-[#8B6914] shrink-0" />
                                  )}
                                </div>
                              )}
                              {!isUnlocked && (
                                <p className="text-[11px] font-medium text-[#8B6914] mb-1.5">
                                  {lang === 'ID'
                                    ? 'Isi nama & nominal untuk membuka nomor tujuan'
                                    : 'Enter sender name & amount to reveal number'}
                                </p>
                              )}
                            </>
                          );
                        })()}

                        {acc.accountHolder && (
                          <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                            {isCrypto ? acc.accountHolder : `a.n. ${acc.accountHolder}`}
                          </p>
                        )}

                        {!isCrypto && acc.branchOrNote && (
                          <p className="text-[11px] text-stone-600 mt-0.5 break-words">
                            {lang === 'EN'
                              ? acc.branchOrNote
                                  .replace(
                                    /Konfirmasi via WhatsApp setelah transfer/gi,
                                    'Please confirm via WhatsApp after transfer'
                                  )
                                  .replace(/KCP\s+/gi, 'Branch ')
                              : acc.branchOrNote}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 space-y-2 relative z-10">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenGiftProceedModal({
                              kind: 'ACCOUNT',
                              accountId: acc.id,
                              bankName: acc.bankName || (isPaypal ? 'PayPal' : 'Bank'),
                              accountNumber: acc.accountNumber,
                              accountHolder: acc.accountHolder,
                              branchOrNote: acc.branchOrNote,
                              accType: acc.type || 'BANK',
                              cryptoNetwork: acc.cryptoNetwork,
                              paypalDirectUrl,
                            })
                          }
                          className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : unlockedGiftAccountIds[acc.id]
                                ? 'bg-white hover:bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40'
                                : 'bg-stone-900 hover:bg-stone-800 text-white shadow-xs'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {isCrypto
                                  ? lang === 'ID'
                                    ? 'Alamat Wallet Tersalin'
                                    : 'Wallet Copied!'
                                  : lang === 'ID'
                                  ? 'Nomor Disalin!'
                                  : 'Copied!'}
                              </span>
                            </>
                          ) : unlockedGiftAccountIds[acc.id] ? (
                            <>
                              <Copy className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {lang === 'ID'
                                  ? 'Catat Lagi / Salin Nomor'
                                  : 'Record Again / Copy'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {isCrypto
                                  ? lang === 'ID'
                                    ? 'Catat & Lihat Wallet'
                                    : 'Record & View Wallet'
                                  : isPaypal
                                  ? lang === 'ID'
                                    ? 'Catat & Buka PayPal'
                                    : 'Record & Open PayPal'
                                  : isEwallet
                                  ? lang === 'ID'
                                    ? 'Catat & Lihat E-Wallet'
                                    : 'Record & View E-Wallet'
                                  : lang === 'ID'
                                  ? 'Catat & Lihat No. Rekening'
                                  : 'Record & View Account'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* QRIS & Physical Gift Card Section */}
            {((!hideManualGiftChannels && settings.showQrisButton !== false) ||
              (settings.showPhysicalGiftAddress !== false &&
                Boolean(settings.giftShippingAddress?.trim()))) && (
              <div className="pt-4 border-t border-stone-200/80 space-y-4">
                {!hideManualGiftChannels && settings.showQrisButton !== false && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenGiftProceedModal({
                          kind: 'QRIS',
                          accountId: 'qris-digital-envelope',
                          bankName: 'QRIS Amplop Digital',
                          accountNumber: 'QRIS',
                          accountHolder:
                            settings.giftRecipientName &&
                            settings.giftRecipientName !== 'Mempelai'
                              ? settings.giftRecipientName
                              : displayTitleFull,
                          accType: 'QRIS',
                        })
                      }
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
                    >
                      <QrCode className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <span>
                        {lang === 'ID'
                          ? 'Catat & Tampilkan Barcode QRIS'
                          : 'Record & Show QRIS Barcode'}
                      </span>
                    </button>
                  </div>
                )}

                {settings.showPhysicalGiftAddress !== false &&
                  Boolean(settings.giftShippingAddress?.trim()) && (
                    <div
                      className={`${giftUnifiedWidthClass} min-w-0 overflow-hidden rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/35 p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                            <Gift className="w-3.5 h-3.5 text-[#B68D40] shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'KIRIM KADO FISIK'
                                : 'PHYSICAL GIFT ADDRESS'}
                            </span>
                          </span>
                          {settings.giftRecipientName && (
                            <span className="text-xs font-bold text-stone-800">
                              {lang === 'ID' ? 'Penerima:' : 'Recipient:'}{' '}
                              {settings.giftRecipientName}
                            </span>
                          )}
                        </div>
                        {unlockedGiftAccountIds['physical-gift-address'] ? (
                          <p className="text-xs sm:text-sm font-bold text-stone-900 break-words pt-0.5">
                            {settings.giftShippingAddress}
                          </p>
                        ) : (
                          <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5 pt-0.5">
                            <Lock className="w-3.5 h-3.5 text-[#8B6914] shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'Alamat lengkap terbuka setelah mencatat nama pengirim & kado'
                                : 'Full address unlocks after recording sender & gift details'}
                            </span>
                          </p>
                        )}
                        <p className="text-[11px] text-stone-500">
                          {lang === 'ID'
                            ? settings.giftShippingNote?.trim() ||
                              'Konfirmasi pengiriman bingkisan dapat melalui keluarga atau panitia acara.'
                            : 'Please confirm physical gift delivery with our family or wedding committee.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenGiftProceedModal({
                            kind: 'PHYSICAL_GIFT',
                            accountId: 'physical-gift-address',
                            bankName:
                              lang === 'ID'
                                ? 'Kirim Kado / Bingkisan Fisik'
                                : 'Physical Wedding Gift',
                            accountNumber: settings.giftShippingAddress || '',
                            accountHolder:
                              settings.giftRecipientName || displayTitleFull,
                            branchOrNote: settings.giftShippingNote || '',
                          })
                        }
                        className={`w-full sm:w-auto shrink-0 py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          copiedAccountId === 'physical-gift-address'
                            ? 'bg-emerald-600 text-white'
                            : unlockedGiftAccountIds['physical-gift-address']
                              ? 'bg-white hover:bg-[#FAF3E3] text-[#8B6914] border border-[#D4AF37]/40'
                              : 'bg-stone-900 hover:bg-stone-800 text-white shadow-xs'
                        }`}
                      >
                        {copiedAccountId === 'physical-gift-address' ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lang === 'ID' ? 'Alamat Tersalin!' : 'Address Copied!'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'Catat & Lihat Alamat Kado'
                                : 'Record & View Address'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
              </div>
            )}
                </>
              );
            })()}

            {/* WISHLIST KADO / GIFT REGISTRY CARDS (WHEN CONFIGURED) */}
            {(giftCategoryFilter === 'ALL' || giftCategoryFilter === 'WISHLIST') &&
              Array.isArray(settings.giftWishlistItems) &&
              settings.giftWishlistItems.length > 0 && (
                <div className="pt-5 mt-5 border-t border-stone-200/80 space-y-4 relative z-10 text-left">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A742B]">
                        {lang === 'ID'
                          ? '🎁 Referensi Kado Pilihan'
                          : '🎁 Curated Gift Wishlist Registry'}
                      </span>
                      <h3 className="font-editorial text-base sm:text-lg font-bold text-stone-900">
                        {lang === 'ID'
                          ? 'Daftar Referensi Kado Mempelai / Tuan Rumah'
                          : 'Host & Couple Gift Registry'}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-bold">
                      {settings.giftWishlistItems.length}{' '}
                      {lang === 'ID' ? 'Item Kado' : 'Wishlist Items'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {settings.giftWishlistItems.map((item, wIdx) => {
                      const targetHref =
                        item.storeUrl && item.storeUrl.trim() !== ''
                          ? item.storeUrl.trim()
                          : '#rsvp';
                      const isExternalStore = /^https?:\/\//i.test(targetHref);
                      return (
                        <div
                          key={item.id || wIdx}
                          className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 flex flex-col justify-between gap-3 shadow-2xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[#D4AF37]/35 text-[#8B6914] text-[10px] font-extrabold">
                                {lang === 'ID'
                                  ? `🎁 Kado #${wIdx + 1}`
                                  : `🎁 Wishlist #${wIdx + 1}`}
                              </span>
                              {item.reservedBy && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold truncate">
                                  ✓ {item.reservedBy}
                                </span>
                              )}
                            </div>
                            <p className="font-editorial text-sm sm:text-base font-bold text-stone-900 pt-1 break-words">
                              {item.itemName}
                            </p>
                            {item.priceEstimate && (
                              <p className="text-xs font-semibold text-[#9A742B]">
                                {item.priceEstimate}
                              </p>
                            )}
                          </div>

                          <a
                            href={targetHref}
                            target={isExternalStore ? '_blank' : undefined}
                            rel={
                              isExternalStore ? 'noopener noreferrer' : undefined
                            }
                            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                          >
                            <span>
                              {lang === 'ID'
                                ? 'Lihat Barang / Kirim Kado ↗'
                                : 'View Item / Send Gift ↗'}
                            </span>
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
          </div>
        </section>
      )}

      {/* CLOSING FOOTER CARD (HIGH-CONTRAST PEARL & CHAMPAGNE GOLD CARD) */}
      <footer className="relative z-10 pt-6 sm:pt-10 pb-12 sm:pb-16 px-3 sm:px-4 max-w-5xl mx-auto">
        <div
          className={`inv-reveal inv-reveal-up relative overflow-hidden rounded-3xl bg-[#FFFDF9]/95 p-7 sm:p-12 md:p-14 text-center shadow-[0_18px_50px_rgba(175,145,95,0.16)] ${
            layoutArchetype === 'NUSANTARA_HERITAGE'
              ? 'border-2 border-[#C5A059]/60 outline outline-1 outline-offset-4 outline-[#C5A059]/30'
              : 'border border-[#E7DCC8]'
          }`}
        >
          <FloralCornerOrnament position="top-left" enabled={showFloral} />
          <FloralCornerOrnament position="top-right" enabled={showFloral} />
          <FloralCornerOrnament position="bottom-left" enabled={showFloral} />
          <FloralCornerOrnament position="bottom-right" enabled={showFloral} />

          {layoutArchetype === 'NUSANTARA_HERITAGE' ? (
            <NusantaraCarvingOrnament position="top" className="mb-6 sm:mb-8 relative z-10" />
          ) : (
            <div className="w-28 h-0.5 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mx-auto mb-6 sm:mb-8 relative z-10" />
          )}

          {closingBadge && closingBadge !== '-' && (
            <span className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-[#9A742B] font-bold block mb-4 sm:mb-5 relative z-10">
              {closingBadge}
            </span>
          )}

          <p className="text-xs sm:text-base text-stone-700 font-medium leading-relaxed max-w-2xl mx-auto mb-8 sm:mb-10 relative z-10">
            {localizedClosingText}
          </p>

          {/* Inner Champagne Gold Couple Signature Box */}
          <div className="max-w-lg mx-auto rounded-2xl bg-gradient-to-b from-[#FAF8F5] to-[#FAF3E3]/75 border border-[#D4AF37]/40 px-6 sm:px-10 py-6 sm:py-9 shadow-2xs relative z-10">
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.22em] text-[#9A742B] font-bold mb-4 sm:mb-5">
              {closingSignature}
            </p>
            <p className="font-script text-3xl sm:text-5xl font-normal text-stone-900 py-2 leading-normal">
              {displayTitleShort}
            </p>
            {displayTitleFull !== displayTitleShort && (
              hasSecondProfile ? (
                <div className="mt-5 sm:mt-6 pt-5 sm:pt-6 border-t border-[#D4AF37]/30 flex flex-col items-center justify-center gap-2 sm:gap-3">
                  <span className="font-editorial text-xs sm:text-base text-stone-800 font-bold leading-snug break-words">
                    {settings.groomFullName}
                  </span>
                  <span className="block font-script text-2xl sm:text-3xl text-[#B68D40] leading-none py-0.5">
                    &amp;
                  </span>
                  <span className="font-editorial text-xs sm:text-base text-stone-800 font-bold leading-snug break-words">
                    {settings.brideFullName}
                  </span>
                </div>
              ) : (
                <p className="font-editorial text-xs sm:text-sm text-stone-700 font-semibold mt-4 pt-4 border-t border-[#D4AF37]/25">
                  {displayTitleFull}
                </p>
              )
            )}
          </div>

          <div className="w-20 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent mx-auto mt-8 sm:mt-10 mb-4" />

          {renderDeveloperCreditBar(false)}
        </div>
      </footer>

      {/* BOTTOM FLOATING NAVIGATION BAR (Hidden while inside 3D Cinema stage so there is NEVER double bottom-bar clutter!) */}
      {!(isCinema3DActive && isCinema3DStageInView) && (
      <nav className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.25rem)] max-w-md sm:w-auto sm:max-w-none bg-[#FFFDF9]/95 backdrop-blur-2xl border border-[#E7DCC8] rounded-2xl sm:rounded-full px-1.5 sm:px-3.5 py-1.5 sm:py-2 shadow-[0_10px_32px_rgba(28,25,23,0.14)] flex items-center justify-around sm:justify-center gap-0.5 sm:gap-2">
        {[
          {
            href: isCinema3DActive ? '#cinema-3d' : '#pembuka',
            label: isCinema3DActive
              ? '3D Tour'
              : lang === 'ID'
              ? 'Beranda'
              : 'Home',
            icon: Sparkles,
          },
          ...(!isCinema3DActive && visibleEvents.length > 0
            ? [
                {
                  href: '#acara',
                  label: lang === 'ID' ? 'Acara' : 'Events',
                  icon: Calendar,
                },
              ]
            : []),
          ...(!isCinema3DActive && (showLoveStory || showGallery)
            ? [
                {
                  href: '#galeri',
                  label: lang === 'ID' ? 'Galeri' : 'Gallery',
                  icon: Camera,
                },
              ]
            : []),
          ...(isCinema3DActive
            ? [
                {
                  href: '#story-instagram',
                  label: 'Story',
                  icon: Camera,
                },
              ]
            : []),
          ...(settings.showRsvpSection !== false
            ? [
                {
                  href: '#rsvp',
                  label: 'RSVP',
                  icon: MessageSquareHeart,
                },
              ]
            : []),
          ...(settings.showGiftSection !== false
            ? [
                {
                  href: '#gift',
                  label: lang === 'ID' ? 'Kado' : 'Gift',
                  icon: Gift,
                },
              ]
            : []),
        ].map((nav) => {
          const IconComp = nav.icon;
          return (
            <a
              key={nav.href}
              href={nav.href}
              className="flex-1 sm:flex-initial px-1.5 sm:px-3 py-1 sm:py-1.5 rounded-xl sm:rounded-full text-[10px] sm:text-xs font-bold text-stone-700 hover:text-[#8B6914] hover:bg-[#FAF3E3] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-colors"
            >
              <IconComp className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#B68D40] shrink-0" />
              <span className="truncate">{nav.label}</span>
            </a>
          );
        })}
      </nav>
      )}

      {/* MODAL: E-TICKET & QR CODE CHECK-IN KEHADIRAN (AUTO CHECK-IN ON SCAN) */}
      {showCheckInQrModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ID' ? 'E-Ticket & Check-In Kehadiran' : 'Guest Check-In QR Pass'}
          className="fixed inset-0 z-[130] bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowCheckInQrModal(false)}
        >
          <div
            className="bg-gradient-to-br from-[#FFFDF9] via-white to-[#FAF3E3] rounded-3xl max-w-md w-full p-5 sm:p-6 text-center text-stone-900 relative shadow-2xl border-2 border-[#D4AF37]/60 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowCheckInQrModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/50 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                <QrCode className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ID'
                    ? 'QR Kehadiran'
                    : 'Guest Check-In QR'}
                </span>
              </span>
              <h3 className="font-serif text-lg sm:text-xl font-extrabold text-stone-900">
                {displayTitleShort}
              </h3>
            </div>

            {/* Live Attendance Status Banner */}
            {effectiveMatchedGuest?.attendanceStatus === 'Hadir di Lokasi' ? (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-900 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs sm:text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'ID'
                      ? 'Kehadiran Tercatat'
                      : 'Checked-In at Venue'}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 font-medium">
                  {lang === 'ID'
                    ? `Selamat datang, ${effectiveMatchedGuest.guestName}! Terima kasih sudah hadir.`
                    : `Welcome, ${effectiveMatchedGuest.guestName}! Thank you for joining us.`}
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#D4AF37]/40 text-stone-700 text-xs">
                {lang === 'ID'
                  ? 'Tunjukkan QR ini kepada penerima tamu saat tiba di lokasi acara.'
                  : 'Show this QR code to our reception host upon arrival.'}
              </div>
            )}

            {/* Generated QR Code (davidshimjs/qrcodejs engine) */}
            <div className="w-56 h-56 mx-auto rounded-2xl border-2 border-[#D4AF37]/60 bg-white flex items-center justify-center p-3 shadow-inner">
              <QrCodeCanvas
                text={guestCheckInUrl}
                size={200}
                colorDark="#1c1917"
                colorLight="#ffffff"
                correctLevel="M"
                centerBadgeText="VIP"
              />
            </div>

            {/* Guest Info or Quick Self-Check-In Selector (if scanning general venue QR) */}
            {effectiveMatchedGuest || guestParamName?.trim() ? (
              <div className="p-3 rounded-2xl bg-white border border-stone-200/90 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  {lang === 'ID' ? 'Tamu Undangan' : 'Invited Guest'}
                </p>
                <p className="font-serif text-base font-extrabold text-stone-900">
                  {resolvedGuestDisplayName}
                </p>
                <p className="text-[11px] text-[#8B6914] font-semibold">
                  {hasCustomGuestInstitution
                    ? `${guestRawInstitution} • ${guestLocationLabel}`
                    : guestLocationLabel}{' '}
                  &bull;{' '}
                  {effectiveMatchedGuest?.confirmedPax ||
                    effectiveMatchedGuest?.pax ||
                    rsvpPax ||
                    2}{' '}
                  {lang === 'ID' ? 'Orang' : 'Pax'}
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/45 text-left space-y-2">
                <label className="block text-xs font-extrabold text-stone-800">
                  {lang === 'ID'
                    ? 'Ketik Nama Anda untuk Check-In Instan:'
                    : 'Enter Your Name for Instant Check-In:'}
                </label>
                <input
                  type="text"
                  value={checkInSearchQuery}
                  onChange={(e) => setCheckInSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'ID'
                      ? 'Cari / ketik nama lengkap Anda...'
                      : 'Search or type your full name...'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#B68D40]"
                />
                {checkInSearchQuery.trim().length >= 2 && (
                  <div className="max-h-32 overflow-y-auto space-y-1 pt-1">
                    {guests
                      .filter((g) => {
                        const q = checkInSearchQuery.trim().toLowerCase();
                        return (
                          g.guestName.toLowerCase().includes(q) ||
                          (g.invitationCode || '').toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 5)
                      .map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGuestFromSearch(g);
                            void handleTriggerGuestCheckIn(g);
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF3E3]/70 hover:bg-[#FAF3E3] border border-[#D4AF37]/40 text-left flex items-center justify-between gap-2 text-xs font-bold text-stone-900 cursor-pointer"
                        >
                          <span className="truncate">{g.guestName}</span>
                          <span className="text-[10px] text-[#8B6914] shrink-0">
                            Check-In &rarr;
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              {effectiveMatchedGuest?.attendanceStatus !== 'Hadir di Lokasi' &&
                onCheckInGuest && (
                  <button
                    type="button"
                    disabled={
                      isCheckingInGuest ||
                      (!effectiveMatchedGuest &&
                        !guestParamName?.trim() &&
                        !checkInSearchQuery.trim())
                    }
                    onClick={() => void handleTriggerGuestCheckIn()}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {isCheckingInGuest
                        ? lang === 'ID'
                          ? 'Menyimpan...'
                          : 'Checking In...'
                        : lang === 'ID'
                        ? 'Tandai Hadir di Lokasi'
                        : 'Confirm Arrival'}
                    </span>
                  </button>
                )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const dataUrl = renderQRCodeToDataUrl({
                      text: guestCheckInUrl,
                      size: 512,
                      colorDark: '#1c1917',
                      colorLight: '#ffffff',
                      correctLevel: 'M',
                    });
                    const a = document.createElement('a');
                    a.href = dataUrl;
                    a.download = `QR-CheckIn-${(
                      effectiveMatchedGuest?.invitationCode ||
                      resolvedGuestDisplayName ||
                      'Tamu'
                    ).replace(/[^a-zA-Z0-9_-]+/g, '-')}.png`;
                    a.click();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] border border-[#D4AF37]/50 text-[#8B6914] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ID' ? 'Unduh QR' : 'Download QR'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCheckInQrModal(false);
                    if (!isOpened) {
                      setIsOpened(true);
                    }
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {isOpened
                      ? lang === 'ID'
                        ? 'Tutup'
                        : 'Close'
                      : lang === 'ID'
                        ? 'Buka Undangan →'
                        : 'Open Invitation →'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* INTERACTIVE 2-STEP GIFT / DIGITAL ENVELOPE PROCEED MODAL */}
      {activeGiftProceedModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ID' ? 'Konfirmasi Kado Digital' : 'Digital Gift Confirmation'}
          className="fixed inset-0 z-[130] bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveGiftProceedModal(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 text-left text-stone-900 relative shadow-2xl border border-[#D4AF37]/50 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label={lang === 'ID' ? 'Tutup' : 'Close'}
              onClick={() => setActiveGiftProceedModal(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 pr-8">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                  {activeGiftProceedModal.kind === 'QRIS'
                    ? 'QRIS AMPLOP DIGITAL'
                    : activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                      ? lang === 'ID'
                        ? 'KIRIM KADO FISIK'
                        : 'PHYSICAL GIFT'
                      : activeGiftProceedModal.accType === 'CRYPTO'
                        ? 'CRYPTO WALLET'
                        : activeGiftProceedModal.accType === 'PAYPAL'
                          ? 'PAYPAL'
                          : activeGiftProceedModal.accType === 'EWALLET'
                            ? 'E-WALLET'
                            : lang === 'ID'
                              ? 'TRANSFER BANK'
                              : 'BANK TRANSFER'}
                </span>
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                  {giftProceedStep === 'FORM'
                    ? lang === 'ID'
                      ? 'Langkah 1/2 • Isi Nominal'
                      : 'Step 1/2 • Enter Amount'
                    : lang === 'ID'
                      ? 'Langkah 2/2 • Info Transfer'
                      : 'Step 2/2 • Transfer Details'}
                </span>
              </div>
              <h3 className="font-editorial text-lg font-extrabold text-stone-900">
                {activeGiftProceedModal.bankName}
              </h3>
              {activeGiftProceedModal.accountHolder && (
                <p className="text-xs font-semibold text-stone-600">
                  {lang === 'ID' ? 'Penerima:' : 'Recipient:'}{' '}
                  <span className="font-bold text-stone-800">
                    {activeGiftProceedModal.accountHolder}
                  </span>
                </p>
              )}
            </div>

            {giftProceedStep === 'FORM' ? (
              <form onSubmit={handleConfirmAndProceedGift} className="space-y-3.5">
                {/* Editable Sender Name (auto-prefilled for personal links, blank for group invites) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-[11px] font-bold text-stone-700">
                      {lang === 'ID'
                        ? 'Nama Lengkap Pengirim *'
                        : 'Sender Full Name *'}
                    </label>
                    {isGroupInvitation && (
                      <span className="text-[10px] font-semibold text-[#9A742B] truncate max-w-[175px]">
                        {effectiveMatchedGuest?.guestName || guestParamName
                          ? `${lang === 'ID' ? 'Grup: ' : 'Group: '}${
                              effectiveMatchedGuest?.guestName || guestParamName
                            }`
                          : lang === 'ID'
                            ? 'Undangan Umum / Status'
                            : 'Open Public Invite'}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={giftSenderInput}
                    onChange={(e) => {
                      setGiftSenderInput(e.target.value);
                      if (giftFormError) setGiftFormError('');
                    }}
                    placeholder={
                      lang === 'ID'
                        ? 'Ketik nama lengkap Anda...'
                        : 'Enter your full name...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-semibold text-stone-900 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {/* Nominal / Gift Description Input + Quick Presets */}
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    {activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                      ? lang === 'ID'
                        ? 'Nama Barang / Bingkisan Kado *'
                        : 'Gift Item Description *'
                      : lang === 'ID'
                        ? 'Nominal Tanda Kasih *'
                        : 'Gift Amount *'}
                  </label>
                  <input
                    type="text"
                    value={giftNominalInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (
                        activeGiftProceedModal.kind !== 'PHYSICAL_GIFT' &&
                        activeGiftProceedModal.accType !== 'CRYPTO' &&
                        activeGiftProceedModal.accType !== 'PAYPAL' &&
                        /^(?:rp\s*)?[\d.,]+$/i.test(raw.trim())
                      ) {
                        const digits = raw.replace(/\D/g, '');
                        setGiftNominalInput(
                          digits
                            ? `Rp ${Number(digits).toLocaleString('id-ID')}`
                            : ''
                        );
                      } else {
                        setGiftNominalInput(raw);
                      }
                      if (giftFormError) setGiftFormError('');
                    }}
                    placeholder={
                      activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                        ? lang === 'ID'
                          ? 'Contoh: Air Fryer / Perlengkapan Rumah'
                          : 'e.g. Home Appliance / Wedding Gift'
                        : activeGiftProceedModal.accType === 'CRYPTO'
                          ? 'Contoh: 50 USDT'
                          : activeGiftProceedModal.accType === 'PAYPAL'
                            ? 'Contoh: $50 USD'
                            : 'Contoh: Rp 500.000'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-sm font-extrabold text-stone-900 focus:outline-none focus:border-[#D4AF37]"
                  />

                  {activeGiftProceedModal.kind !== 'PHYSICAL_GIFT' && (
                    <div className="grid grid-cols-4 gap-1.5 mt-2">
                      {(activeGiftProceedModal.accType === 'CRYPTO'
                        ? ['25 USDT', '50 USDT', '100 USDT', '250 USDT']
                        : activeGiftProceedModal.accType === 'PAYPAL'
                          ? ['$25 USD', '$50 USD', '$100 USD', '$250 USD']
                          : [
                              'Rp 50.000',
                              'Rp 100.000',
                              'Rp 250.000',
                              'Rp 500.000',
                            ]
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setGiftNominalInput(preset);
                            if (giftFormError) setGiftFormError('');
                          }}
                          className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-bold border text-center whitespace-nowrap transition-all cursor-pointer ${
                            giftNominalInput === preset
                              ? 'bg-[#8B6914] text-white border-[#8B6914]'
                              : 'bg-[#FAF8F5] hover:bg-[#FAF3E3] text-[#8B6914] border-[#D4AF37]/40'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optional Short Note */}
                {/* Unified Attendance Section (1:1 identical choices to Form RSVP) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        {lang === 'ID'
                          ? 'Status Kehadiran *'
                          : 'Attendance Status *'}
                      </label>
                      <select
                        required
                        value={giftRsvpChoice}
                        onChange={(e) => {
                          setGiftRsvpChoice(e.target.value as RsvpStatus | '');
                          if (giftFormError) setGiftFormError('');
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-semibold text-stone-900 focus:outline-none focus:border-[#D4AF37]"
                      >
                        <option value="">
                          {lang === 'ID' ? 'Pilih Status...' : 'Select Status...'}
                        </option>
                        <option value="Hadir">
                          {lang === 'ID' ? 'Hadir' : 'Will Attend'}
                        </option>
                        <option value="Tidak Hadir">
                          {lang === 'ID'
                            ? 'Berhalangan Hadir'
                            : 'Unable to Attend'}
                        </option>
                        <option value="Masih Ragu">
                          {lang === 'ID' ? 'Masih Ragu' : 'Tentative'}
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        {lang === 'ID' ? 'Jumlah Orang' : 'Number of Guests'}
                      </label>
                      <select
                        value={Math.max(1, Number(giftPaxInput) || 1)}
                        onChange={(e) => setGiftPaxInput(Number(e.target.value))}
                        disabled={giftRsvpChoice !== 'Hadir'}
                        className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-semibold text-stone-900 focus:outline-none focus:border-[#D4AF37] disabled:opacity-50"
                      >
                        {Array.from(
                          new Set([
                            1, 2, 3, 4, 5, 6, 8, 10,
                            Math.max(1, Number(effectiveMatchedGuest?.pax) || 1),
                            Math.max(1, Number(giftPaxInput) || 1),
                          ])
                        )
                          .sort((a, b) => a - b)
                          .map((n) => (
                            <option key={n} value={n}>
                              {n} {lang === 'ID' ? 'Orang' : 'Pax'}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  {giftRsvpChoice === 'Hadir' && sessionOptions.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        {lang === 'ID' ? 'Sesi Kehadiran' : 'Event Session'}
                      </label>
                      <select
                        value={giftSessionInput || sessionOptions[0]?.value || ''}
                        onChange={(e) => setGiftSessionInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-semibold text-stone-900 focus:outline-none focus:border-[#D4AF37]"
                      >
                        {sessionOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    {lang === 'ID'
                      ? 'Catatan / Pesan Singkat (Opsional)'
                      : 'Short Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={giftNoteInput}
                    onChange={(e) => setGiftNoteInput(e.target.value)}
                    placeholder={
                      lang === 'ID'
                        ? 'Contoh: Semoga bahagia selalu / Nomor resi...'
                        : 'e.g. Best wishes for the couple...'
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs text-stone-800 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {giftFormError && (
                  <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {giftFormError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingGiftRecord}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {isSubmittingGiftRecord
                      ? lang === 'ID'
                        ? 'Menyimpan...'
                        : 'Saving...'
                      : !giftRsvpChoice
                        ? lang === 'ID'
                          ? 'Pilih Status Kehadiran Dulu'
                          : 'Select Attendance Status First'
                        : activeGiftProceedModal.kind === 'QRIS'
                        ? lang === 'ID'
                          ? 'Lanjut Lihat QRIS →'
                          : 'Continue to QRIS →'
                        : activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                          ? lang === 'ID'
                            ? 'Lanjut Salin Alamat →'
                            : 'Continue & Copy Address →'
                          : lang === 'ID'
                            ? 'Lanjut Salin Rekening →'
                            : 'Continue & Copy Account →'}
                  </span>
                </button>
              </form>
            ) : (
              <div className="space-y-3.5 max-h-[72vh] overflow-y-auto pr-0.5">
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 font-extrabold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {giftCloudSaved
                          ? lang === 'ID'
                            ? 'Siap untuk Transfer'
                            : 'Ready to Transfer'
                          : lang === 'ID'
                            ? 'Detail Pengirim Siap'
                            : 'Sender Details Ready'}
                      </span>
                    </div>
                    {activeGiftOrderRef && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800">
                        {activeGiftOrderRef}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-700">
                    <span className="font-bold">
                      {giftSenderInput.trim() ||
                        effectiveMatchedGuest?.guestName ||
                        guestParamName}
                    </span>{' '}
                    &bull;{' '}
                    <span className="font-extrabold">{giftNominalInput}</span>
                  </p>
                </div>

                {activeGiftProceedModal.kind === 'QRIS' ? (
                  <div className="text-center space-y-3">
                    {(() => {
                      const numericAmount =
                        Number(giftNominalInput.replace(/\D/g, '')) || 0;
                      const dynamicQrisString = settings.qrisPayload?.trim()
                        ? buildDynamicQrisPayload(
                            settings.qrisPayload,
                            numericAmount
                          )
                        : null;

                      if (dynamicQrisString) {
                        return (
                          <div className="w-60 sm:w-64 mx-auto rounded-2xl border-2 border-[#D4AF37]/60 bg-white flex flex-col items-center justify-center p-3 shadow-inner space-y-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                              {lang === 'ID'
                                ? `QRIS Dinamis · Nominal Terkunci ${giftNominalInput}`
                                : `Dynamic QRIS · Locked ${giftNominalInput}`}
                            </span>
                            <QrCodeCanvas
                              text={dynamicQrisString}
                              size={190}
                              colorDark="#1c1917"
                              colorLight="#ffffff"
                              correctLevel="M"
                              centerBadgeText="QRIS"
                            />
                            <span className="text-[10px] text-stone-500">
                              {lang === 'ID'
                                ? 'Nominal langsung terisi saat dipindai.'
                                : 'Amount fills automatically when scanned.'}
                            </span>
                          </div>
                        );
                      }

                      if (
                        settings.qrisImageUrl &&
                        settings.qrisImageUrl.trim() !== ''
                      ) {
                        return (
                          <div className="w-60 h-60 sm:w-64 sm:h-64 mx-auto rounded-2xl border-2 border-[#D4AF37]/60 bg-white flex flex-col items-center justify-center p-2.5 shadow-inner overflow-hidden">
                            <img
                              src={settings.qrisImageUrl}
                              alt="Barcode QRIS Wedding Gift"
                              className="w-full h-full object-contain rounded-xl"
                            />
                          </div>
                        );
                      }

                      return (
                        <div className="w-56 h-56 mx-auto rounded-2xl border-2 border-dashed border-[#D4AF37] bg-white flex flex-col items-center justify-center p-4">
                          <QrCodeCanvas
                            text={`QRIS:${displayTitleFull}:${settings.bankAccounts?.[0]?.accountNumber || 'MEPLANNER'}`}
                            size={168}
                            colorDark="#1c1917"
                            colorLight="#ffffff"
                            correctLevel="M"
                            centerBadgeText="QRIS"
                          />
                          <span className="text-[10px] font-mono text-stone-500 mt-2">
                            {lang === 'ID'
                              ? 'PINDAI QRIS BANK / DOMPET DIGITAL'
                              : 'SCAN QRIS BANK / E-WALLET'}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Post-Scan Guest Transfer Confirmation Box */}
                    {activeGiftOrderRef && (
                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E7DCC8] text-left space-y-2">
                        {giftTransferConfirmed ? (
                          <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'Terima kasih! Konfirmasi scan QRIS Anda telah terkirim ke mempelai.'
                                : 'Thank you! Your QRIS payment confirmation has been sent.'}
                            </span>
                          </div>
                        ) : (
                          <>
                            <p className="text-[11px] font-bold text-stone-700">
                              {lang === 'ID'
                                ? 'Sudah selesai scan QRIS? Konfirmasi agar status tercatat:'
                                : 'Finished scanning QRIS? Confirm so the couple can verify:'}
                            </p>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={giftTransferRefInput}
                                onChange={(e) =>
                                  setGiftTransferRefInput(e.target.value)
                                }
                                placeholder={
                                  lang === 'ID'
                                    ? 'No. referensi / RRN (opsional)'
                                    : 'Reference no. (optional)'
                                }
                                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800"
                              />
                              <button
                                type="button"
                                disabled={isConfirmingGiftTransfer}
                                onClick={() =>
                                  void handleConfirmGuestGiftTransfer()
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                {isConfirmingGiftTransfer
                                  ? '...'
                                  : lang === 'ID'
                                    ? 'Sudah Bayar'
                                    : 'Confirm Paid'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center gap-2">
                      {settings.qrisImageUrl &&
                        settings.qrisImageUrl.trim() !== '' && (
                          <a
                            href={settings.qrisImageUrl}
                            download="QRIS-Wedding-Gift.webp"
                            target="_blank"
                            rel="noreferrer"
                            className="w-full py-2.5 px-4 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] border border-[#D4AF37]/50 text-[#8B6914] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {lang === 'ID'
                                ? 'Simpan Gambar QRIS'
                                : 'Save QRIS Image'}
                            </span>
                          </a>
                        )}
                      <button
                        type="button"
                        onClick={() => setActiveGiftProceedModal(null)}
                        className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white font-bold text-xs cursor-pointer"
                      >
                        {lang === 'ID' ? 'Selesai' : 'Done'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-[#FFFDF9] via-[#FAF3E3] to-[#F3E5C8] border border-[#D4AF37]/55 space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                        {activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                          ? lang === 'ID'
                            ? 'Alamat Pengiriman Kado (Tersalin Otomatis)'
                            : 'Gift Shipping Address (Auto-Copied)'
                          : lang === 'ID'
                            ? 'Nomor Rekening / Tujuan (Tersalin Otomatis)'
                            : 'Account / Wallet Number (Auto-Copied)'}
                      </p>
                      <p className="font-mono text-base sm:text-lg font-extrabold text-stone-900 break-all">
                        {activeGiftProceedModal.accountNumber}
                      </p>
                      {activeGiftProceedModal.accountHolder && (
                        <p className="text-xs font-bold text-stone-700">
                          a.n. {activeGiftProceedModal.accountHolder}
                        </p>
                      )}
                      <p className="text-xs font-extrabold text-[#8B6914] pt-1 border-t border-[#D4AF37]/30">
                        {activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                          ? `${lang === 'ID' ? 'Bingkisan:' : 'Gift:'} ${giftNominalInput}`
                          : `${lang === 'ID' ? 'Nominal Transfer:' : 'Transfer Amount:'} ${giftNominalInput}`}
                      </p>
                      {activeGiftOrderRef &&
                        activeGiftProceedModal.kind !== 'PHYSICAL_GIFT' && (
                          <p className="text-[11px] text-stone-600">
                            {lang === 'ID'
                              ? 'Cantumkan di berita transfer (opsional): '
                              : 'Add to transfer note (optional): '}
                            <span className="font-mono font-bold text-stone-900">
                              {activeGiftOrderRef}
                            </span>
                          </p>
                        )}
                    </div>

                    {activeGiftOrderRef && (
                      <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E7DCC8] text-left space-y-2">
                        {giftTransferConfirmed ? (
                          <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {lang === 'ID'
                                ? 'Terima kasih! Konfirmasi pengiriman Anda telah terkirim ke mempelai.'
                                : 'Thank you! Your confirmation has been sent to the couple.'}
                            </span>
                          </div>
                        ) : (
                          <>
                            <p className="text-[11px] font-bold text-stone-700">
                              {activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                                ? lang === 'ID'
                                  ? 'Sudah kirim bingkisan? Masukkan nomor resi (opsional):'
                                  : 'Shipped your gift? Enter tracking number (optional):'
                                : lang === 'ID'
                                  ? 'Sudah transfer? Klik konfirmasi di bawah:'
                                  : 'Completed transfer? Confirm below:'}
                            </p>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={giftTransferRefInput}
                                onChange={(e) =>
                                  setGiftTransferRefInput(e.target.value)
                                }
                                placeholder={
                                  activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                                    ? 'Nomor resi kurir (opsional)'
                                    : lang === 'ID'
                                      ? 'No. referensi transfer (opsional)'
                                      : 'Transfer ref (optional)'
                                }
                                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800"
                              />
                              <button
                                type="button"
                                disabled={isConfirmingGiftTransfer}
                                onClick={() =>
                                  void handleConfirmGuestGiftTransfer()
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                {isConfirmingGiftTransfer
                                  ? '...'
                                  : lang === 'ID'
                                    ? 'Konfirmasi'
                                    : 'Confirm'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyAccount(
                            activeGiftProceedModal.accountId,
                            activeGiftProceedModal.accountNumber
                          )
                        }
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>
                          {activeGiftProceedModal.kind === 'PHYSICAL_GIFT'
                            ? lang === 'ID'
                              ? 'Alamat Kado Tersalin (Salin Ulang)'
                              : 'Address Copied (Copy Again)'
                            : lang === 'ID'
                              ? 'Nomor Rekening Tersalin (Salin Ulang)'
                              : 'Account Copied (Copy Again)'}
                        </span>
                      </button>

                      {activeGiftProceedModal.paypalDirectUrl && (
                        <a
                          href={activeGiftProceedModal.paypalDirectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2.5 px-4 rounded-xl bg-[#0070BA] hover:bg-[#005ea6] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
                        >
                          <span>
                            {lang === 'ID'
                              ? 'Lanjut Buka PayPal.Me'
                              : 'Continue to PayPal.Me'}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveGiftProceedModal(null)}
                        className="w-full py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs cursor-pointer"
                      >
                        {lang === 'ID' ? 'Selesai & Tutup' : 'Done & Close'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* QRIS MODAL */}
      {showQrisModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ID' ? 'QRIS Tanda Kasih' : 'QRIS Wedding Gift'}
          className="fixed inset-0 z-[130] bg-stone-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowQrisModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 text-center text-stone-900 relative shadow-2xl border border-[#D4AF37]/50"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrisModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600"
            >
              <X className="w-4 h-4" />
            </button>
            <QrCode className="w-8 h-8 text-[#B68D40] mx-auto mb-2" />
            <h3 className="font-serif text-lg font-bold">
              {lang === 'ID' ? 'QRIS Tanda Kasih' : 'QRIS Wedding Gift'}
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              {lang === 'ID' ? 'a.n.' : 'Recipient:'}{' '}
              {settings.giftRecipientName && settings.giftRecipientName !== 'Mempelai'
                ? settings.giftRecipientName
                : displayTitleFull}
            </p>
            {settings.qrisImageUrl && settings.qrisImageUrl.trim() !== '' ? (
              <div className="w-64 h-64 sm:w-72 sm:h-72 mx-auto rounded-2xl border-2 border-[#D4AF37]/60 bg-white flex flex-col items-center justify-center p-2.5 mb-4 shadow-inner overflow-hidden">
                <img
                  src={settings.qrisImageUrl}
                  alt="Barcode QRIS Wedding Gift"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
            ) : (
              <div className="w-56 h-56 mx-auto rounded-2xl border-2 border-dashed border-[#D4AF37] bg-white flex flex-col items-center justify-center p-4 mb-4">
                <QrCodeCanvas
                  text={`QRIS:${displayTitleFull}:${settings.bankAccounts?.[0]?.accountNumber || 'MEPLANNER'}`}
                  size={168}
                  colorDark="#1c1917"
                  colorLight="#ffffff"
                  correctLevel="M"
                  centerBadgeText="QRIS"
                />
                <span className="text-[10px] font-mono text-stone-500 mt-2">
                  {lang === 'ID'
                    ? 'PINDAI QRIS BANK / DOMPET DIGITAL'
                    : 'SCAN QRIS BANK / E-WALLET'}
                </span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-center gap-2">
              {settings.qrisImageUrl && settings.qrisImageUrl.trim() !== '' && (
                <a
                  href={settings.qrisImageUrl}
                  download="QRIS-Wedding-Gift.webp"
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FAF3E3] hover:bg-[#F3E5C8] border border-[#D4AF37]/50 text-[#8B6914] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ID' ? 'Simpan Gambar QRIS' : 'Save QRIS Image'}
                  </span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowQrisModal(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#B68D40] text-white font-bold text-xs"
              >
                {lang === 'ID' ? 'Tutup QRIS' : 'Close QRIS'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* PHOTO LIGHTBOX MODAL */}
      {selectedPhoto && (() => {
        const totalPhotos = effectiveGalleryPhotos.length;
        const lightboxIdx = effectiveGalleryPhotos.findIndex(
          (p) =>
            (p.id && p.id === selectedPhoto.id) ||
            p.imageUrl === selectedPhoto.imageUrl
        );
        const stepLightbox = (delta: number) => {
          if (totalPhotos <= 1) return;
          const baseIdx = lightboxIdx >= 0 ? lightboxIdx : safeGalleryIdx;
          const nextIdx = (baseIdx + delta + totalPhotos) % totalPhotos;
          setActiveGalleryIdx(nextIdx);
          setSelectedPhoto(effectiveGalleryPhotos[nextIdx]);
        };
        return (
          <div
            className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setSelectedPhoto(null)}
          >
            <div
              className="max-w-2xl w-full bg-white rounded-3xl overflow-hidden border border-[#D4AF37]/40 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative w-full max-h-[72vh] bg-stone-950 overflow-hidden flex items-center justify-center">
                <img
                  src={selectedPhoto.imageUrl}
                  alt={selectedPhoto.title}
                  className="w-full max-h-[72vh] object-contain mx-auto block"
                />
                {totalPhotos > 1 && (
                  <>
                    <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-stone-950/65 backdrop-blur-md border border-white/20 text-[#FAF3E3] text-[11px] font-bold">
                      {(lightboxIdx >= 0 ? lightboxIdx : safeGalleryIdx) + 1} / {totalPhotos}
                    </div>
                    <button
                      type="button"
                      aria-label={lang === 'ID' ? 'Foto sebelumnya' : 'Previous photo'}
                      onClick={() => stepLightbox(-1)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-stone-950/55 hover:bg-stone-950/85 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'ID' ? 'Foto berikutnya' : 'Next photo'}
                      onClick={() => stepLightbox(1)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-stone-950/55 hover:bg-stone-950/85 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  {selectedPhoto.category && selectedPhoto.category.trim() !== '' && (
                    <span className="text-[10px] uppercase tracking-widest text-[#9A742B] font-bold block mb-0.5">
                      {selectedPhoto.category}
                    </span>
                  )}
                  {selectedPhoto.title && selectedPhoto.title.trim() !== '' && (
                    <h4 className="font-serif text-base sm:text-lg font-bold text-stone-900 truncate">
                      {selectedPhoto.title}
                    </h4>
                  )}
                  {selectedPhoto.caption && selectedPhoto.caption.trim() !== '' && (
                    <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">
                      {selectedPhoto.caption}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPhoto(null)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 shrink-0 cursor-pointer"
                >
                  {lang === 'ID' ? 'Tutup' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
      )}
      {motionCurtainNode}
    </>
  );
};
