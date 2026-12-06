'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import {
  MotionArchetypeKey,
  nz,
  prefersReducedMotion,
  resolveMotionPalette,
  rng,
} from '@/lib/motionFormatEngine';

/* ========================================================================== */
/* 1. MotionAmbientCanvas — Organic Gold Dust (nz + rng) + Subtle Film Grain  */
/* ========================================================================== */

interface MotionAmbientCanvasProps {
  archetype?: MotionArchetypeKey;
  /** Slightly richer glow on Cover vs subtle whisper on opened invitation */
  intensity?: 'cover' | 'page';
}

interface DustParticle {
  x0: number;
  y0: number;
  r: number;
  vy: number;
  vx: number;
  seed: number;
  alpha: number;
  colorIdx: number;
}

export const MotionAmbientCanvas: React.FC<MotionAmbientCanvasProps> = ({
  archetype,
  intensity = 'page',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLDivElement | null>(null);
  const palette = useMemo(() => resolveMotionPalette(archetype), [archetype]);

  // Procedural seeded film grain (ported from MotionFormat core.html `grainOn`)
  useEffect(() => {
    const grainEl = grainRef.current;
    if (!grainEl || prefersReducedMotion()) return;
    try {
      const size = 180;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(size, size);
      const rand = rng(7);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(rand() * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      grainEl.style.backgroundImage = `url(${off.toDataURL('image/png')})`;
      grainEl.style.opacity = String(
        intensity === 'cover'
          ? Math.min(0.055, palette.grainOpacity * 1.2)
          : palette.grainOpacity
      );
    } catch {
      // Ignore canvas error in restricted environments
    }
  }, [intensity, palette.grainOpacity]);

  // Organic deterministic particle canvas using MotionFormat `nz(t, seed)`
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: DustParticle[] = [];

    const setup = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width < 768;
      const baseCount =
        intensity === 'cover' ? (isMobile ? 18 : 30) : isMobile ? 12 : 20;
      const rand = rng(intensity === 'cover' ? 1912 : 2026);
      particles = Array.from({ length: baseCount }, (_, idx) => ({
        x0: rand() * width,
        y0: rand() * height,
        r: 1.1 + rand() * (intensity === 'cover' ? 2.4 : 1.9),
        vy: 7 + rand() * 14,
        vx: (rand() - 0.5) * 6,
        seed: idx * 1.37 + rand() * 5,
        alpha: (intensity === 'cover' ? 0.24 : 0.16) + rand() * 0.28,
        colorIdx: Math.floor(rand() * palette.dustColors.length),
      }));
    };

    setup();
    window.addEventListener('resize', setup);

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = window.requestAnimationFrame(draw);
        return;
      }

      const t = (now - startTime) / 1000;
      ctx.clearRect(0, 0, width, height);

      // Gentle warm top-center blencong/ambient aura on cover
      if (intensity === 'cover') {
        const flicker = 0.88 + 0.12 * nz(t * 0.7, 3.1);
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.14,
          10,
          width * 0.5,
          height * 0.14,
          Math.max(width, height) * 0.52
        );
        grad.addColorStop(0, palette.glowRgba);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX = nz(t * 0.45, p.seed) * 28;
        const x = ((p.x0 + t * p.vx + driftX) % (width + 40) + (width + 40)) % (width + 40) - 20;
        const y = ((p.y0 - t * p.vy) % (height + 40) + (height + 40)) % (height + 40) - 20;
        const twinkle = 0.55 + 0.45 * Math.sin(t * 1.8 + p.seed * 2.1);

        ctx.save();
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.fillStyle = palette.dustColors[p.colorIdx % palette.dustColors.length];
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', setup);
      window.cancelAnimationFrame(rafId);
    };
  }, [intensity, palette]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-[5] w-full h-full pointer-events-none"
      />
      <div
        ref={grainRef}
        aria-hidden="true"
        className="fixed inset-0 z-[6] pointer-events-none mix-blend-overlay"
        style={{ opacity: 0, backgroundRepeat: 'repeat' }}
      />
    </>
  );
};

/* ========================================================================== */
/* 2. MotionWords — Declarative GSAP Directional-Blur Word Reveal (wIn)       */
/* ========================================================================== */

interface MotionWordsProps {
  text: string;
  className?: string;
  /** Delay before animation starts (seconds) */
  delay?: number;
  /** Stagger between words (seconds) */
  stagger?: number;
  /** Blur amount in px (MotionFormat default: 10-12px) */
  blurPx?: number;
  /** Whether to trigger immediately on mount or when scrolled into view */
  trigger?: 'mount' | 'scroll';
}

export const MotionWords: React.FC<MotionWordsProps> = ({
  text,
  className,
  delay = 0.08,
  stagger = 0.065,
  blurPx = 10,
  trigger = 'mount',
}) => {
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const words = useMemo(
    () =>
      String(text || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean),
    [text]
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const targets = root.querySelectorAll<HTMLElement>('.mf-wi');
    if (targets.length === 0) return;

    let played = false;
    let ctx: gsap.Context | null = null;
    let observer: IntersectionObserver | null = null;

    const run = () => {
      if (played) return;
      played = true;
      ctx = gsap.context(() => {
        gsap.fromTo(
          targets,
          {
            yPercent: 58,
            opacity: 0,
            filter: `blur(${blurPx}px)`,
            scaleY: 1.16,
          },
          {
            yPercent: 0,
            opacity: 1,
            filter: 'blur(0px)',
            scaleY: 1,
            duration: 0.62,
            delay,
            ease: 'power3.out',
            stagger,
            clearProps: 'transform,filter',
          }
        );
      }, root);
    };

    if (trigger === 'mount') {
      run();
    } else if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            run();
            observer?.disconnect();
          }
        },
        { threshold: 0.1 }
      );
      observer.observe(root);
    } else {
      run();
    }

    return () => {
      observer?.disconnect();
      ctx?.revert();
    };
  }, [text, delay, stagger, blurPx, trigger]);

  return (
    <span ref={rootRef} className={className}>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <span className="inline-block whitespace-nowrap align-baseline">
            <span className="mf-wi inline-block will-change-transform">
              {word}
            </span>
          </span>
          {idx < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </span>
  );
};

/* ========================================================================== */
/* 3. MotionCurtainTransition — 3-Ribbon Diagonal Sweep (12-transisi.html)    */
/* ========================================================================== */

interface MotionCurtainTransitionProps {
  active: boolean;
  archetype?: MotionArchetypeKey;
  coupleLabel?: string;
  onMidpoint: () => void;
  onComplete: () => void;
}

export const MotionCurtainTransition: React.FC<MotionCurtainTransitionProps> = ({
  active,
  archetype,
  coupleLabel,
  onMidpoint,
  onComplete,
}) => {
  const [mounted, setMounted] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const r1Ref = useRef<HTMLDivElement | null>(null);
  const r2Ref = useRef<HTMLDivElement | null>(null);
  const r3Ref = useRef<HTMLDivElement | null>(null);
  const crestRef = useRef<HTMLDivElement | null>(null);
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  const palette = useMemo(() => resolveMotionPalette(archetype), [archetype]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!active || !mounted) return;

    if (prefersReducedMotion()) {
      onMidpointRef.current();
      const t = window.setTimeout(() => onCompleteRef.current(), 80);
      return () => window.clearTimeout(t);
    }

    const ribbons = [r1Ref.current, r2Ref.current, r3Ref.current].filter(
      Boolean
    ) as HTMLDivElement[];
    if (ribbons.length === 0) return;

    let midFired = false;
    const vw = window.innerWidth || 1200;
    const ribbonW = Math.max(vw * 0.72, 420);
    const startX = -(ribbonW + vw * 0.35);
    const endX = vw + ribbonW * 0.45;

    const ctx = gsap.context(() => {
      gsap.set(ribbons, {
        width: ribbonW,
        skewX: -16,
        x: startX,
      });
      if (crestRef.current) {
        gsap.set(crestRef.current, { opacity: 0, scale: 0.86 });
      }

      const tl = gsap.timeline({
        onComplete: () => {
          if (!midFired) {
            midFired = true;
            onMidpointRef.current();
          }
          onCompleteRef.current();
        },
      });

      // MotionFormat 12-transisi 3-ribbon staggered diagonal sweep
      ribbons.forEach((el, i) => {
        tl.to(
          el,
          {
            x: endX,
            duration: 0.92,
            ease: 'power3.inOut',
          },
          i * 0.055
        );
      });

      // Gentle gold monogram / Gunungan silhouette flash at exact cover->opened swap
      if (crestRef.current) {
        tl.to(
          crestRef.current,
          { opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out' },
          0.22
        ).to(
          crestRef.current,
          { opacity: 0, scale: 1.08, duration: 0.26, ease: 'power2.in' },
          0.52
        );
      }

      // Swap Cover -> Opened right when center ribbon fully blankets screen
      tl.call(
        () => {
          if (!midFired) {
            midFired = true;
            onMidpointRef.current();
          }
        },
        undefined,
        0.44
      );
    }, wrapRef);

    return () => {
      ctx.revert();
    };
  }, [active, mounted]);

  if (!mounted || !active) return null;

  return createPortal(
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="fixed inset-0 z-[125] overflow-hidden pointer-events-none"
    >
      {/* 3 Staggered Diagonal Ribbons (MotionFormat 12-transisi) */}
      <div
        ref={r3Ref}
        className="absolute top-[-10%] bottom-[-10%] left-0 shadow-2xl"
        style={{ background: palette.ribbons[2] }}
      />
      <div
        ref={r2Ref}
        className="absolute top-[-10%] bottom-[-10%] left-0 shadow-2xl"
        style={{ background: palette.ribbons[1] }}
      />
      <div
        ref={r1Ref}
        className="absolute top-[-10%] bottom-[-10%] left-0 shadow-2xl"
        style={{ background: palette.ribbons[0] }}
      />

      {/* Midpoint Heritage / Monogram Crest */}
      <div
        ref={crestRef}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
      >
        {palette.showHeritageCrest && (
          <svg
            viewBox="0 0 120 150"
            className="w-16 h-20 sm:w-20 sm:h-24 mb-2 drop-shadow-[0_6px_24px_rgba(212,175,55,0.55)]"
            fill="none"
          >
            {/* Minimalist Gunungan (Kayon) gold filigree silhouette inspired by MotionFormat Wayang */}
            <path
              d="M60 6 C46 28 20 56 14 96 C12 114 22 132 60 142 C98 132 108 114 106 96 C100 56 74 28 60 6 Z"
              stroke={palette.crestGold}
              strokeWidth="2.4"
              fill="rgba(212, 175, 55, 0.14)"
            />
            <path
              d="M60 22 C50 40 30 64 26 95 C25 109 33 122 60 130 C87 122 95 109 94 95 C90 64 70 40 60 22 Z"
              stroke={palette.crestGold}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.85"
            />
            <path
              d="M60 36 L60 122 M60 62 C48 56 40 64 38 74 M60 62 C72 56 80 64 82 74 M60 84 C46 80 38 90 36 100 M60 84 C74 80 82 90 84 100"
              stroke={palette.crestGold}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.9"
            />
            <circle cx="60" cy="48" r="3" fill={palette.crestGold} />
          </svg>
        )}
        {coupleLabel && (
          <p
            className="font-editorial italic text-xl sm:text-3xl font-bold tracking-wide drop-shadow-md"
            style={{ color: palette.crestGold }}
          >
            {coupleLabel}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 4. useMotionSectionChoreography — Smooth Scroll Reveals (Zero Stuck State) */
/* ========================================================================== */

export function useMotionSectionChoreography(
  containerRef: React.RefObject<HTMLElement | null>,
  enabled: boolean
): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!enabled || !root || prefersReducedMotion()) return;

    const sections = Array.from(
      root.querySelectorAll<HTMLElement>('section[id]')
    );
    if (sections.length === 0) return;

    const revealed = new WeakSet<HTMLElement>();
    const activeTweens: gsap.core.Tween[] = [];

    const revealSection = (sec: HTMLElement) => {
      if (revealed.has(sec)) return;
      revealed.add(sec);
      const tween = gsap.fromTo(
        sec,
        { y: 26, opacity: 0.01 },
        {
          y: 0,
          opacity: 1,
          duration: 0.72,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      activeTweens.push(tween);
    };

    // Only stage sections that are currently below the viewport fold
    const viewportH = window.innerHeight || 800;
    const toObserve: HTMLElement[] = [];

    sections.forEach((sec) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top < viewportH * 0.92) {
        revealSection(sec);
      } else {
        gsap.set(sec, { opacity: 0.01, y: 26 });
        toObserve.push(sec);
      }
    });

    if (toObserve.length === 0) {
      return () => {
        activeTweens.forEach((t) => t.kill());
      };
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const target = entry.target as HTMLElement;
              revealSection(target);
              observer?.unobserve(target);
            }
          });
        },
        { threshold: 0.06, rootMargin: '0px 0px -30px 0px' }
      );
      toObserve.forEach((sec) => observer?.observe(sec));
    } else {
      toObserve.forEach(revealSection);
    }

    // Safety net: ensure no section can ever stay hidden on weird mobile scroll jumps
    const safetyTimer = window.setTimeout(() => {
      toObserve.forEach((sec) => {
        if (!revealed.has(sec)) {
          const rect = sec.getBoundingClientRect();
          if (rect.top < (window.innerHeight || 800) * 1.4) {
            revealSection(sec);
          }
        }
      });
    }, 1800);

    return () => {
      window.clearTimeout(safetyTimer);
      observer?.disconnect();
      activeTweens.forEach((t) => t.kill());
      sections.forEach((sec) => {
        gsap.set(sec, { clearProps: 'transform,opacity' });
      });
    };
  }, [containerRef, enabled]);
}

/* ========================================================================== */
/* 5. useMotionCoverEntrance — Smooth Cover Card & Spring CTA Choreography    */
/* ========================================================================== */

export function useMotionCoverEntrance(
  coverRef: React.RefObject<HTMLElement | null>,
  enabled: boolean
): void {
  useEffect(() => {
    const root = coverRef.current;
    if (!enabled || !root || prefersReducedMotion()) return;

    const card = root.querySelector<HTMLElement>('[data-mf-cover-card]');
    const cta = root.querySelector<HTMLElement>('[data-mf-cover-cta]');
    if (!card && !cta) return;

    const ctx = gsap.context(() => {
      if (card) {
        gsap.fromTo(
          card,
          { y: 22, opacity: 0.01, scale: 0.975 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.68,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }
      if (cta) {
        gsap.fromTo(
          cta,
          { y: 14, opacity: 0.01, scale: 0.94 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.56,
            delay: 0.28,
            ease: 'back.out(1.5)',
            clearProps: 'transform,opacity',
          }
        );
      }
    }, root);

    return () => {
      ctx.revert();
    };
  }, [coverRef, enabled]);
}

