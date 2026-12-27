'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Cinema3DWorldConfig } from '@/lib/cinema3dWorlds';

export interface Cinema3DVideoStageProps {
  world: Cinema3DWorldConfig;
  /** Live normalized scroll progress 0..1 read directly inside 60-FPS RAF loop */
  progressRef: React.MutableRefObject<number>;
  /** Live interactive pointer/touch drag offset (-1..+1) read inside RAF loop */
  orbitRef: React.MutableRefObject<{ x: number; y: number }>;
  /** Alpha-cutout 2.5D couple standee URL (client custom or world default) */
  coupleCutoutUrl: string;
  /** Groom standee URL (cutout or framed photo) */
  groomStandeeUrl: string;
  groomIsCutout: boolean;
  /** Bride standee URL (cutout or framed photo) */
  brideStandeeUrl: string;
  brideIsCutout: boolean;
  showSecondProfile: boolean;
  /** Real gallery/story photos rendered as floating 3D gold-beveled frames in Chapter 4 */
  galleryPhotoUrls: string[];
  /** Callback once initial video/poster frame is ready */
  onReady?: () => void;
  /** Called if video cannot be loaded so parent can cleanly fall back to Three.js WebGL */
  onVideoError?: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

function winAlpha(p: number, a: number, b: number, c: number, d: number): number {
  return clamp01(Math.min(smoothstep(a, b, p), 1 - smoothstep(c, d, p)));
}

/**
 * Ultra-Photorealistic 60-FPS Scroll-Scrubbed 3D Cinema Flythrough Stage.
 *
 * Uses 3D Gray-Box Motion-Guided Muse 2.0 `r2v` architectural footage (encoded with fast-seek GOP=4, zero B-frames)
 * synchronized to scroll progress, layered with 3D-tracked dynamic 2.5D client standees (couple, groom, bride)
 * and floating gold-beveled 3D gallery frames with pointer/touch parallax.
 */
export const Cinema3DVideoStage: React.FC<Cinema3DVideoStageProps> = ({
  world,
  progressRef,
  orbitRef,
  coupleCutoutUrl,
  groomStandeeUrl,
  groomIsCutout,
  brideStandeeUrl,
  brideIsCutout,
  showSecondProfile,
  galleryPhotoUrls,
  onReady,
  onVideoError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ambientVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageParallaxRef = useRef<HTMLDivElement | null>(null);
  const coupleLayerRef = useRef<HTMLDivElement | null>(null);
  const groomLayerRef = useRef<HTMLDivElement | null>(null);
  const brideLayerRef = useRef<HTMLDivElement | null>(null);
  const galleryLayerRef = useRef<HTMLDivElement | null>(null);
  const galleryCard0Ref = useRef<HTMLDivElement | null>(null);
  const galleryCard1Ref = useRef<HTMLDivElement | null>(null);
  const galleryCard2Ref = useRef<HTMLDivElement | null>(null);

  const [videoLoaded, setVideoLoaded] = useState(false);

  const safeGalleryUrls = (
    galleryPhotoUrls.length > 0
      ? galleryPhotoUrls
      : [world.plates.coverCard, world.plates.courtyard, world.plates.garden]
  ).slice(0, 3);

  useEffect(() => {
    const readyTimer = window.setTimeout(() => onReady?.(), 350);
    return () => window.clearTimeout(readyTimer);
  }, [onReady, world.id]);

  // Preload & prime video decoder on mount/world change
  useEffect(() => {
    setVideoLoaded(false);
    const vid = videoRef.current;
    const amb = ambientVideoRef.current;
    if (!vid) return;

    const handleReady = () => {
      vid.pause();
      if (amb) amb.pause();
      try {
        const initT = Math.max(0.02, progressRef.current * Math.max(0.1, (vid.duration || 12) - 0.1));
        vid.currentTime = initT;
        if (amb) amb.currentTime = initT;
      } catch {
        // Ignore initial seek race
      }
      setVideoLoaded(true);
      onReady?.();
    };

    if (vid.readyState >= 2) {
      handleReady();
    } else {
      vid.addEventListener('loadeddata', handleReady, { once: true });
      vid.addEventListener('canplay', handleReady, { once: true });
    }
    return () => {
      vid.removeEventListener('loadeddata', handleReady);
      vid.removeEventListener('canplay', handleReady);
    };
  }, [world.cinemaVideoUrl, onReady, progressRef]);

  // Main 60-FPS Scroll-Scrub + 3D Parallax + Dynamic 2.5D Standee Sync Loop (zero React re-renders!)
  useEffect(() => {
    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;
    const smoothOrbit = { x: 0, y: 0 };
    let lastSeekPushMs = 0;

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.visibilityState === 'hidden') {
        lastMs = nowMs;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;
      const p = clamp01(progressRef.current);

      smoothOrbit.x += (orbitRef.current.x - smoothOrbit.x) * Math.min(1, dt * 6.5);
      smoothOrbit.y += (orbitRef.current.y - smoothOrbit.y) * Math.min(1, dt * 6.5);

      const ox = smoothOrbit.x;
      const oy = smoothOrbit.y;

      // 1. Scrub fast-seek GOP=4 cinema video smoothly to exact normalized scroll progress
      const vid = videoRef.current;
      if (vid && vid.readyState >= 2 && Number.isFinite(vid.duration) && vid.duration > 0.5) {
        const targetTime = clamp01(p) * (vid.duration - 0.06);
        const diff = Math.abs(vid.currentTime - targetTime);
        if (!vid.seeking && diff > 0.022 && nowMs - lastSeekPushMs > 18) {
          lastSeekPushMs = nowMs;
          try {
            vid.currentTime = targetTime;
            const amb = ambientVideoRef.current;
            if (amb && amb.readyState >= 2 && !amb.seeking && Math.abs(amb.currentTime - targetTime) > 0.08) {
              amb.currentTime = targetTime;
            }
          } catch {
            // Ignore transient browser seek guards
          }
        }
      }

      // 2. Subtle cinema stage 3D pointer/drag tilt + breathing float
      if (stageParallaxRef.current) {
        const bx = Math.sin(elapsed * 0.55) * 4;
        const by = Math.cos(elapsed * 0.42) * 3;
        stageParallaxRef.current.style.transform = `translate3d(${(-ox * 14 + bx).toFixed(1)}px, ${(oy * 8 + by).toFixed(1)}px, 0) scale(1.045)`;
      }

      // 3. Dynamic 2.5D Couple Standee tracked seamlessly onto the EMPTY Circular Dais (exact 00:04.0..00:07.6 -> p = 0.30..0.63!)
      if (coupleLayerRef.current) {
        const aCouple = winAlpha(p, 0.30, 0.38, 0.56, 0.62);
        if (aCouple > 0.01) {
          // Camera glides down aisle toward empty dais (p=0.30..0.52) -> couple smoothly scales from 0.44 -> 1.00 right on the dais!
          const approachU = smoothstep(0.30, 0.52, p);
          const scale = 0.44 + approachU * 0.56;
          // Match gentle horizontal dais showcase arc (p=0.48..0.62) + interactive pointer parallax
          const swayX = -smoothstep(0.48, 0.62, p) * 20 + ox * 24;
          const liftY = (1 - approachU) * -32 + oy * 10 + Math.sin(elapsed * 1.1) * 2.5;
          coupleLayerRef.current.style.opacity = aCouple.toFixed(3);
          coupleLayerRef.current.style.visibility = 'visible';
          coupleLayerRef.current.style.transform = `translate3d(${swayX.toFixed(1)}px, ${liftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        } else {
          coupleLayerRef.current.style.opacity = '0';
          coupleLayerRef.current.style.visibility = 'hidden';
        }
      }

      // 4. Dynamic Groom Spotlight Standee / Portrait (p = 0.60..0.70)
      if (groomLayerRef.current) {
        const aGroom = showSecondProfile
          ? winAlpha(p, 0.60, 0.635, 0.675, 0.705)
          : winAlpha(p, 0.60, 0.64, 0.72, 0.76);
        if (aGroom > 0.01) {
          const slideX = (1 - aGroom) * -26 + ox * 28;
          const floatY = oy * 12 + Math.sin(elapsed * 1.15) * 3.5;
          groomLayerRef.current.style.opacity = aGroom.toFixed(3);
          groomLayerRef.current.style.visibility = 'visible';
          groomLayerRef.current.style.transform = `translate3d(${slideX.toFixed(1)}px, ${floatY.toFixed(1)}px, 0) scale(${(0.92 + aGroom * 0.08).toFixed(3)})`;
        } else {
          groomLayerRef.current.style.opacity = '0';
          groomLayerRef.current.style.visibility = 'hidden';
        }
      }

      // 5. Dynamic Bride Spotlight Standee / Portrait (p = 0.69..0.78)
      if (brideLayerRef.current) {
        const aBride = showSecondProfile ? winAlpha(p, 0.69, 0.72, 0.755, 0.785) : 0;
        if (aBride > 0.01) {
          const slideX = (1 - aBride) * 26 + ox * 28;
          const floatY = oy * 12 + Math.cos(elapsed * 1.1) * 3.5;
          brideLayerRef.current.style.opacity = aBride.toFixed(3);
          brideLayerRef.current.style.visibility = 'visible';
          brideLayerRef.current.style.transform = `translate3d(${slideX.toFixed(1)}px, ${floatY.toFixed(1)}px, 0) scale(${(0.92 + aBride * 0.08).toFixed(3)})`;
        } else {
          brideLayerRef.current.style.opacity = '0';
          brideLayerRef.current.style.visibility = 'hidden';
        }
      }

      // 6. Floating 3D Gold-Beveled Gallery Corridor Frames (p = 0.85..0.94 — backed by shimmering sky lanterns & chandeliers!)
      if (galleryLayerRef.current) {
        const aGal = winAlpha(p, 0.84, 0.865, 0.915, 0.945);
        if (aGal > 0.01) {
          galleryLayerRef.current.style.opacity = aGal.toFixed(3);
          galleryLayerRef.current.style.visibility = 'visible';
          const localU = clamp01((p - 0.84) / 0.10);
          const cards = [galleryCard0Ref.current, galleryCard1Ref.current, galleryCard2Ref.current];
          cards.forEach((el, idx) => {
            if (!el) return;
            const centerU = (idx + 0.5) / 3;
            const dist = localU - centerU;
            const focus = clamp01(1 - Math.abs(dist) * 3.1);
            const tx = -dist * 260 + ox * 30;
            const ty = Math.sin(elapsed * 1.3 + idx * 1.7) * 6 + oy * 12;
            const rotY = dist * 28 + ox * 10;
            const sc = 0.78 + focus * 0.28;
            el.style.opacity = (0.28 + focus * 0.72).toFixed(3);
            el.style.zIndex = String(Math.round(10 + focus * 10));
            el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) perspective(900px) rotateY(${rotY.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
          });
        } else {
          galleryLayerRef.current.style.opacity = '0';
          galleryLayerRef.current.style.visibility = 'hidden';
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [progressRef, orbitRef, showSecondProfile]);

  return (
    <div
      className="absolute inset-0 w-full h-full overflow-hidden"
      style={{ backgroundColor: world.backdropColor }}
    >
      {/* 1. Ambient Full-Bleed Cinema Aura (visible on wide desktop flanks so 9:16 video never crops awkwardly!) */}
      <div className="hidden sm:block absolute inset-0 overflow-hidden pointer-events-none">
        <video
          ref={ambientVideoRef}
          src={world.cinemaVideoUrl}
          poster={world.cinemaPosterUrl}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover scale-125 blur-2xl brightness-[0.42] saturate-125"
        />
      </div>

      {/* 2. Primary 3D-Guided Cinema Flythrough Stage (Full-bleed on mobile 9:16; feathered tall cinema viewport on desktop) */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
        <div
          ref={stageParallaxRef}
          className="relative w-full h-full sm:w-auto sm:h-full sm:aspect-[9/16] sm:min-w-[min(100%,540px)] will-change-transform"
          style={{
            WebkitMaskImage:
              'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, #000 6%, #000 94%, rgba(0,0,0,0.85) 100%)',
            maskImage:
              'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, #000 6%, #000 94%, rgba(0,0,0,0.85) 100%)',
          }}
        >
          {/* Instant Poster Layer (eliminates any flash before video metadata decodes) */}
          <img
            src={world.cinemaPosterUrl}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
              videoLoaded ? 'opacity-0' : 'opacity-100'
            }`}
          />

          <video
            ref={videoRef}
            src={world.cinemaVideoUrl}
            poster={world.cinemaPosterUrl}
            muted
            playsInline
            preload="auto"
            onError={() => onVideoError?.()}
            className="w-full h-full object-cover"
          />

          {/* Subtle golden atmospheric vignette tying dynamic 2.5D layers seamlessly into the film */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 50% 48%, transparent 45%, ${world.backdropColor}AA 100%)`,
            }}
          />
        </div>
      </div>

      {/* 3. DYNAMIC 2.5D COUPLE STANDEE TRACKED ONTO THE EMPTY CIRCULAR WEDDING DAIS */}
      <div
        ref={coupleLayerRef}
        className="pointer-events-none absolute inset-x-0 bottom-[26%] sm:bottom-[25%] z-[14] flex flex-col items-center justify-end opacity-0 will-change-transform"
        style={{ visibility: 'hidden' }}
      >
        <div className="relative flex flex-col items-center">
          {/* Warm volumetric rim-light aura behind couple matching hall lighting */}
          <div
            className="absolute -inset-x-10 -top-8 bottom-4 rounded-full blur-2xl opacity-55"
            style={{
              background: `radial-gradient(circle, ${world.accentSoftHex}88 0%, ${world.accentHex}33 48%, transparent 74%)`,
            }}
          />
          <img
            src={coupleCutoutUrl}
            alt="Mempelai 2.5D"
            className="relative z-10 h-[36vh] sm:h-[42vh] max-h-[380px] w-auto object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.72)]"
          />
          {/* Grounded elliptical floor contact shadow on the circular dais */}
          <div
            className="-mt-2.5 w-40 sm:w-48 h-5 rounded-full blur-md opacity-75"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)',
            }}
          />
        </div>
      </div>

      {/* 4. DYNAMIC GROOM 2.5D / FRAMED SPOTLIGHT */}
      <div
        ref={groomLayerRef}
        className="pointer-events-none absolute inset-x-0 bottom-[24%] z-[15] flex items-end justify-center opacity-0 will-change-transform"
        style={{ visibility: 'hidden' }}
      >
        <div className="relative flex flex-col items-center">
          <div
            className="absolute -inset-8 rounded-full blur-2xl opacity-45"
            style={{
              background: `radial-gradient(circle, ${world.accentSoftHex}77 0%, transparent 72%)`,
            }}
          />
          {groomIsCutout ? (
            <>
              <img
                src={groomStandeeUrl}
                alt="Mempelai Pria"
                className="relative z-10 h-[36vh] sm:h-[42vh] max-h-[370px] w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.78)]"
              />
              <div
                className="-mt-2 w-32 h-4 rounded-full blur-md opacity-75"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, transparent 100%)',
                }}
              />
            </>
          ) : (
            <div
              className="relative z-10 p-1.5 rounded-2xl shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
              style={{
                background: `linear-gradient(135deg, ${world.accentHex}, ${world.accentSoftHex}, ${world.accentHex})`,
              }}
            >
              <img
                src={groomStandeeUrl}
                alt="Mempelai Pria"
                className="w-44 h-56 sm:w-52 sm:h-64 object-cover rounded-xl bg-stone-950"
              />
            </div>
          )}
        </div>
      </div>

      {/* 5. DYNAMIC BRIDE 2.5D / FRAMED SPOTLIGHT */}
      {showSecondProfile && (
        <div
          ref={brideLayerRef}
          className="pointer-events-none absolute inset-x-0 bottom-[24%] z-[15] flex items-end justify-center opacity-0 will-change-transform"
          style={{ visibility: 'hidden' }}
        >
          <div className="relative flex flex-col items-center">
            <div
              className="absolute -inset-8 rounded-full blur-2xl opacity-45"
              style={{
                background: `radial-gradient(circle, ${world.accentSoftHex}77 0%, transparent 72%)`,
              }}
            />
            {brideIsCutout ? (
              <>
                <img
                  src={brideStandeeUrl}
                  alt="Mempelai Wanita"
                  className="relative z-10 h-[36vh] sm:h-[42vh] max-h-[370px] w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.78)]"
                />
                <div
                  className="-mt-2 w-32 h-4 rounded-full blur-md opacity-75"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, transparent 100%)',
                  }}
                />
              </>
            ) : (
              <div
                className="relative z-10 p-1.5 rounded-2xl shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
                style={{
                  background: `linear-gradient(135deg, ${world.accentHex}, ${world.accentSoftHex}, ${world.accentHex})`,
                }}
              >
                <img
                  src={brideStandeeUrl}
                  alt="Mempelai Wanita"
                  className="w-44 h-56 sm:w-52 sm:h-64 object-cover rounded-xl bg-stone-950"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. FLOATING 3D GOLD-BEVELED GALLERY FRAMES (CHAPTER 4) */}
      <div
        ref={galleryLayerRef}
        className="pointer-events-none absolute inset-x-0 top-[14%] bottom-[26%] z-[15] flex items-center justify-center opacity-0"
        style={{ visibility: 'hidden' }}
      >
        {safeGalleryUrls.map((url, idx) => {
          const cardRef =
            idx === 0 ? galleryCard0Ref : idx === 1 ? galleryCard1Ref : galleryCard2Ref;
          return (
            <div
              key={`${url}-${idx}`}
              ref={cardRef}
              className="absolute p-1.5 rounded-2xl shadow-[0_22px_48px_rgba(0,0,0,0.72)] will-change-transform"
              style={{
                background: `linear-gradient(135deg, ${world.accentHex}, ${world.accentSoftHex}, ${world.accentHex})`,
              }}
            >
              <div className="p-1.5 rounded-xl bg-[#FBF7EF]">
                <img
                  src={url}
                  alt={`Momen ${idx + 1}`}
                  className="w-48 h-64 sm:w-56 sm:h-72 object-cover rounded-lg"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Cinema3DVideoStage;
