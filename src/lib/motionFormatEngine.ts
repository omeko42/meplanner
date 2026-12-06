/**
 * MotionFormat v3 Web Engine for MEPlan
 *
 * Adapted from Motion Format v3.0.0 (`core.html`, `12-transisi.html`, `wayang/scene.html`,
 * `kertas-malam.md`, `boneka-kertas.md`) into a lightweight, deterministic, mobile-first
 * TypeScript engine for Next.js + React + GSAP.
 */

export type MotionArchetypeKey =
  | 'EDITORIAL_CLASSIC'
  | 'NUSANTARA_HERITAGE'
  | 'BOTANICAL_AIRY'
  | 'POLAROID_MAGAZINE'
  | 'MODERN_BENTO'
  | string;

export type MotionStylePresetId =
  | 'AUTO'
  | 'ROYAL_GUNUNGAN'
  | 'ROYAL_MANDALA'
  | 'AMPLOP_KRIYA'
  | 'BOTANICAL_SILK'
  | 'NIGHT_COLLAGE'
  | 'EDITORIAL_RIBBON'
  | 'MINIMAL_SOFT'
  | 'OFF';

export type MotionSfxName = 'kilau' | 'whoosh' | 'klik' | 'ding';

export interface MotionStylePresetMeta {
  id: MotionStylePresetId;
  label: string;
  badge: string;
  desc: string;
  swatches: [string, string, string];
}

export const MOTION_STYLE_PRESETS: MotionStylePresetMeta[] = [
  {
    id: 'AUTO',
    label: 'Otomatis Tema',
    badge: 'Adaptif',
    desc: 'Menyesuaikan engine animasi secara otomatis dengan tema undangan yang aktif.',
    swatches: ['#1C140D', '#C5A059', '#FAF3E3'],
  },
  {
    id: 'ROYAL_GUNUNGAN',
    label: 'Royal Gunungan',
    badge: 'Wayang 3D',
    desc: '2 Gunungan Kayon prosedural berputar 3D (sunggingan + lubang tatahan tembus blencong) & bingkai Parang.',
    swatches: ['#2A0D09', '#D4AF37', '#F9EBC8'],
  },
  {
    id: 'ROYAL_MANDALA',
    label: 'Mandala Surya',
    badge: 'Iris Emas',
    desc: 'Roda Surya Majapahit & teratai emas bertatah berputar berlawanan arah dengan pancaran sinar emas.',
    swatches: ['#1A1109', '#F2C95A', '#8E1F17'],
  },
  {
    id: 'AMPLOP_KRIYA',
    label: 'Amplop & Segel',
    badge: 'Kriya Kertas',
    desc: 'Amplop kertas bertekstur dengan segel lilin emas monogram terbuka 3D disertai taburan foil emas.',
    swatches: ['#F3E7CF', '#A3271C', '#D4AF37'],
  },
  {
    id: 'BOTANICAL_SILK',
    label: 'Taman Sakura',
    badge: 'Kelopak 3D',
    desc: 'Ranting sakura & zaitun berayun lembut ditiup angin, kelopak melayang 3D & berkas cahaya matahari.',
    swatches: ['#233D2C', '#F4B8C4', '#F8F4EC'],
  },
  {
    id: 'NIGHT_COLLAGE',
    label: 'Kertas Malam',
    badge: 'Stop-Motion',
    desc: '3 lapis bukit kertas bertepi sobek (serat putih), bulan sabit & bintang kertas boil 8fps + bintang jatuh.',
    swatches: ['#0E152B', '#FFD45C', '#2E3762'],
  },
  {
    id: 'EDITORIAL_RIBBON',
    label: 'Editorial Pita',
    badge: 'Luxury',
    desc: 'Sapuan 3 pita sutra diagonal + kilau specular lens-flare emas & garis rambut modern.',
    swatches: ['#18181B', '#C5A059', '#F5F0E6'],
  },
  {
    id: 'MINIMAL_SOFT',
    label: 'Minimal Halus',
    badge: 'Lembut',
    desc: 'Tirai cahaya gading lembut & bokeh emas tipis — sangat tenang dan bersih.',
    swatches: ['#FFFDF9', '#E7DCC8', '#C5A059'],
  },
  {
    id: 'OFF',
    label: 'Nonaktif',
    badge: 'Statis',
    desc: 'Matikan semua tirai transisi, partikel, divider animasi, dan efek scroll.',
    swatches: ['#F5F5F4', '#D6D3D1', '#A8A29E'],
  },
];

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
/* 3. Archetype & Preset-Aware MotionFormat Color & Style Palette             */
/* -------------------------------------------------------------------------- */

export type MotionCrestVariant =
  | 'gunungan'
  | 'mandala'
  | 'envelope'
  | 'botanical'
  | 'stars'
  | 'monogram';

export interface MotionPalette {
  ribbons: [string, string, string];
  dustColors: string[];
  glowRgba: string;
  crestGold: string;
  crestVariant: MotionCrestVariant;
  transitionMode: 'ribbons' | 'soft_veil' | 'none';
  grainOpacity: number;
}

export function resolveMotionPalette(
  archetype?: MotionArchetypeKey,
  preset: MotionStylePresetId = 'AUTO'
): MotionPalette {
  if (preset === 'OFF') {
    return {
      ribbons: ['#1C1917', '#C5A059', '#FAF3E3'],
      dustColors: ['#D4AF37'],
      glowRgba: 'rgba(0,0,0,0)',
      crestGold: '#FFF1BE',
      crestVariant: 'monogram',
      transitionMode: 'none',
      grainOpacity: 0,
    };
  }

  if (preset === 'ROYAL_GUNUNGAN') {
    return {
      ribbons: ['#2A0D09', '#C8922A', '#F9EBC8'],
      dustColors: ['#FFF1BE', '#F2C95A', '#C8922A', '#E6B95E'],
      glowRgba: 'rgba(242, 201, 90, 0.17)',
      crestGold: '#FFF1BE',
      crestVariant: 'gunungan',
      transitionMode: 'ribbons',
      grainOpacity: 0.045,
    };
  }

  if (preset === 'ROYAL_MANDALA') {
    return {
      ribbons: ['#1A1109', '#F2C95A', '#8E1F17'],
      dustColors: ['#FFF1BE', '#F2C95A', '#D4AF37', '#F7906A'],
      glowRgba: 'rgba(242, 201, 90, 0.2)',
      crestGold: '#FFF1BE',
      crestVariant: 'mandala',
      transitionMode: 'ribbons',
      grainOpacity: 0.042,
    };
  }

  if (preset === 'AMPLOP_KRIYA') {
    return {
      ribbons: ['#F3E7CF', '#A3271C', '#D4AF37'],
      dustColors: ['#D4AF37', '#F2C95A', '#FFF1BE', '#C8773A'],
      glowRgba: 'rgba(212, 175, 55, 0.16)',
      crestGold: '#FFF6E0',
      crestVariant: 'envelope',
      transitionMode: 'ribbons',
      grainOpacity: 0.05,
    };
  }

  if (preset === 'BOTANICAL_SILK') {
    return {
      ribbons: ['#1E3727', '#86A789', '#F9EFEF'],
      dustColors: ['#FAD4DC', '#F4B8C4', '#FFF1BE', '#B6D3B9'],
      glowRgba: 'rgba(244, 184, 196, 0.16)',
      crestGold: '#FFF9F0',
      crestVariant: 'botanical',
      transitionMode: 'ribbons',
      grainOpacity: 0.032,
    };
  }

  if (preset === 'NIGHT_COLLAGE') {
    return {
      ribbons: ['#0E152B', '#FFD45C', '#1E3158'],
      dustColors: ['#FFF4C2', '#FFD45C', '#9CC2FF', '#FDE68A'],
      glowRgba: 'rgba(255, 212, 92, 0.16)',
      crestGold: '#FFF4C2',
      crestVariant: 'stars',
      transitionMode: 'ribbons',
      grainOpacity: 0.045,
    };
  }

  if (preset === 'EDITORIAL_RIBBON') {
    return {
      ribbons: ['#18181B', '#C5A059', '#F5F0E6'],
      dustColors: ['#E7DCC8', '#D4AF37', '#C5A059', '#FFFDF9'],
      glowRgba: 'rgba(197, 160, 89, 0.13)',
      crestGold: '#FAF3E3',
      crestVariant: 'monogram',
      transitionMode: 'ribbons',
      grainOpacity: 0.035,
    };
  }

  if (preset === 'MINIMAL_SOFT') {
    return {
      ribbons: ['#FFFDF9', '#E7DCC8', '#C5A059'],
      dustColors: ['#D4AF37', '#E7DCC8'],
      glowRgba: 'rgba(212, 175, 55, 0.08)',
      crestGold: '#8B6914',
      crestVariant: 'monogram',
      transitionMode: 'soft_veil',
      grainOpacity: 0.02,
    };
  }

  // AUTO: assign each MEPlan layout archetype its most iconic MotionFormat art engine!
  switch (archetype) {
    case 'NUSANTARA_HERITAGE':
      return {
        ribbons: ['#2A0D09', '#C8922A', '#F9EBC8'],
        dustColors: ['#FFF1BE', '#F2C95A', '#C8922A', '#E6B95E'],
        glowRgba: 'rgba(242, 201, 90, 0.17)',
        crestGold: '#FFF1BE',
        crestVariant: 'gunungan',
        transitionMode: 'ribbons',
        grainOpacity: 0.045,
      };
    case 'BOTANICAL_AIRY':
      return {
        ribbons: ['#1E3727', '#86A789', '#F9EFEF'],
        dustColors: ['#FAD4DC', '#F4B8C4', '#FFF1BE', '#B6D3B9'],
        glowRgba: 'rgba(244, 184, 196, 0.15)',
        crestGold: '#FFF9F0',
        crestVariant: 'botanical',
        transitionMode: 'ribbons',
        grainOpacity: 0.032,
      };
    case 'POLAROID_MAGAZINE':
      return {
        ribbons: ['#F3E7CF', '#A3271C', '#D4AF37'],
        dustColors: ['#D4AF37', '#F2C95A', '#FFF1BE', '#C8773A'],
        glowRgba: 'rgba(212, 175, 55, 0.14)',
        crestGold: '#FFF6E0',
        crestVariant: 'envelope',
        transitionMode: 'ribbons',
        grainOpacity: 0.045,
      };
    case 'MODERN_BENTO':
      return {
        ribbons: ['#18181B', '#C5A059', '#FAF8F5'],
        dustColors: ['#D4AF37', '#C5A059', '#E7DCC8'],
        glowRgba: 'rgba(182, 141, 64, 0.11)',
        crestGold: '#FAF3E3',
        crestVariant: 'monogram',
        transitionMode: 'ribbons',
        grainOpacity: 0.028,
      };
    case 'EDITORIAL_CLASSIC':
    default:
      return {
        ribbons: ['#2A0D09', '#C8922A', '#F9EBC8'],
        dustColors: ['#FFF1BE', '#F2C95A', '#C8922A', '#E6B95E'],
        glowRgba: 'rgba(242, 201, 90, 0.16)',
        crestGold: '#FFF1BE',
        crestVariant: 'gunungan',
        transitionMode: 'ribbons',
        grainOpacity: 0.042,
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
