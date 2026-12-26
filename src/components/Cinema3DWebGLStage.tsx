'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Cinema3DWorldConfig } from '@/lib/cinema3dWorlds';

export interface Cinema3DWebGLStageProps {
  world: Cinema3DWorldConfig;
  /** Live normalized scroll progress 0..1 read directly inside RAF loop (zero React re-renders) */
  progressRef: React.MutableRefObject<number>;
  /** Live interactive pointer/drag offset (-1..+1) read inside RAF loop */
  orbitRef: React.MutableRefObject<{ x: number; y: number }>;
  /** Alpha-cutout 2.5D couple standee URL */
  coupleCutoutUrl: string;
  /** Alpha-cutout 2.5D groom standee URL (or framed portrait fallback) */
  groomStandeeUrl: string;
  groomIsCutout: boolean;
  /** Alpha-cutout 2.5D bride standee URL (or framed portrait fallback) */
  brideStandeeUrl: string;
  brideIsCutout: boolean;
  showSecondProfile: boolean;
  /** Real gallery/story photos mounted as physical 3D gold-beveled frames in the corridor */
  galleryPhotoUrls: string[];
  /** Callback once initial WebGL scene & key textures are mounted */
  onReady?: () => void;
}

interface CameraKeyframe {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
}

function smooth01(x: number): number {
  const c = x < 0 ? 0 : x > 1 ? 1 : x;
  return c * c * (3 - 2 * c);
}

/** Exact t-locked piecewise keyframe camera sampler so every chapter caption aligns 100% with its 3D subject */
function sampleCameraKeyframes(
  keyframes: CameraKeyframe[],
  t: number,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
) {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= keyframes[0].t) {
    outPos.set(...keyframes[0].pos);
    outLook.set(...keyframes[0].look);
    return;
  }
  const last = keyframes[keyframes.length - 1];
  if (clamped >= last.t) {
    outPos.set(...last.pos);
    outLook.set(...last.look);
    return;
  }

  let idx = 0;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (clamped >= keyframes[i].t && clamped <= keyframes[i + 1].t) {
      idx = i;
      break;
    }
  }

  const k0 = keyframes[idx];
  const k1 = keyframes[idx + 1];
  const u = smooth01((clamped - k0.t) / Math.max(0.0001, k1.t - k0.t));

  outPos.set(
    k0.pos[0] + (k1.pos[0] - k0.pos[0]) * u,
    k0.pos[1] + (k1.pos[1] - k0.pos[1]) * u,
    k0.pos[2] + (k1.pos[2] - k0.pos[2]) * u
  );
  outLook.set(
    k0.look[0] + (k1.look[0] - k0.look[0]) * u,
    k0.look[1] + (k1.look[1] - k0.look[1]) * u,
    k0.look[2] + (k1.look[2] - k0.look[2]) * u
  );
}

function createGlowSpriteTexture(colors: string[]): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.28, colors[0] || '#FFF3D1');
  grad.addColorStop(0.6, (colors[1] || '#E0B45A') + '88');
  grad.addColorStop(1, 'rgba(255, 230, 170, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftEdgeAlphaTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(
    size / 2,
    size * 0.56,
    size * 0.14,
    size / 2,
    size * 0.52,
    size * 0.5
  );
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.62, '#E8E8E8');
  grad.addColorStop(0.86, '#555555');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    6,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createCeremonialCarpetTexture(
  baseHex: number,
  runnerHex: string,
  trimHex: number
): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const trim = new THREE.Color(trimHex);
  const trimRgb = `${Math.round(trim.r * 255)}, ${Math.round(trim.g * 255)}, ${Math.round(trim.b * 255)}`;

  // Marble stone floor flanks
  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Stone veining
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo((i * 73) % size, 0);
    ctx.bezierCurveTo(
      (i * 119) % size,
      size * 0.35,
      (i * 41) % size,
      size * 0.7,
      (i * 97) % size,
      size
    );
    ctx.stroke();
  }

  // Center luxury woven ceremonial runner carpet
  const rx0 = size * 0.22;
  const rw = size * 0.56;
  ctx.fillStyle = runnerHex;
  ctx.fillRect(rx0, 0, rw, size);

  // Double gold embroidered runner borders
  ctx.fillStyle = `rgba(${trimRgb}, 0.85)`;
  ctx.fillRect(rx0, 0, 8, size);
  ctx.fillRect(rx0 + rw - 8, 0, 8, size);
  ctx.fillStyle = `rgba(${trimRgb}, 0.42)`;
  ctx.fillRect(rx0 + 16, 0, 3, size);
  ctx.fillRect(rx0 + rw - 19, 0, 3, size);

  // Subtle woven diamond filigree down carpet center
  ctx.strokeStyle = `rgba(${trimRgb}, 0.24)`;
  ctx.lineWidth = 2.5;
  for (let y = 0; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(size / 2, y + 14);
    ctx.lineTo(size / 2 + 62, y + 64);
    ctx.lineTo(size / 2, y + 114);
    ctx.lineTo(size / 2 - 62, y + 64);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft vertical-gradient light-shaft texture for real 3D Volumetric God-Rays (1-pass, 60 FPS!) */
function createLightShaftTexture(rgb: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const gx = ctx.createLinearGradient(0, 0, 128, 0);
  gx.addColorStop(0, `rgba(${rgb}, 0)`);
  gx.addColorStop(0.5, `rgba(${rgb}, 1)`);
  gx.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const gy = ctx.createLinearGradient(0, 0, 0, 256);
  gy.addColorStop(0, 'rgba(255,255,255,0.0)');
  gy.addColorStop(0.18, 'rgba(255,255,255,0.95)');
  gy.addColorStop(0.7, 'rgba(255,255,255,0.45)');
  gy.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Cinema3DWebGLStage: React.FC<Cinema3DWebGLStageProps> = ({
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
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const galleryKey = galleryPhotoUrls.join('|');

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      onReady?.();
      return;
    }

    const pal = world.scene3d;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.fogColor);
    scene.fog = new THREE.FogExp2(pal.fogColor, pal.fogDensity * 0.88);

    const isPortrait = height > width;
    const camera = new THREE.PerspectiveCamera(
      isPortrait ? 52 : 44,
      width / height,
      0.1,
      190
    );

    const textures: THREE.Texture[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const loadTex = (
      url: string,
      onLoadAspect?: (aspect: number, tex: THREE.Texture) => void
    ) => {
      const tex = loader.load(
        url,
        (loaded) => {
          const img = loaded.image as { width?: number; height?: number } | undefined;
          if (img?.width && img?.height) {
            onLoadAspect?.(img.width / img.height, loaded);
          }
        },
        undefined,
        () => {}
      );
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer?.capabilities.getMaxAnisotropy() || 1);
      textures.push(tex);
      return tex;
    };

    const softEdgeAlphaTex = createSoftEdgeAlphaTexture();
    const glowSpriteTex = createGlowSpriteTexture(world.particleColors);
    const shadowTex = createContactShadowTexture();
    const lightShaftTex = createLightShaftTexture(world.mistRgb);
    textures.push(softEdgeAlphaTex, glowSpriteTex, shadowTex, lightShaftTex);

    // Real 3D Volumetric Sun / Blencong God-Ray Light Shafts streaming down the colonnade!
    const shaftMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: lightShaftTex,
        transparent: true,
        opacity: world.id === 'GLASS_ATRIUM' ? 0.24 : 0.19,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const shaftSpecs: Array<[number, number, number, number, number]> = [
      [-1.1, 4.4, 8.2, 3.6, 0.24],
      [1.2, 4.6, 2.2, 4.0, -0.22],
      [-0.4, 4.7, -1.6, 4.6, 0.16],
      [1.0, 4.4, -9.8, 3.8, -0.2],
      [-0.8, 4.8, -21.5, 4.8, 0.2],
    ];
    shaftSpecs.forEach(([sx, sy, sz, sw, rz]) => {
      const sh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sw, 10.5)), shaftMat);
      sh.position.set(sx, sy, sz);
      sh.rotation.z = rz;
      scene.add(sh);
    });

    // =========================================================================
    // 1. CINEMA LIGHTING + SUN/BLENCONG GOD-RAY SOURCE
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, 1.45);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      pal.keyLightColor,
      pal.keyLightIntensity * 1.15
    );
    keyLight.position.set(10, 18, 14);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(pal.lanternColor, 1.15);
    rimLight.position.set(-8, 12, -32);
    scene.add(rimLight);

    const lightPositions: Array<[number, number, number, number, number]> = [
      [0, 4.8, 15.0, 2.8, 24],
      [0, 4.2, -1.5, 3.6, 30],
      [0, 4.4, -30.0, 3.0, 34],
    ];
    lightPositions.forEach(([lx, ly, lz, intensity, distance]) => {
      const pl = new THREE.PointLight(pal.lanternColor, intensity, distance, 1.35);
      pl.position.set(lx, ly, lz);
      scene.add(pl);
    });

    const sunDir =
      world.id === 'GLASS_ATRIUM'
        ? new THREE.Vector3(0.28, 0.56, -1.0).normalize()
        : world.id === 'STARLIGHT_PAVILION'
        ? new THREE.Vector3(0.0, 0.36, -1.0).normalize()
        : new THREE.Vector3(-0.18, 0.42, -1.0).normalize();

    // =========================================================================
    // 2. PANORAMIC 3D HORIZON + TWINKLING STARFIELD (`makeStars`) + WATER + CARPET
    // =========================================================================
    const horizonTex = loadTex(world.plates.horizon);
    horizonTex.wrapS = THREE.RepeatWrapping;
    horizonTex.repeat.set(3, 1);
    const skyCyl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(72, 72, 56, 36, 1, true)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: horizonTex,
          side: THREE.BackSide,
          fog: false,
        })
      )
    );
    skyCyl.position.set(0, 12, -14);
    scene.add(skyCyl);

    // Sparkling 3D Starfield Dome (from `b2_cinema_core.js` `makeStars`)
    if (world.id === 'STARLIGHT_PAVILION' || world.id === 'PENDOPO_NUSANTARA') {
      const starCount = world.id === 'STARLIGHT_PAVILION' ? 420 : 180;
      const sp = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const s = (i + 1) * 1.6180339;
        const a = ((s * 53.7) % 1) * Math.PI * 2;
        const el = 0.08 + ((s * 29.1) % 1) * 0.85;
        const rad = 66;
        sp[i * 3] = Math.cos(a) * Math.cos(el) * rad;
        sp[i * 3 + 1] = Math.sin(el) * rad + 2;
        sp[i * 3 + 2] = Math.sin(a) * Math.cos(el) * rad - 14;
      }
      const stGeo = trackGeo(new THREE.BufferGeometry());
      stGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      scene.add(
        new THREE.Points(
          stGeo,
          trackMat(
            new THREE.PointsMaterial({
              color: 0xfff5d6,
              size: world.id === 'STARLIGHT_PAVILION' ? 0.55 : 0.36,
              map: glowSpriteTex,
              transparent: true,
              opacity: 0.92,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              fog: false,
            })
          )
        )
      );
    }

    // Glowing Radiant Sun / Moon Orb in the far horizon (drives Volumetric God-Rays!)
    const celestialOrb = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(18, 18)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: glowSpriteTex,
          color: world.id === 'STARLIGHT_PAVILION' ? 0xffe6a3 : 0xfff0c4,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        })
      )
    );
    celestialOrb.position.set(sunDir.x * 58, sunDir.y * 58 + 2, sunDir.z * 58 - 10);
    scene.add(celestialOrb);

    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.waterColor,
        roughness: 0.1,
        metalness: 0.78,
      })
    );
    const waterPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(92, 128)),
      waterMat
    );
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.set(0, -0.18, -18);
    scene.add(waterPlane);

    const runnerColor =
      world.id === 'PENDOPO_NUSANTARA'
        ? '#4D1916'
        : world.id === 'GLASS_ATRIUM'
        ? '#556352'
        : '#182442';
    const floorTex = createCeremonialCarpetTexture(
      pal.floorColor,
      runnerColor,
      pal.trimColor
    );
    textures.push(floorTex);
    const walkway = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.8, 0.24, 88)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: floorTex,
          roughness: 0.28,
          metalness: 0.22,
        })
      )
    );
    walkway.position.set(0, -0.12, -16);
    scene.add(walkway);

    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.trimColor,
        roughness: 0.22,
        metalness: 0.86,
      })
    );
    const pillarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.pillarColor,
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    // HDR Emissive materials (>1.0 intensity blooms gorgeously through b2_cinema_core shader!)
    const lanternEmissiveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8e2,
        emissive: pal.lanternColor,
        emissiveIntensity: 3.1,
        roughness: 0.18,
      })
    );
    const fairyBulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(pal.lanternColor).multiplyScalar(2.4),
      })
    );
    const candleWaxMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7ecd6,
        roughness: 0.65,
      })
    );
    const candleFlameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffca66).multiplyScalar(2.6),
      })
    );

    [-2.95, 2.95].forEach((cx) => {
      const curb = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.18, 88)),
        goldMat
      );
      curb.position.set(cx, 0.04, -16);
      scene.add(curb);
    });

    // =========================================================================
    // 3. ZONE 1 (z = +15.2): MONUMENTAL 3D ENTRANCE GATE ARCHWAY
    // =========================================================================
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, 15.2);
    scene.add(gateGroup);

    const gateTex = loadTex(world.plates.gateAlpha);
    const gatePortalMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(8.2, 11.4)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: gateTex,
          transparent: true,
          alphaTest: 0.12,
          side: THREE.DoubleSide,
        })
      )
    );
    gatePortalMesh.position.set(0, 4.35, 0);
    gateGroup.add(gatePortalMesh);

    [-4.15, 4.15].forEach((gx) => {
      const tower = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.15, 10.6, 1.65)),
        pillarMat
      );
      tower.position.set(gx, 5.3, -0.35);
      gateGroup.add(tower);

      const trimBand = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.28, 0.28, 1.78)),
        goldMat
      );
      trimBand.position.set(gx, 7.6, -0.35);
      gateGroup.add(trimBand);
    });

    const swingingLanterns: THREE.Object3D[] = [];
    [-2.15, 2.15].forEach((lx) => {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 6.2, -0.45);
      const chain = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6)),
        goldMat
      );
      chain.position.y = -0.72;
      pivot.add(chain);
      const cap = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.28, 0.24, 6)),
        goldMat
      );
      cap.position.y = -1.48;
      pivot.add(cap);
      const globe = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 8)),
        lanternEmissiveMat
      );
      globe.position.y = -1.78;
      pivot.add(globe);
      gateGroup.add(pivot);
      swingingLanterns.push(pivot);
    });

    // =========================================================================
    // 4. ZONE 2 (z = +10.6..-15.8): LUSH 3D COLONNADE + FAIRY-LIGHT CANOPY
    //    + HANGING CHANDELIERS + CASCADING FLORAL GARLANDS + 60+ CANDLES!
    // =========================================================================
    const colGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 7.2, 14));
    const colBaseGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.46, 0.92));
    const colCapGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.3, 0.36, 12));
    const floorOrbGeo = trackGeo(new THREE.SphereGeometry(0.14, 10, 10));
    const floorPedGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.44, 10));
    const candleFlameGeo = trackGeo(new THREE.ConeGeometry(0.042, 0.12, 6));
    const fairyBulbGeo = trackGeo(new THREE.SphereGeometry(0.055, 6, 6));
    const wireMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x3b2c1a, transparent: true, opacity: 0.5 })
    );

    const garlandTex = loadTex('/media/prefabs/floral-garland-arch.webp');
    const garlandMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: garlandTex,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );

    const chandelierTex = loadTex('/media/prefabs/hanging-chandelier.webp');
    const chandelierMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: chandelierTex,
        color: 0xfff6e3,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );

    const candleFlames: Array<{ pos: [number, number, number]; phase: number }> = [];
    const candleWaxTransforms: Array<{ pos: [number, number, number]; scaleY: number }> = [];
    const fairyBulbPositions: Array<[number, number, number]> = [];
    const chandeliers: Array<{ mesh: THREE.Mesh; phase: number }> = [];

    const zCols = [10.6, 6.2, 1.8, -2.6, -7.0, -11.4, -15.8];
    zCols.forEach((cz, idx) => {
      [-4.2, 4.2].forEach((cx) => {
        const col = new THREE.Mesh(colGeo, pillarMat);
        col.position.set(cx, 3.8, cz);
        scene.add(col);

        const base = new THREE.Mesh(colBaseGeo, pillarMat);
        base.position.set(cx, 0.23, cz);
        scene.add(base);

        const cap = new THREE.Mesh(colCapGeo, goldMat);
        cap.position.set(cx, 7.55, cz);
        scene.add(cap);

        const sideSign = cx > 0 ? 1 : -1;
        const lx = sideSign * 2.58;
        const ped = new THREE.Mesh(floorPedGeo, pillarMat);
        ped.position.set(lx, 0.22, cz);
        scene.add(ped);

        const orb = new THREE.Mesh(floorOrbGeo, lanternEmissiveMat);
        orb.position.set(lx, 0.56, cz);
        scene.add(orb);

        // Collect staggered flickering pillar candles into InstancedMesh (2 draw calls total!)
        const cOffsets: Array<[number, number, number]> = [
          [sideSign * 2.25, 0.26, cz + 0.55],
          [sideSign * 2.42, 0.42, cz + 0.72],
          [sideSign * 2.15, 0.18, cz + 0.85],
        ];
        cOffsets.forEach(([kx, kh, kz], cIdx) => {
          candleWaxTransforms.push({ pos: [kx, kh / 2, kz], scaleY: kh });
          candleFlames.push({
            pos: [kx, kh + 0.065, kz],
            phase: idx * 2.1 + cIdx * 1.3 + sideSign,
          });
        });
      });

      if (pal.roofStyle === 'JOGLO_BEAMS') {
        const beam = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(9.0, 0.34, 0.36)),
          pillarMat
        );
        beam.position.set(0, 7.65, cz);
        scene.add(beam);

        const goldInlay = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(8.8, 0.08, 0.4)),
          goldMat
        );
        goldInlay.position.set(0, 7.45, cz);
        scene.add(goldInlay);
      } else if (pal.roofStyle === 'GLASS_VAULT') {
        const archRib = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(4.2, 0.11, 8, 28, Math.PI)),
          goldMat
        );
        archRib.position.set(0, 7.4, cz);
        scene.add(archRib);
      }

      if (idx === 0 || idx === 1 || idx === 2 || idx === 4 || idx === 6) {
        const gar = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(8.4, 2.55)),
          garlandMat
        );
        gar.position.set(0, 6.55, cz + 0.18);
        scene.add(gar);
      }

      if (idx === 0 || idx === 2 || idx === 4) {
        const ch = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(2.35, 3.0)),
          chandelierMat
        );
        ch.position.set(0, 6.25, cz - 2.1);
        scene.add(ch);
        chandeliers.push({ mesh: ch, phase: idx * 1.7 });
      }

      const sag = idx % 2 === 0 ? 1.1 : 1.45;
      const bulbCount = 13;
      const wirePts: THREE.Vector3[] = [];
      for (let b = 0; b <= bulbCount; b++) {
        const u = b / bulbCount;
        const bx = -4.15 + u * 8.3;
        const by = 7.35 - Math.sin(u * Math.PI) * sag;
        const bz = cz - (idx % 2 === 0 ? 0.9 : 2.1);
        wirePts.push(new THREE.Vector3(bx, by, bz));
        if (b > 0 && b < bulbCount) {
          fairyBulbPositions.push([bx, by - 0.05, bz]);
        }
      }
      const curve = new THREE.CatmullRomCurve3(wirePts);
      scene.add(
        new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, 0.014, 4, false)), wireMat)
      );
    });

    // GPU-Instanced Candles, Flames & Overhead Fairy-Light Canopy (3 draw calls total!)
    const instDummy = new THREE.Object3D();
    const candleWaxGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 1, 7));
    const candleWaxInst = new THREE.InstancedMesh(
      candleWaxGeo,
      candleWaxMat,
      candleWaxTransforms.length
    );
    candleWaxTransforms.forEach((item, i) => {
      instDummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
      instDummy.scale.set(1, item.scaleY, 1);
      instDummy.rotation.set(0, 0, 0);
      instDummy.updateMatrix();
      candleWaxInst.setMatrixAt(i, instDummy.matrix);
    });
    candleWaxInst.instanceMatrix.needsUpdate = true;
    scene.add(candleWaxInst);

    const candleFlameInst = new THREE.InstancedMesh(
      candleFlameGeo,
      candleFlameMat,
      candleFlames.length
    );
    scene.add(candleFlameInst);

    const fairyBulbInst = new THREE.InstancedMesh(
      fairyBulbGeo,
      fairyBulbMat,
      fairyBulbPositions.length
    );
    fairyBulbPositions.forEach((pos, i) => {
      instDummy.position.set(pos[0], pos[1], pos[2]);
      instDummy.scale.set(1, 1, 1);
      instDummy.updateMatrix();
      fairyBulbInst.setMatrixAt(i, instDummy.matrix);
    });
    fairyBulbInst.instanceMatrix.needsUpdate = true;
    scene.add(fairyBulbInst);

    // Zero-cost Single-Pass Additive Bloom Halos around EVERY Fairy Bulb, Chandelier & Candle Flame!
    const haloCoords: number[] = [];
    fairyBulbPositions.forEach(([x, y, z]) => haloCoords.push(x, y, z));
    candleFlames.forEach((cf) => haloCoords.push(cf.pos[0], cf.pos[1], cf.pos[2]));
    chandeliers.forEach((ch) =>
      haloCoords.push(ch.mesh.position.x, ch.mesh.position.y - 0.1, ch.mesh.position.z + 0.15)
    );
    const haloGeo = trackGeo(new THREE.BufferGeometry());
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloCoords, 3));
    scene.add(
      new THREE.Points(
        haloGeo,
        trackMat(
          new THREE.PointsMaterial({
            size: 0.72,
            map: glowSpriteTex,
            color: pal.lanternColor,
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      )
    );

    // Longitudinal 3D Architrave Beams
    [-4.2, 4.2].forEach((cx) => {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.45, 0.44, 29.0)),
        pillarMat
      );
      rail.position.set(cx, 7.8, -2.6);
      scene.add(rail);

      const goldRail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.5, 0.1, 29.0)),
        goldMat
      );
      goldRail.position.set(cx, 7.56, -2.6);
      scene.add(goldRail);
    });

    if (pal.roofStyle === 'GLASS_VAULT') {
      const glassVault = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(4.25, 4.25, 29, 20, 1, true, 0, Math.PI)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xeffaf1,
            transparent: true,
            opacity: 0.16,
            roughness: 0.15,
            metalness: 0.2,
            side: THREE.DoubleSide,
          })
        )
      );
      glassVault.rotation.x = Math.PI / 2;
      glassVault.rotation.z = Math.PI / 2;
      glassVault.position.set(0, 7.4, -2.6);
      scene.add(glassVault);
    }

    // Lush Palace Estate Trees flanking BOTH outer shores beyond the water pools (ZERO empty void!)
    const treeTex = loadTex('/media/prefabs/palace-garden-trees.webp');
    const treeMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: treeTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
      })
    );
    const treePlacements: Array<[number, number, number, number, number]> = [
      [-9.2, 4.8, 8.0, 7.4, 0.35],
      [9.2, 4.8, 6.5, 7.2, -0.35],
      [-9.8, 5.2, -2.5, 8.0, 0.28],
      [9.8, 5.2, -4.0, 7.8, -0.28],
      [-10.4, 5.0, -14.0, 8.2, 0.4],
      [10.4, 5.0, -15.0, 8.2, -0.4],
      [-11.2, 5.0, -28.0, 8.4, 0.3],
      [11.2, 5.0, -31.0, 8.4, -0.3],
    ];
    treePlacements.forEach(([tx, ty, tz, tw, ry]) => {
      const tr = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(tw, tw * 1.28)),
        treeMat
      );
      tr.position.set(tx, ty, tz);
      tr.rotation.y = ry;
      scene.add(tr);
    });

    // Soft-feathered Courtyard Sanctuary Vista
    const courtyardTex = loadTex(world.plates.courtyard);
    const sanctuaryBackdropMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: courtyardTex,
        alphaMap: softEdgeAlphaTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    const sanctuaryBackdrop = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(18, 16)),
      sanctuaryBackdropMat
    );
    sanctuaryBackdrop.position.set(0, 6.2, -16.8);
    scene.add(sanctuaryBackdrop);

    // =========================================================================
    // 4B. LIVING 3D PREFABS: CARVED GUNUNGAN, SURYA MANDALA,
    //     FLOCK OF 6 SOARING WHITE DOVES, 10 BUTTERFLIES & 26 SKY LANTERNS!
    // =========================================================================
    let gununganHeirloom: THREE.Mesh | null = null;
    if (world.id === 'PENDOPO_NUSANTARA') {
      const gunTex = loadTex('/media/prefabs/gunungan-front.webp');
      gununganHeirloom = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(3.6, 7.1)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: gunTex,
            transparent: true,
            alphaTest: 0.14,
            side: THREE.DoubleSide,
          })
        )
      );
      gununganHeirloom.position.set(0, 3.9, -15.8);
      scene.add(gununganHeirloom);
    }

    let mandalaMedallion: THREE.Mesh | null = null;
    if (world.id === 'PENDOPO_NUSANTARA' || world.id === 'STARLIGHT_PAVILION') {
      const manTex = loadTex('/media/prefabs/mandala-surya.webp');
      mandalaMedallion = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(6.2, 6.2)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: manTex,
            transparent: true,
            opacity: world.id === 'STARLIGHT_PAVILION' ? 0.38 : 0.3,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      mandalaMedallion.position.set(0, 5.65, -16.1);
      scene.add(mandalaMedallion);
    }

    // Flock of 6 Photorealistic 3D Soaring Snow-White Doves across the entire boulevard!
    const dove1Tex = loadTex('/media/prefabs/dove-flight-1.webp');
    const dove2Tex = loadTex('/media/prefabs/dove-flight-2.webp');
    const dove1Mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: dove1Tex,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );
    const dove2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: dove2Tex,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );

    const doveConfigs = [
      { cz: 8.8, y: 5.3, rx: 3.0, rz: 3.4, sp: 0.44, ph: 0.3, dir: 1, sc: 1.0, mat: dove1Mat },
      { cz: 6.2, y: 5.7, rx: 3.4, rz: 3.2, sp: 0.39, ph: 2.1, dir: -1, sc: 0.92, mat: dove2Mat },
      { cz: -6.8, y: 5.4, rx: 3.2, rz: 3.2, sp: 0.41, ph: 4.2, dir: 1, sc: 0.96, mat: dove1Mat },
      { cz: -19.5, y: 5.4, rx: 4.4, rz: 6.0, sp: 0.35, ph: 1.5, dir: -1, sc: 1.05, mat: dove2Mat },
      { cz: -28.0, y: 5.8, rx: 4.8, rz: 6.4, sp: 0.38, ph: 3.7, dir: 1, sc: 1.0, mat: dove1Mat },
      { cz: -37.0, y: 6.2, rx: 5.2, rz: 7.0, sp: 0.32, ph: 5.2, dir: -1, sc: 1.08, mat: dove2Mat },
    ];
    const flyingDoves = doveConfigs.map((cfg) => {
      const m = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.52 * cfg.sc, 1.12 * cfg.sc)),
        cfg.mat
      );
      scene.add(m);
      return { mesh: m, ...cfg };
    });

    // Swarm of 10 Fluttering 3D Iridescent Golden Butterflies flanking Couple Dais & Florals (clear of faces!)
    const bflyTex = loadTex('/media/prefabs/butterfly-gold.webp');
    const bflyMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: bflyTex,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );
    const bSlots: Array<[number, number, number, number, number]> = [
      [-2.15, 1.45, 2.2, 0.2, 0.44],
      [2.15, 1.65, 1.5, 1.4, 0.46],
      [-2.05, 2.55, 0.1, 2.6, 0.42],
      [2.05, 2.75, -0.4, 3.8, 0.46],
      [0.35, 3.85, -2.5, 5.0, 0.40],
      [-2.35, 1.9, 12.6, 0.8, 0.44],
      [2.35, 2.1, 12.2, 2.9, 0.46],
      [-2.1, 2.3, -8.2, 1.7, 0.42],
      [2.1, 2.3, -12.6, 4.3, 0.44],
      [0.0, 3.1, -23.0, 3.2, 0.48],
    ];
    const butterflies = bSlots.map(([bx, by, bz, ph, sz]) => {
      const bm = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sz, sz)), bflyMat);
      bm.position.set(bx, by, bz);
      scene.add(bm);
      return { mesh: bm, cx: bx, cy: by, cz: bz, rx: 0.46, ry: 0.34, phase: ph };
    });

    // 26 Rising Glowing 3D Golden Paper Sky Lanterns (Lampion Terbang!)
    const lanternTex = loadTex('/media/prefabs/sky-lantern-gold.webp');
    const skyLanternMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: lanternTex,
        transparent: true,
        alphaTest: 0.08,
        color: new THREE.Color(0xfff0cc).multiplyScalar(1.45),
        side: THREE.DoubleSide,
      })
    );
    const skyLanternCount = world.id === 'GLASS_ATRIUM' ? 12 : 26;
    const skyLanterns: Array<{
      mesh: THREE.Mesh;
      baseX: number;
      baseZ: number;
      y: number;
      speed: number;
      phase: number;
    }> = [];
    for (let i = 0; i < skyLanternCount; i++) {
      const s = (i + 1) * 1.6180339;
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (4.6 + ((s * 23.7) % 1) * 11.0);
      const lz = 6.0 - ((s * 59.3) % 1) * 58.0;
      const ly = 1.8 + ((s * 31.1) % 1) * 11.5;
      const sc = 0.65 + ((s * 11.3) % 1) * 0.75;
      const m = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.9 * sc, 1.18 * sc)),
        skyLanternMat
      );
      m.position.set(lx, ly, lz);
      scene.add(m);
      skyLanterns.push({
        mesh: m,
        baseX: lx,
        baseZ: lz,
        y: ly,
        speed: 0.26 + ((s * 17.7) % 1) * 0.34,
        phase: (s * 21.1) % (Math.PI * 2),
      });
    }

    // =========================================================================
    // 5. THE 2.5D ALPHA-CUTOUT COUPLE STANDEE ON GRAND FLORAL DAIS (z = -1.2)
    // =========================================================================
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );

    const daisGroup = new THREE.Group();
    daisGroup.position.set(0, 0, -1.2);
    scene.add(daisGroup);

    const daisBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.25, 2.48, 0.24, 36)),
      pillarMat
    );
    daisBase.position.y = 0.12;
    daisGroup.add(daisBase);

    const daisRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.26, 0.05, 10, 48)),
      goldMat
    );
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 0.25;
    daisGroup.add(daisRing);

    const daisTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.96, 2.08, 0.14, 36)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: pal.floorColor,
          roughness: 0.2,
          metalness: 0.28,
        })
      )
    );
    daisTop.position.y = 0.31;
    daisGroup.add(daisTop);

    // 8 Tiny Glowing Fairy-Orbs rimming the Couple Dais!
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const orb = new THREE.Mesh(fairyBulbGeo, fairyBulbMat);
      orb.position.set(Math.cos(a) * 2.1, 0.34, Math.sin(a) * 2.1);
      daisGroup.add(orb);
    }

    const coupleShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.5, 1.1)),
      shadowMat
    );
    coupleShadow.rotation.x = -Math.PI / 2;
    coupleShadow.position.set(0, 0.39, 0.02);
    daisGroup.add(coupleShadow);

    const coupleHalo = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(5.2, 5.2)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: glowSpriteTex,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    coupleHalo.position.set(0, 2.2, -0.58);
    daisGroup.add(coupleHalo);

    const coupleHeight = 3.15;
    const coupleMat = trackMat(
      new THREE.MeshStandardMaterial({
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.58,
        metalness: 0.04,
        side: THREE.DoubleSide,
      })
    );
    const couplePlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.2, coupleHeight)),
      coupleMat
    );
    couplePlane.position.set(0, 0.38 + coupleHeight / 2, 0);
    daisGroup.add(couplePlane);

    const coupleTex = loadTex(coupleCutoutUrl, (aspect) => {
      const clampedAspect = Math.max(0.45, Math.min(1.4, aspect));
      couplePlane.scale.set((coupleHeight * clampedAspect) / 2.2, 1, 1);
      onReady?.();
    });
    coupleMat.map = coupleTex;

    // 14 Dense Multi-Depth 2.5D Floral Hedges & Arrangements lining the ENTIRE promenade!
    const floralTex = loadTex(world.plates.floralCluster);
    const floralMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: floralTex,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      })
    );
    const floralPlacements: Array<[number, number, number, number, number]> = [
      [-2.45, 0.85, 14.0, 2.6, 0.22],
      [2.45, 0.85, 14.0, 2.6, -0.22],
      [-2.75, 0.85, 9.2, 2.5, 0.3],
      [2.75, 0.85, 9.2, 2.5, -0.3],
      [-2.55, 0.85, 4.8, 2.45, 0.25],
      [2.55, 0.85, 4.8, 2.45, -0.25],
      [-2.15, 0.82, 1.65, 2.4, 0.22],
      [2.15, 0.8, 1.35, 2.35, -0.22],
      [-2.9, 1.0, -3.5, 2.75, 0.34],
      [2.9, 1.0, -3.5, 2.75, -0.34],
      [-2.85, 0.88, -10.5, 2.5, 0.28],
      [2.85, 0.88, -10.5, 2.5, -0.28],
      [-2.75, 0.88, -19.5, 2.6, 0.32],
      [2.75, 0.88, -19.5, 2.6, -0.32],
    ];
    floralPlacements.forEach(([fx, fy, fz, fw, ry]) => {
      const fl = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(fw, fw * 0.72)),
        floralMat
      );
      fl.position.set(fx, fy, fz);
      fl.rotation.y = ry;
      scene.add(fl);
    });

    // =========================================================================
    // 6. INDIVIDUAL 2.5D GROOM (z=-8.8) & BRIDE (z=-13.2) ALCOVES
    // =========================================================================
    const buildPortraitAlcove = (
      url: string,
      isCutout: boolean,
      posX: number,
      posZ: number,
      rotY: number
    ): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(posX, 0, posZ);
      g.rotation.y = rotY;
      g.visible = false;
      scene.add(g);

      const ped = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(1.12, 1.26, 0.26, 28)),
        pillarMat
      );
      ped.position.y = 0.13;
      g.add(ped);

      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(1.14, 0.038, 8, 36)),
        goldMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.26;
      g.add(ring);

      if (isCutout) {
        const sh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.6, 0.8)), shadowMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.27;
        g.add(sh);

        const h = 2.95;
        const m = trackMat(
          new THREE.MeshStandardMaterial({
            transparent: true,
            alphaTest: 0.08,
            roughness: 0.58,
            side: THREE.DoubleSide,
          })
        );
        const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.8, h)), m);
        mesh.position.set(0, 0.27 + h / 2, 0);
        g.add(mesh);

        const t = loadTex(url, (aspect) => {
          const a = Math.max(0.45, Math.min(1.15, aspect));
          mesh.scale.set((h * a) / 1.8, 1, 1);
        });
        m.map = t;
      } else {
        const frameOuter = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.92, 2.52, 0.14)),
          goldMat
        );
        frameOuter.position.set(0, 1.75, 0);
        g.add(frameOuter);

        const photoTex = loadTex(url);
        const photoPlane = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(1.72, 2.32)),
          trackMat(
            new THREE.MeshStandardMaterial({
              map: photoTex,
              roughness: 0.45,
            })
          )
        );
        photoPlane.position.set(0, 1.75, 0.08);
        g.add(photoPlane);
      }

      const halo = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(3.4, 3.4)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: glowSpriteTex,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.position.set(0, 1.85, -0.38);
      g.add(halo);
      return g;
    };

    const groomAlcove = buildPortraitAlcove(groomStandeeUrl, groomIsCutout, -2.05, -8.8, 0.28);
    const brideAlcove = showSecondProfile
      ? buildPortraitAlcove(brideStandeeUrl, brideIsCutout, 2.05, -13.2, -0.28)
      : null;

    // =========================================================================
    // 7. ZONE 3 (z = -18..-26): 3D WATER PAVILION & 36 FLOATING LOTUS LANTERNS
    // =========================================================================
    const gardenTex = loadTex(world.plates.garden);
    const gardenWingMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: gardenTex,
        alphaMap: softEdgeAlphaTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    [-8.6, 8.6].forEach((wx) => {
      const wing = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(14.5, 13.0)),
        gardenWingMat
      );
      wing.position.set(wx, 5.2, -23.5);
      wing.rotation.y = wx < 0 ? 0.52 : -0.52;
      scene.add(wing);
    });

    // GPU-Instanced 36 Floating Lotus Water Lanterns (2 draw calls instead of 72!)
    const floatingLanternSpecs: Array<{ x: number; z: number; baseY: number; phase: number }> = [];
    for (let i = 0; i < 36; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      floatingLanternSpecs.push({
        x: side * (3.4 + ((i * 1.93) % 5.4)),
        z: 8.0 - i * 1.45,
        baseY: -0.06,
        phase: i * 0.85,
      });
    }
    const waterBaseInst = new THREE.InstancedMesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.16, 0.08, 8)),
      goldMat,
      floatingLanternSpecs.length
    );
    const waterFlameInst = new THREE.InstancedMesh(
      trackGeo(new THREE.CylinderGeometry(0.15, 0.17, 0.3, 8)),
      lanternEmissiveMat,
      floatingLanternSpecs.length
    );
    scene.add(waterBaseInst, waterFlameInst);

    // =========================================================================
    // 8. ZONE 4 (z = -28..-40): CRYSTAL-CLEAR 3D FLOATING GOLD GALLERY CORRIDOR
    // =========================================================================
    const galleryFrames: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
    const safeGalleryUrls = (
      galleryPhotoUrls.length > 0
        ? galleryPhotoUrls
        : [world.plates.coverCard, world.plates.courtyard, world.plates.garden]
    ).slice(0, 3);

    const frameSlots: Array<[number, number, number, number]> = [
      [-1.55, 2.35, -29.8, 0.28],
      [1.55, 2.4, -34.2, -0.28],
      [-1.35, 2.35, -38.6, 0.22],
    ];
    safeGalleryUrls.forEach((url, idx) => {
      const slot = frameSlots[idx % frameSlots.length];
      const fg = new THREE.Group();
      fg.position.set(slot[0], slot[1], slot[2]);
      fg.rotation.y = slot[3];

      const goldFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.48, 3.1, 0.15)),
        goldMat
      );
      fg.add(goldFrame);

      const matte = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.26, 2.88, 0.165)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xfbf7ef,
            roughness: 0.72,
          })
        )
      );
      fg.add(matte);

      const pTex = loadTex(url);
      const photo = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(2.02, 2.6)),
        trackMat(
          new THREE.MeshStandardMaterial({
            map: pTex,
            roughness: 0.35,
            emissive: 0xffffff,
            emissiveMap: pTex,
            emissiveIntensity: 0.22,
          })
        )
      );
      photo.position.z = 0.09;
      fg.add(photo);

      scene.add(fg);
      galleryFrames.push({ group: fg, baseY: slot[1], phase: idx * 1.4 });
    });

    // =========================================================================
    // 9. 320 REAL 3D GPU SPARKLES & PETAL PARTICLES
    // =========================================================================
    const particleCount = isPortrait ? 200 : 320;
    const pPositions = new Float32Array(particleCount * 3);
    const pSpeeds = new Float32Array(particleCount);
    const pPhases = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const s = (i + 1) * 1.6180339;
      pPositions[i * 3] = (((s * 43.1) % 1) - 0.5) * 20;
      pPositions[i * 3 + 1] = ((s * 29.7) % 1) * 12 + 0.3;
      pPositions[i * 3 + 2] = 22 - ((s * 67.3) % 1) * 76;
      pSpeeds[i] = 0.28 + ((s * 17.9) % 1) * 0.62;
      pPhases[i] = (s * 19.3) % (Math.PI * 2);
    }

    const pGeo = trackGeo(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = trackMat(
      new THREE.PointsMaterial({
        size: world.particleKind === 'twilight_lantern' ? 0.58 : 0.4,
        map: glowSpriteTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(new THREE.Points(pGeo, pMat));

    // =========================================================================
    // 10. EXACT T-LOCKED 3D CAMERA KEYFRAMES
    // =========================================================================
    const keyframes: CameraKeyframe[] = [
      { t: 0.0, pos: [0.0, 2.35, 22.8], look: [0.0, 2.1, 4.0] },
      { t: 0.14, pos: [0.0, 2.25, 13.8], look: [0.0, 1.95, -1.2] },
      { t: 0.24, pos: [-2.15, 2.15, 5.2], look: [0.0, 1.9, -1.2] },
      { t: 0.35, pos: [2.15, 2.15, 4.4], look: [0.0, 1.9, -1.2] },
      { t: 0.47, pos: [-0.35, 2.05, -2.9], look: [-2.05, 1.75, -8.8] },
      {
        t: 0.58,
        pos: showSecondProfile ? [0.35, 2.05, -7.3] : [0.0, 2.1, -3.4],
        look: showSecondProfile ? [2.05, 1.75, -13.2] : [-2.05, 1.75, -8.8],
      },
      { t: 0.71, pos: [0.0, 3.35, -16.8], look: [0.0, 1.95, -25.5] },
      { t: 0.81, pos: [0.45, 2.35, -24.2], look: [-1.55, 2.35, -29.8] },
      { t: 0.87, pos: [-0.45, 2.4, -28.6], look: [1.55, 2.4, -34.2] },
      { t: 0.92, pos: [0.35, 2.35, -33.2], look: [-1.35, 2.35, -38.6] },
      { t: 1.0, pos: [0.0, 3.05, -42.5], look: [0.0, 4.6, -58.0] },
    ];

    const tmpPos = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const smoothOrbit = { x: 0, y: 0 };

    const handleResize = () => {
      if (!renderer || !container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.fov = h > w ? 52 : 44;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    const readyTimer = window.setTimeout(() => onReady?.(), 450);

    let rafId = 0;
    let yieldTimer = 0;
    let disposed = false;
    let firedReady = false;
    let lastClockMs = performance.now();
    const startClockMs = lastClockMs;

    const scheduleNextFrame = (frameCostMs: number) => {
      if (disposed) return;
      if (frameCostMs > 75) {
        // Yield a slice to browser UI/scroll/click handlers on slow software WebGL or low-end devices
        yieldTimer = window.setTimeout(() => {
          if (!disposed) rafId = window.requestAnimationFrame(animate);
        }, 28);
      } else {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const animate = () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') {
        scheduleNextFrame(100);
        return;
      }

      const frameStartMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (frameStartMs - lastClockMs) / 1000));
      lastClockMs = frameStartMs;
      const elapsed = (frameStartMs - startClockMs) / 1000;
      const t = Math.max(0, Math.min(1, progressRef.current));

      sampleCameraKeyframes(keyframes, t, tmpPos, tmpLook);

      const targetOx = orbitRef.current.x;
      const targetOy = orbitRef.current.y;
      smoothOrbit.x += (targetOx - smoothOrbit.x) * Math.min(1, dt * 6);
      smoothOrbit.y += (targetOy - smoothOrbit.y) * Math.min(1, dt * 6);

      const breathX = Math.sin(elapsed * 0.65) * 0.1;
      const breathY = Math.cos(elapsed * 0.48) * 0.05;

      camera.position.set(
        tmpPos.x + smoothOrbit.x * 1.15 + breathX,
        tmpPos.y + smoothOrbit.y * 0.55 + breathY,
        tmpPos.z
      );
      camera.lookAt(
        tmpLook.x - smoothOrbit.x * 0.35,
        tmpLook.y - smoothOrbit.y * 0.25,
        tmpLook.z
      );

      // Keep each scene zone clean (no background photobombing!)
      daisGroup.visible = t < 0.44;
      groomAlcove.visible = t >= 0.37 && t < 0.68;
      if (brideAlcove) {
        brideAlcove.visible = t >= 0.49 && t < 0.72;
      }

      const courtFade = 1 - smooth01((t - 0.58) / 0.08);
      sanctuaryBackdropMat.opacity = 0.72 * courtFade;
      sanctuaryBackdrop.visible = courtFade > 0.02;
      if (gununganHeirloom) {
        gununganHeirloom.visible = courtFade > 0.02;
        gununganHeirloom.position.y = 3.9 + Math.sin(elapsed * 0.9) * 0.08;
      }
      if (mandalaMedallion) {
        mandalaMedallion.visible = courtFade > 0.02;
        mandalaMedallion.rotation.z = elapsed * 0.12;
      }

      // Gentle billboard-assist on 2.5D couple
      const coupleYaw = Math.atan2(
        camera.position.x - daisGroup.position.x,
        Math.max(1.5, camera.position.z - daisGroup.position.z)
      );
      couplePlane.rotation.y = THREE.MathUtils.clamp(coupleYaw * 0.38, -0.35, 0.35);

      swingingLanterns.forEach((l, i) => {
        l.rotation.z = Math.sin(elapsed * 1.1 + i * 1.6) * 0.045;
      });

      chandeliers.forEach((ch) => {
        ch.mesh.rotation.z = Math.sin(elapsed * 0.7 + ch.phase) * 0.022;
      });

      candleFlames.forEach((cf, i) => {
        const flick = 0.86 + 0.28 * Math.sin(elapsed * 11.5 + cf.phase) * Math.cos(elapsed * 7.2 + cf.phase);
        instDummy.position.set(cf.pos[0], cf.pos[1], cf.pos[2]);
        instDummy.scale.set(1, flick, 1);
        instDummy.rotation.set(0, 0, 0);
        instDummy.updateMatrix();
        candleFlameInst.setMatrixAt(i, instDummy.matrix);
      });
      candleFlameInst.instanceMatrix.needsUpdate = true;

      floatingLanternSpecs.forEach((fl, i) => {
        const ly = fl.baseY + Math.sin(elapsed * 1.4 + fl.phase) * 0.038;
        const ry = elapsed * 0.15 + fl.phase;
        instDummy.position.set(fl.x, ly, fl.z);
        instDummy.scale.set(1, 1, 1);
        instDummy.rotation.set(0, ry, 0);
        instDummy.updateMatrix();
        waterBaseInst.setMatrixAt(i, instDummy.matrix);
        instDummy.position.set(fl.x, ly + 0.18, fl.z);
        instDummy.updateMatrix();
        waterFlameInst.setMatrixAt(i, instDummy.matrix);
      });
      waterBaseInst.instanceMatrix.needsUpdate = true;
      waterFlameInst.instanceMatrix.needsUpdate = true;

      // Animate flock of 6 soaring white doves
      flyingDoves.forEach((d, idx) => {
        const a = elapsed * d.sp * d.dir + d.ph;
        const nx = Math.sin(a) * d.rx;
        const nzPos = d.cz + Math.cos(a * 0.85) * d.rz;
        const ny = d.y + Math.sin(a * 2.1 + idx) * 0.46;
        d.mesh.position.set(nx, ny, nzPos);
        d.mesh.rotation.y = Math.cos(a) * 0.45 * d.dir;
        d.mesh.rotation.z = Math.sin(a * 1.4) * 0.14;
        d.mesh.scale.y = 0.85 + Math.sin(elapsed * 6.0 + idx * 1.8) * 0.17;
      });

      // Animate swarm of 10 fluttering golden butterflies
      butterflies.forEach((bf, idx) => {
        const a = elapsed * 0.95 + bf.phase;
        bf.mesh.position.set(
          bf.cx + Math.sin(a) * bf.rx,
          bf.cy + Math.sin(a * 1.8) * bf.ry,
          bf.cz + Math.cos(a * 0.7) * 0.55
        );
        bf.mesh.scale.x = 0.44 + 0.56 * Math.abs(Math.sin(elapsed * 7.4 + idx * 1.7));
        bf.mesh.rotation.y = Math.sin(a) * 0.55;
      });

      // Animate 26 rising golden sky lanterns
      skyLanterns.forEach((sl) => {
        sl.y += sl.speed * dt;
        if (sl.y > 14.5) sl.y = 1.6;
        sl.mesh.position.set(
          sl.baseX + Math.sin(elapsed * 0.55 + sl.phase) * 0.55,
          sl.y,
          sl.baseZ + Math.cos(elapsed * 0.45 + sl.phase) * 0.35
        );
      });

      galleryFrames.forEach((gf) => {
        gf.group.position.y = gf.baseY + Math.sin(elapsed * 1.05 + gf.phase) * 0.07;
      });

      const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      const isRising = world.particleKind === 'twilight_lantern';
      for (let i = 0; i < particleCount; i++) {
        let py = posAttr.getY(i);
        let px = posAttr.getX(i);
        py += (isRising ? 1 : -0.45) * pSpeeds[i] * dt;
        px += Math.sin(elapsed * 0.8 + pPhases[i]) * 0.18 * dt;
        if (isRising && py > 12.5) py = 0.2;
        if (!isRising && py < 0.2) py = 12.0;
        posAttr.setXY(i, px, py);
      }
      posAttr.needsUpdate = true;

      waterMat.roughness = 0.09 + Math.sin(elapsed * 1.3) * 0.03;

      // Single-pass 60-FPS ACES render with real 3D Volumetric God-Rays & Additive Bloom Halos!
      renderer!.render(scene, camera);
      if (!firedReady) {
        firedReady = true;
        onReady?.();
      }
      scheduleNextFrame(performance.now() - frameStartMs);
    };

    // Defer first WebGL frame to next animation tick so React click & modal open remain instantaneous!
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.clearTimeout(readyTimer);
      window.clearTimeout(yieldTimer);
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer?.dispose();
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    world,
    coupleCutoutUrl,
    groomStandeeUrl,
    groomIsCutout,
    brideStandeeUrl,
    brideIsCutout,
    showSecondProfile,
    galleryKey,
    onReady,
    progressRef,
    orbitRef,
  ]);

  if (webglFailed) {
    return (
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${world.plates.courtyard})` }}
      />
    );
  }

  return <div ref={hostRef} className="absolute inset-0 w-full h-full" />;
};
