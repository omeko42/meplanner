/**
 * MotionFormat v3 Web Engine for MEPlan
 *
 * Adapted from Motion Format v3.0.0 (`core.html`, `12-transisi.html`, `wayang/scene.html`)
 * into a lightweight, deterministic, mobile-first TypeScript engine for Next.js + React + GSAP.
 */

export type MotionArchetypeKey =
  | 'EDITORIAL_CLASSIC'
  | 'NUSANTARA_HERITAGE'
  | 'BOTANICAL_AIRY'
  | 'POLAROID_MAGAZINE'
  | 'MODERN_BENTO'
  | string;

export type MotionSfxName = 'kilau' | 'whoosh' | 'klik' | 'ding';

/* -------------------------------------------------------------------------- */
/* 1. Deterministic Math, Easing & Organic Noise (ported from core.html)       */
/* -------------------------------------------------------------------------- */

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

export const clamp = (x: number, a = 0, b = 1): number =>
  Math.max(a, Math.min(b, x));

export const sstep = (a: number, b: number, x: number): number => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export const seg = (t: number, a: number, b: number): number =>
  clamp((t - a) / (b - a));

export const MF_EASE = {
  lin: (k: number) => k,
  out: (k: number) => 1 - Math.pow(1 - k, 3),
  in: (k: number) => k * k * k,
  io: (k: number) =>
    k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2,
  s: (k: number) => k * k * (3 - 2 * k),
  ox: (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  back: (k: number) => {
    const c1 = 1.6;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  },
  pegas: (k: number) =>
    k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(12 * k),
} as const;

/** Organic multi-sine drift (-1..1) for gold dust, foliage, and gentle sway */
export const nz = (t: number, seed = 0): number =>
  Math.sin(t * 1.31 + seed * 7.13) * 0.5 +
  Math.sin(t * 2.71 + seed * 3.37) * 0.3 +
  Math.sin(t * 0.613 + seed * 1.71) * 0.2;

/** Deterministic seeded PRNG (Mulberry32, identical to MotionFormat core.html) */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return s - Math.floor(s);
};

/* -------------------------------------------------------------------------- */
/* 2. Accessibility & Runtime Helpers                                         */
/* -------------------------------------------------------------------------- */

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* -------------------------------------------------------------------------- */
/* 3. Archetype-Aware MotionFormat Color & Style Palette                      */
/* -------------------------------------------------------------------------- */

export interface MotionPalette {
  /** 3 diagonal ribbons (ported from 12-transisi.html) */
  ribbons: [string, string, string];
  /** Ambient canvas dust colors */
  dustColors: string[];
  /** Warm ambient shimmer center glow (RGBA) */
  glowRgba: string;
  /** Subtle crest text/border color during curtain sweep */
  crestGold: string;
  /** Whether to show subtle Gunungan/Heritage filigree on curtain midpoint */
  showHeritageCrest: boolean;
  /** Subtle procedural film grain opacity (0..0.06) */
  grainOpacity: number;
}

export function resolveMotionPalette(
  archetype?: MotionArchetypeKey
): MotionPalette {
  switch (archetype) {
    case 'NUSANTARA_HERITAGE':
      return {
        ribbons: ['#2A0D09', '#C8922A', '#F9EBC8'],
        dustColors: ['#FFF1BE', '#F2C95A', '#C8922A', '#E6B95E'],
        glowRgba: 'rgba(242, 201, 90, 0.16)',
        crestGold: '#FFF1BE',
        showHeritageCrest: true,
        grainOpacity: 0.045,
      };
    case 'BOTANICAL_AIRY':
      return {
        ribbons: ['#2F523B', '#86A789', '#F4F8F4'],
        dustColors: ['#C5A059', '#9DC08B', '#E9F2E8', '#D4AF37'],
        glowRgba: 'rgba(134, 167, 137, 0.12)',
        crestGold: '#F4F8F4',
        showHeritageCrest: false,
        grainOpacity: 0.03,
      };
    case 'POLAROID_MAGAZINE':
      return {
        ribbons: ['#292524', '#C5A059', '#F7F3EE'],
        dustColors: ['#D4AF37', '#E7DCC8', '#B68D40', '#FFFDF9'],
        glowRgba: 'rgba(197, 160, 89, 0.11)',
        crestGold: '#FAF3E3',
        showHeritageCrest: false,
        grainOpacity: 0.04,
      };
    case 'MODERN_BENTO':
      return {
        ribbons: ['#1C1917', '#B68D40', '#FAF8F5'],
        dustColors: ['#D4AF37', '#C5A059', '#E7DCC8'],
        glowRgba: 'rgba(182, 141, 64, 0.09)',
        crestGold: '#FAF3E3',
        showHeritageCrest: false,
        grainOpacity: 0.025,
      };
    case 'EDITORIAL_CLASSIC':
    default:
      return {
        ribbons: ['#1C140D', '#C5A059', '#FAF3E3'],
        dustColors: ['#FFF1BE', '#D4AF37', '#C5A059', '#FAF3E3'],
        glowRgba: 'rgba(212, 175, 55, 0.14)',
        crestGold: '#FFF1BE',
        showHeritageCrest: true,
        grainOpacity: 0.038,
      };
  }
}

/* -------------------------------------------------------------------------- */
/* 4. MotionFormat Procedural SFX Player (respects mute & reduced motion)     */
/* -------------------------------------------------------------------------- */

const sfxAudioCache = new Map<MotionSfxName, HTMLAudioElement>();

export function playMotionSfx(
  name: MotionSfxName,
  options?: {
    volume?: number;
    muted?: boolean;
    delayMs?: number;
  }
): void {
  if (typeof window === 'undefined') return;
  if (options?.muted) return;

  const fire = () => {
    try {
      let el = sfxAudioCache.get(name);
      if (!el) {
        el = new window.Audio(`/sfx/${name}.mp3`);
        el.preload = 'auto';
        sfxAudioCache.set(name, el);
      }
      el.volume = clamp(options?.volume ?? 0.18, 0, 0.5);
      el.currentTime = 0;
      void el.play().catch(() => {
        // Ignore browser autoplay restrictions silently
      });
    } catch {
      // Ignore audio errors silently
    }
  };

  if (options?.delayMs && options.delayMs > 0) {
    window.setTimeout(fire, options.delayMs);
  } else {
    fire();
  }
}
