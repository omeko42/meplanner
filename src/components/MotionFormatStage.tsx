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
  drawParangBand,
  drawSpinningGunungan,
  drawTornPaperLayer,
  getGununganSprites,
  paperBoil,
} from '@/lib/motionFormatArt';

/* ========================================================================== */
/* 1. MotionAmbientCanvas — Preset-Adaptive Procedural Canvas + Film Grain    */
/*    - ROYAL_GUNUNGAN: flickering Blencong glow + gold sparks + warm wisps   */
/*    - NIGHT_COLLAGE: 8fps twinkling paper stars + shooting stars            */
/*    - EDITORIAL / MINIMAL: silky golden bokeh orbs (nz) + film grain        */
/* ========================================================================== */

interface MotionAmbientCanvasProps {
  archetype?: MotionArchetypeKey;
  preset?: MotionStylePresetId;
  intensity?: 'cover' | 'page';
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (isDisabled || !canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: AmbientParticle[] = [];

    const setup = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width < 768;
      const scaleFactor = preset === 'MINIMAL_SOFT' ? 0.6 : 1;
      const baseCount = Math.max(
        8,
        Math.round(
          (intensity === 'cover' ? (isMobile ? 22 : 36) : isMobile ? 14 : 24) *
            scaleFactor
        )
      );
      const rand = rng(intensity === 'cover' ? 1912 : 2026);
      particles = Array.from({ length: baseCount }, (_, idx) => ({
        x0: rand() * width,
        y0: rand() * height,
        r:
          palette.crestVariant === 'stars'
            ? 1.4 + rand() * 3.1
            : 1.3 + rand() * (intensity === 'cover' ? 3.2 : 2.3),
        vy: palette.crestVariant === 'stars' ? 3 + rand() * 6 : 8 + rand() * 16,
        vx: (rand() - 0.5) * 8,
        seed: idx * 1.37 + rand() * 5,
        alpha: (intensity === 'cover' ? 0.28 : 0.18) + rand() * 0.32,
        colorIdx: Math.floor(rand() * palette.dustColors.length),
        isStar: palette.crestVariant === 'stars' && idx % 3 === 0,
      }));
    };

    setup();
    window.addEventListener('resize', setup);

    let rafId = 0;
    const startTime = performance.now();

    const drawFourPointStar = (
      x: number,
      y: number,
      r: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.2);
      ctx.quadraticCurveTo(x, y, x + r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 2.2);
      ctx.quadraticCurveTo(x, y, x - r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 2.2);
      ctx.fill();
      ctx.restore();
    };

    const draw = (now: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = window.requestAnimationFrame(draw);
        return;
      }

      const t = (now - startTime) / 1000;
      ctx.clearRect(0, 0, width, height);

      // Cover warm Blencong / Starlight ambient aura
      if (intensity === 'cover') {
        const flicker =
          palette.crestVariant === 'gunungan'
            ? blencongFlicker(t)
            : 0.88 + 0.12 * nz(t * 0.7, 3.1);
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.12,
          12,
          width * 0.5,
          height * 0.12,
          Math.max(width, height) * 0.56
        );
        grad.addColorStop(0, palette.glowRgba);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();

        // Occasional shooting star on NIGHT_COLLAGE cover (ported from kertas-malam.md)
        if (palette.crestVariant === 'stars') {
          const cycle = t % 6.5;
          if (cycle > 1.2 && cycle < 2.15) {
            const k = MF_EASE.out((cycle - 1.2) / 0.95);
            const sx = lerp(width * 0.86, width * 0.18, k);
            const sy = lerp(height * 0.08, height * 0.34, k);
            const tailX = sx + 84 * (1 - k * 0.35);
            const tailY = sy - 34 * (1 - k * 0.35);
            const sg = ctx.createLinearGradient(sx, sy, tailX, tailY);
            sg.addColorStop(0, `rgba(255, 244, 194, ${0.9 * (1 - k * 0.7)})`);
            sg.addColorStop(1, 'rgba(255, 244, 194, 0)');
            ctx.save();
            ctx.strokeStyle = sg;
            ctx.lineWidth = 2.4;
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
        const driftX = nz(t * 0.45, p.seed) * 32;
        const boil =
          palette.crestVariant === 'stars' ? paperBoil(t, i + 1, 0.7) : null;
        const x =
          ((((p.x0 + t * p.vx + driftX) % (width + 40)) + (width + 40)) %
            (width + 40)) -
          20 +
          (boil ? boil.dx : 0);
        const y =
          ((((p.y0 - t * p.vy) % (height + 40)) + (height + 40)) %
            (height + 40)) -
          20 +
          (boil ? boil.dy : 0);
        const twinkle = 0.5 + 0.5 * Math.sin(t * 2.1 + p.seed * 2.3);
        const color = palette.dustColors[p.colorIdx % palette.dustColors.length];

        if (p.isStar) {
          drawFourPointStar(x, y, p.r, color, p.alpha * twinkle);
        } else {
          ctx.save();
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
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
/* 3. MotionCurtainTransition — REAL MotionFormat v3 Canvas 2D + GSAP Stage   */
/*    3 Distinct Signature Engines (~2.35s cinema quality):                   */
/*      A) gunungan  -> Twin 3D-spinning procedural Sunggingan+Tatahan        */
/*                      Wayang Gunungan (front->back flame flip + ghost       */
/*                      trails + Blencong oil-lamp glow + Parang letterbox!)  */
/*      B) stars     -> Kertas Malam torn-paper night hills (8fps boil,       */
/*                      white fiber rim, glowing paper moon & shooting stars!)*/
/*      C) monogram  -> High-Fashion 3-Ribbon Silk Sweep + expanding gold     */
/*                      hairlines + specular shimmer sweep!                   */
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

    // Pre-warm procedural Gunungan sprite cache once before animating
    if (palette.crestVariant === 'gunungan') {
      getGununganSprites();
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isSoftVeil = palette.transitionMode === 'soft_veil';
    const DUR = isSoftVeil ? 1.8 : 2.35;
    const MID_TIME = isSoftVeil ? 0.78 : 1.02;

    let midFired = false;
    const fireMidpoint = () => {
      if (!midFired) {
        midFired = true;
        onMidpointRef.current();
      }
    };

    // Seeded starfield for NIGHT_COLLAGE
    const starRand = rng(88);
    const stars = Array.from({ length: 46 }, (_, i) => ({
      x: starRand() * W,
      y: starRand() * H * 0.72,
      r: 1.2 + starRand() * 2.8,
      id: i + 1,
      bright: i % 4 === 0,
    }));

    // Seeded gold sparks for WAYANG / EDITORIAL
    const sparkRand = rng(2026);
    const sparks = Array.from({ length: 34 }, (_, i) => ({
      x: sparkRand() * W,
      y: sparkRand() * H,
      r: 1.4 + sparkRand() * 3.0,
      vy: 35 + sparkRand() * 65,
      seed: i * 1.9,
    }));

    const renderFrame = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* -------- MODE D: MINIMAL SOFT PEARL VEIL -------- */
      if (isSoftVeil) {
        const inK = MF_EASE.io(seg(t, 0, 0.55));
        const outK = 1 - MF_EASE.io(seg(t, 1.18, DUR));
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

        // Delicate bokeh rings
        sparks.slice(0, 16).forEach((s) => {
          const y = ((s.y - t * s.vy) % (H + 40) + (H + 40)) % (H + 40) - 20;
          const x = s.x + nz(t * 1.2, s.seed) * 28;
          ctx.globalAlpha = alpha * 0.35;
          ctx.fillStyle = '#D4AF37';
          ctx.beginPath();
          ctx.arc(x, y, s.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        return;
      }

      /* -------- MODE A: AUTHENTIC WAYANG GUNUNGAN (wayang/scene.html) -------- */
      if (palette.crestVariant === 'gunungan') {
        const inK = MF_EASE.io(seg(t, 0.0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.48, DUR));
        const bgAlpha = Math.min(
          MF_EASE.out(seg(t, 0.05, 0.56)),
          1 - MF_EASE.in(seg(t, 1.56, 2.22))
        );

        // 1. Warm Kelir & flickering Blencong oil-lamp backdrop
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

          // Blencong radiant gold backlight shining THROUGH the Gunungan tatahan holes!
          const blencongGrad = ctx.createRadialGradient(
            W * 0.5,
            H * 0.42,
            10,
            W * 0.5,
            H * 0.42,
            Math.min(W, H) * 0.58
          );
          blencongGrad.addColorStop(0, `rgba(255, 224, 140, ${0.65 * f})`);
          blencongGrad.addColorStop(0.45, `rgba(220, 146, 46, ${0.28 * f})`);
          blencongGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = blencongGrad;
          ctx.fillRect(0, 0, W, H);

          // Floating golden sparks in Blencong light
          sparks.forEach((s) => {
            const y = ((s.y - t * s.vy) % (H + 30) + (H + 30)) % (H + 30) - 15;
            const x = s.x + nz(t * 1.4, s.seed) * 34;
            const tw = 0.45 + 0.55 * Math.sin(t * 4.5 + s.seed);
            ctx.globalAlpha = bgAlpha * 0.65 * tw;
            ctx.fillStyle = '#FFF1BE';
            ctx.beginPath();
            ctx.arc(x, y, s.r, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }

        // 2. Twin Royal Gunungan (Kayon) sweeping IN from edges -> spinning 3D front/back -> parting OUT!
        const gunScale = Math.min((H * 0.72) / 1120, (W * 0.52) / 680);
        const baseY = H * 0.88;
        const meetGap = Math.min(W * 0.16, 170);

        const drawPair = (
          offsetT: number,
          ghostAlpha: number
        ) => {
          const gt = Math.max(0, t - offsetT);
          const gIn = MF_EASE.out(seg(gt, 0.0, 0.78));
          const gOut = MF_EASE.io(seg(gt, 1.46, DUR));

          const leftX =
            gOut > 0
              ? lerp(W * 0.5 - meetGap, -W * 0.42, gOut)
              : lerp(-W * 0.36, W * 0.5 - meetGap, gIn);
          const rightX =
            gOut > 0
              ? lerp(W * 0.5 + meetGap, W * 1.42, gOut)
              : lerp(W * 1.36, W * 0.5 + meetGap, gIn);

          // Subtle dalang hand sway + authentic 3D Y-axis spin (front -> flame back -> front!)
          const dalangSway = Math.sin(gt * 3.8) * 0.035;
          const phiIn = lerp(-Math.PI * 1.12, 0.12, gIn);
          const phiOut = lerp(0.12, Math.PI * 1.05, gOut);
          const phi = gOut > 0 ? phiOut : phiIn;

          const angleIn = lerp(-0.24, -0.06, gIn) + dalangSway;
          const angleOut = lerp(-0.06, -0.28, gOut);
          const leftAngle = gOut > 0 ? angleOut : angleIn;
          const rightAngle = -(gOut > 0 ? angleOut : angleIn);

          const fadeVis = Math.min(seg(gt, 0, 0.14), 1 - seg(gt, DUR - 0.16, DUR));
          if (fadeVis <= 0.005) return;

          drawSpinningGunungan(
            ctx,
            leftX,
            baseY,
            gunScale,
            phi,
            leftAngle,
            ghostAlpha * fadeVis
          );
          drawSpinningGunungan(
            ctx,
            rightX,
            baseY,
            gunScale,
            -phi,
            rightAngle,
            ghostAlpha * fadeVis
          );
        };

        // MotionFormat motion-blur ghost trails (ported from wayang.md!)
        drawPair(0.08, 0.14);
        drawPair(0.04, 0.24);
        drawPair(0, 1);

        // 3. Batik Parang Plangitan top & bottom cinematic letterbox bars
        const bandH = Math.max(26, Math.min(44, H * 0.055));
        const bandSlide =
          outK > 0 ? 1 - outK : inK;
        if (bandSlide > 0.01) {
          drawParangBand(ctx, 0, W, -bandH * (1 - bandSlide), bandH);
          drawParangBand(ctx, 0, W, H - bandH * bandSlide, bandH);
        }
        return;
      }

      /* -------- MODE B: KERTAS MALAM (TORN PAPER NIGHT DIORAMA + 8FPS BOIL) -------- */
      if (palette.crestVariant === 'stars') {
        const inK = MF_EASE.out(seg(t, 0.0, 0.72));
        const outK = MF_EASE.io(seg(t, 1.48, DUR));
        const skyAlpha = Math.min(
          MF_EASE.out(seg(t, 0.0, 0.5)),
          1 - MF_EASE.in(seg(t, 1.56, 2.24))
        );

        // 1. Midnight paper carton gradient sky
        if (skyAlpha > 0.005) {
          ctx.save();
          ctx.globalAlpha = skyAlpha;
          const sky = ctx.createLinearGradient(0, 0, 0, H);
          sky.addColorStop(0, '#0A1030');
          sky.addColorStop(0.5, '#141E42');
          sky.addColorStop(1, '#25305E');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, H);

          // Glowing golden paper crescent moon (with 8fps stop-motion boil!)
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

          // 8fps twinkling paper stars
          stars.forEach((st) => {
            const b = paperBoil(t, st.id, 0.75);
            const tw = 0.45 + 0.55 * Math.sin(t * 3.5 + st.id * 1.7);
            ctx.globalAlpha = skyAlpha * tw;
            ctx.fillStyle = st.bright ? '#FFD45C' : '#FFF3D6';
            ctx.beginPath();
            ctx.arc(st.x + b.dx, st.y + b.dy, st.r, 0, Math.PI * 2);
            ctx.fill();
          });

          // Shooting star burst sweeping across the night sky during midpoint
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

        // 2. Three layered torn-paper night hills rising from below & peeling back down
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

      /* -------- MODE C: EDITORIAL 3-RIBBON SILK SWEEP + SPECULAR FLARE -------- */
      const skewPx = Math.tan((15 * Math.PI) / 180) * H;
      const ribbonW = W + skewPx + 140;
      const ribbons = [
        { color: palette.ribbons[2], delayIn: 0.0, delayOut: 0.16 },
        { color: palette.ribbons[1], delayIn: 0.08, delayOut: 0.08 },
        { color: palette.ribbons[0], delayIn: 0.16, delayOut: 0.0 },
      ];

      ribbons.forEach((rb, idx) => {
        const kIn = MF_EASE.out(seg(t, rb.delayIn, rb.delayIn + 0.62));
        const kOut = MF_EASE.io(seg(t, 1.42 + rb.delayOut, 2.08 + rb.delayOut));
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

        // Moving gold specular sheen across main dark silk ribbon
        if (idx === 2) {
          const flareK = seg(t, 0.52, 1.42);
          if (flareK > 0 && flareK < 1) {
            const fx = lerp(-200, W + 200, MF_EASE.io(flareK));
            const sheen = ctx.createLinearGradient(fx - 160, 0, fx + 160, H * 0.35);
            sheen.addColorStop(0, 'rgba(212, 175, 55, 0)');
            sheen.addColorStop(0.5, 'rgba(255, 241, 190, 0.22)');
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

      // Kinetic Typography + Expanding Golden Hairlines at Midpoint
      if (titleBoxRef.current) {
        gsap.set(titleBoxRef.current, {
          opacity: 0,
          y: 18,
          scale: 0.9,
          filter: 'blur(10px)',
        });
        tl.to(
          titleBoxRef.current,
          {
            opacity: 1,
            y: 0,
            scale: 1,
            filter: 'blur(0px)',
            duration: 0.48,
            ease: 'power3.out',
          },
          isSoftVeil ? 0.32 : 0.52
        ).to(
          titleBoxRef.current,
          {
            opacity: 0,
            y: -14,
            scale: 1.05,
            filter: 'blur(8px)',
            duration: 0.36,
            ease: 'power2.in',
          },
          isSoftVeil ? 1.15 : 1.38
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
          isSoftVeil ? 0.36 : 0.56
        ).to(
          lines,
          {
            scaleX: 0,
            opacity: 0,
            duration: 0.32,
            ease: 'power2.in',
          },
          isSoftVeil ? 1.14 : 1.36
        );
      }
    });

    return () => {
      ctxGsap.revert();
    };
  }, [active, mounted, palette]);

  if (!mounted || !active) return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[125] overflow-hidden pointer-events-none"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Center Kinetic Title Plate over Canvas Stage */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div
          ref={titleBoxRef}
          className="flex flex-col items-center max-w-md px-6 py-4 rounded-3xl"
          style={{
            background:
              palette.transitionMode === 'soft_veil'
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
              style={{ color: palette.crestGold }}
            >
              {coupleLabel}
            </p>
          )}
          {subtitleLabel && (
            <p
              className="mt-2 text-[10px] sm:text-xs uppercase tracking-[0.3em] font-semibold drop-shadow"
              style={{ color: palette.crestGold, opacity: 0.9 }}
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
/* 4. useMotionSectionChoreography — Staggered Card Cascade & Tilt Reveal     */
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

      // Cascade direct grid cards inside the section with subtle 3D spring lift!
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
/* 6. useMotionAdminTabTransition — Phase 3 Snappy Admin Tab Micro-Motion     */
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

      // Subtle KPI card cascade on Ringkasan & overview grids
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
