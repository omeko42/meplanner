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
  grad.addColorStop(0, 'rgba(0,0,0,0.66)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createMarbleTileTexture(baseHex: number, trimHex: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const trim = new THREE.Color(trimHex);

  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural stone veining
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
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

  // Geometric inlaid gold marble diamond border
  ctx.strokeStyle = `rgba(${Math.round(trim.r * 255)}, ${Math.round(trim.g * 255)}, ${Math.round(trim.b * 255)}, 0.30)`;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.beginPath();
  ctx.moveTo(size / 2, 10);
  ctx.lineTo(size - 10, size / 2);
  ctx.lineTo(size / 2, size - 10);
  ctx.lineTo(10, size / 2);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 26);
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.fogColor);
    scene.fog = new THREE.FogExp2(pal.fogColor, pal.fogDensity);

    const isPortrait = height > width;
    const camera = new THREE.PerspectiveCamera(
      isPortrait ? 52 : 44,
      width / height,
      0.1,
      165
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
    const loadTex = (url: string, onLoadAspect?: (aspect: number, tex: THREE.Texture) => void) => {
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
    textures.push(softEdgeAlphaTex);

    // =========================================================================
    // 1. ARCHITECTURAL LIGHTING
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, 1.4);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(pal.keyLightColor, pal.keyLightIntensity);
    keyLight.position.set(10, 18, 16);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(pal.lanternColor, 0.95);
    rimLight.position.set(-8, 10, -28);
    scene.add(rimLight);

    const lightPositions: Array<[number, number, number, number, number]> = [
      [0, 4.4, 15.0, 2.2, 16], // Entrance Gate
      [0, 3.8, -0.5, 2.9, 18], // Couple 2.5D Dais
      [-2.4, 3.1, -8.5, 2.2, 12], // Groom 2.5D Alcove
      [2.4, 3.1, -13.0, 2.2, 12], // Bride 2.5D Alcove
      [0, 4.8, -22.0, 2.6, 22], // Water Pavilion
      [-1.8, 3.4, -29.5, 2.4, 14], // 3D Gallery Frame 1 Spotlight
      [1.8, 3.4, -34.0, 2.4, 14], // 3D Gallery Frame 2 Spotlight
      [-1.5, 3.4, -38.5, 2.4, 14], // 3D Gallery Frame 3 Spotlight
    ];
    lightPositions.forEach(([lx, ly, lz, intensity, distance]) => {
      const pl = new THREE.PointLight(pal.lanternColor, intensity, distance, 1.4);
      pl.position.set(lx, ly, lz);
      scene.add(pl);
    });

    // =========================================================================
    // 2. PANORAMIC 3D HORIZON DOME + CEREMONIAL WALKWAY + REFLECTIVE WATER
    // =========================================================================
    const horizonTex = loadTex(world.plates.horizon);
    horizonTex.wrapS = THREE.RepeatWrapping;
    horizonTex.repeat.set(3, 1);
    const skyCyl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(68, 68, 52, 36, 1, true)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: horizonTex,
          side: THREE.BackSide,
          fog: false,
        })
      )
    );
    skyCyl.position.set(0, 11, -14);
    scene.add(skyCyl);

    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.waterColor,
        roughness: 0.11,
        metalness: 0.74,
      })
    );
    const waterPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(82, 118)),
      waterMat
    );
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.set(0, -0.18, -18);
    scene.add(waterPlane);

    const floorTex = createMarbleTileTexture(pal.floorColor, pal.trimColor);
    textures.push(floorTex);
    const walkway = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.6, 0.24, 86)),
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
        roughness: 0.24,
        metalness: 0.84,
      })
    );
    const pillarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.pillarColor,
        roughness: 0.44,
        metalness: 0.18,
      })
    );
    const lanternEmissiveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff6dc,
        emissive: pal.lanternColor,
        emissiveIntensity: 2.3,
        roughness: 0.2,
      })
    );

    [-2.85, 2.85].forEach((cx) => {
      const curb = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.16, 0.16, 86)),
        goldMat
      );
      curb.position.set(cx, 0.04, -16);
      scene.add(curb);
    });

    // =========================================================================
    // 3. ZONE 1 (z = +15.2): MONUMENTAL 3D ENTRANCE GATE ARCHWAY (SEATED FLUSH)
    // =========================================================================
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, 15.2);
    scene.add(gateGroup);

    const gateTex = loadTex(world.plates.gateAlpha);
    const gatePortalMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(8.2, 11.4)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: gateTex,
          transparent: true,
          alphaTest: 0.12,
          roughness: 0.55,
          metalness: 0.14,
          side: THREE.DoubleSide,
        })
      )
    );
    // Seated flush with the marble floor so zero dark horizontal step appears!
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
    // 4. ZONE 2 (z = +10.6..-16.2): REAL 3D ARCHITECTURAL COLONNADE + ROOF
    // =========================================================================
    const colGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 7.2, 14));
    const colBaseGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.46, 0.92));
    const colCapGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.3, 0.36, 12));
    const floorOrbGeo = trackGeo(new THREE.SphereGeometry(0.13, 10, 10));
    const floorPedGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.44, 10));

    const zCols = [10.6, 6.2, 1.8, -2.6, -7.0, -11.4, -15.8];
    zCols.forEach((cz) => {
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

        const lx = cx > 0 ? 2.58 : -2.58;
        const ped = new THREE.Mesh(floorPedGeo, pillarMat);
        ped.position.set(lx, 0.22, cz);
        scene.add(ped);

        const orb = new THREE.Mesh(floorOrbGeo, lanternEmissiveMat);
        orb.position.set(lx, 0.56, cz);
        scene.add(orb);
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
    });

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
        trackGeo(new THREE.CylinderGeometry(4.25, 4.25, 29, 24, 1, true, 0, Math.PI)),
        trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0xeffaf1,
            transparent: true,
            opacity: 0.14,
            roughness: 0.12,
            metalness: 0.1,
            side: THREE.DoubleSide,
          })
        )
      );
      glassVault.rotation.x = Math.PI / 2;
      glassVault.rotation.z = Math.PI / 2;
      glassVault.position.set(0, 7.4, -2.6);
      scene.add(glassVault);
    }

    // Soft-feathered Courtyard Sanctuary Vista (fades out cleanly before Water Pavilion!)
    const courtyardTex = loadTex(world.plates.courtyard);
    const sanctuaryBackdropMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: courtyardTex,
        alphaMap: softEdgeAlphaTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        roughness: 0.85,
      })
    );
    const sanctuaryBackdrop = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(18, 16)),
      sanctuaryBackdropMat
    );
    sanctuaryBackdrop.position.set(0, 6.2, -16.8);
    scene.add(sanctuaryBackdrop);

    // =========================================================================
    // 4B. LIVING 3D PREFABS: SACRED CARVED GUNUNGAN, SURYA MANDALA,
    //     SOARING WHITE DOVES & FLUTTERING GOLDEN BUTTERFLIES!
    // =========================================================================
    let gununganHeirloom: THREE.Mesh | null = null;
    if (world.id === 'PENDOPO_NUSANTARA') {
      const gunTex = loadTex('/media/prefabs/gunungan-front.webp');
      gununganHeirloom = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(3.4, 6.8)),
        trackMat(
          new THREE.MeshStandardMaterial({
            map: gunTex,
            transparent: true,
            alphaTest: 0.14,
            roughness: 0.36,
            metalness: 0.42,
            emissive: 0xffe0a0,
            emissiveMap: gunTex,
            emissiveIntensity: 0.25,
            side: THREE.DoubleSide,
          })
        )
      );
      gununganHeirloom.position.set(0, 3.85, -15.9);
      scene.add(gununganHeirloom);
    }

    let mandalaMedallion: THREE.Mesh | null = null;
    if (world.id === 'PENDOPO_NUSANTARA' || world.id === 'STARLIGHT_PAVILION') {
      const manTex = loadTex('/media/prefabs/mandala-surya.webp');
      mandalaMedallion = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(5.8, 5.8)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: manTex,
            transparent: true,
            opacity: world.id === 'STARLIGHT_PAVILION' ? 0.34 : 0.26,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      mandalaMedallion.position.set(0, 5.6, -16.1);
      scene.add(mandalaMedallion);
    }

    // Photorealistic 3D Soaring Snow-White Doves circling gracefully through all 3 worlds!
    const dove1Tex = loadTex('/media/prefabs/dove-flight-1.webp');
    const dove2Tex = loadTex('/media/prefabs/dove-flight-2.webp');
    const flyingDoves: Array<{
      mesh: THREE.Mesh;
      centerZ: number;
      baseY: number;
      radiusX: number;
      radiusZ: number;
      speed: number;
      phase: number;
      dir: number;
    }> = [
      {
        mesh: new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(1.55, 1.15)),
          trackMat(
            new THREE.MeshStandardMaterial({
              map: dove1Tex,
              transparent: true,
              alphaTest: 0.14,
              roughness: 0.55,
              emissive: 0xffffff,
              emissiveMap: dove1Tex,
              emissiveIntensity: 0.28,
              side: THREE.DoubleSide,
            })
          )
        ),
        centerZ: 5.5,
        baseY: 5.1,
        radiusX: 3.1,
        radiusZ: 5.0,
        speed: 0.42,
        phase: 0.4,
        dir: 1,
      },
      {
        mesh: new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(1.4, 1.05)),
          trackMat(
            new THREE.MeshStandardMaterial({
              map: dove2Tex,
              transparent: true,
              alphaTest: 0.14,
              roughness: 0.55,
              emissive: 0xffffff,
              emissiveMap: dove2Tex,
              emissiveIntensity: 0.28,
              side: THREE.DoubleSide,
            })
          )
        ),
        centerZ: -21.5,
        baseY: 5.4,
        radiusX: 4.0,
        radiusZ: 5.8,
        speed: 0.36,
        phase: 2.6,
        dir: -1,
      },
    ];
    flyingDoves.forEach((d) => scene.add(d.mesh));

    // Delicate 3D Iridescent Golden Butterflies orbiting the 2.5D Floral Clusters & Couple Dais!
    const bflyTex = loadTex('/media/prefabs/butterfly-gold.webp');
    const butterflies: Array<{
      mesh: THREE.Mesh;
      cx: number;
      cy: number;
      cz: number;
      rx: number;
      ry: number;
      phase: number;
    }> = [];
    if (world.id !== 'STARLIGHT_PAVILION') {
      const bSlots: Array<[number, number, number, number]> = [
        [-1.8, 1.55, 1.1, 0.2],
        [1.9, 1.7, 0.6, 2.3],
        [0.4, 2.6, -0.3, 4.1],
      ];
      bSlots.forEach(([bx, by, bz, ph]) => {
        const bm = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.46, 0.46)),
          trackMat(
            new THREE.MeshStandardMaterial({
              map: bflyTex,
              transparent: true,
              alphaTest: 0.14,
              roughness: 0.35,
              emissive: 0xffe8a6,
              emissiveMap: bflyTex,
              emissiveIntensity: 0.35,
              side: THREE.DoubleSide,
            })
          )
        );
        bm.position.set(bx, by, bz);
        scene.add(bm);
        butterflies.push({ mesh: bm, cx: bx, cy: by, cz: bz, rx: 0.65, ry: 0.35, phase: ph });
      });
    }

    // =========================================================================
    // 5. THE 2.5D ALPHA-CUTOUT COUPLE STANDEE ON 3D CEREMONIAL DAIS (z = -1.2)
    // =========================================================================
    const shadowTex = createContactShadowTexture();
    textures.push(shadowTex);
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
      trackGeo(new THREE.CylinderGeometry(2.15, 2.35, 0.24, 36)),
      pillarMat
    );
    daisBase.position.y = 0.12;
    daisGroup.add(daisBase);

    const daisRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.16, 0.045, 10, 48)),
      goldMat
    );
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 0.25;
    daisGroup.add(daisRing);

    const daisTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.9, 2.02, 0.14, 36)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: pal.floorColor,
          roughness: 0.22,
          metalness: 0.25,
        })
      )
    );
    daisTop.position.y = 0.31;
    daisGroup.add(daisTop);

    const coupleShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.5, 1.1)),
      shadowMat
    );
    coupleShadow.rotation.x = -Math.PI / 2;
    coupleShadow.position.set(0, 0.39, 0.02);
    daisGroup.add(coupleShadow);

    const glowSpriteTex = createGlowSpriteTexture(world.particleColors);
    textures.push(glowSpriteTex);
    const coupleHalo = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(4.8, 4.8)),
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
    coupleHalo.position.set(0, 2.2, -0.55);
    daisGroup.add(coupleHalo);

    const coupleHeight = 3.15;
    const coupleMat = trackMat(
      new THREE.MeshStandardMaterial({
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.62,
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

    // Multi-Depth 2.5D Floral Clusters (foreground & midground parallax)
    const floralTex = loadTex(world.plates.floralCluster);
    const floralMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floralTex,
        transparent: true,
        alphaTest: 0.14,
        roughness: 0.68,
        side: THREE.DoubleSide,
      })
    );
    const floralPlacements: Array<[number, number, number, number, number]> = [
      [-2.15, 0.82, 1.65, 2.35, 0.22],
      [2.15, 0.8, 1.35, 2.3, -0.22],
      [-2.85, 0.95, -3.5, 2.6, 0.34],
      [2.85, 0.95, -3.5, 2.6, -0.34],
      [-2.4, 0.78, 13.8, 2.45, 0.18],
      [2.4, 0.78, 13.8, 2.45, -0.18],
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
    //    (Hidden until camera passes Couple Dais so they NEVER photobomb behind!)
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
      g.visible = false; // Revealed smoothly once t >= 0.36!
      scene.add(g);

      const ped = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(1.1, 1.24, 0.26, 28)),
        pillarMat
      );
      ped.position.y = 0.13;
      g.add(ped);

      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(1.12, 0.035, 8, 36)),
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
            roughness: 0.62,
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
        trackGeo(new THREE.PlaneGeometry(3.3, 3.3)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: glowSpriteTex,
            transparent: true,
            opacity: 0.32,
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
    // 7. ZONE 3 (z = -18..-26): 3D WATER PAVILION & FLANKING GARDEN VISTAS
    //    (Placed cleanly OUTSIDE the aisle so NOTHING ever slices through Gallery!)
    // =========================================================================
    const gardenTex = loadTex(world.plates.garden);
    const gardenWingMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: gardenTex,
        alphaMap: softEdgeAlphaTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        roughness: 0.8,
        side: THREE.DoubleSide,
      })
    );
    // Flanking left & right angled scenic garden walls framing the Water Pavilion
    [-8.6, 8.6].forEach((wx) => {
      const wing = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(14, 12.5)),
        gardenWingMat
      );
      wing.position.set(wx, 5.2, -23.5);
      wing.rotation.y = wx < 0 ? 0.52 : -0.52;
      scene.add(wing);
    });

    // Floating Water Lanterns gently bobbing on the flanking pools
    const floatingLanterns: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (3.6 + ((i * 1.73) % 4.6));
      const lz = -17.0 - i * 1.15;
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.08, 8)),
        goldMat
      );
      g.add(base);
      const flame = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 8)),
        lanternEmissiveMat
      );
      flame.position.y = 0.18;
      g.add(flame);
      g.position.set(lx, -0.06, lz);
      scene.add(g);
      floatingLanterns.push({ mesh: g, baseY: -0.06, phase: i * 0.9 });
    }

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

      // Beveled Metallic Gold 3D Gallery Frame
      const goldFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.48, 3.1, 0.15)),
        goldMat
      );
      fg.add(goldFrame);

      // Cream Museum Matte Pass-Partout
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

      // Crisp Full-Contrast Gallery Photograph (emissive boost keeps colors vibrant!)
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
    // 9. 320 REAL 3D GPU PARTICLES (PETALS / SUNBEAM DUST / RISING LANTERNS)
    // =========================================================================
    const particleCount = isPortrait ? 200 : 320;
    const pPositions = new Float32Array(particleCount * 3);
    const pSpeeds = new Float32Array(particleCount);
    const pPhases = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const s = (i + 1) * 1.6180339;
      pPositions[i * 3] = (((s * 43.1) % 1) - 0.5) * 18;
      pPositions[i * 3 + 1] = ((s * 29.7) % 1) * 11 + 0.3;
      pPositions[i * 3 + 2] = 20 - ((s * 67.3) % 1) * 72;
      pSpeeds[i] = 0.25 + ((s * 17.9) % 1) * 0.55;
      pPhases[i] = (s * 19.3) % (Math.PI * 2);
    }

    const pGeo = trackGeo(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = trackMat(
      new THREE.PointsMaterial({
        size: world.particleKind === 'twilight_lantern' ? 0.52 : 0.34,
        map: glowSpriteTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const particlesPoints = new THREE.Points(pGeo, pMat);
    scene.add(particlesPoints);

    // =========================================================================
    // 10. EXACT T-LOCKED 3D CAMERA KEYFRAMES (100% SYNCED TO EVERY CHAPTER!)
    // =========================================================================
    const keyframes: CameraKeyframe[] = [
      { t: 0.0, pos: [0.0, 2.35, 22.8], look: [0.0, 2.1, 4.0] }, // Gate Opening
      { t: 0.14, pos: [0.0, 2.25, 13.8], look: [0.0, 1.95, -1.2] }, // Flying THROUGH 3D Gate!
      { t: 0.24, pos: [-2.15, 2.15, 5.2], look: [0.0, 1.9, -1.2] }, // 2.5D Couple Orbit Left
      { t: 0.35, pos: [2.15, 2.15, 4.4], look: [0.0, 1.9, -1.2] }, // 2.5D Couple Orbit Right (head-to-toe!)
      { t: 0.47, pos: [-0.35, 2.05, -2.9], look: [-2.05, 1.75, -8.8] }, // Groom 2.5D DEAD CENTER!
      {
        t: 0.58,
        pos: showSecondProfile ? [0.35, 2.05, -7.3] : [0.0, 2.1, -3.4],
        look: showSecondProfile ? [2.05, 1.75, -13.2] : [-2.05, 1.75, -8.8],
      }, // Bride 2.5D DEAD CENTER!
      { t: 0.71, pos: [0.0, 3.35, -16.8], look: [0.0, 1.95, -25.5] }, // 3D Water Pavilion & Schedule
      { t: 0.81, pos: [0.45, 2.35, -24.2], look: [-1.55, 2.35, -29.8] }, // 3D Gold Gallery Frame 1!
      { t: 0.87, pos: [-0.45, 2.4, -28.6], look: [1.55, 2.4, -34.2] }, // 3D Gold Gallery Frame 2!
      { t: 0.92, pos: [0.35, 2.35, -33.2], look: [-1.35, 2.35, -38.6] }, // 3D Gold Gallery Frame 3!
      { t: 1.0, pos: [0.0, 3.05, -42.5], look: [0.0, 4.6, -58.0] }, // Sanctuary Horizon Finale!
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

    const readyTimer = window.setTimeout(() => onReady?.(), 500);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      if (document.visibilityState === 'hidden') return;

      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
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
      // Fade courtyard backdrop + Gunungan/Mandala out smoothly as camera leaves colonnade
      const courtFade = 1 - smooth01((t - 0.58) / 0.08);
      sanctuaryBackdropMat.opacity = 0.65 * courtFade;
      sanctuaryBackdrop.visible = courtFade > 0.02;
      if (gununganHeirloom) {
        gununganHeirloom.visible = courtFade > 0.02;
        gununganHeirloom.position.y = 3.85 + Math.sin(elapsed * 0.9) * 0.08;
      }
      if (mandalaMedallion) {
        mandalaMedallion.visible = courtFade > 0.02;
        mandalaMedallion.rotation.z = elapsed * 0.12;
      }

      // Animate 3D soaring white doves along sweeping figure-8 aerial curves!
      flyingDoves.forEach((d, idx) => {
        const a = elapsed * d.speed * d.dir + d.phase;
        const nx = Math.sin(a) * d.radiusX;
        const nzPos = d.centerZ + Math.cos(a * 0.85) * d.radiusZ;
        const ny = d.baseY + Math.sin(a * 2.1 + idx) * 0.45;
        d.mesh.position.set(nx, ny, nzPos);
        d.mesh.rotation.y = Math.cos(a) * 0.45 * d.dir;
        d.mesh.rotation.z = Math.sin(a * 1.4) * 0.14;
        d.mesh.scale.y = 0.86 + Math.sin(elapsed * 5.8 + idx * 2) * 0.16;
      });

      // Animate 3D fluttering golden butterflies around couple & florals!
      butterflies.forEach((bf, idx) => {
        const a = elapsed * 0.9 + bf.phase;
        bf.mesh.position.set(
          bf.cx + Math.sin(a) * bf.rx,
          bf.cy + Math.sin(a * 1.8) * bf.ry,
          bf.cz + Math.cos(a * 0.7) * 0.55
        );
        bf.mesh.scale.x = 0.48 + 0.52 * Math.abs(Math.sin(elapsed * 7.2 + idx * 1.7));
        bf.mesh.rotation.y = Math.sin(a) * 0.55;
      });

      // Gentle billboard-assist on 2.5D couple so they subtly face the orbiting camera
      const coupleYaw = Math.atan2(
        camera.position.x - daisGroup.position.x,
        Math.max(1.5, camera.position.z - daisGroup.position.z)
      );
      couplePlane.rotation.y = THREE.MathUtils.clamp(coupleYaw * 0.38, -0.35, 0.35);

      swingingLanterns.forEach((l, i) => {
        l.rotation.z = Math.sin(elapsed * 1.1 + i * 1.6) * 0.045;
      });

      floatingLanterns.forEach((fl) => {
        fl.mesh.position.y = fl.baseY + Math.sin(elapsed * 1.4 + fl.phase) * 0.035;
        fl.mesh.rotation.y = elapsed * 0.15 + fl.phase;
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
        if (isRising && py > 12) py = 0.2;
        if (!isRising && py < 0.2) py = 11.5;
        posAttr.setXY(i, px, py);
      }
      posAttr.needsUpdate = true;

      waterMat.roughness = 0.1 + Math.sin(elapsed * 1.3) * 0.03;

      renderer!.render(scene, camera);
    };

    animate();

    return () => {
      window.clearTimeout(readyTimer);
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
