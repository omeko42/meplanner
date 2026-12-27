'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  Film,
  Heart,
  Layers,
  MapPin,
  MoveHorizontal,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  GalleryPhotoItem,
  LoveStoryItem,
  WeddingScheduleEvent,
  WeddingSettings,
} from '@/types';
import {
  type Cinema3DWorldConfig,
  resolveCinema3DWorld,
} from '@/lib/cinema3dWorlds';
import { Cinema3DWebGLStage } from '@/components/Cinema3DWebGLStage';
import { Cinema3DVideoStage } from '@/components/Cinema3DVideoStage';

export interface Cinema3DEventItem {
  id: string;
  badge?: string;
  title: string;
  subtitle?: string;
  date?: string;
  time?: string;
  dateLabel?: string;
  timeLabel?: string;
  venue: string;
  address?: string;
  dresscode?: string;
  mapsUrl?: string;
  highlight?: boolean;
}

export interface Cinema3DStoryItem {
  id: string;
  dateLabel?: string;
  title: string;
  location?: string;
  description: string;
}

export interface Invitation3DFlythroughProps {
  settings: WeddingSettings;
  lang: 'ID' | 'EN';
  world?: Cinema3DWorldConfig;
  editorialTopHeaderLabel: string;
  displayTitleShort: string;
  displayTitleFull: string;
  guestDisplayName: string;
  guestInstitution?: string;
  guestLocationLabel: string;
  localizedPrimaryDate: string;
  countdown: { days: number; hours: number; minutes: number; seconds: number };
  visibleEvents: Array<Cinema3DEventItem | WeddingScheduleEvent>;
  loveStory: Array<Cinema3DStoryItem | LoveStoryItem>;
  galleryPhotos: GalleryPhotoItem[];
  groomPhotoUrl: string;
  bridePhotoUrl: string;
  heroPhotoUrl: string;
  showSecondProfile: boolean;
  quoteVerse?: string;
  quoteSource?: string;
  openingText?: string;
  closingText?: string;
  googleCalendarUrl?: string;
  onJumpToInteractive: () => void;
  onSwitchToClassicMode: () => void;
  /** Notifies parent when 3D sticky viewport is active so classic bottom dock stays hidden */
  onCinema3DInViewChange?: (inView: boolean) => void;
}

const CHAPTERS = [
  { id: 'gate', labelId: 'Gerbang', labelEn: 'Gate', targetP: 0.03 },
  { id: 'couple', labelId: 'Mempelai', labelEn: 'Couple', targetP: 0.50 },
  { id: 'events', labelId: 'Acara', labelEn: 'Events', targetP: 0.81 },
  { id: 'story', labelId: 'Galeri 3D', labelEn: '3D Gallery', targetP: 0.89 },
  { id: 'finale', labelId: 'Penutup', labelEn: 'Finale', targetP: 0.98 },
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function windowAlpha(
  p: number,
  inStart: number,
  inEnd: number,
  outStart: number,
  outEnd: number
): number {
  const enter = smoothstep(inStart, inEnd, p);
  const exit = 1 - smoothstep(outStart, outEnd, p);
  return clamp01(Math.min(enter, exit));
}

function extractMonogram(shortTitle: string): string {
  const clean = String(shortTitle || 'M & E').trim();
  const parts = clean
    .split(/&|\+|-/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0).toUpperCase()} & ${parts[1].charAt(0).toUpperCase()}`;
  }
  return clean.slice(0, 2).toUpperCase();
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let cur = el?.parentElement || null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if (
      (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
      cur.clientHeight > 0 &&
      cur.scrollHeight > cur.clientHeight + 24
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export const Invitation3DFlythrough: React.FC<Invitation3DFlythroughProps> = ({
  settings,
  lang,
  world: explicitWorld,
  editorialTopHeaderLabel,
  displayTitleShort,
  displayTitleFull,
  guestDisplayName,
  guestInstitution,
  guestLocationLabel,
  localizedPrimaryDate,
  countdown,
  visibleEvents,
  loveStory,
  galleryPhotos,
  groomPhotoUrl,
  bridePhotoUrl,
  heroPhotoUrl,
  showSecondProfile,
  quoteVerse,
  quoteSource,
  closingText,
  googleCalendarUrl,
  onJumpToInteractive,
  onSwitchToClassicMode,
  onCinema3DInViewChange,
}) => {
  const world = useMemo(
    () => explicitWorld || resolveCinema3DWorld(settings),
    [explicitWorld, settings]
  );

  const trackRef = useRef<HTMLDivElement | null>(null);
  const scrollParentRef = useRef<HTMLElement | null>(null);

  // Shared 60-FPS refs passed directly into Three.js WebGL loop (ZERO React re-renders)
  const progressRef = useRef(0);
  const orbitRef = useRef({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Floating minimal typography refs
  const chGateRef = useRef<HTMLDivElement | null>(null);
  const chCoupleRef = useRef<HTMLDivElement | null>(null);
  const chGroomRef = useRef<HTMLDivElement | null>(null);
  const chBrideRef = useRef<HTMLDivElement | null>(null);
  const chEventsRef = useRef<HTMLDivElement | null>(null);
  const chGalleryRef = useRef<HTMLDivElement | null>(null);
  const chFinaleRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  // Natural manual scroll by default (NO jarring auto-scroll hijack on open!)
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [stageHeightPx, setStageHeightPx] = useState<number | null>(null);
  const [renderEngine, setRenderEngine] = useState<'cinema' | 'webgl'>('cinema');
  const renderEngineRef = useRef<'cinema' | 'webgl'>('cinema');
  renderEngineRef.current = renderEngine;

  const isAutoPlayingRef = useRef(false);
  isAutoPlayingRef.current = isAutoPlaying;
  const activeChapterRef = useRef(0);
  const activeStoryIdxRef = useRef(0);
  const inViewRef = useRef(true);

  const monogram = useMemo(
    () => extractMonogram(displayTitleShort),
    [displayTitleShort]
  );

  // Resolve 2.5D Alpha-Trimmed Standees (custom admin cutout > world neural cutout > framed photo)
  const coupleCutoutUrl = useMemo(() => {
    const custom = (settings.coupleCutoutUrl || '').trim();
    return custom || world.plates.coupleCutout;
  }, [settings.coupleCutoutUrl, world.plates.coupleCutout]);

  const { groomStandeeUrl, groomIsCutout } = useMemo(() => {
    const customCutout = (settings.groomCutoutUrl || '').trim();
    if (customCutout) return { groomStandeeUrl: customCutout, groomIsCutout: true };
    const raw = (groomPhotoUrl || '').trim();
    if (!raw || raw.includes('/media/showcase/art-portrait-')) {
      return { groomStandeeUrl: world.plates.groomCutout, groomIsCutout: true };
    }
    return { groomStandeeUrl: raw, groomIsCutout: false };
  }, [settings.groomCutoutUrl, groomPhotoUrl, world.plates.groomCutout]);

  const { brideStandeeUrl, brideIsCutout } = useMemo(() => {
    const customCutout = (settings.brideCutoutUrl || '').trim();
    if (customCutout) return { brideStandeeUrl: customCutout, brideIsCutout: true };
    const raw = (bridePhotoUrl || '').trim();
    if (!raw || raw.includes('/media/showcase/art-portrait-')) {
      return { brideStandeeUrl: world.plates.brideCutout, brideIsCutout: true };
    }
    return { brideStandeeUrl: raw, brideIsCutout: false };
  }, [settings.brideCutoutUrl, bridePhotoUrl, world.plates.brideCutout]);

  // Real photos mounted on the physical 3D gold gallery frames in WebGL
  const galleryItems = useMemo(() => {
    const photos = galleryPhotos.map((g) => g.imageUrl).filter(Boolean);
    if (heroPhotoUrl && !photos.includes(heroPhotoUrl)) photos.unshift(heroPhotoUrl);

    if (loveStory.length > 0) {
      return loveStory.slice(0, 3).map((item, idx) => ({
        dateLabel: item.dateLabel || `Bab 0${idx + 1}`,
        title: item.title,
        subtitle: item.location || '',
        description: item.description,
        imageUrl:
          photos[idx % Math.max(1, photos.length)] ||
          world.plates.coverCard,
      }));
    }

    const baseList = photos.length > 0 ? photos : [world.plates.coverCard, world.plates.courtyard, world.plates.garden];
    return baseList.slice(0, 3).map((url, idx) => ({
      dateLabel: galleryPhotos[idx]?.category || `Momen 0${idx + 1}`,
      title:
        galleryPhotos[idx]?.title ||
        (lang === 'ID' ? `Kenangan ${idx + 1}` : `Memory ${idx + 1}`),
      subtitle: '',
      description:
        galleryPhotos[idx]?.caption ||
        (lang === 'ID'
          ? 'Setiap langkah kecil mengantar kami menuju hari bahagia ini.'
          : 'Every gentle step brought us closer to this celebration.'),
      imageUrl: url,
    }));
  }, [loveStory, galleryPhotos, heroPhotoUrl, world.plates, lang]);

  const galleryPhotoUrls = useMemo(
    () => galleryItems.map((g) => g.imageUrl),
    [galleryItems]
  );

  const handleStageReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  // Detect bounded demo modal scroll container vs full standalone window
  useEffect(() => {
    const syncContainer = () => {
      const sp = findScrollContainer(trackRef.current);
      scrollParentRef.current = sp;
      if (sp && sp.clientHeight > 140) {
        setStageHeightPx(sp.clientHeight);
      } else {
        setStageHeightPx(null);
      }
    };
    syncContainer();

    const pauseOnManualWheel = () => {
      if (isAutoPlayingRef.current) {
        setIsAutoPlaying(false);
      }
    };
    const target: EventTarget = scrollParentRef.current || window;
    target.addEventListener('wheel', pauseOnManualWheel, { passive: true });
    window.addEventListener('resize', syncContainer);
    return () => {
      target.removeEventListener('wheel', pauseOnManualWheel);
      window.removeEventListener('resize', syncContainer);
      onCinema3DInViewChange?.(false);
    };
  }, [onCinema3DInViewChange]);

  // Interactive mouse tilt on desktop
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragStartRef.current) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      orbitRef.current.x = nx * 0.48;
      orbitRef.current.y = -ny * 0.32;
    };
    const onLeave = () => {
      if (!dragStartRef.current) {
        orbitRef.current.x = 0;
        orbitRef.current.y = 0;
      }
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  // Horizontal touch drag to interactively orbit the 3D camera on mobile!
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isAutoPlayingRef.current) setIsAutoPlaying(false);
    const t = e.touches[0];
    if (!t) return;
    dragStartRef.current = {
      x: t.clientX,
      y: t.clientY,
      ox: orbitRef.current.x,
      oy: orbitRef.current.y,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = dragStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = (t.clientX - start.x) / Math.max(180, window.innerWidth * 0.45);
    orbitRef.current.x = Math.max(-1, Math.min(1, start.ox + dx));
  };

  const handleTouchEnd = () => {
    dragStartRef.current = null;
    orbitRef.current.x = 0;
    orbitRef.current.y = 0;
  };

  // Main 60-FPS Scroll-to-Spline Progress & Floating Typography Synchronization Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const setOverlay = (
      el: HTMLDivElement | null,
      opacity: number,
      translateY = 0,
      interactive = false
    ) => {
      if (!el) return;
      const visible = opacity > 0.015;
      el.style.opacity = visible ? opacity.toFixed(3) : '0';
      el.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0)`;
      el.style.visibility = visible ? 'visible' : 'hidden';
      el.style.pointerEvents = interactive && opacity > 0.45 ? 'auto' : 'none';
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.visibilityState === 'hidden') {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const track = trackRef.current;
      if (!track) return;

      const sp = scrollParentRef.current;
      const trackRect = track.getBoundingClientRect();
      const viewportH = sp ? sp.clientHeight : window.innerHeight;
      const viewportTop = sp ? sp.getBoundingClientRect().top : 0;
      const relTop = trackRect.top - viewportTop;
      const relBottom = trackRect.bottom - viewportTop;
      const scrollable = Math.max(1, track.offsetHeight - viewportH);

      // Hide classic white bottom dock while the 3D stage fills the viewport (eliminates double-bar clutter!)
      const is3DVisible = relBottom > viewportH * 0.35;
      if (is3DVisible !== inViewRef.current) {
        inViewRef.current = is3DVisible;
        onCinema3DInViewChange?.(is3DVisible);
      }

      // Smooth hands-free 3D Auto-Tour only when user taps "Tur 3D"
      if (isAutoPlayingRef.current) {
        const curScroll = -relTop;
        if (curScroll >= -24 && curScroll < scrollable - 4) {
          const pxPerSec = scrollable / 30;
          if (sp) {
            sp.scrollTop += pxPerSec * dt;
          } else {
            window.scrollBy({ top: pxPerSec * dt, behavior: 'auto' });
          }
        } else if (curScroll >= scrollable - 4) {
          setIsAutoPlaying(false);
        }
      }

      const rawP = clamp01(-relTop / scrollable);
      const prevP = progressRef.current;
      const p = prevP + (rawP - prevP) * Math.min(1, dt * 9.5);
      progressRef.current = Math.abs(rawP - p) < 0.0002 ? rawP : p;

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }

      const nextChIdx =
        p < 0.20 ? 0 : p < 0.71 ? 1 : p < 0.81 ? 2 : p < 0.92 ? 3 : 4;
      if (nextChIdx !== activeChapterRef.current) {
        activeChapterRef.current = nextChIdx;
        setActiveChapterIdx(nextChIdx);
      }

      const isCinemaMode = renderEngineRef.current === 'cinema';

      // =====================================================================
      // AIRY FLOATING EDITORIAL TYPOGRAPHY (SYNCED TO 3D CINEMA & WEBGL!)
      // =====================================================================

      // 1. Entrance Gate Opening Title (00:00..00:02.6 while double doors swing wide open!)
      const aGate = isCinemaMode
        ? 1 - smoothstep(0.16, 0.26, p)
        : 1 - smoothstep(0.08, 0.15, p);
      setOverlay(chGateRef.current, aGate, -smoothstep(0, 0.24, p) * 18, false);

      // 2A. 2.5D Couple Standee Showcase on the Empty Circular Dais (00:04.0..00:07.2)
      const aCouple = isCinemaMode
        ? windowAlpha(p, 0.34, 0.40, 0.55, 0.60)
        : windowAlpha(p, 0.18, 0.23, 0.35, 0.40);
      setOverlay(chCoupleRef.current, aCouple, (1 - aCouple) * 12, false);

      // 2B. Groom 2.5D Spotlight (00:07.2..00:08.4)
      const aGroom = isCinemaMode
        ? showSecondProfile
          ? windowAlpha(p, 0.60, 0.635, 0.675, 0.705)
          : windowAlpha(p, 0.60, 0.64, 0.72, 0.76)
        : showSecondProfile
          ? windowAlpha(p, 0.41, 0.45, 0.49, 0.52)
          : windowAlpha(p, 0.41, 0.46, 0.56, 0.61);
      setOverlay(chGroomRef.current, aGroom, (1 - aGroom) * 12, false);

      // 2C. Bride 2.5D Spotlight (00:08.3..00:09.4)
      const aBride = showSecondProfile
        ? isCinemaMode
          ? windowAlpha(p, 0.69, 0.72, 0.755, 0.785)
          : windowAlpha(p, 0.52, 0.56, 0.60, 0.63)
        : 0;
      setOverlay(chBrideRef.current, aBride, (1 - aBride) * 12, false);

      // 3. Water Pavilion Schedule & Compact Countdown (00:09.4..00:10.3)
      const aEvents = isCinemaMode
        ? windowAlpha(p, 0.77, 0.80, 0.835, 0.86)
        : windowAlpha(p, 0.64, 0.68, 0.74, 0.78);
      setOverlay(chEventsRef.current, aEvents, (1 - aEvents) * 14, true);

      // 4. 3D Floating Gold Gallery Caption Ribbon (00:10.2..00:11.3)
      const aGallery = isCinemaMode
        ? windowAlpha(p, 0.84, 0.865, 0.915, 0.945)
        : windowAlpha(p, 0.79, 0.82, 0.89, 0.92);
      setOverlay(chGalleryRef.current, aGallery, (1 - aGallery) * 10, false);
      if (aGallery > 0.05) {
        const localIdx = Math.min(
          Math.max(0, galleryItems.length - 1),
          Math.floor(clamp01((p - (isCinemaMode ? 0.84 : 0.79)) / (isCinemaMode ? 0.10 : 0.12)) * galleryItems.length)
        );
        if (localIdx !== activeStoryIdxRef.current) {
          activeStoryIdxRef.current = localIdx;
          setActiveStoryIdx(localIdx);
        }
      }

      // 5. Sanctuary Horizon Finale (00:11.1..00:12.0 — chandeliers & starry sky lanterns!)
      const aFinale = smoothstep(0.925, 0.955, p);
      setOverlay(chFinaleRef.current, aFinale, (1 - aFinale) * 16, true);
    };

    onCinema3DInViewChange?.(true);
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [showSecondProfile, galleryItems.length, onCinema3DInViewChange]);

  const scrollToChapter = (targetP: number) => {
    const track = trackRef.current;
    if (!track) return;
    setIsAutoPlaying(false);
    const sp = scrollParentRef.current || findScrollContainer(track);
    if (sp) {
      const trackTop =
        track.getBoundingClientRect().top -
        sp.getBoundingClientRect().top +
        sp.scrollTop;
      const scrollable = Math.max(1, track.offsetHeight - sp.clientHeight);
      sp.scrollTo({ top: trackTop + scrollable * targetP, behavior: 'smooth' });
      return;
    }
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    window.scrollTo({ top: trackTop + scrollable * targetP, behavior: 'smooth' });
  };

  const toggleAutoPlay = () => {
    const track = trackRef.current;
    if (!isAutoPlaying && track) {
      const sp = scrollParentRef.current || findScrollContainer(track);
      const viewportH = sp ? sp.clientHeight : window.innerHeight;
      const viewportTop = sp ? sp.getBoundingClientRect().top : 0;
      const relTop = track.getBoundingClientRect().top - viewportTop;
      const scrollable = Math.max(1, track.offsetHeight - viewportH);
      if (clamp01(-relTop / scrollable) >= 0.94) {
        if (sp) {
          sp.scrollTo({ top: relTop + sp.scrollTop, behavior: 'auto' });
        } else {
          window.scrollTo({
            top: track.getBoundingClientRect().top + window.scrollY,
            behavior: 'auto',
          });
        }
      }
    }
    setIsAutoPlaying((v) => !v);
  };

  const currentStory = galleryItems[activeStoryIdx] || galleryItems[0];

  return (
    <section
      id="cinema-3d"
      ref={trackRef}
      className="relative w-full select-none"
      style={{
        height: stageHeightPx ? `${Math.round(stageHeightPx * 5.8)}px` : '580vh',
        backgroundColor: world.backdropColor,
      }}
    >
      {/* STICKY REAL-TIME 3D WEBGL VIEWPORT */}
      <div
        className="sticky top-0 w-full overflow-hidden"
        style={{
          height: stageHeightPx ? `${stageHeightPx}px` : '100dvh',
          backgroundColor: world.backdropColor,
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top razor-thin cinema timeline bar */}
        <div className="absolute top-[52px] sm:top-[58px] inset-x-0 z-30 h-[2px] bg-white/10 pointer-events-none">
          <div
            ref={progressFillRef}
            className="h-full origin-left will-change-transform"
            style={{
              background: `linear-gradient(90deg, ${world.accentHex}, ${world.accentSoftHex})`,
              transform: 'scaleX(0)',
            }}
          />
        </div>

        {/* 3D CINEMA FLYTHROUGH STAGE (DEFAULT: 3D-GUIDED PHOTOREALISTIC FILM | OPTIONAL: LIVE WEBGL) */}
        {renderEngine === 'cinema' && world.cinemaVideoUrl ? (
          <Cinema3DVideoStage
            world={world}
            progressRef={progressRef}
            orbitRef={orbitRef}
            coupleCutoutUrl={coupleCutoutUrl}
            groomStandeeUrl={groomStandeeUrl}
            groomIsCutout={groomIsCutout}
            brideStandeeUrl={brideStandeeUrl}
            brideIsCutout={brideIsCutout}
            showSecondProfile={showSecondProfile}
            galleryPhotoUrls={galleryPhotoUrls}
            onReady={handleStageReady}
            onVideoError={() => setRenderEngine('webgl')}
          />
        ) : (
          <Cinema3DWebGLStage
            world={world}
            progressRef={progressRef}
            orbitRef={orbitRef}
            coupleCutoutUrl={coupleCutoutUrl}
            groomStandeeUrl={groomStandeeUrl}
            groomIsCutout={groomIsCutout}
            brideStandeeUrl={brideStandeeUrl}
            brideIsCutout={brideIsCutout}
            showSecondProfile={showSecondProfile}
            galleryPhotoUrls={galleryPhotoUrls}
            onReady={handleStageReady}
          />
        )}

        {/* Soft edge-only cinematic gradient scrim (NEVER blocks center 3D scene!) */}
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,6,4,0.46) 0%, rgba(8,6,4,0) 20%, rgba(8,6,4,0) 64%, rgba(8,6,4,0.78) 100%)',
          }}
        />

        {/* Subtle Initial Shimmer while WebGL textures mount */}
        {!sceneReady && (
          <div
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-opacity duration-500"
            style={{ backgroundColor: world.backdropColor }}
          >
            <div className="flex flex-col items-center gap-2 text-center">
              <Sparkles
                className="w-6 h-6 animate-pulse"
                style={{ color: world.accentHex }}
              />
              <p
                className="text-[11px] font-bold uppercase tracking-[0.24em]"
                style={{ color: world.accentSoftHex }}
              >
                {lang === 'ID' ? 'Memuat Ruang 3D...' : 'Loading 3D World...'}
              </p>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* FLOATING MINIMAL EDITORIAL TYPOGRAPHY OVERLAYS (UNOBSTRUCTIVE!)   */}
        {/* ================================================================= */}
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end pb-[74px] px-4 sm:px-8">
          {/* CHAPTER 1: ENTRANCE GATE — AIRY FLOATING TITLE NEAR BOTTOM THIRD */}
          <div
            ref={chGateRef}
            className="absolute inset-x-4 bottom-[86px] max-w-lg mx-auto text-center space-y-2 will-change-transform"
          >
            <p
              className="text-[10px] font-extrabold uppercase tracking-[0.28em] drop-shadow"
              style={{ color: world.accentSoftHex }}
            >
              {editorialTopHeaderLabel}
            </p>
            <h1
              className="font-editorial italic text-4xl sm:text-5xl font-bold tracking-wide leading-tight"
              style={{
                color: world.textPrimaryHex,
                textShadow: '0 4px 28px rgba(0,0,0,0.82)',
              }}
            >
              {displayTitleShort}
            </h1>
            {localizedPrimaryDate && (
              <p
                className="text-xs sm:text-sm font-medium tracking-wider"
                style={{
                  color: world.textMutedHex,
                  textShadow: '0 2px 14px rgba(0,0,0,0.85)',
                }}
              >
                {localizedPrimaryDate}
              </p>
            )}
            <div className="pt-1.5 flex flex-col items-center gap-1">
              <p
                className="text-[11px] font-semibold"
                style={{
                  color: world.textPrimaryHex,
                  textShadow: '0 2px 14px rgba(0,0,0,0.9)',
                }}
              >
                <span className="opacity-75 font-normal">
                  {lang === 'ID' ? 'Kepada Yth. ' : 'Dear '}
                </span>
                {guestDisplayName}
                {guestInstitution ? ` · ${guestInstitution}` : ''}
                {!guestInstitution && guestLocationLabel
                  ? ` · ${guestLocationLabel}`
                  : ''}
              </p>
              <p
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide opacity-80 pt-1"
                style={{ color: world.accentSoftHex }}
              >
                <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
                <span>
                  {lang === 'ID'
                    ? 'Gulir masuk ke ruang 3D · Geser untuk lihat sekeliling'
                    : 'Scroll into 3D space · Drag to look around'}
                </span>
              </p>
            </div>
          </div>

          {/* CHAPTER 2A: 2.5D COUPLE STANDEE — POETIC WHISPER AT BOTTOM SO COUPLE SHINES! */}
          <div
            ref={chCoupleRef}
            className="absolute inset-x-5 bottom-[82px] max-w-md mx-auto text-center space-y-1.5 opacity-0 will-change-transform"
          >
            <span
              className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-[0.26em]"
              style={{ color: world.accentHex }}
            >
              <MoveHorizontal className="w-3 h-3" />
              <span>{lang === 'ID' ? 'Kisah & Doa Restu' : 'Love & Blessing'}</span>
            </span>
            <p
              className="font-editorial italic text-sm sm:text-base leading-relaxed"
              style={{
                color: world.textPrimaryHex,
                textShadow: '0 2px 18px rgba(0,0,0,0.92)',
              }}
            >
              “
              {quoteVerse ||
                (lang === 'ID'
                  ? 'Dan di atas semuanya itu: kenakanlah kasih, sebagai pengikat yang mempersatukan dan menyempurnakan.'
                  : 'Above all, love binds everything together in perfect harmony.')}
              ”
            </p>
            {quoteSource && (
              <p
                className="text-[10px] font-bold uppercase tracking-[0.22em]"
                style={{ color: world.accentSoftHex }}
              >
                — {quoteSource}
              </p>
            )}
          </div>

          {/* CHAPTER 2B: GROOM 2.5D SPOTLIGHT — CLEAN LOWER FLOATING CAPTION */}
          <div
            ref={chGroomRef}
            className="absolute inset-x-5 bottom-[84px] max-w-md mx-auto text-center space-y-1 opacity-0 will-change-transform"
          >
            <p
              className="text-[10px] font-extrabold uppercase tracking-[0.26em]"
              style={{ color: world.accentHex }}
            >
              {showSecondProfile
                ? lang === 'ID'
                  ? 'Mempelai Pria'
                  : 'The Groom'
                : lang === 'ID'
                ? 'Tuan Rumah'
                : 'Host'}
            </p>
            <h2
              className="font-editorial text-2xl sm:text-3xl font-bold leading-snug"
              style={{
                color: world.textPrimaryHex,
                textShadow: '0 3px 22px rgba(0,0,0,0.92)',
              }}
            >
              {settings.groomFullName || settings.groomNickname}
            </h2>
            {settings.groomParents && (
              <p
                className="text-xs leading-snug max-w-sm mx-auto"
                style={{
                  color: world.textMutedHex,
                  textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                }}
              >
                {settings.groomParents}
              </p>
            )}
          </div>

          {/* CHAPTER 2C: BRIDE 2.5D SPOTLIGHT — CLEAN LOWER FLOATING CAPTION */}
          <div
            ref={chBrideRef}
            className="absolute inset-x-5 bottom-[84px] max-w-md mx-auto text-center space-y-1 opacity-0 will-change-transform"
          >
            <p
              className="text-[10px] font-extrabold uppercase tracking-[0.26em]"
              style={{ color: world.accentHex }}
            >
              {lang === 'ID' ? 'Mempelai Wanita' : 'The Bride'}
            </p>
            <h2
              className="font-editorial text-2xl sm:text-3xl font-bold leading-snug"
              style={{
                color: world.textPrimaryHex,
                textShadow: '0 3px 22px rgba(0,0,0,0.92)',
              }}
            >
              {settings.brideFullName || settings.brideNickname}
            </h2>
            {settings.brideParents && (
              <p
                className="text-xs leading-snug max-w-sm mx-auto"
                style={{
                  color: world.textMutedHex,
                  textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                }}
              >
                {settings.brideParents}
              </p>
            )}
          </div>

          {/* CHAPTER 3: WATER PAVILION SCHEDULE — AIRY TRANSLUCENT FLOATING CARDS */}
          <div
            ref={chEventsRef}
            className="absolute inset-x-3 sm:inset-x-6 bottom-[78px] max-w-2xl mx-auto opacity-0 will-change-transform space-y-2.5"
          >
            {/* Compact Floating Countdown Row */}
            <div className="flex items-center justify-center gap-2">
              {[
                { v: countdown.days, l: lang === 'ID' ? 'Hr' : 'D' },
                { v: countdown.hours, l: lang === 'ID' ? 'Jm' : 'H' },
                { v: countdown.minutes, l: lang === 'ID' ? 'Mnt' : 'M' },
                { v: countdown.seconds, l: lang === 'ID' ? 'Dtk' : 'S' },
              ].map((item) => (
                <div
                  key={item.l}
                  className="px-2.5 py-1 rounded-full backdrop-blur-md flex items-baseline gap-1"
                  style={{
                    backgroundColor: 'rgba(10, 8, 6, 0.48)',
                    border: `1px solid ${world.surfaceBorderRgba}`,
                  }}
                >
                  <span
                    className="font-editorial text-sm font-bold tabular-nums"
                    style={{ color: world.textPrimaryHex }}
                  >
                    {String(item.v).padStart(2, '0')}
                  </span>
                  <span
                    className="text-[9px] uppercase font-bold"
                    style={{ color: world.accentSoftHex }}
                  >
                    {item.l}
                  </span>
                </div>
              ))}
            </div>

            <div
              className={`grid gap-2 ${
                visibleEvents.length >= 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 max-w-sm mx-auto'
              }`}
            >
              {visibleEvents.slice(0, 2).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl px-3.5 py-3 backdrop-blur-md text-left space-y-1"
                  style={{
                    backgroundColor: 'rgba(12, 10, 8, 0.46)',
                    border: `1px solid ${world.surfaceBorderRgba}`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="font-editorial text-sm sm:text-base font-bold leading-snug truncate"
                      style={{ color: world.textPrimaryHex }}
                    >
                      {ev.title}
                    </h3>
                    {ev.mapsUrl && (
                      <a
                        href={ev.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold"
                        style={{
                          backgroundColor: world.accentHex,
                          color: '#160E08',
                        }}
                      >
                        <MapPin className="w-2.5 h-2.5" />
                        <span>Maps</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]"
                    style={{ color: world.textMutedHex }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" style={{ color: world.accentHex }} />
                      {('date' in ev && ev.date) || ev.dateLabel || ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" style={{ color: world.accentHex }} />
                      {('time' in ev && ev.time) || ev.timeLabel || ''}
                    </span>
                  </div>
                  <p
                    className="text-[11px] truncate opacity-90"
                    style={{ color: world.textPrimaryHex }}
                  >
                    {ev.venue}
                  </p>
                </div>
              ))}
            </div>

            {googleCalendarUrl && (
              <div className="text-center">
                <a
                  href={googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold backdrop-blur-md"
                  style={{
                    backgroundColor: 'rgba(12, 10, 8, 0.52)',
                    border: `1px solid ${world.surfaceBorderRgba}`,
                    color: world.accentSoftHex,
                  }}
                >
                  <Calendar className="w-3 h-3" />
                  <span>
                    {lang === 'ID' ? 'Simpan Kalender' : 'Save Calendar'}
                  </span>
                </a>
              </div>
            )}
          </div>

          {/* CHAPTER 4: 3D FLOATING GOLD GALLERY — MINIMAL BOTTOM CAPTION RIBBON */}
          <div
            ref={chGalleryRef}
            className="absolute inset-x-5 bottom-[84px] max-w-md mx-auto text-center space-y-1 opacity-0 will-change-transform"
          >
            {currentStory && (
              <>
                <p
                  className="text-[10px] font-extrabold uppercase tracking-[0.26em]"
                  style={{ color: world.accentHex }}
                >
                  {currentStory.dateLabel}
                  {currentStory.subtitle ? ` · ${currentStory.subtitle}` : ''}
                </p>
                <h3
                  className="font-editorial text-xl sm:text-2xl font-bold"
                  style={{
                    color: world.textPrimaryHex,
                    textShadow: '0 3px 20px rgba(0,0,0,0.92)',
                  }}
                >
                  {currentStory.title}
                </h3>
                <p
                  className="text-xs leading-relaxed line-clamp-2 max-w-sm mx-auto"
                  style={{
                    color: world.textMutedHex,
                    textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                  }}
                >
                  {currentStory.description}
                </p>
              </>
            )}
          </div>

          {/* CHAPTER 5: GRAND SANCTUARY FINALE — AIRY CREST & SINGLE CTA */}
          <div
            ref={chFinaleRef}
            className="absolute inset-x-5 bottom-[94px] max-w-md mx-auto text-center space-y-3 opacity-0 will-change-transform"
          >
            <div
              className="w-12 h-12 mx-auto rounded-full flex items-center justify-center font-editorial text-base font-bold shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${world.accentHex}, ${world.accentSoftHex})`,
                color: '#181008',
              }}
            >
              {monogram}
            </div>
            <div className="space-y-1">
              <h2
                className="font-editorial italic text-3xl sm:text-4xl font-bold"
                style={{
                  color: world.textPrimaryHex,
                  textShadow: '0 4px 26px rgba(0,0,0,0.9)',
                }}
              >
                {displayTitleShort}
              </h2>
              <p
                className="text-xs opacity-90 max-w-sm mx-auto line-clamp-2"
                style={{
                  color: world.textMutedHex,
                  textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                }}
              >
                {closingText || displayTitleFull}
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={onJumpToInteractive}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-extrabold shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition-transform hover:scale-[1.03] cursor-pointer"
                style={{
                  background: `linear-gradient(90deg, ${world.accentHex}, ${world.accentSoftHex})`,
                  color: '#181008',
                }}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ID' ? 'Isi RSVP, Ucapan & Kado' : 'RSVP, Wishes & Gift'}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* SINGLE ULTRA-SLIM 1-ROW FLOATING CINEMA PILL (NO DOUBLE DOCK!)    */}
        {/* ================================================================= */}
        <div className="absolute bottom-4 inset-x-3 z-30 flex justify-center pointer-events-none">
          <div
            className="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
            style={{
              backgroundColor: 'rgba(14, 11, 8, 0.78)',
              border: `1px solid ${world.surfaceBorderRgba}`,
            }}
          >
            {/* Play / Pause Auto-Tour */}
            <button
              type="button"
              onClick={toggleAutoPlay}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer shrink-0"
              style={{
                backgroundColor: isAutoPlaying
                  ? world.accentHex
                  : 'rgba(255,255,255,0.12)',
                color: isAutoPlaying ? '#181008' : '#FFFDF9',
              }}
            >
              {isAutoPlaying ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              <span>
                {isAutoPlaying
                  ? lang === 'ID'
                    ? 'Jeda'
                    : 'Pause'
                  : lang === 'ID'
                  ? 'Tur 3D'
                  : '3D Tour'}
              </span>
            </button>

            {/* Compact 5-Chapter Progress Dots (NEVER wraps on narrow screens!) */}
            <div className="flex items-center gap-1.5 px-1">
              {CHAPTERS.map((ch, idx) => {
                const active = activeChapterIdx === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => scrollToChapter(ch.targetP)}
                    title={lang === 'ID' ? ch.labelId : ch.labelEn}
                    aria-label={lang === 'ID' ? ch.labelId : ch.labelEn}
                    className="h-2 rounded-full transition-all cursor-pointer"
                    style={{
                      width: active ? '18px' : '7px',
                      backgroundColor: active
                        ? world.accentHex
                        : 'rgba(255,255,255,0.32)',
                    }}
                  />
                );
              })}
            </div>

            {/* Jump directly to RSVP / Wishes / Gift */}
            <button
              type="button"
              onClick={onJumpToInteractive}
              className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer shrink-0"
              style={{
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: world.accentSoftHex,
              }}
            >
              <span>RSVP</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {/* Toggle between 3D Cinema Film (default) & Live Three.js WebGL */}
            <button
              type="button"
              onClick={() =>
                setRenderEngine((prev) => (prev === 'cinema' ? 'webgl' : 'cinema'))
              }
              title={
                renderEngine === 'cinema'
                  ? lang === 'ID'
                    ? 'Pindah ke Panggung WebGL 3D'
                    : 'Switch to Live WebGL 3D'
                  : lang === 'ID'
                  ? 'Pindah ke Film 3D Sinematik'
                  : 'Switch to 3D Cinema Film'
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Film className="w-3 h-3" />
              <span className="hidden sm:inline">
                {renderEngine === 'cinema' ? 'WebGL' : 'Film 3D'}
              </span>
            </button>

            {/* Switch cleanly to Classic Mode */}
            <button
              type="button"
              onClick={onSwitchToClassicMode}
              title={lang === 'ID' ? 'Mode Klasik' : 'Classic Mode'}
              aria-label={lang === 'ID' ? 'Mode Klasik' : 'Classic Mode'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Layers className="w-3 h-3" />
              <span className="hidden sm:inline">
                {lang === 'ID' ? 'Klasik' : 'Classic'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Invitation3DFlythrough;
