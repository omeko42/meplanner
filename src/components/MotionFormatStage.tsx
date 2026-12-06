'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import {
  MotionArchetypeKey,
  MotionStylePresetId,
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
  preset?: MotionStylePresetId;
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
  preset = 'AUTO',
  intensity = 'page',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLDivElement | null>(null);
  const isDisabled = preset === 'OFF';
  const palette = useMemo(
    () => resolveMotionPalette(archetype, preset),
    [archetype, preset]
  );

  // Procedural seeded film grain (ported from MotionFormat core.html `grainOn`)
  useEffect(() => {
    const grainEl = grainRef.current;
    if (isDisabled || !grainEl || prefersReducedMotion()) return;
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
  }, [intensity, isDisabled, palette.grainOpacity]);

  // Organic deterministic particle canvas using MotionFormat `nz(t, seed)`
  useEffect(() => {
    const canvas = canvasRef.current;
    if (isDisabled || !canvas || prefersReducedMotion()) return;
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
      const scaleFactor = preset === 'MINIMAL_SOFT' ? 0.55 : 1;
      const baseCount = Math.max(
        6,
        Math.round(
          (intensity === 'cover' ? (isMobile ? 18 : 30) : isMobile ? 12 : 20) *
            scaleFactor
        )
      );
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
        const x =
          (((p.x0 + t * p.vx + driftX) % (width + 40)) + (width + 40)) %
            (width + 40) -
          20;
        const y =
          (((p.y0 - t * p.vy) % (height + 40)) + (height + 40)) %
            (height + 40) -
          20;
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
  }, [intensity, isDisabled, palette, preset]);

  if (isDisabled) return null;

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
  disabled?: boolean;
}

export const MotionWords: React.FC<MotionWordsProps> = ({
  text,
  className,
  delay = 0.08,
  stagger = 0.075,
  blurPx = 10,
  trigger = 'mount',
  disabled = false,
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
    if (disabled || !root || prefersReducedMotion()) return;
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
            duration: 0.72,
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
  }, [text, delay, stagger, blurPx, trigger, disabled]);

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
/* 3. MotionCurtainTransition — 3-Beat Luxurious Cinema Curtain (~2.05s)      */
/*    Beat 1: 3 diagonal ribbons glide IN and blanket screen smoothly         */
/*    Beat 2: Golden Gunungan / Monogram / Starlight Crest blooms & holds     */
/*            while Cover -> Opened swaps cleanly underneath (0 flash!)       */
/*    Beat 3: Ribbons peel gracefully OUT to reveal the Opened Hero           */
/* ========================================================================== */

interface MotionCurtainTransitionProps {
  active: boolean;
  archetype?: MotionArchetypeKey;
  preset?: MotionStylePresetId;
  coupleLabel?: string;
  subtitleLabel?: string;
  onMidpoint: () => void;
  onComplete: () => void;
}

export const MotionCurtainTransition: React.FC<MotionCurtainTransitionProps> = ({
  active,
  archetype,
  preset = 'AUTO',
  coupleLabel,
  subtitleLabel,
  onMidpoint,
  onComplete,
}) => {
  const [mounted, setMounted] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const r1Ref = useRef<HTMLDivElement | null>(null);
  const r2Ref = useRef<HTMLDivElement | null>(null);
  const r3Ref = useRef<HTMLDivElement | null>(null);
  const crestRef = useRef<HTMLDivElement | null>(null);
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  const palette = useMemo(
    () => resolveMotionPalette(archetype, preset),
    [archetype, preset]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!active || !mounted) return;

    if (palette.transitionMode === 'none' || prefersReducedMotion()) {
      onMidpointRef.current();
      const t = window.setTimeout(() => onCompleteRef.current(), 60);
      return () => window.clearTimeout(t);
    }

    let midFired = false;
    const fireMidpoint = () => {
      if (!midFired) {
        midFired = true;
        onMidpointRef.current();
      }
    };

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          fireMidpoint();
          onCompleteRef.current();
        },
      });

      if (palette.transitionMode === 'soft_veil' && veilRef.current) {
        gsap.set(veilRef.current, { opacity: 0 });
        if (crestRef.current) {
          gsap.set(crestRef.current, {
            opacity: 0,
            scale: 0.92,
            y: 12,
            filter: 'blur(6px)',
          });
        }

        tl.to(veilRef.current, {
          opacity: 0.98,
          duration: 0.5,
          ease: 'power2.inOut',
        });
        if (crestRef.current) {
          tl.to(
            crestRef.current,
            {
              opacity: 1,
              scale: 1,
              y: 0,
              filter: 'blur(0px)',
              duration: 0.45,
              ease: 'power3.out',
            },
            0.28
          );
        }
        tl.call(fireMidpoint, undefined, 0.72);
        if (crestRef.current) {
          tl.to(
            crestRef.current,
            {
              opacity: 0,
              scale: 1.04,
              y: -8,
              filter: 'blur(4px)',
              duration: 0.34,
              ease: 'power2.in',
            },
            1.05
          );
        }
        tl.to(
          veilRef.current,
          {
            opacity: 0,
            duration: 0.58,
            ease: 'power2.out',
          },
          1.18
        );
        return;
      }

      // 3-Beat Diagonal Ribbon Cinema Sweep (~2.05s total — unmistakable & silky!)
      const ribbons = [r3Ref.current, r2Ref.current, r1Ref.current].filter(
        Boolean
      ) as HTMLDivElement[];
      if (ribbons.length === 0) return;

      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const skewOffset = Math.tan((14 * Math.PI) / 180) * vh * 0.55;
      const ribbonW = vw + skewOffset * 2 + 120;
      const startX = -(ribbonW + 120);
      const centerX = -(skewOffset + 60);
      const endX = vw + skewOffset + 140;

      gsap.set(ribbons, {
        width: ribbonW,
        skewX: -14,
        x: startX,
      });
      if (crestRef.current) {
        gsap.set(crestRef.current, {
          opacity: 0,
          scale: 0.88,
          y: 16,
          filter: 'blur(8px)',
        });
      }

      // Beat 1 (0.00s -> 0.76s): Back accent -> Gold accent -> Main deep velvet ribbon glide IN
      ribbons.forEach((el, i) => {
        tl.to(
          el,
          {
            x: centerX,
            duration: 0.64,
            ease: 'power3.out',
          },
          i * 0.085
        );
      });

      // Beat 2 (0.48s -> 1.24s): Golden Crest + Couple Title blooms in & holds while scene swaps cleanly
      if (crestRef.current) {
        tl.to(
          crestRef.current,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: 0.44,
            ease: 'power3.out',
          },
          0.46
        );
      }

      // Swap Cover -> Opened right while main curtain cleanly blankets screen
      tl.call(fireMidpoint, undefined, 0.86);

      // Crest glides gracefully away right before ribbons peel open
      if (crestRef.current) {
        tl.to(
          crestRef.current,
          {
            opacity: 0,
            scale: 1.05,
            y: -12,
            filter: 'blur(6px)',
            duration: 0.3,
            ease: 'power2.in',
          },
          1.18
        );
      }

      // Beat 3 (1.28s -> 2.08s): Ribbons peel away to the right in reverse order (main first -> gold -> highlight)
      const peelOrder = [...ribbons].reverse();
      peelOrder.forEach((el, i) => {
        tl.to(
          el,
          {
            x: endX,
            duration: 0.66,
            ease: 'power3.inOut',
          },
          1.28 + i * 0.08
        );
      });
    }, wrapRef);

    return () => {
      ctx.revert();
    };
  }, [active, mounted, palette.transitionMode]);

  if (!mounted || !active) return null;

  return createPortal(
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="fixed inset-0 z-[125] overflow-hidden pointer-events-none"
    >
      {palette.transitionMode === 'soft_veil' ? (
        <div
          ref={veilRef}
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${palette.ribbons[0]} 0%, ${palette.ribbons[1]} 100%)`,
          }}
        />
      ) : (
        <>
          {/* 3 Staggered Full-Coverage Diagonal Ribbons (MotionFormat 12-transisi) */}
          <div
            ref={r3Ref}
            className="absolute top-[-12%] bottom-[-12%] left-0 shadow-2xl"
            style={{ background: palette.ribbons[2] }}
          />
          <div
            ref={r2Ref}
            className="absolute top-[-12%] bottom-[-12%] left-0 shadow-2xl"
            style={{ background: palette.ribbons[1] }}
          />
          <div
            ref={r1Ref}
            className="absolute top-[-12%] bottom-[-12%] left-0 shadow-2xl"
            style={{
              background: `radial-gradient(circle at 50% 40%, ${palette.ribbons[0]} 0%, #0d0907 100%)`,
            }}
          />
        </>
      )}

      {/* Midpoint Showcase Crest (Gunungan / Starlight / Editorial Monogram) */}
      <div
        ref={crestRef}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
      >
        {palette.crestVariant === 'gunungan' && (
          <svg
            viewBox="0 0 120 150"
            className="w-20 h-24 sm:w-24 sm:h-28 mb-3 drop-shadow-[0_8px_28px_rgba(212,175,55,0.6)]"
            fill="none"
          >
            {/* Gunungan (Kayon) gold filigree silhouette inspired by MotionFormat Wayang */}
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
              opacity="0.88"
            />
            <path
              d="M60 36 L60 122 M60 62 C48 56 40 64 38 74 M60 62 C72 56 80 64 82 74 M60 84 C46 80 38 90 36 100 M60 84 C74 80 82 90 84 100"
              stroke={palette.crestGold}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.92"
            />
            <circle cx="60" cy="48" r="3.2" fill={palette.crestGold} />
          </svg>
        )}

        {palette.crestVariant === 'stars' && (
          <svg
            viewBox="0 0 120 120"
            className="w-16 h-16 sm:w-20 sm:h-20 mb-3 drop-shadow-[0_6px_24px_rgba(232,193,103,0.65)]"
            fill="none"
          >
            {/* Kertas Malam crescent & four-point starlight emblem */}
            <path
              d="M74 28 A32 32 0 1 0 92 78 A24 24 0 1 1 74 28 Z"
              stroke={palette.crestGold}
              strokeWidth="2.2"
              fill="rgba(232, 193, 103, 0.16)"
            />
            <path
              d="M84 22 L87 31 L96 34 L87 37 L84 46 L81 37 L72 34 L81 31 Z"
              fill={palette.crestGold}
            />
            <circle cx="32" cy="30" r="2.2" fill={palette.crestGold} opacity="0.85" />
            <circle cx="94" cy="64" r="1.8" fill={palette.crestGold} opacity="0.75" />
          </svg>
        )}

        {palette.crestVariant === 'monogram' && (
          <div
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center mb-3 shadow-lg"
            style={{
              borderColor: palette.crestGold,
              backgroundColor: 'rgba(212, 175, 55, 0.12)',
            }}
          >
            <div
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-dashed flex items-center justify-center"
              style={{ borderColor: palette.crestGold }}
            >
              <span
                className="font-editorial italic text-lg sm:text-xl font-bold"
                style={{ color: palette.crestGold }}
              >
                {(coupleLabel || 'M').trim().charAt(0)}
              </span>
            </div>
          </div>
        )}

        {coupleLabel && (
          <p
            className="font-editorial italic text-2xl sm:text-4xl font-bold tracking-wide drop-shadow-md"
            style={{ color: palette.crestGold }}
          >
            {coupleLabel}
          </p>
        )}

        {subtitleLabel && (
          <p
            className="mt-1.5 text-[10px] sm:text-xs uppercase tracking-[0.28em] font-semibold opacity-80"
            style={{ color: palette.crestGold }}
          >
            {subtitleLabel}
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
        { y: 28, opacity: 0.01 },
        {
          y: 0,
          opacity: 1,
          duration: 0.78,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      activeTweens.push(tween);
    };

    const viewportH = window.innerHeight || 800;
    const toObserve: HTMLElement[] = [];

    sections.forEach((sec) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top < viewportH * 0.92) {
        revealSection(sec);
      } else {
        gsap.set(sec, { opacity: 0.01, y: 28 });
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
          { y: 24, opacity: 0.01, scale: 0.975 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.76,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }
      if (cta) {
        gsap.fromTo(
          cta,
          { y: 16, opacity: 0.01, scale: 0.94 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.62,
            delay: 0.34,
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
