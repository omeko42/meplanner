'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Clock,
  Compass,
  Heart,
  MapPin,
  Pause,
  Play,
  Sparkles,
  ExternalLink,
  Layers,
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
}

const CHAPTERS = [
  { id: 'gate', labelId: 'Gerbang', labelEn: 'Portal', targetP: 0.04 },
  { id: 'couple', labelId: 'Mempelai', labelEn: 'Couple', targetP: 0.30 },
  { id: 'events', labelId: 'Acara', labelEn: 'Schedule', targetP: 0.53 },
  { id: 'story', labelId: 'Kisah 3D', labelEn: '3D Story', targetP: 0.74 },
  { id: 'finale', labelId: 'Penutup', labelEn: 'Finale', targetP: 0.91 },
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
  openingText,
  closingText,
  googleCalendarUrl,
  onJumpToInteractive,
  onSwitchToClassicMode,
}) => {
  const world = useMemo(
    () => explicitWorld || resolveCinema3DWorld(settings),
    [explicitWorld, settings]
  );

  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageTiltRef = useRef<HTMLDivElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Depth background plane refs (updated at 60 FPS with ZERO React re-renders)
  const horizonLayerRef = useRef<HTMLDivElement | null>(null);
  const courtyardLayerRef = useRef<HTMLDivElement | null>(null);
  const gardenLayerRef = useRef<HTMLDivElement | null>(null);
  const gateLayerRef = useRef<HTMLDivElement | null>(null);
  const mistLayerRef = useRef<HTMLDivElement | null>(null);

  // Chapter card refs
  const chGateRef = useRef<HTMLDivElement | null>(null);
  const chCoupleIntroRef = useRef<HTMLDivElement | null>(null);
  const chGroomRef = useRef<HTMLDivElement | null>(null);
  const chBrideRef = useRef<HTMLDivElement | null>(null);
  const chEventsRef = useRef<HTMLDivElement | null>(null);
  const chStoryRef = useRef<HTMLDivElement | null>(null);
  const storyCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const chFinaleRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [platesReady, setPlatesReady] = useState(false);
  const [stageHeightPx, setStageHeightPx] = useState<number | null>(null);

  const scrollParentRef = useRef<HTMLElement | null>(null);
  const isAutoPlayingRef = useRef(true);
  isAutoPlayingRef.current = isAutoPlaying;

  const smoothProgressRef = useRef(0);
  const pointerTiltRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const activeChapterRef = useRef(0);
  const userPausedByInteractionRef = useRef(false);

  const monogram = useMemo(
    () => extractMonogram(displayTitleShort),
    [displayTitleShort]
  );

  // Combine loveStory + galleryPhotos into 3 rich 3D floating memory cards
  const storyCards = useMemo(() => {
    const fallbackPhotos = galleryPhotos
      .map((g) => g.imageUrl)
      .filter(Boolean);
    if (heroPhotoUrl && !fallbackPhotos.includes(heroPhotoUrl)) {
      fallbackPhotos.unshift(heroPhotoUrl);
    }

    if (loveStory.length > 0) {
      return loveStory.slice(0, 3).map((item, idx) => ({
        id: item.id || `story-${idx}`,
        dateLabel: item.dateLabel || `Bab ${idx + 1}`,
        title: item.title,
        subtitle: item.location || '',
        description: item.description,
        imageUrl:
          fallbackPhotos[idx % Math.max(1, fallbackPhotos.length)] ||
          heroPhotoUrl ||
          world.plates.courtyard,
      }));
    }

    return fallbackPhotos.slice(0, 3).map((url, idx) => ({
      id: `gal-${idx}`,
      dateLabel: galleryPhotos[idx]?.category || `Momen 0${idx + 1}`,
      title:
        galleryPhotos[idx]?.title ||
        (lang === 'ID' ? `Kenangan ${idx + 1}` : `Memory ${idx + 1}`),
      subtitle: '',
      description:
        galleryPhotos[idx]?.caption ||
        (lang === 'ID'
          ? 'Setiap langkah kecil membawa kami semakin dekat pada hari bahagia ini.'
          : 'Every gentle step brought us closer to this unforgettable celebration.'),
      imageUrl: url,
    }));
  }, [loveStory, galleryPhotos, heroPhotoUrl, world.plates.courtyard, lang]);

  // Preload the 4 lean WebP plates for the active 3D world
  useEffect(() => {
    let cancelled = false;
    setPlatesReady(false);
    const urls = [
      world.plates.gateAlpha,
      world.plates.courtyard,
      world.plates.garden,
      world.plates.horizon,
    ];
    let loaded = 0;
    const safety = window.setTimeout(() => {
      if (!cancelled) setPlatesReady(true);
    }, 1200);
    urls.forEach((src) => {
      const img = new Image();
      img.onload = img.onerror = () => {
        loaded += 1;
        if (loaded >= 2 && !cancelled) {
          setPlatesReady(true);
        }
      };
      img.src = src;
    });
    return () => {
      cancelled = true;
      window.clearTimeout(safety);
    };
  }, [world]);

  // Subtle pointer tilt on desktop
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerTiltRef.current.tx = nx * 4.2;
      pointerTiltRef.current.ty = -ny * 3.2;
    };
    const onLeave = () => {
      pointerTiltRef.current.tx = 0;
      pointerTiltRef.current.ty = 0;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  // Pause auto-tour gracefully if guest grabs screen/wheel to scroll manually
  useEffect(() => {
    const scroller = findScrollContainer(trackRef.current);
    scrollParentRef.current = scroller;
    const syncStageHeight = () => {
      const sp = findScrollContainer(trackRef.current);
      scrollParentRef.current = sp;
      if (sp && sp.clientHeight > 120) {
        setStageHeightPx(sp.clientHeight);
      } else {
        setStageHeightPx(null);
      }
    };
    syncStageHeight();

    const pauseOnManualInput = () => {
      if (isAutoPlayingRef.current) {
        userPausedByInteractionRef.current = true;
        setIsAutoPlaying(false);
      }
    };
    const target: EventTarget = scroller || window;
    target.addEventListener('wheel', pauseOnManualInput, { passive: true });
    target.addEventListener('touchstart', pauseOnManualInput, { passive: true });
    window.addEventListener('resize', syncStageHeight);
    return () => {
      target.removeEventListener('wheel', pauseOnManualInput);
      target.removeEventListener('touchstart', pauseOnManualInput);
      window.removeEventListener('resize', syncStageHeight);
    };
  }, []);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setIsAutoPlaying(false);
    }
  }, []);

  // Main 60 FPS GPU 3D Flythrough Camera & Particle Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastParticleDraw = 0;

    // Seed lightweight 3D atmospheric particles
    const particleCount =
      typeof window !== 'undefined' && window.innerWidth < 640 ? 22 : 36;
    const particles = Array.from({ length: particleCount }, (_, i) => {
      const s = (i + 1) * 1.6180339;
      return {
        x: ((s * 97.3) % 1) * 100,
        y: ((s * 53.7) % 1) * 100,
        size: 2.2 + ((s * 17.1) % 1) * 4.6,
        speedY: 4 + ((s * 29.3) % 1) * 9,
        swayAmp: 6 + ((s * 13.7) % 1) * 14,
        phase: (s * 41.2) % (Math.PI * 2),
        colorIdx: i % world.particleColors.length,
        alpha: 0.3 + ((s * 19.9) % 1) * 0.55,
      };
    });

    const resizeCanvas = () => {
      const c = particleCanvasRef.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = c.clientWidth || window.innerWidth;
      const h = c.clientHeight || window.innerHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const setLayer = (
      el: HTMLDivElement | null,
      opacity: number,
      transform: string,
      pointerEvents = false
    ) => {
      if (!el) return;
      const vis = opacity > 0.01;
      el.style.opacity = vis ? opacity.toFixed(3) : '0';
      el.style.transform = transform;
      el.style.visibility = vis ? 'visible' : 'hidden';
      el.style.pointerEvents = pointerEvents && opacity > 0.45 ? 'auto' : 'none';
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
      const scrollable = Math.max(1, track.offsetHeight - viewportH);

      // Auto-Play Cinema Tour: smoothly scrolls down the 3D flythrough track (~36s full movie)
      if (isAutoPlayingRef.current) {
        const currentScrollOffset = -relTop;
        if (currentScrollOffset >= -24 && currentScrollOffset < scrollable - 4) {
          const pxPerSec = scrollable / 36;
          if (sp) {
            sp.scrollTop += pxPerSec * dt;
          } else {
            window.scrollBy({ top: pxPerSec * dt, behavior: 'auto' });
          }
        } else if (currentScrollOffset >= scrollable - 4) {
          setIsAutoPlaying(false);
        }
      }

      const rawP = clamp01(-relTop / scrollable);
      // Silky damped camera interpolation
      const prevP = smoothProgressRef.current;
      const p = prevP + (rawP - prevP) * Math.min(1, dt * 8.5);
      smoothProgressRef.current = Math.abs(rawP - p) < 0.0002 ? rawP : p;

      // Update active chapter indicator only when index actually changes
      const nextChIdx =
        p < 0.19 ? 0 : p < 0.43 ? 1 : p < 0.63 ? 2 : p < 0.83 ? 3 : 4;
      if (nextChIdx !== activeChapterRef.current) {
        activeChapterRef.current = nextChIdx;
        setActiveChapterIdx(nextChIdx);
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }

      // Smooth pointer / gentle autonomous breathing tilt
      const pt = pointerTiltRef.current;
      const breathX = Math.sin(now * 0.00055) * 1.1;
      const breathY = Math.cos(now * 0.00042) * 0.8;
      pt.cx += (pt.tx + breathX - pt.cx) * Math.min(1, dt * 4.5);
      pt.cy += (pt.ty + breathY - pt.cy) * Math.min(1, dt * 4.5);
      if (stageTiltRef.current) {
        stageTiltRef.current.style.transform = `rotateX(${pt.cy.toFixed(2)}deg) rotateY(${pt.cx.toFixed(2)}deg)`;
      }

      // =====================================================================
      // 1. MULTI-PLANE 3D ARCHITECTURAL DEPTH CAMERA
      // =====================================================================
      // Horizon (deepest vista — slow majestic parallax)
      const horizonScale = 1.05 + p * 0.22;
      const horizonY = (0.5 - p) * 28;
      if (horizonLayerRef.current) {
        horizonLayerRef.current.style.transform = `translate3d(${(-pt.cx * 1.4).toFixed(1)}px, ${(horizonY + pt.cy * 1.2).toFixed(1)}px, 0) scale(${horizonScale.toFixed(4)})`;
      }

      // Courtyard Sanctuary (visible right THROUGH the transparent gate portal from p=0!)
      const courtOpacity = windowAlpha(p, -0.05, 0.02, 0.44, 0.56);
      const courtScale = 0.96 + smoothstep(0, 0.46, p) * 0.34;
      const courtPanX =
        smoothstep(0.25, 0.33, p) * 24 - smoothstep(0.34, 0.42, p) * 48;
      setLayer(
        courtyardLayerRef.current,
        courtOpacity,
        `translate3d(${(courtPanX - pt.cx * 2.8).toFixed(1)}px, ${(pt.cy * 2.2).toFixed(1)}px, 0) scale(${courtScale.toFixed(4)})`
      );

      // Scenic Garden Pavilion (glides in smoothly for Schedule & 3D Story Corridor)
      const gardenOpacity = windowAlpha(p, 0.41, 0.52, 0.80, 0.90);
      const gardenScale = 1.0 + smoothstep(0.42, 0.88, p) * 0.28;
      const gardenPanX = (0.64 - p) * 52;
      setLayer(
        gardenLayerRef.current,
        gardenOpacity,
        `translate3d(${(gardenPanX - pt.cx * 3.4).toFixed(1)}px, ${(pt.cy * 2.4).toFixed(1)}px, 0) scale(${gardenScale.toFixed(4)})`
      );

      // FOREGROUND ALPHA ARCHWAY PORTAL:
      // Flies dramatically past the camera as guest enters (0.00 -> 0.23),
      // and glides back gently during Finale zoom-out (0.86 -> 1.00)!
      const enterFly = smoothstep(0.0, 0.22, p);
      const finaleReturn = smoothstep(0.86, 0.99, p);
      let gateOpacity = 0;
      let gateScale = 1;
      if (p < 0.35) {
        gateOpacity = 1 - smoothstep(0.14, 0.23, p);
        gateScale = 1.02 + Math.pow(enterFly, 1.55) * 3.4;
      } else if (p > 0.82) {
        gateOpacity = finaleReturn * 0.92;
        gateScale = 2.8 - finaleReturn * 1.78;
      }
      setLayer(
        gateLayerRef.current,
        gateOpacity,
        `translate3d(${(-pt.cx * 5.2).toFixed(1)}px, ${(pt.cy * 3.8).toFixed(1)}px, 0) scale(${gateScale.toFixed(4)})`
      );

      // Atmospheric depth mist swell right as camera passes through portal & transitions
      const mistWave1 = Math.sin(clamp01((p - 0.10) / 0.16) * Math.PI) * 0.42;
      const mistWave2 = Math.sin(clamp01((p - 0.42) / 0.14) * Math.PI) * 0.34;
      const mistWave3 = Math.sin(clamp01((p - 0.80) / 0.14) * Math.PI) * 0.34;
      if (mistLayerRef.current) {
        mistLayerRef.current.style.opacity = Math.max(
          0.08,
          mistWave1,
          mistWave2,
          mistWave3
        ).toFixed(3);
      }

      // =====================================================================
      // 2. SIX SYNCHRONIZED 3D CONTENT CHAPTERS
      // =====================================================================

      // Chapter 1: Portal Opening Title + Personalized Guest Card (0.00 -> 0.19)
      const ch1A = 1 - smoothstep(0.11, 0.19, p);
      const ch1Scale = 1 + smoothstep(0.0, 0.19, p) * 0.42;
      const ch1Y = -smoothstep(0.0, 0.19, p) * 28;
      setLayer(
        chGateRef.current,
        ch1A,
        `translate3d(0, ${ch1Y.toFixed(1)}px, 0) scale(${ch1Scale.toFixed(4)})`,
        true
      );

      // Chapter 2A: Couple Sanctuary Centerpiece + Quote (0.16 -> 0.29)
      const ch2aA = windowAlpha(p, 0.16, 0.21, 0.25, 0.30);
      const ch2aScale = 0.86 + smoothstep(0.16, 0.29, p) * 0.22;
      setLayer(
        chCoupleIntroRef.current,
        ch2aA,
        `translate3d(0, ${((0.23 - p) * 140).toFixed(1)}px, 0) scale(${ch2aScale.toFixed(4)})`
      );

      if (showSecondProfile) {
        // Chapter 2B: Groom Bio Spotlight (pan from left -> center -> out left)
        const ch2bA = windowAlpha(p, 0.27, 0.31, 0.35, 0.38);
        const ch2bX = (0.33 - p) * 260;
        setLayer(
          chGroomRef.current,
          ch2bA,
          `translate3d(${ch2bX.toFixed(1)}px, 0, 0) scale(${(0.92 + ch2bA * 0.08).toFixed(4)})`
        );

        // Chapter 2C: Bride Bio Spotlight (pan from right -> center -> out right)
        const ch2cA = windowAlpha(p, 0.35, 0.39, 0.42, 0.45);
        const ch2cX = (p - 0.405) * -260;
        setLayer(
          chBrideRef.current,
          ch2cA,
          `translate3d(${ch2cX.toFixed(1)}px, 0, 0) scale(${(0.92 + ch2cA * 0.08).toFixed(4)})`
        );
      } else {
        // Single Host Spotlight (Birthday / Graduation / Gala / Meeting)
        const ch2bA = windowAlpha(p, 0.27, 0.32, 0.40, 0.45);
        setLayer(
          chGroomRef.current,
          ch2bA,
          `translate3d(0, ${((0.36 - p) * 90).toFixed(1)}px, 0) scale(${(0.92 + ch2bA * 0.08).toFixed(4)})`
        );
        setLayer(chBrideRef.current, 0, 'translate3d(0,0,0)');
      }

      // Chapter 3: Pavilion Schedule & Live Countdown (0.43 -> 0.64)
      const ch3A = windowAlpha(p, 0.43, 0.49, 0.59, 0.64);
      const ch3Scale = 0.88 + smoothstep(0.43, 0.52, p) * 0.12 + smoothstep(0.59, 0.64, p) * 0.14;
      setLayer(
        chEventsRef.current,
        ch3A,
        `translate3d(0, ${((0.535 - p) * 85).toFixed(1)}px, 0) scale(${ch3Scale.toFixed(4)})`,
        true
      );

      // Chapter 4: 3D Floating Memory & Gallery Corridor (0.62 -> 0.84)
      const ch4A = windowAlpha(p, 0.62, 0.66, 0.80, 0.85);
      setLayer(chStoryRef.current, ch4A, 'translate3d(0, 0, 0)');
      if (ch4A > 0.01) {
        const storyLocal = clamp01((p - 0.64) / 0.18);
        const totalCards = Math.max(1, storyCards.length);
        const activeFloat = storyLocal * Math.max(0.001, totalCards - 1);
        storyCardRefs.current.forEach((cardEl, idx) => {
          if (!cardEl) return;
          const rel = idx - activeFloat;
          const dist = Math.abs(rel);
          const cardOp = clamp01(1 - dist * 0.72);
          const tx = rel * 235;
          const ty = Math.abs(rel) * 20;
          const tz = -dist * 140;
          const ry = -rel * 16;
          const rz = rel * 2.5;
          const sc = Math.max(0.76, 1 - dist * 0.14);
          cardEl.style.opacity = cardOp.toFixed(3);
          cardEl.style.zIndex = String(20 - Math.round(dist * 10));
          cardEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
        });
      }

      // Chapter 5: Grand Closing Monogram + CTA to RSVP/Gift (0.83 -> 1.00)
      const ch5A = smoothstep(0.83, 0.89, p);
      const ch5Scale = 0.86 + smoothstep(0.83, 0.94, p) * 0.14;
      setLayer(
        chFinaleRef.current,
        ch5A,
        `translate3d(0, ${((1 - ch5A) * 28).toFixed(1)}px, 0) scale(${ch5Scale.toFixed(4)})`,
        true
      );

      // =====================================================================
      // 3. LIGHTWEIGHT 30-FPS ATMOSPHERIC PARTICLES (Petals / Blencong / Lanterns)
      // =====================================================================
      if (now - lastParticleDraw >= 32) {
        lastParticleDraw = now;
        const c = particleCanvasRef.current;
        const ctx = c?.getContext('2d');
        if (c && ctx) {
          const w = c.clientWidth || window.innerWidth;
          const h = c.clientHeight || window.innerHeight;
          ctx.clearRect(0, 0, w, h);
          const tSec = now * 0.001;

          // Subtle diagonal architectural sunbeams for Pendopo & Atrium
          if (world.particleKind !== 'twilight_lantern') {
            ctx.save();
            const beamX = w * (0.28 + Math.sin(tSec * 0.25) * 0.06);
            const g = ctx.createLinearGradient(beamX, 0, beamX + w * 0.35, h * 0.85);
            g.addColorStop(0, `rgba(${world.mistRgb}, 0.14)`);
            g.addColorStop(0.5, `rgba(${world.mistRgb}, 0.05)`);
            g.addColorStop(1, `rgba(${world.mistRgb}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(beamX - w * 0.12, 0);
            ctx.lineTo(beamX + w * 0.16, 0);
            ctx.lineTo(beamX + w * 0.48, h);
            ctx.lineTo(beamX + w * 0.05, h);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          particles.forEach((ptItem) => {
            const color = world.particleColors[ptItem.colorIdx];
            const isLantern = world.particleKind === 'twilight_lantern';
            const rawY = isLantern
              ? ((ptItem.y - tSec * ptItem.speedY) % 108 + 108) % 108 - 4
              : ((ptItem.y + tSec * ptItem.speedY) % 108 + 108) % 108 - 4;
            const px =
              (ptItem.x / 100) * w +
              Math.sin(tSec * 0.9 + ptItem.phase) * ptItem.swayAmp;
            const py = (rawY / 100) * h;

            ctx.save();
            ctx.translate(px, py);
            if (isLantern) {
              const twinkle = 0.55 + 0.45 * Math.sin(tSec * 2.2 + ptItem.phase);
              ctx.globalAlpha = ptItem.alpha * twinkle;
              const rad = ctx.createRadialGradient(0, 0, 0, 0, 0, ptItem.size * 2.8);
              rad.addColorStop(0, color);
              rad.addColorStop(0.45, color + '88');
              rad.addColorStop(1, 'rgba(255,235,170,0)');
              ctx.fillStyle = rad;
              ctx.beginPath();
              ctx.arc(0, 0, ptItem.size * 2.8, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Delicate floating jasmine / orchid petal + golden dust
              ctx.globalAlpha = ptItem.alpha * 0.72;
              ctx.rotate(tSec * 0.7 + ptItem.phase);
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.ellipse(
                0,
                0,
                ptItem.size * 1.15,
                ptItem.size * 0.52,
                0,
                0,
                Math.PI * 2
              );
              ctx.fill();
            }
            ctx.restore();
          });
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [world, showSecondProfile, storyCards.length]);

  const scrollToChapter = (targetP: number) => {
    const track = trackRef.current;
    if (!track) return;
    setIsAutoPlaying(false);
    const sp = scrollParentRef.current || findScrollContainer(track);
    if (sp) {
      const viewportH = sp.clientHeight;
      const trackTop =
        track.getBoundingClientRect().top -
        sp.getBoundingClientRect().top +
        sp.scrollTop;
      const scrollable = Math.max(1, track.offsetHeight - viewportH);
      sp.scrollTo({
        top: trackTop + scrollable * targetP,
        behavior: 'smooth',
      });
      return;
    }
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: trackTop + scrollable * targetP,
      behavior: 'smooth',
    });
  };

  const toggleAutoPlay = () => {
    const track = trackRef.current;
    if (!isAutoPlaying && track) {
      const sp = scrollParentRef.current || findScrollContainer(track);
      const viewportH = sp ? sp.clientHeight : window.innerHeight;
      const viewportTop = sp ? sp.getBoundingClientRect().top : 0;
      const relTop = track.getBoundingClientRect().top - viewportTop;
      const scrollable = Math.max(1, track.offsetHeight - viewportH);
      const curP = clamp01(-relTop / scrollable);
      if (curP >= 0.94) {
        if (sp) {
          const trackTop = relTop + sp.scrollTop;
          sp.scrollTo({ top: trackTop, behavior: 'auto' });
        } else {
          const trackTop = track.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: trackTop, behavior: 'auto' });
        }
      }
    }
    setIsAutoPlaying((v) => !v);
  };

  return (
    <section
      id="cinema-3d"
      ref={trackRef}
      className="relative w-full select-none"
      style={{
        height: stageHeightPx ? `${Math.round(stageHeightPx * 5.2)}px` : '540vh',
        backgroundColor: world.backdropColor,
      }}
    >
      {/* STICKY 3D VIEWPORT STAGE (fits both 100dvh standalone & bounded demo frames) */}
      <div
        className="sticky top-0 w-full overflow-hidden flex items-center justify-center"
        style={{
          height: stageHeightPx ? `${stageHeightPx}px` : '100dvh',
          perspective: '1150px',
          backgroundColor: world.backdropColor,
        }}
      >
        {/* Top subtle cinema progress hairline */}
        <div className="absolute top-[54px] sm:top-[60px] inset-x-0 z-40 h-[2px] bg-white/10 pointer-events-none">
          <div
            ref={progressFillRef}
            className="h-full origin-left will-change-transform"
            style={{
              background: `linear-gradient(90deg, ${world.accentHex}, ${world.accentSoftHex})`,
              transform: 'scaleX(0)',
            }}
          />
        </div>

        {/* 3D Tilt Wrapper */}
        <div
          ref={stageTiltRef}
          className="relative w-full h-full overflow-hidden will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* LAYER 0: EXPANSIVE HORIZON BACKDROP */}
          <div
            ref={horizonLayerRef}
            className={`absolute -inset-6 z-[1] will-change-transform transition-opacity duration-500 ${
              platesReady ? 'opacity-100' : 'opacity-60'
            }`}
          >
            <img
              src={world.plates.horizon}
              alt=""
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.45) 100%)',
              }}
            />
          </div>

          {/* LAYER 1: INTERIOR COURTYARD SANCTUARY (VISIBLE THROUGH GATE PORTAL!) */}
          <div
            ref={courtyardLayerRef}
            className="absolute -inset-6 z-[2] will-change-transform"
          >
            <img
              src={world.plates.courtyard}
              alt=""
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(12,10,8,0.45) 0%, rgba(12,10,8,0.16) 45%, rgba(12,10,8,0.58) 100%)',
              }}
            />
          </div>

          {/* LAYER 2: SCENIC PAVILION & GARDEN CORRIDOR */}
          <div
            ref={gardenLayerRef}
            className="absolute -inset-6 z-[3] will-change-transform opacity-0"
          >
            <img
              src={world.plates.garden}
              alt=""
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(10,12,14,0.46) 0%, rgba(10,12,14,0.22) 48%, rgba(10,12,14,0.62) 100%)',
              }}
            />
          </div>

          {/* LAYER 3: ATMOSPHERIC DEPTH MIST GLOW */}
          <div
            ref={mistLayerRef}
            className="absolute inset-0 z-[5] pointer-events-none"
            style={{
              background: `radial-gradient(circle at 50% 52%, rgba(${world.mistRgb}, 0.55) 0%, rgba(${world.mistRgb}, 0.14) 46%, rgba(${world.mistRgb}, 0) 78%)`,
              opacity: 0.12,
            }}
          />

          {/* LAYER 4: LIGHTWEIGHT GPU ATMOSPHERIC PARTICLES */}
          <canvas
            ref={particleCanvasRef}
            className="absolute inset-0 z-[6] w-full h-full pointer-events-none"
          />

          {/* LAYER 5: FOREGROUND ALPHA-CUTOUT 3D ARCHWAY PORTAL (CAMERA FLIES THROUGH IT!) */}
          <div
            ref={gateLayerRef}
            className="absolute -inset-2 z-[9] pointer-events-none will-change-transform"
          >
            <img
              src={world.plates.gateAlpha}
              alt=""
              className="w-full h-full object-cover"
            />
          </div>

          {/* =============================================================== */}
          {/* LAYER 6: SYNCHRONIZED 3D CHAPTER CONTENT OVERLAYS               */}
          {/* =============================================================== */}
          <div className="absolute inset-0 z-[15] flex items-center justify-center px-4 pt-16 pb-28 pointer-events-none">
            {/* CHAPTER 1: PORTAL TITLE & PERSONALIZED GUEST WELCOME */}
            <div
              ref={chGateRef}
              className="absolute inset-x-4 max-w-md mx-auto text-center space-y-4 will-change-transform"
            >
              <div
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.24em] backdrop-blur-md"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                  color: world.accentSoftHex,
                }}
              >
                <Sparkles className="w-3 h-3" style={{ color: world.accentHex }} />
                <span>{editorialTopHeaderLabel}</span>
              </div>

              <div
                className="rounded-[2rem] px-6 py-6 sm:px-8 sm:py-7 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.45)] space-y-3"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                }}
              >
                <h1
                  className="font-editorial text-3xl sm:text-5xl font-bold leading-tight drop-shadow-md"
                  style={{ color: world.textPrimaryHex }}
                >
                  {displayTitleShort}
                </h1>
                <p
                  className="text-xs sm:text-sm italic opacity-90"
                  style={{ color: world.textMutedHex }}
                >
                  {localizedPrimaryDate}
                </p>

                <div
                  className="w-20 h-px mx-auto my-2"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${world.accentHex}, transparent)`,
                  }}
                />

                <div className="space-y-1 pt-0.5">
                  <p
                    className="text-[10px] uppercase tracking-[0.22em] font-bold opacity-80"
                    style={{ color: world.accentSoftHex }}
                  >
                    {lang === 'ID' ? 'Kepada Yth.' : 'Cordially Inviting'}
                  </p>
                  <p
                    className="font-editorial text-lg sm:text-xl font-bold break-words"
                    style={{ color: world.textPrimaryHex }}
                  >
                    {guestDisplayName}
                  </p>
                  {guestInstitution && (
                    <p
                      className="text-[11px] italic opacity-85"
                      style={{ color: world.textMutedHex }}
                    >
                      {guestInstitution}
                    </p>
                  )}
                  <p
                    className="text-[11px] opacity-75"
                    style={{ color: world.textMutedHex }}
                  >
                    {guestLocationLabel}
                  </p>
                </div>
              </div>

              <p
                className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/40 text-white/90"
              >
                <Compass className="w-3.5 h-3.5" style={{ color: world.accentHex }} />
                <span>
                  {isAutoPlaying
                    ? lang === 'ID'
                      ? 'Tur 3D sedang berjalan — gulir kapan saja'
                      : '3D Cinema Tour playing — scroll anytime'
                    : lang === 'ID'
                    ? 'Gulir ke bawah untuk menembus gerbang 3D'
                    : 'Scroll down to fly through the 3D archway'}
                </span>
              </p>
            </div>

            {/* CHAPTER 2A: COUPLE SANCTUARY CENTERPIECE & QUOTE */}
            <div
              ref={chCoupleIntroRef}
              className="absolute inset-x-4 max-w-md mx-auto text-center space-y-4 opacity-0 will-change-transform"
            >
              {heroPhotoUrl && (
                <div
                  className="w-44 h-56 sm:w-52 sm:h-64 mx-auto rounded-t-[999px] rounded-b-3xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.5)] p-1.5"
                  style={{
                    background: `linear-gradient(180deg, ${world.accentHex}, rgba(255,255,255,0.2))`,
                  }}
                >
                  <img
                    src={heroPhotoUrl}
                    alt={displayTitleShort}
                    className="w-full h-full object-cover rounded-t-[999px] rounded-b-2xl"
                    style={{ objectPosition: '50% 24%' }}
                  />
                </div>
              )}

              <div
                className="rounded-3xl px-5 py-4 sm:px-6 sm:py-5 backdrop-blur-md shadow-2xl space-y-2"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                }}
              >
                <p
                  className="text-[10px] font-extrabold uppercase tracking-[0.22em]"
                  style={{ color: world.accentHex }}
                >
                  {lang === 'ID' ? 'Kisah & Doa Restu' : 'With Love & Gratitude'}
                </p>
                <p
                  className="font-editorial text-sm sm:text-base italic leading-relaxed"
                  style={{ color: world.textPrimaryHex }}
                >
                  &ldquo;
                  {(
                    quoteVerse ||
                    openingText ||
                    (lang === 'ID'
                      ? 'Dua hati dipersatukan dalam kasih yang tulus untuk melangkah bersama selamanya.'
                      : 'Two hearts united in timeless love to walk together forever.')
                  ).slice(0, 185)}
                  &rdquo;
                </p>
                {quoteSource && (
                  <p
                    className="text-[11px] font-bold tracking-wider"
                    style={{ color: world.accentSoftHex }}
                  >
                    — {quoteSource}
                  </p>
                )}
              </div>
            </div>

            {/* CHAPTER 2B: GROOM / PRIMARY HOST SPOTLIGHT */}
            <div
              ref={chGroomRef}
              className="absolute inset-x-4 max-w-sm mx-auto text-center opacity-0 will-change-transform"
            >
              <div
                className="rounded-[2rem] p-6 sm:p-7 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.5)] space-y-3.5"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                }}
              >
                <span
                  className="inline-block text-[10px] font-extrabold uppercase tracking-[0.22em]"
                  style={{ color: world.accentHex }}
                >
                  {showSecondProfile
                    ? lang === 'ID'
                      ? 'Mempelai Pria'
                      : 'The Groom'
                    : settings.eventHostRoleLabel ||
                      (lang === 'ID' ? 'Tuan Rumah Acara' : 'Event Host')}
                </span>
                {groomPhotoUrl && (
                  <div
                    className="w-36 h-44 sm:w-40 sm:h-48 mx-auto rounded-t-[999px] rounded-b-2xl overflow-hidden p-1 shadow-xl"
                    style={{
                      background: `linear-gradient(180deg, ${world.accentHex}, transparent)`,
                    }}
                  >
                    <img
                      src={groomPhotoUrl}
                      alt={settings.groomFullName}
                      className="w-full h-full object-cover rounded-t-[999px] rounded-b-xl"
                      style={{ objectPosition: '50% 20%' }}
                    />
                  </div>
                )}
                <h2
                  className="font-editorial text-xl sm:text-2xl font-bold leading-snug"
                  style={{ color: world.textPrimaryHex }}
                >
                  {settings.groomFullName || settings.groomNickname}
                </h2>
                {settings.groomParents && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: world.textMutedHex }}
                  >
                    {settings.groomParents}
                  </p>
                )}
                {settings.groomOrigin && (
                  <p
                    className="text-[11px] font-semibold opacity-85"
                    style={{ color: world.accentSoftHex }}
                  >
                    {settings.groomOrigin}
                  </p>
                )}
              </div>
            </div>

            {/* CHAPTER 2C: BRIDE SPOTLIGHT */}
            <div
              ref={chBrideRef}
              className="absolute inset-x-4 max-w-sm mx-auto text-center opacity-0 will-change-transform"
            >
              <div
                className="rounded-[2rem] p-6 sm:p-7 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.5)] space-y-3.5"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                }}
              >
                <span
                  className="inline-block text-[10px] font-extrabold uppercase tracking-[0.22em]"
                  style={{ color: world.accentHex }}
                >
                  {lang === 'ID' ? 'Mempelai Wanita' : 'The Bride'}
                </span>
                {bridePhotoUrl && (
                  <div
                    className="w-36 h-44 sm:w-40 sm:h-48 mx-auto rounded-t-[999px] rounded-b-2xl overflow-hidden p-1 shadow-xl"
                    style={{
                      background: `linear-gradient(180deg, ${world.accentHex}, transparent)`,
                    }}
                  >
                    <img
                      src={bridePhotoUrl}
                      alt={settings.brideFullName}
                      className="w-full h-full object-cover rounded-t-[999px] rounded-b-xl"
                      style={{ objectPosition: '50% 20%' }}
                    />
                  </div>
                )}
                <h2
                  className="font-editorial text-xl sm:text-2xl font-bold leading-snug"
                  style={{ color: world.textPrimaryHex }}
                >
                  {settings.brideFullName || settings.brideNickname}
                </h2>
                {settings.brideParents && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: world.textMutedHex }}
                  >
                    {settings.brideParents}
                  </p>
                )}
                {settings.brideOrigin && (
                  <p
                    className="text-[11px] font-semibold opacity-85"
                    style={{ color: world.accentSoftHex }}
                  >
                    {settings.brideOrigin}
                  </p>
                )}
              </div>
            </div>

            {/* CHAPTER 3: PAVILION SCHEDULE & LIVE COUNTDOWN */}
            <div
              ref={chEventsRef}
              className="absolute inset-x-3 sm:inset-x-6 max-w-2xl mx-auto opacity-0 will-change-transform space-y-3"
            >
              {/* Compact Live Countdown Strip */}
              <div className="text-center space-y-2">
                <p
                  className="text-[10px] font-extrabold uppercase tracking-[0.24em]"
                  style={{ color: world.accentSoftHex }}
                >
                  {lang === 'ID' ? 'Rangkaian Acara' : 'Event Schedule'}
                </p>
                <div className="inline-grid grid-cols-4 gap-2">
                  {[
                    { v: countdown.days, l: lang === 'ID' ? 'Hari' : 'Days' },
                    { v: countdown.hours, l: lang === 'ID' ? 'Jam' : 'Hrs' },
                    { v: countdown.minutes, l: lang === 'ID' ? 'Menit' : 'Min' },
                    { v: countdown.seconds, l: lang === 'ID' ? 'Detik' : 'Sec' },
                  ].map((item) => (
                    <div
                      key={item.l}
                      className="w-14 sm:w-16 py-1.5 rounded-xl backdrop-blur-md text-center"
                      style={{
                        backgroundColor: world.surfaceBgRgba,
                        border: `1px solid ${world.surfaceBorderRgba}`,
                      }}
                    >
                      <p
                        className="font-editorial text-base sm:text-lg font-bold leading-none"
                        style={{ color: world.textPrimaryHex }}
                      >
                        {String(item.v).padStart(2, '0')}
                      </p>
                      <p
                        className="text-[9px] uppercase tracking-wider mt-0.5 opacity-80"
                        style={{ color: world.accentSoftHex }}
                      >
                        {item.l}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visible Events Cards */}
              <div
                className={`grid gap-2.5 ${
                  visibleEvents.length >= 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 max-w-md mx-auto'
                }`}
              >
                {visibleEvents.slice(0, 2).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl p-4 backdrop-blur-md shadow-xl text-left space-y-1.5"
                    style={{
                      backgroundColor: world.surfaceBgRgba,
                      border: `1px solid ${world.surfaceBorderRgba}`,
                    }}
                  >
                    <span
                      className="inline-block text-[9px] font-extrabold uppercase tracking-[0.2em]"
                      style={{ color: world.accentHex }}
                    >
                      {ev.badge || ev.title}
                    </span>
                    <h3
                      className="font-editorial text-base sm:text-lg font-bold leading-snug"
                      style={{ color: world.textPrimaryHex }}
                    >
                      {ev.title}
                    </h3>
                    <div
                      className="space-y-1 text-[11px] sm:text-xs"
                      style={{ color: world.textMutedHex }}
                    >
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: world.accentHex }} />
                        <span>{('date' in ev && ev.date) || ev.dateLabel || ''}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: world.accentHex }} />
                        <span>{('time' in ev && ev.time) || ev.timeLabel || ''}</span>
                      </p>
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: world.accentHex }} />
                        <span className="line-clamp-2">
                          <strong style={{ color: world.textPrimaryHex }}>{ev.venue}</strong>
                          {ev.address ? ` — ${ev.address}` : ''}
                        </span>
                      </p>
                    </div>
                    {ev.mapsUrl && (
                      <a
                        href={ev.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-transform hover:scale-[1.03]"
                        style={{
                          backgroundColor: world.accentHex,
                          color: '#160E08',
                        }}
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{lang === 'ID' ? 'Buka Peta' : 'Open Maps'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>

              {googleCalendarUrl && (
                <div className="text-center pt-1">
                  <a
                    href={googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold backdrop-blur-md transition-all hover:scale-[1.03]"
                    style={{
                      backgroundColor: world.surfaceBgRgba,
                      border: `1px solid ${world.surfaceBorderRgba}`,
                      color: world.accentSoftHex,
                    }}
                  >
                    <Calendar className="w-3.5 h-3.5" style={{ color: world.accentHex }} />
                    <span>{lang === 'ID' ? 'Simpan ke Google Kalender' : 'Save to Calendar'}</span>
                  </a>
                </div>
              )}
            </div>

            {/* CHAPTER 4: 3D FLOATING MEMORY & STORY CORRIDOR */}
            <div
              ref={chStoryRef}
              className="absolute inset-0 flex items-center justify-center opacity-0 will-change-transform"
              style={{ perspective: '1000px' }}
            >
              <div
                className="relative w-[270px] sm:w-[310px] h-[390px] sm:h-[430px]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {storyCards.map((card, idx) => (
                  <div
                    key={card.id}
                    ref={(el) => {
                      storyCardRefs.current[idx] = el;
                    }}
                    className="absolute inset-0 rounded-[1.75rem] bg-[#FFFDF9] p-3 pb-4 shadow-[0_28px_70px_rgba(0,0,0,0.52)] border border-[#E6D6B3] flex flex-col will-change-transform"
                  >
                    <div className="relative w-full h-[215px] sm:h-[245px] rounded-2xl overflow-hidden bg-stone-200 shrink-0">
                      <img
                        src={card.imageUrl}
                        alt={card.title}
                        className="w-full h-full object-cover"
                        style={{ objectPosition: '50% 24%' }}
                      />
                      <span
                        className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-stone-950/75 text-[#FAF3E3] border border-[#D4AF37]/50"
                      >
                        {card.dateLabel}
                      </span>
                    </div>
                    <div className="pt-3 px-1.5 text-center space-y-1 flex-1 flex flex-col justify-center">
                      <h3 className="font-editorial text-lg sm:text-xl font-bold text-stone-900 leading-tight">
                        {card.title}
                      </h3>
                      {card.subtitle && (
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A742B]">
                          {card.subtitle}
                        </p>
                      )}
                      <p className="text-[11px] sm:text-xs text-stone-600 leading-relaxed line-clamp-3">
                        {card.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CHAPTER 5: GRAND CLOSING MONOGRAM & TRANSITION TO INTERACTIVE RSVP */}
            <div
              ref={chFinaleRef}
              className="absolute inset-x-4 max-w-md mx-auto text-center opacity-0 will-change-transform space-y-4"
            >
              <div
                className="rounded-[2rem] px-6 py-7 sm:px-8 sm:py-8 backdrop-blur-md shadow-[0_24px_75px_rgba(0,0,0,0.55)] space-y-3.5"
                style={{
                  backgroundColor: world.surfaceBgRgba,
                  border: `1px solid ${world.surfaceBorderRgba}`,
                }}
              >
                <div
                  className="w-16 h-16 mx-auto rounded-full flex items-center justify-center font-editorial text-2xl font-bold shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${world.accentHex}, ${world.accentSoftHex})`,
                    color: '#1A120A',
                  }}
                >
                  {monogram}
                </div>
                <p
                  className="text-[10px] font-extrabold uppercase tracking-[0.24em]"
                  style={{ color: world.accentHex }}
                >
                  {lang === 'ID' ? 'Dengan Penuh Kasih' : 'With All Our Love'}
                </p>
                <h2
                  className="font-editorial text-2xl sm:text-3xl font-bold"
                  style={{ color: world.textPrimaryHex }}
                >
                  {displayTitleShort}
                </h2>
                <p
                  className="text-xs italic opacity-85"
                  style={{ color: world.textMutedHex }}
                >
                  {displayTitleFull}
                </p>
                {closingText && (
                  <p
                    className="text-xs leading-relaxed opacity-90 pt-1 line-clamp-3"
                    style={{ color: world.textMutedHex }}
                  >
                    {closingText}
                  </p>
                )}

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onJumpToInteractive}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-extrabold shadow-lg transition-transform hover:scale-[1.03] cursor-pointer"
                    style={{
                      background: `linear-gradient(90deg, ${world.accentHex}, ${world.accentSoftHex})`,
                      color: '#181008',
                    }}
                  >
                    <Heart className="w-4 h-4" />
                    <span>
                      {lang === 'ID'
                        ? 'Isi RSVP, Ucapan & Kado'
                        : 'RSVP, Wishes & Gift'}
                    </span>
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* FLOATING CINEMA 3D CONTROL BAR (Compact, Clean, Mobile-First, clears bottom dock) */}
        <div className="absolute bottom-[76px] sm:bottom-[72px] inset-x-3 z-30 flex justify-center pointer-events-none">
          <div
            className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-2xl backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] max-w-full"
            style={{
              backgroundColor: 'rgba(18, 14, 10, 0.84)',
              border: `1px solid ${world.surfaceBorderRgba}`,
            }}
          >
            {/* Play / Pause Auto-Tour */}
            <button
              type="button"
              onClick={toggleAutoPlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer shrink-0"
              style={{
                backgroundColor: isAutoPlaying
                  ? world.accentHex
                  : 'rgba(255,255,255,0.12)',
                color: isAutoPlaying ? '#181008' : '#FFFDF9',
              }}
              title={
                isAutoPlaying
                  ? lang === 'ID'
                    ? 'Jeda Tur 3D Otomatis'
                    : 'Pause 3D Auto-Tour'
                  : lang === 'ID'
                  ? 'Putar Tur 3D Otomatis'
                  : 'Play 3D Auto-Tour'
              }
            >
              {isAutoPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {isAutoPlaying
                  ? lang === 'ID'
                    ? 'Jeda 3D'
                    : 'Pause 3D'
                  : lang === 'ID'
                  ? 'Putar 3D'
                  : 'Play 3D'}
              </span>
            </button>

            {/* Chapter Pills */}
            <div className="hidden sm:flex items-center gap-1">
              {CHAPTERS.map((ch, idx) => {
                const isActive = activeChapterIdx === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => scrollToChapter(ch.targetP)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'text-white/65 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {lang === 'ID' ? ch.labelId : ch.labelEn}
                  </button>
                );
              })}
            </div>

            {/* Compact mobile chapter dots */}
            <div className="flex sm:hidden items-center gap-1.5 px-1">
              {CHAPTERS.map((ch, idx) => {
                const isActive = activeChapterIdx === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => scrollToChapter(ch.targetP)}
                    aria-label={lang === 'ID' ? ch.labelId : ch.labelEn}
                    className="h-2 rounded-full transition-all cursor-pointer"
                    style={{
                      width: isActive ? '18px' : '7px',
                      backgroundColor: isActive
                        ? world.accentHex
                        : 'rgba(255,255,255,0.35)',
                    }}
                  />
                );
              })}
            </div>

            {/* Jump straight to RSVP & Digital Gift */}
            <button
              type="button"
              onClick={onJumpToInteractive}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-[#FAF3E3] transition-all cursor-pointer shrink-0"
            >
              <span>RSVP</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {/* Switch to Classic view */}
            <button
              type="button"
              onClick={onSwitchToClassicMode}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-[10px] font-semibold text-white/75 hover:text-white transition-all cursor-pointer shrink-0"
              title={
                lang === 'ID'
                  ? 'Beralih ke Tampilan Undangan Klasik'
                  : 'Switch to Classic Invitation Layout'
              }
            >
              <Layers className="w-3 h-3" />
              <span className="hidden xs:inline">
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
