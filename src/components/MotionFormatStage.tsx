'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import {
  lerp,
  MF_EASE,
  MotionArchetypeKey,
  MotionStylePresetId,
  nz,
  prefersReducedMotion,
  resolveMotionPalette,
  rng,
  seg,
} from '@/lib/motionFormatEngine';
import {
  blencongFlicker,
  drawBotanicalBranch,
  drawEnvelopeCurtainStage,
  drawParangBand,
  drawSakuraPetal3D,
  drawSoaringDovesAndButterflies,
  drawSpinningGunungan,
  drawSuryaMandala,
  drawTornPaperLayer,
  getGununganSprites,
  getMandalaSprites,
  paperBoil,
  preloadMotionPrefabs,
} from '@/lib/motionFormatArt';

/* ========================================================================== */
/* 1. MotionAmbientCanvas — Living Preset-Adaptive Procedural Canvas + Grain  */
/*    - gunungan : Blencong flicker + gold sparks + delicate corner Kayon     */
/*    - mandala  : Rotating translucent Surya halo + golden sparks            */
/*    - botanical: Swaying top sakura/olive branches + 3D tumbling petals     */
/*    - stars    : 8fps stop-motion twinkling paper stars + shooting stars    */
/*    - envelope / monogram: warm golden foil dust + editorial film grain     */
/* ========================================================================== */

interface MotionAmbientCanvasProps {
  archetype?: MotionArchetypeKey;
  preset?: MotionStylePresetId;
  intensity?: 'cover' | 'page';
  paused?: boolean;
}

interface AmbientParticle {
  x0: number;
  y0: number;
  r: number;
  vy: number;
  vx: number;
  seed: number;
  alpha: number;
  colorIdx: number;
  isStar: boolean;
  isPetal: boolean;
}

export const MotionAmbientCanvas: React.FC<MotionAmbientCanvasProps> = ({
  archetype,
  preset = 'AUTO',
  intensity = 'page',
  paused = false,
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (isDisabled || paused || !canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (intensity === 'cover') {
      preloadMotionPrefabs();
      if (palette.crestVariant === 'gunungan') getGununganSprites();
      if (palette.crestVariant === 'mandala') getMandalaSprites();
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: AmbientParticle[] = [];
    let cachedCoverGlow: CanvasGradient | null = null;

    const setup = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const isMobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.2 : 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cachedCoverGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.14,
        12,
        width * 0.5,
        height * 0.14,
        Math.max(width, height) * 0.56
      );
      cachedCoverGlow.addColorStop(0, palette.glowRgba);
      cachedCoverGlow.addColorStop(1, 'rgba(0,0,0,0)');

      const scaleFactor = preset === 'MINIMAL_SOFT' ? 0.6 : 1;
      const baseCount = Math.max(
        8,
        Math.round(
          (intensity === 'cover' ? (isMobile ? 16 : 28) : isMobile ? 10 : 18) *
            scaleFactor
        )
      );
      const rand = rng(intensity === 'cover' ? 1912 : 2026);
      particles = Array.from({ length: baseCount }, (_, idx) => {
        const isPetal =
          palette.crestVariant === 'botanical' && idx % 2 === 0;
        return {
          x0: rand() * width,
          y0: rand() * height,
          r: isPetal
            ? 4.2 + rand() * 5.2
            : palette.crestVariant === 'stars'
              ? 1.4 + rand() * 3.1
              : 1.3 + rand() * (intensity === 'cover' ? 3.2 : 2.3),
          vy: isPetal
            ? -(18 + rand() * 24) // petals drift gently downward!
            : palette.crestVariant === 'stars'
              ? 3 + rand() * 6
              : 8 + rand() * 16,
          vx: isPetal ? 12 + rand() * 16 : (rand() - 0.5) * 8,
          seed: idx * 1.37 + rand() * 5,
          alpha: (intensity === 'cover' ? 0.28 : 0.18) + rand() * 0.34,
          colorIdx: Math.floor(rand() * palette.dustColors.length),
          isStar: palette.crestVariant === 'stars' && idx % 3 === 0,
          isPetal,
        };
      });
    };

    setup();
    window.addEventListener('resize', setup);

    let rafId = 0;
    let lastDraw = 0;
    const startTime = performance.now();

    const drawFourPointStar = (
      x: number,
      y: number,
      r: number,
      color: string,
      alpha: number
    ) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.2);
      ctx.quadraticCurveTo(x, y, x + r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 2.2);
      ctx.quadraticCurveTo(x, y, x - r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 2.2);
      ctx.fill();
    };

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.visibilityState === 'hidden') return;
      // 30 FPS cadence for slow ambient dust cuts GPU load in half with identical visual smoothness
      if (now - lastDraw < 32) return;
      lastDraw = now;

      const t = (now - startTime) / 1000;
      ctx.clearRect(0, 0, width, height);

      // Cover living framing art (strictly outer corners / soft background halo — never blocks text!)
      if (intensity === 'cover') {
        const flicker =
          palette.crestVariant === 'gunungan' ||
          palette.crestVariant === 'mandala'
            ? blencongFlicker(t)
            : 0.88 + 0.12 * nz(t * 0.7, 3.1);

        if (cachedCoverGlow) {
          ctx.globalAlpha = flicker;
          ctx.fillStyle = cachedCoverGlow;
          ctx.fillRect(0, 0, width, height);
          ctx.globalAlpha = 1;
        }

        // Subtle swaying outer-corner Wayang Gunungan silhouettes on desktop/tablet Cover
        if (palette.crestVariant === 'gunungan' && width >= 640) {
          const cornerScale = Math.min((height * 0.42) / 1120, 0.36);
          const sway = nz(t * 0.55, 2.2) * 0.04;
          drawSpinningGunungan(
            ctx,
            width * 0.04,
            height * 1.04,
            cornerScale,
            0.22 + sway,
            0.12 + sway,
            0.22
          );
          drawSpinningGunungan(
            ctx,
            width * 0.96,
            height * 1.04,
            cornerScale,
            -0.22 - sway,
            -0.12 - sway,
            0.22
          );
        }

        // Slowly orbiting golden Surya Mandala halo behind top Cover
        if (palette.crestVariant === 'mandala') {
          const mScale = Math.min(width, height) / 1350;
          drawSuryaMandala(
            ctx,
            width * 0.5,
            height * 0.48,
            mScale,
            t * 0.12,
            -t * 0.18,
            0.14
          );
        }

        // Gently swaying Sakura/Olive branches framing upper corners on BOTANICAL_SILK
        if (palette.crestVariant === 'botanical') {
          const branchLen = Math.min(width * 0.28, 220);
          drawBotanicalBranch(ctx, -10, 82, 1, branchLen, t, 1.1, 0.48);
          drawBotanicalBranch(ctx, width + 10, 96, -1, branchLen, t, 4.7, 0.48);
        }

        // Photorealistic white doves & golden butterflies soaring delicately across Cover skies
        if (
          palette.crestVariant === 'botanical' ||
          palette.crestVariant === 'envelope' ||
          palette.crestVariant === 'monogram' ||
          palette.crestVariant === 'gunungan' ||
          palette.crestVariant === 'mandala'
        ) {
          drawSoaringDovesAndButterflies(
            ctx,
            width,
            height,
            t,
            palette.crestVariant === 'botanical' ? 'both' : 'doves',
            palette.crestVariant === 'botanical' ? 0.72 : 0.56
          );
        }

        // Shooting star across night sky on NIGHT_COLLAGE Cover
        if (palette.crestVariant === 'stars') {
          const cycle = t % 6.2;
          if (cycle > 1.1 && cycle < 2.05) {
            const k = MF_EASE.out((cycle - 1.1) / 0.95);
            const sx = lerp(width * 0.88, width * 0.14, k);
            const sy = lerp(height * 0.08, height * 0.36, k);
            const tailX = sx + 94 * (1 - k * 0.35);
            const tailY = sy - 38 * (1 - k * 0.35);
            const sg = ctx.createLinearGradient(sx, sy, tailX, tailY);
            sg.addColorStop(0, `rgba(255, 244, 194, ${0.9 * (1 - k * 0.7)})`);
            sg.addColorStop(1, 'rgba(255, 244, 194, 0)');
            ctx.save();
            ctx.strokeStyle = sg;
            ctx.lineWidth = 2.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(tailX, tailY);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX = nz(t * 0.45, p.seed) * 34;
        const boil =
          palette.crestVariant === 'stars' ? paperBoil(t, i + 1, 0.7) : null;
        const x =
          ((((p.x0 + t * p.vx + driftX) % (width + 48)) + (width + 48)) %
            (width + 48)) -
          24 +
          (boil ? boil.dx : 0);
        const y =
          ((((p.y0 - t * p.vy) % (height + 48)) + (height + 48)) %
            (height + 48)) -
          24 +
          (boil ? boil.dy : 0);
        const twinkle = 0.5 + 0.5 * Math.sin(t * 2.1 + p.seed * 2.3);
        const color = palette.dustColors[p.colorIdx % palette.dustColors.length];

        if (p.isPetal) {
          drawSakuraPetal3D(
            ctx,
            x,
            y,
            p.r,
            t * 0.9 + p.seed,
            t * 2.1 + p.seed * 1.4,
            color,
            p.alpha * 0.85
          );
        } else if (p.isStar) {
          drawFourPointStar(x, y, p.r, color, p.alpha * twinkle);
        } else {
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', setup);
      window.cancelAnimationFrame(rafId);
    };
  }, [intensity, isDisabled, paused, palette, preset]);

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
  delay?: number;
  stagger?: number;
  blurPx?: number;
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
        // Pure GPU compositor animation (transform + opacity only — zero expensive CSS filter:blur reflow!)
        gsap.fromTo(
          targets,
          {
            yPercent: 36,
            opacity: 0,
            scale: 0.96,
            force3D: true,
          },
          {
            yPercent: 0,
            opacity: 1,
            scale: 1,
            force3D: true,
            duration: 0.64,
            delay,
            ease: 'power3.out',
            stagger,
            clearProps: 'transform',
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
/* 3. MotionCurtainTransition — 7 Signature MotionFormat v3 Cinema Engines    */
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const titleBoxRef = useRef<HTMLDivElement | null>(null);
  const lineTopRef = useRef<HTMLDivElement | null>(null);
  const lineBotRef = useRef<HTMLDivElement | null>(null);

  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  const palette = useMemo(
    () => resolveMotionPalette(archetype, preset),
    [archetype, preset]
  );

  // Extract 2-letter monogram (e.g., "Agung & Selo" -> "A&S") for Wax Seal
  const monogram = useMemo(() => {
    const clean = String(coupleLabel || 'M & E').trim();
    const parts = clean.split(/&|\+|-/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0).toUpperCase()}&${parts[1].charAt(0).toUpperCase()}`;
    }
    return clean.slice(0, 2).toUpperCase();
  }, [coupleLabel]);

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

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (palette.crestVariant === 'gunungan') getGununganSprites();
    if (palette.crestVariant === 'mandala') getMandalaSprites();

    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const dpr = Math.min(window.devicePixelRatio || 1, W < 768 ? 1.2 : 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isSoftVeil = palette.transitionMode === 'soft_veil';
    const DUR = isSoftVeil ? 1.65 : 2.1;
    const MID_TIME = isSoftVeil ? 0.72 : 0.88;

    let midFired = false;
    const fireMidpoint = () => {
      if (!midFired) {
        midFired = true;
        onMidpointRef.current();
      }
    };

    const starRand = rng(88);
    const stars = Array.from({ length: 48 }, (_, i) => ({
      x: starRand() * W,
      y: starRand() * H * 0.72,
      r: 1.2 + starRand() * 2.8,
      id: i + 1,
      bright: i % 4 === 0,
    }));

    const sparkRand = rng(2026);
    const sparks = Array.from({ length: 40 }, (_, i) => ({
      x: sparkRand() * W,
      y: sparkRand() * H,
      r: 1.6 + sparkRand() * 4.5,
      vy: 35 + sparkRand() * 75,
      vx: (sparkRand() - 0.5) * 90,
      seed: i * 1.9,
      colorIdx: i % palette.dustColors.length,
    }));

    const renderFrame = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* -------- 1. MINIMAL SOFT PEARL VEIL -------- */
      if (isSoftVeil) {
        const inK = MF_EASE.io(seg(t, 0, 0.55));
        const outK = 1 - MF_EASE.io(seg(t, 1.22, DUR));
        const alpha = Math.min(inK, outK);
        if (alpha <= 0.002) return;

        ctx.save();
        ctx.globalAlpha = alpha * 0.96;
        const g = ctx.createRadialGradient(
          W * 0.5,
          H * 0.42,
          20,
          W * 0.5,
          H * 0.42,
          Math.max(W, H) * 0.75
        );
        g.addColorStop(0, '#FFFDF9');
        g.addColorStop(0.65, '#F6ECD8');
        g.addColorStop(1, '#E7D5B3');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        sparks.slice(0, 18).forEach((s) => {
          const y = ((s.y - t * s.vy) % (H + 40) + (H + 40)) % (H + 40) - 20;
          const x = s.x + nz(t * 1.2, s.seed) * 28;
          ctx.globalAlpha = alpha * 0.35;
          ctx.fillStyle = '#D4AF37';
          ctx.beginPath();
          ctx.arc(x, y, s.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        return;
      }

      /* -------- 2. ROYAL GUNUNGAN (wayang/scene.html) -------- */
      if (palette.crestVariant === 'gunungan') {
        const inK = MF_EASE.io(seg(t, 0.0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.5, DUR));
        const bgAlpha = Math.min(
          MF_EASE.out(seg(t, 0.05, 0.56)),
          1 - MF_EASE.in(seg(t, 1.58, 2.26))
        );

        if (bgAlpha > 0.004) {
          const f = blencongFlicker(t);
          ctx.save();
          ctx.globalAlpha = bgAlpha;
          const kelirGrad = ctx.createRadialGradient(
            W * 0.5,
            H * 0.34,
            30,
            W * 0.5,
            H * 0.46,
            Math.max(W, H) * 0.85
          );
          kelirGrad.addColorStop(0, '#5A2B12');
          kelirGrad.addColorStop(0.42, '#2E1109');
          kelirGrad.addColorStop(1, '#120704');
          ctx.fillStyle = kelirGrad;
          ctx.fillRect(0, 0, W, H);

          const blencongGrad = ctx.createRadialGradient(
            W * 0.5,
            H * 0.42,
            10,
            W * 0.5,
            H * 0.42,
            Math.min(W, H) * 0.58
          );
          blencongGrad.addColorStop(0, `rgba(255, 224, 140, ${0.68 * f})`);
          blencongGrad.addColorStop(0.45, `rgba(220, 146, 46, ${0.3 * f})`);
          blencongGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = blencongGrad;
          ctx.fillRect(0, 0, W, H);

          sparks.forEach((s) => {
            const y = ((s.y - t * s.vy) % (H + 30) + (H + 30)) % (H + 30) - 15;
            const x = s.x + nz(t * 1.4, s.seed) * 34;
            const tw = 0.45 + 0.55 * Math.sin(t * 4.5 + s.seed);
            ctx.globalAlpha = bgAlpha * 0.65 * tw;
            ctx.fillStyle = '#FFF1BE';
            ctx.beginPath();
            ctx.arc(x, y, s.r * 0.7, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }

        const gunScale = Math.min((H * 0.72) / 1120, (W * 0.52) / 680);
        const baseY = H * 0.88;
        const meetGap = Math.min(W * 0.16, 170);

        const drawPair = (offsetT: number, ghostAlpha: number) => {
          const gt = Math.max(0, t - offsetT);
          const gIn = MF_EASE.out(seg(gt, 0.0, 0.78));
          const gOut = MF_EASE.io(seg(gt, 1.48, DUR));
          const leftX =
            gOut > 0
              ? lerp(W * 0.5 - meetGap, -W * 0.42, gOut)
              : lerp(-W * 0.36, W * 0.5 - meetGap, gIn);
          const rightX =
            gOut > 0
              ? lerp(W * 0.5 + meetGap, W * 1.42, gOut)
              : lerp(W * 1.36, W * 0.5 + meetGap, gIn);

          const dalangSway = Math.sin(gt * 3.8) * 0.035;
          const phi =
            gOut > 0
              ? lerp(0.12, Math.PI * 1.05, gOut)
              : lerp(-Math.PI * 1.12, 0.12, gIn);
          const leftAngle =
            gOut > 0 ? lerp(-0.06, -0.28, gOut) : lerp(-0.24, -0.06, gIn) + dalangSway;
          const rightAngle = -leftAngle;

          const fadeVis = Math.min(seg(gt, 0, 0.14), 1 - seg(gt, DUR - 0.16, DUR));
          if (fadeVis <= 0.005) return;

          drawSpinningGunungan(ctx, leftX, baseY, gunScale, phi, leftAngle, ghostAlpha * fadeVis);
          drawSpinningGunungan(ctx, rightX, baseY, gunScale, -phi, rightAngle, ghostAlpha * fadeVis);
        };

        drawPair(0.08, 0.14);
        drawPair(0.04, 0.24);
        drawPair(0, 1);

        const bandH = Math.max(26, Math.min(44, H * 0.055));
        const bandSlide = outK > 0 ? 1 - outK : inK;
        if (bandSlide > 0.01) {
          drawParangBand(ctx, 0, W, -bandH * (1 - bandSlide), bandH);
          drawParangBand(ctx, 0, W, H - bandH * bandSlide, bandH);
        }
        return;
      }

      /* -------- 3. MANDALA SURYA (COUNTER-ROTATING IRIS & GOLDEN RAYS) -------- */
      if (palette.crestVariant === 'mandala') {
        const inK = MF_EASE.out(seg(t, 0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.5, DUR));
        const bgAlpha = Math.min(
          MF_EASE.out(seg(t, 0, 0.5)),
          1 - MF_EASE.in(seg(t, 1.62, DUR))
        );

        if (bgAlpha > 0.005) {
          const f = blencongFlicker(t);
          ctx.save();
          ctx.globalAlpha = bgAlpha;
          const bg = ctx.createRadialGradient(
            W * 0.5,
            H * 0.5,
            10,
            W * 0.5,
            H * 0.5,
            Math.max(W, H) * 0.8
          );
          bg.addColorStop(0, '#4A1F0D');
          bg.addColorStop(0.45, '#210E08');
          bg.addColorStop(1, '#0C0604');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);

          // Spinning radiant golden sunbeam rays behind mandala
          ctx.save();
          ctx.translate(W * 0.5, H * 0.5);
          ctx.rotate(t * 0.28);
          for (let i = 0; i < 16; i++) {
            ctx.rotate((Math.PI * 2) / 16);
            const rayG = ctx.createLinearGradient(0, 0, 0, -Math.max(W, H) * 0.75);
            rayG.addColorStop(0, `rgba(255, 224, 130, ${0.38 * f})`);
            rayG.addColorStop(1, 'rgba(255, 224, 130, 0)');
            ctx.fillStyle = rayG;
            ctx.beginPath();
            ctx.moveTo(-18, 0);
            ctx.lineTo(18, 0);
            ctx.lineTo(54, -Math.max(W, H) * 0.75);
            ctx.lineTo(-54, -Math.max(W, H) * 0.75);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
          ctx.restore();
        }

        // Giant Surya Majapahit wheel blooms IN -> counter-rotates -> expands like a cinema iris OUT!
        const baseScale = Math.min(W, H) / 760;
        const mScale =
          outK > 0
            ? lerp(baseScale, baseScale * 3.1, outK)
            : lerp(baseScale * 0.18, baseScale, MF_EASE.back(Math.min(1, inK)));
        const mAlpha = Math.min(
          seg(t, 0, 0.25),
          1 - seg(t, 1.72, DUR)
        );
        if (mAlpha > 0.01) {
          drawSuryaMandala(
            ctx,
            W * 0.5,
            H * 0.5,
            mScale,
            t * 0.75,
            -t * 1.15,
            mAlpha
          );
        }
        return;
      }

      /* -------- 4. AMPLOP & SEGEL LILIN (TACTILE PAPER ENVELOPE OPENING) -------- */
      if (palette.crestVariant === 'envelope') {
        const envOpacity = drawEnvelopeCurtainStage(ctx, W, H, t, DUR, monogram);
        canvas.style.opacity = String(envOpacity);

        // Golden foil flutter rising once the envelope opens!
        const foilK = seg(t, 0.68, 2.1);
        if (foilK > 0 && foilK < 1 && envOpacity > 0.01) {
          const fade = Math.min(seg(t, 0.68, 0.94), 1 - seg(t, 1.55, 2.1));
          sparks.slice(0, 24).forEach((s) => {
            const fx = W * 0.5 + s.vx * 2.4 * foilK + nz(t * 2, s.seed) * 24;
            const fy = H * 0.5 - s.vy * 3.8 * foilK;
            ctx.save();
            ctx.globalAlpha = fade * 0.9;
            ctx.translate(fx, fy);
            ctx.rotate(t * 4 + s.seed);
            ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(t * 5 + s.seed)), 1);
            ctx.fillStyle = palette.dustColors[s.colorIdx];
            ctx.fillRect(-s.r, -s.r * 0.6, s.r * 2, s.r * 1.2);
            ctx.restore();
          });
        }
        return;
      }
      if (canvas.style.opacity !== '1') {
        canvas.style.opacity = '1';
      }

      /* -------- 5. BOTANICAL SILK (SWAYING SAKURA GARDEN + 3D PETAL SWIRL) -------- */
      if (palette.crestVariant === 'botanical') {
        const inK = MF_EASE.out(seg(t, 0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.5, DUR));
        const bgAlpha = Math.min(
          MF_EASE.out(seg(t, 0, 0.52)),
          1 - MF_EASE.in(seg(t, 1.58, DUR))
        );

        if (bgAlpha > 0.005) {
          ctx.save();
          ctx.globalAlpha = bgAlpha;
          const garden = ctx.createLinearGradient(0, 0, W, H);
          garden.addColorStop(0, '#16291D');
          garden.addColorStop(0.5, '#254230');
          garden.addColorStop(1, '#1A2D22');
          ctx.fillStyle = garden;
          ctx.fillRect(0, 0, W, H);

          // Warm diagonal sunlit shafts streaming through the garden
          const beam = ctx.createLinearGradient(0, 0, W * 0.8, H * 0.9);
          beam.addColorStop(0, 'rgba(255, 241, 210, 0.22)');
          beam.addColorStop(0.5, 'rgba(250, 212, 220, 0.14)');
          beam.addColorStop(1, 'rgba(255, 241, 210, 0)');
          ctx.fillStyle = beam;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }

        // Four sakura/olive branches sweeping in from left & right edges, then opening back out!
        const slide = outK > 0 ? 1 - outK : inK;
        const bLen = Math.min(W * 0.44, 340);
        if (slide > 0.01) {
          drawBotanicalBranch(ctx, -bLen * (1 - slide), H * 0.22, 1, bLen, t, 1.2, slide);
          drawBotanicalBranch(ctx, W + bLen * (1 - slide), H * 0.28, -1, bLen, t, 2.7, slide);
          drawBotanicalBranch(ctx, -bLen * (1 - slide), H * 0.76, 1, bLen * 0.9, t, 3.8, slide);
          drawBotanicalBranch(ctx, W + bLen * (1 - slide), H * 0.72, -1, bLen * 0.9, t, 5.1, slide);
        }

        // Lush swirl of 3D tumbling sakura & champagne petals crossing the screen!
        const petalVis = Math.min(seg(t, 0, 0.25), 1 - seg(t, 1.75, DUR));
        if (petalVis > 0.01) {
          sparks.forEach((s, idx) => {
            const px =
              ((s.x + t * (140 + (idx % 5) * 35)) % (W + 80)) - 40;
            const py =
              ((s.y + t * (45 + (idx % 4) * 20) + Math.sin(t * 2.5 + s.seed) * 36) %
                (H + 80)) -
              40;
            drawSakuraPetal3D(
              ctx,
              px,
              py,
              5.5 + (idx % 4) * 2.4,
              t * 1.8 + s.seed,
              t * 3.6 + s.seed,
              palette.dustColors[s.colorIdx],
              petalVis * 0.9
            );
          });
        }
        return;
      }

      /* -------- 6. KERTAS MALAM (TORN PAPER NIGHT DIORAMA + 8FPS BOIL) -------- */
      if (palette.crestVariant === 'stars') {
        const inK = MF_EASE.out(seg(t, 0.0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.5, DUR));
        const skyAlpha = Math.min(
          MF_EASE.out(seg(t, 0.0, 0.5)),
          1 - MF_EASE.in(seg(t, 1.58, 2.28))
        );

        if (skyAlpha > 0.005) {
          ctx.save();
          ctx.globalAlpha = skyAlpha;
          const sky = ctx.createLinearGradient(0, 0, 0, H);
          sky.addColorStop(0, '#0A1030');
          sky.addColorStop(0.5, '#141E42');
          sky.addColorStop(1, '#25305E');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, H);

          const moonBoil = paperBoil(t, 7, 1.2);
          const moonX = W * 0.78 + moonBoil.dx;
          const moonY = lerp(-80, H * 0.22, inK) + outK * -140 + moonBoil.dy;
          const moonR = Math.min(W, H) * 0.068;

          const halo = ctx.createRadialGradient(
            moonX,
            moonY,
            moonR * 0.4,
            moonX,
            moonY,
            moonR * 3.4
          );
          halo.addColorStop(0, 'rgba(255, 212, 92, 0.45)');
          halo.addColorStop(1, 'rgba(255, 212, 92, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(moonX, moonY, moonR * 3.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(moonX, moonY);
          ctx.rotate(moonBoil.rot);
          ctx.fillStyle = '#FFD45C';
          ctx.beginPath();
          ctx.arc(0, 0, moonR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#141E42';
          ctx.beginPath();
          ctx.arc(moonR * 0.42, -moonR * 0.16, moonR * 0.84, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          stars.forEach((st) => {
            const b = paperBoil(t, st.id, 0.75);
            const tw = 0.45 + 0.55 * Math.sin(t * 3.5 + st.id * 1.7);
            ctx.globalAlpha = skyAlpha * tw;
            ctx.fillStyle = st.bright ? '#FFD45C' : '#FFF3D6';
            ctx.beginPath();
            ctx.arc(st.x + b.dx, st.y + b.dy, st.r, 0, Math.PI * 2);
            ctx.fill();
          });

          const shootK = seg(t, 0.42, 1.25);
          if (shootK > 0 && shootK < 1) {
            const sk = MF_EASE.out(shootK);
            const sx = lerp(W * 0.9, W * 0.12, sk);
            const sy = lerp(H * 0.12, H * 0.48, sk);
            const tx = sx + 140 * (1 - sk * 0.4);
            const ty = sy - 58 * (1 - sk * 0.4);
            const sg = ctx.createLinearGradient(sx, sy, tx, ty);
            sg.addColorStop(0, `rgba(255, 244, 194, ${1 - sk * 0.7})`);
            sg.addColorStop(1, 'rgba(255, 244, 194, 0)');
            ctx.strokeStyle = sg;
            ctx.lineWidth = 3.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(tx, ty);
            ctx.stroke();
          }
          ctx.restore();
        }

        const hillShift = outK > 0 ? outK * H * 0.78 : (1 - inK) * H * 0.72;
        const b1 = paperBoil(t, 21, 0.6);
        const b2 = paperBoil(t, 22, 0.75);
        const b3 = paperBoil(t, 23, 0.9);

        ctx.save();
        ctx.translate(b1.dx, hillShift * 0.78 + b1.dy);
        drawTornPaperLayer(
          ctx,
          [
            [-40, H + 40],
            [-40, H * 0.62],
            [W * 0.25, H * 0.52],
            [W * 0.56, H * 0.6],
            [W * 0.85, H * 0.48],
            [W + 40, H * 0.58],
            [W + 40, H + 40],
          ],
          '#2E3762',
          401,
          5
        );
        ctx.restore();

        ctx.save();
        ctx.translate(b2.dx, hillShift * 0.92 + b2.dy);
        drawTornPaperLayer(
          ctx,
          [
            [-40, H + 40],
            [-40, H * 0.72],
            [W * 0.34, H * 0.64],
            [W * 0.7, H * 0.74],
            [W + 40, H * 0.66],
            [W + 40, H + 40],
          ],
          '#1B2449',
          402,
          6
        );
        ctx.restore();

        ctx.save();
        ctx.translate(b3.dx, hillShift * 1.08 + b3.dy);
        drawTornPaperLayer(
          ctx,
          [
            [-40, H + 40],
            [-40, H * 0.84],
            [W * 0.42, H * 0.79],
            [W * 0.78, H * 0.85],
            [W + 40, H * 0.8],
            [W + 40, H + 40],
          ],
          '#10173A',
          403,
          6
        );
        ctx.restore();
        return;
      }

      /* -------- 7. EDITORIAL 3-RIBBON SILK SWEEP + SPECULAR FLARE -------- */
      const skewPx = Math.tan((15 * Math.PI) / 180) * H;
      const ribbonW = W + skewPx + 140;
      const ribbons = [
        { color: palette.ribbons[2], delayIn: 0.0, delayOut: 0.16 },
        { color: palette.ribbons[1], delayIn: 0.08, delayOut: 0.08 },
        { color: palette.ribbons[0], delayIn: 0.16, delayOut: 0.0 },
      ];

      ribbons.forEach((rb, idx) => {
        const kIn = MF_EASE.out(seg(t, rb.delayIn, rb.delayIn + 0.64));
        const kOut = MF_EASE.io(seg(t, 1.46 + rb.delayOut, 2.12 + rb.delayOut));
        const x =
          kOut > 0
            ? lerp(-skewPx * 0.5 - 40, W + skewPx + 120, kOut)
            : lerp(-ribbonW - 80, -skewPx * 0.5 - 40, kIn);

        ctx.save();
        ctx.fillStyle = rb.color;
        ctx.beginPath();
        ctx.moveTo(x + skewPx, 0);
        ctx.lineTo(x + skewPx + ribbonW, 0);
        ctx.lineTo(x + ribbonW, H);
        ctx.lineTo(x, H);
        ctx.closePath();
        ctx.fill();

        if (idx === 2) {
          const flareK = seg(t, 0.52, 1.46);
          if (flareK > 0 && flareK < 1) {
            const fx = lerp(-200, W + 200, MF_EASE.io(flareK));
            const sheen = ctx.createLinearGradient(fx - 160, 0, fx + 160, H * 0.35);
            sheen.addColorStop(0, 'rgba(212, 175, 55, 0)');
            sheen.addColorStop(0.5, 'rgba(255, 241, 190, 0.24)');
            sheen.addColorStop(1, 'rgba(212, 175, 55, 0)');
            ctx.fillStyle = sheen;
            ctx.fill();
          }
        }
        ctx.restore();
      });
    };

    const proxy = { t: 0 };
    const ctxGsap = gsap.context(() => {
      const tl = gsap.timeline({
        onUpdate: () => renderFrame(proxy.t),
        onComplete: () => {
          fireMidpoint();
          onCompleteRef.current();
        },
      });

      tl.to(proxy, { t: DUR, duration: DUR, ease: 'none' }, 0);
      tl.call(fireMidpoint, undefined, MID_TIME);

      // Kinetic Title Plate at Midpoint — pure GPU transform+opacity (zero filter:blur stutter!)
      if (titleBoxRef.current) {
        gsap.set(titleBoxRef.current, {
          opacity: 0,
          y: palette.crestVariant === 'envelope' ? -8 : 16,
          scale: 0.94,
          force3D: true,
        });
        tl.to(
          titleBoxRef.current,
          {
            opacity: 1,
            y: palette.crestVariant === 'envelope' ? -44 : 0,
            scale: 1,
            force3D: true,
            duration: 0.44,
            ease: 'power3.out',
          },
          palette.crestVariant === 'envelope' ? 0.68 : isSoftVeil ? 0.28 : 0.48
        ).to(
          titleBoxRef.current,
          {
            opacity: 0,
            y: palette.crestVariant === 'envelope' ? -68 : -12,
            scale: 1.03,
            force3D: true,
            duration: 0.34,
            ease: 'power2.in',
          },
          isSoftVeil ? 1.08 : 1.32
        );
      }

      const lines = [lineTopRef.current, lineBotRef.current].filter(
        Boolean
      ) as HTMLDivElement[];
      if (lines.length > 0) {
        gsap.set(lines, { scaleX: 0, opacity: 0 });
        tl.to(
          lines,
          {
            scaleX: 1,
            opacity: 0.85,
            duration: 0.46,
            ease: 'power3.out',
            stagger: 0.06,
          },
          palette.crestVariant === 'envelope' ? 0.82 : isSoftVeil ? 0.36 : 0.58
        ).to(
          lines,
          {
            scaleX: 0,
            opacity: 0,
            duration: 0.32,
            ease: 'power2.in',
          },
          isSoftVeil ? 1.16 : 1.42
        );
      }
    });

    return () => {
      canvas.style.opacity = '1';
      ctxGsap.revert();
    };
  }, [active, mounted, monogram, palette]);

  if (!mounted || !active) return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[125] overflow-hidden pointer-events-none"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div
          ref={titleBoxRef}
          className="flex flex-col items-center max-w-md px-6 py-4 rounded-3xl"
          style={{
            background:
              palette.transitionMode === 'soft_veil' ||
              palette.crestVariant === 'envelope'
                ? 'transparent'
                : 'radial-gradient(ellipse at center, rgba(10,6,4,0.52) 0%, rgba(10,6,4,0) 74%)',
          }}
        >
          <div
            ref={lineTopRef}
            className="w-28 sm:w-40 h-[1.5px] mb-3 origin-center"
            style={{
              background: `linear-gradient(90deg, transparent, ${palette.crestGold}, transparent)`,
            }}
          />
          {coupleLabel && (
            <p
              className="font-editorial italic text-3xl sm:text-5xl font-bold tracking-wide drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)]"
              style={{
                color:
                  palette.crestVariant === 'envelope'
                    ? '#8B6914'
                    : palette.crestGold,
              }}
            >
              {coupleLabel}
            </p>
          )}
          {subtitleLabel && (
            <p
              className="mt-2 text-[10px] sm:text-xs uppercase tracking-[0.3em] font-semibold drop-shadow"
              style={{
                color:
                  palette.crestVariant === 'envelope'
                    ? '#8B6914'
                    : palette.crestGold,
                opacity: 0.9,
              }}
            >
              {subtitleLabel}
            </p>
          )}
          <div
            ref={lineBotRef}
            className="w-28 sm:w-40 h-[1.5px] mt-3 origin-center"
            style={{
              background: `linear-gradient(90deg, transparent, ${palette.crestGold}, transparent)`,
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 4. MotionSectionArtDivider — Animated Scroll-Drawn Chapter Ornament        */
/* ========================================================================== */

interface MotionSectionArtDividerProps {
  archetype?: MotionArchetypeKey;
  preset?: MotionStylePresetId;
}

export const MotionSectionArtDivider: React.FC<MotionSectionArtDividerProps> = ({
  archetype,
  preset = 'AUTO',
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const palette = useMemo(
    () => resolveMotionPalette(archetype, preset),
    [archetype, preset]
  );

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || preset === 'OFF' || prefersReducedMotion()) return;

    const lines = el.querySelectorAll<HTMLElement>('[data-mf-div-line]');
    const emblem = el.querySelector<HTMLElement>('[data-mf-div-emblem]');
    let played = false;
    let ctx: gsap.Context | null = null;

    const animateIn = () => {
      if (played) return;
      played = true;
      ctx = gsap.context(() => {
        if (lines.length) {
          gsap.fromTo(
            lines,
            { scaleX: 0, opacity: 0.2 },
            {
              scaleX: 1,
              opacity: 1,
              duration: 0.85,
              ease: 'power3.out',
              clearProps: 'transform',
            }
          );
        }
        if (emblem) {
          gsap.fromTo(
            emblem,
            { scale: 0.55, opacity: 0, rotation: -14 },
            {
              scale: 1,
              opacity: 1,
              rotation: 0,
              duration: 0.72,
              delay: 0.14,
              ease: 'back.out(1.7)',
              clearProps: 'transform',
            }
          );
        }
      }, el);
    };

    let obs: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            animateIn();
            obs?.disconnect();
          }
        },
        { threshold: 0.2 }
      );
      obs.observe(el);
    } else {
      animateIn();
    }

    return () => {
      obs?.disconnect();
      ctx?.revert();
    };
  }, [preset]);

  if (preset === 'OFF') return null;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="relative z-10 max-w-xl mx-auto px-6 py-2 flex items-center justify-center gap-3 pointer-events-none select-none"
    >
      <div
        data-mf-div-line
        className="flex-1 h-[1px] origin-right"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(197,160,89,0.65) 100%)',
        }}
      />
      <div
        data-mf-div-emblem
        className="shrink-0 flex items-center justify-center text-[#B68D40]"
      >
        {palette.crestVariant === 'gunungan' ? (
          <svg viewBox="0 0 36 42" className="w-7 h-8" fill="none">
            <path
              d="M18 3 C13 10 6 18 5 29 C5 35 9 39 18 40 C27 39 31 35 31 29 C30 18 23 10 18 3 Z"
              stroke="currentColor"
              strokeWidth="1.6"
              fill="rgba(212,175,55,0.14)"
            />
            <path
              d="M18 11 L18 35 M18 20 C14 18 11 20 11 23 M18 20 C22 18 25 20 25 23"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="18" cy="14" r="1.5" fill="currentColor" />
          </svg>
        ) : palette.crestVariant === 'mandala' ? (
          <svg viewBox="0 0 40 40" className="w-7 h-7" fill="none">
            <circle
              cx="20"
              cy="20"
              r="7"
              stroke="currentColor"
              strokeWidth="1.5"
              fill="rgba(212,175,55,0.15)"
            />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <path
                key={deg}
                d="M20 3 L22.5 11 L17.5 11 Z"
                fill="currentColor"
                opacity="0.82"
                transform={`rotate(${deg} 20 20)`}
              />
            ))}
          </svg>
        ) : palette.crestVariant === 'botanical' ? (
          <svg viewBox="0 0 56 26" className="w-12 h-6" fill="none">
            <path
              d="M4 13 C14 13 20 6 28 13 C36 20 42 13 52 13"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <ellipse
              cx="19"
              cy="9"
              rx="4.5"
              ry="2.3"
              transform="rotate(-24 19 9)"
              fill="rgba(134,167,137,0.55)"
              stroke="currentColor"
              strokeWidth="1"
            />
            <ellipse
              cx="37"
              cy="17"
              rx="4.5"
              ry="2.3"
              transform="rotate(-24 37 17)"
              fill="rgba(244,184,196,0.65)"
              stroke="currentColor"
              strokeWidth="1"
            />
            <circle cx="28" cy="13" r="2.6" fill="currentColor" />
          </svg>
        ) : palette.crestVariant === 'stars' ? (
          <svg viewBox="0 0 48 24" className="w-10 h-5" fill="none">
            <path
              d="M24 2 L26 9.5 L33.5 11.5 L26 13.5 L24 21 L22 13.5 L14.5 11.5 L22 9.5 Z"
              fill="currentColor"
            />
            <circle cx="8" cy="12" r="1.6" fill="currentColor" opacity="0.6" />
            <circle cx="40" cy="12" r="1.6" fill="currentColor" opacity="0.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 36 20" className="w-8 h-5" fill="none">
            <path
              d="M18 2 L26 10 L18 18 L10 10 Z"
              stroke="currentColor"
              strokeWidth="1.4"
              fill="rgba(212,175,55,0.16)"
            />
            <circle cx="18" cy="10" r="2" fill="currentColor" />
          </svg>
        )}
      </div>
      <div
        data-mf-div-line
        className="flex-1 h-[1px] origin-left"
        style={{
          background:
            'linear-gradient(270deg, transparent 0%, rgba(197,160,89,0.65) 100%)',
        }}
      />
    </div>
  );
};

/* ========================================================================== */
/* 5. MotionScrollProgressBar — Shimmering Golden Reading Progress Filament   */
/* ========================================================================== */

export const MotionScrollProgressBar: React.FC<{
  preset?: MotionStylePresetId;
}> = ({ preset = 'AUTO' }) => {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (preset === 'OFF') return;
    const update = () => {
      const bar = barRef.current;
      if (!bar) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      bar.style.transform = `scaleX(${progress})`;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [preset]);

  if (preset === 'OFF') return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-[45] h-[2.5px] pointer-events-none bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left will-change-transform"
        style={{
          transform: 'scaleX(0)',
          background:
            'linear-gradient(90deg, #B68D40 0%, #F2C95A 65%, #FFF1BE 100%)',
          boxShadow: '0 0 10px rgba(212, 175, 55, 0.7)',
        }}
      />
    </div>
  );
};

/* ========================================================================== */
/* 6. useMotionSectionChoreography — Staggered Card Cascade & Tilt Reveal     */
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
    const activeTimelines: gsap.core.Timeline[] = [];

    const revealSection = (sec: HTMLElement) => {
      if (revealed.has(sec)) return;
      revealed.add(sec);

      const tl = gsap.timeline();
      tl.fromTo(
        sec,
        { y: 26, opacity: 0.01 },
        {
          y: 0,
          opacity: 1,
          duration: 0.68,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        },
        0
      );

      const cards = Array.from(
        sec.querySelectorAll<HTMLElement>(
          ':scope > .grid > *, :scope > div > .grid > *'
        )
      ).slice(0, 8);

      if (cards.length > 1) {
        tl.fromTo(
          cards,
          { y: 22, opacity: 0.01, scale: 0.965 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.62,
            stagger: 0.075,
            ease: 'back.out(1.25)',
            clearProps: 'transform,opacity',
          },
          0.1
        );
      }

      activeTimelines.push(tl);
    };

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
        activeTimelines.forEach((t) => t.kill());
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
      activeTimelines.forEach((t) => t.kill());
      sections.forEach((sec) => {
        gsap.set(sec, { clearProps: 'transform,opacity' });
      });
    };
  }, [containerRef, enabled]);
}

/* ========================================================================== */
/* 7. useMotionCoverEntrance — Smooth Cover Card & Spring CTA Choreography    */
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
            duration: 0.78,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }
      if (cta) {
        gsap.fromTo(
          cta,
          { y: 16, opacity: 0.01, scale: 0.93 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.64,
            delay: 0.34,
            ease: 'back.out(1.6)',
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

/* ========================================================================== */
/* 8. useMotionAdminTabTransition — Phase 3 Snappy Admin Tab Micro-Motion     */
/* ========================================================================== */

export function useMotionAdminTabTransition(
  panelRef: React.RefObject<HTMLElement | null>,
  tabKey: string
): void {
  useEffect(() => {
    const el = panelRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 12, opacity: 0.35 },
        {
          y: 0,
          opacity: 1,
          duration: 0.32,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );

      const kpiCards = Array.from(
        el.querySelectorAll<HTMLElement>(':scope > div > .grid > div')
      ).slice(0, 6);
      if (kpiCards.length >= 2) {
        gsap.fromTo(
          kpiCards,
          { y: 12, scale: 0.98 },
          {
            y: 0,
            scale: 1,
            duration: 0.38,
            stagger: 0.045,
            ease: 'power2.out',
            clearProps: 'transform',
          }
        );
      }
    }, el);

    return () => {
      ctx.revert();
    };
  }, [panelRef, tabKey]);
}
