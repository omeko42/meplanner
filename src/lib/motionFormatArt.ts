/**
 * MotionFormat v3 Procedural Canvas 2D Art Engines for MEPlan
 *
 * Authentic ports of:
 * 1. `assets/gaya/wayang/scene.html` — Sunggingan 4-step shaded Gunungan (Kayon)
 *    front (`GUN_DEPAN`) & flame back (`GUN_BELAKANG`) with real `destination-out`
 *    openwork tatahan cutouts, Batik Parang bands, & flickering Blencong oil-lamp light.
 * 2. `assets/gaya/kertas-malam/scene.html` — Torn-edge paper craft (`sobek`),
 *    white paper fiber rim (`#EEE6D2`), 8fps stop-motion `boil`, paper crescent moon,
 *    and shooting stars.
 */

import { nz, rng } from '@/lib/motionFormatEngine';

const PI = Math.PI;
const TAU = PI * 2;

/* ========================================================================== */
/* 0. PHOTOREALISTIC MUSEUM-GRADE PREFAB BITMAP CACHE (Muse 2.0 + rembg)      */
/* ========================================================================== */

const PREFAB_PATHS = {
  gununganFront: '/media/prefabs/gunungan-front.webp',
  gununganBack: '/media/prefabs/gunungan-back.webp',
  mandalaSurya: '/media/prefabs/mandala-surya.webp',
  dove1: '/media/prefabs/dove-flight-1.webp',
  dove2: '/media/prefabs/dove-flight-2.webp',
  butterflyGold: '/media/prefabs/butterfly-gold.webp',
  waxSeal: '/media/prefabs/wax-seal-crest.webp',
} as const;

type PrefabKey = keyof typeof PREFAB_PATHS;

const prefabImgCache: Partial<Record<PrefabKey, HTMLImageElement>> = {};
const prefabImgReady: Partial<Record<PrefabKey, boolean>> = {};

function getPrefabImg(key: PrefabKey): HTMLImageElement | null {
  if (typeof window === 'undefined') return null;
  const existing = prefabImgCache[key];
  if (existing) {
    return prefabImgReady[key] && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    prefabImgReady[key] = true;
  };
  img.onerror = () => {
    prefabImgReady[key] = false;
  };
  img.src = PREFAB_PATHS[key];
  prefabImgCache[key] = img;
  return null;
}

export function preloadMotionPrefabs(keys?: PrefabKey[]): void {
  const list = keys || (Object.keys(PREFAB_PATHS) as PrefabKey[]);
  list.forEach((k) => {
    getPrefabImg(k);
  });
}

/** Gently glides photorealistic white doves & golden butterflies across Cover/Opening skies */
export function drawSoaringDovesAndButterflies(
  c: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  mode: 'doves' | 'butterflies' | 'both' = 'both',
  alpha = 0.72
) {
  if (alpha <= 0.01) return;

  if (mode === 'doves' || mode === 'both') {
    const dove1 = getPrefabImg('dove1');
    const dove2 = getPrefabImg('dove2');
    if (dove1) {
      const cycle = (t * 0.055 + 0.18) % 1;
      const x = -90 + cycle * (W + 180);
      const y = H * 0.17 - Math.sin(cycle * PI) * H * 0.07 + Math.sin(t * 2.4) * 7;
      const wingBob = 0.92 + Math.sin(t * 5.2) * 0.09;
      const baseW = Math.min(82, Math.max(52, W * 0.075));
      const baseH = baseW * (dove1.naturalHeight / Math.max(1, dove1.naturalWidth));
      const edgeFade = Math.sin(cycle * PI);

      c.save();
      c.globalAlpha = alpha * edgeFade * 0.88;
      c.translate(x, y);
      c.rotate(-0.08 + Math.cos(t * 2.4) * 0.05);
      c.scale(1, wingBob);
      c.drawImage(dove1, -baseW / 2, -baseH / 2, baseW, baseH);
      c.restore();
    }
    if (dove2) {
      const cycle = (t * 0.048 + 0.64) % 1;
      const x = W + 90 - cycle * (W + 180);
      const y = H * 0.24 - Math.sin(cycle * PI) * H * 0.06 + Math.cos(t * 2.1) * 6;
      const wingBob = 0.92 + Math.cos(t * 4.8) * 0.08;
      const baseW = Math.min(72, Math.max(46, W * 0.065));
      const baseH = baseW * (dove2.naturalHeight / Math.max(1, dove2.naturalWidth));
      const edgeFade = Math.sin(cycle * PI);

      c.save();
      c.globalAlpha = alpha * edgeFade * 0.78;
      c.translate(x, y);
      c.rotate(0.06 + Math.sin(t * 2.1) * 0.04);
      c.scale(1, wingBob);
      c.drawImage(dove2, -baseW / 2, -baseH / 2, baseW, baseH);
      c.restore();
    }
  }

  if (mode === 'butterflies' || mode === 'both') {
    const bfly = getPrefabImg('butterflyGold');
    if (bfly) {
      for (let i = 0; i < 2; i++) {
        const phase = t * (0.36 + i * 0.11) + i * 2.7;
        const bx = W * (i === 0 ? 0.16 : 0.84) + Math.sin(phase) * Math.min(75, W * 0.09);
        const by = H * (i === 0 ? 0.34 : 0.62) + Math.cos(phase * 1.4) * 32;
        const flapX = 0.45 + 0.55 * Math.abs(Math.sin(t * 6.5 + i * 1.9));
        const sz = Math.min(34, Math.max(22, W * 0.035));
        c.save();
        c.globalAlpha = alpha * 0.85;
        c.translate(bx, by);
        c.rotate(Math.sin(phase) * 0.25);
        c.scale(flapX, 1);
        c.drawImage(bfly, -sz / 2, -sz / 2, sz, sz);
        c.restore();
      }
    }
  }
}

/* ========================================================================== */
/* 1. WAYANG GUNUNGAN (KAYON) PROCEDURAL ENGINE                               */
/* ========================================================================== */

const P_WAYANG = {
  tinta: '#1B0F09',
  emas: ['#FFF1BE', '#F2C95A', '#C8922A', '#7A5216'],
  merah: ['#F7906A', '#D8472D', '#A3271C', '#5E120C'],
  hijau: ['#8AD4A4', '#4B9B6E', '#256143'],
  hitam: ['#483428', '#2A1D15', '#120A06'],
  tembaga: ['#F7B977', '#C8773A'],
  gading: '#FAF0D6',
};

function sungLin(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colors: string[]
): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  const n = colors.length;
  colors.forEach((w, i) => {
    g.addColorStop(i / n, w);
    g.addColorStop(Math.min(1, (i + 1) / n - 0.002), w);
  });
  return g;
}

function sungRad(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r0: number,
  r1: number,
  colors: string[]
): CanvasGradient {
  const g = c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(r0 + 1, r1));
  const n = colors.length;
  colors.forEach((w, i) => {
    g.addColorStop(i / n, w);
    g.addColorStop(Math.min(1, (i + 1) / n - 0.002), w);
  });
  return g;
}

function jalur(
  c: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  close = true
) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  if (close) c.closePath();
}

function halus(
  c: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  close = true
) {
  const n = pts.length;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  const m = close ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const a = close || i > 0 ? p0 : p1;
    const d = close || i < n - 2 ? p3 : p2;
    c.bezierCurveTo(
      p1[0] + (p2[0] - a[0]) / 6,
      p1[1] + (p2[1] - a[1]) / 6,
      p2[0] - (d[0] - p1[0]) / 6,
      p2[1] - (d[1] - p1[1]) / 6,
      p2[0],
      p2[1]
    );
  }
  if (close) c.closePath();
}

function bez(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  n = 20
): Array<[number, number]> {
  const o: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const u = 1 - s;
    o.push([
      u * u * u * p0[0] +
        3 * u * u * s * p1[0] +
        3 * u * s * s * p2[0] +
        s * s * s * p3[0],
      u * u * u * p0[1] +
        3 * u * u * s * p1[1] +
        3 * u * s * s * p2[1] +
        s * s * s * p3[1],
    ]);
  }
  return o;
}

function garis(
  c: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  w: number,
  color: string | CanvasGradient
) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = w;
  c.strokeStyle = color;
  jalur(c, pts, false);
  c.stroke();
}

function tatah(c: CanvasRenderingContext2D, fn: () => void) {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  c.strokeStyle = '#000';
  fn();
  c.restore();
}

function bulat(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, Math.max(0.1, r), 0, TAU);
  c.fill();
}

function biji(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  a = 0
) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a, 0, TAU);
  c.fill();
}

function deret(
  c: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  jarak: number,
  r: number,
  bentuk?: 'biji'
) {
  let sisa = jarak * 0.5;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    let d = sisa;
    for (; d < L; d += jarak) {
      const x = a[0] + ((b[0] - a[0]) * d) / L;
      const y = a[1] + ((b[1] - a[1]) * d) / L;
      if (bentuk === 'biji') biji(c, x, y, r * 1.7, r * 0.75, an);
      else bulat(c, x, y, r);
    }
    sisa = d - L;
  }
}

function bentukGunungan(c: CanvasRenderingContext2D, k = 1) {
  const p = (x: number, y: number): [number, number] => [x * k, -550 + (y + 550) * k];
  c.beginPath();
  let q = p(0, -1100);
  c.moveTo(q[0], q[1]);
  const C = (a: [number, number], b: [number, number], d: [number, number]) => {
    const A = p(a[0], a[1]);
    const B = p(b[0], b[1]);
    const D = p(d[0], d[1]);
    c.bezierCurveTo(A[0], A[1], B[0], B[1], D[0], D[1]);
  };
  C([150, -930], [390, -660], [372, -400]);
  C([366, -230], [330, -130], [300, -70]);
  q = p(300, 0);
  c.lineTo(q[0], q[1]);
  q = p(-300, 0);
  c.lineTo(q[0], q[1]);
  q = p(-300, -70);
  c.lineTo(q[0], q[1]);
  C([-330, -130], [-366, -230], [-372, -400]);
  C([-390, -660], [-150, -930], [0, -1100]);
  c.closePath();
}

function cabangSpiral(arah: number, y0: number, pj: number, naik: number) {
  const s = arah;
  return bez(
    [0, y0],
    [s * pj * 0.45, y0 - naik * 1.2],
    [s * pj * 1.05, y0 - naik * 0.3],
    [s * pj * 0.82, y0 + naik * 0.25],
    16
  ).concat(
    bez(
      [s * pj * 0.82, y0 + naik * 0.25],
      [s * pj * 0.66, y0 + naik * 0.5],
      [s * pj * 0.56, y0 + naik * 0.05],
      [s * pj * 0.66, y0 - naik * 0.05],
      8
    ).slice(1)
  );
}

export interface CachedSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  ox: number;
  oy: number;
}

function buildSprite(
  w: number,
  h: number,
  ox: number,
  oy: number,
  fn: (c: CanvasRenderingContext2D) => void,
  sk = 1
): CachedSprite {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * sk);
  canvas.height = Math.ceil(h * sk);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(sk, sk);
    ctx.translate(ox, oy);
    fn(ctx);
  }
  return { canvas, w, h, ox, oy };
}

let cachedGunungan: {
  front: CachedSprite;
  back: CachedSprite;
} | null = null;

/**
 * Lazily paints and caches the authentic MotionFormat v3 Wayang Gunungan
 * (both ornate Pohon Hayat front & Golden Flame back with real destination-out tatahan).
 */
export function getGununganSprites(): {
  front: CachedSprite;
  back: CachedSprite;
} | null {
  if (typeof document === 'undefined') return null;
  if (cachedGunungan) return cachedGunungan;

  const P = P_WAYANG;
  const front = buildSprite(
    800,
    1160,
    400,
    1130,
    (c) => {
      // Layered sunggingan border: gold -> crimson flame -> royal indigo
      bentukGunungan(c, 1);
      c.fillStyle = sungLin(c, 0, -1100, 0, 0, P.emas);
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = P.tinta;
      c.stroke();

      bentukGunungan(c, 0.955);
      c.fillStyle = sungRad(c, 0, -420, 200, 760, [
        P.merah[1],
        P.merah[2],
        P.merah[3],
      ]);
      c.fill();

      bentukGunungan(c, 0.905);
      c.fillStyle = sungLin(c, 0, -1000, 0, -60, [
        '#2B3D6E',
        '#22325C',
        '#1A274A',
        '#121C38',
      ]);
      c.fill();

      // Genuine light-transmitting tatahan dot lattice
      tatah(c, () => {
        c.save();
        bentukGunungan(c, 0.89);
        c.clip();
        for (let y = -1060; y < 0; y += 28) {
          for (let x = -360; x < 360; x += 28) {
            const xx = x + (((y / 28) | 0) % 2 ? 14 : 0);
            if (Math.abs(xx) < 22 && y < -330) continue;
            bulat(c, xx, y, 3.6);
          }
        }
        c.restore();
      });

      // Outer flame border tatahan
      tatah(c, () => {
        c.save();
        bentukGunungan(c, 0.93);
        c.lineWidth = 7;
        c.setLineDash([3, 15]);
        c.lineCap = 'round';
        c.stroke();
        c.restore();
      });

      // Royal Gapura Kraton gate at the base
      c.fillStyle = sungLin(c, 0, -60, 0, 0, P.emas);
      c.fillRect(-300, -62, 600, 62);
      c.strokeStyle = P.tinta;
      c.lineWidth = 4;
      c.strokeRect(-300, -62, 600, 62);

      c.fillStyle = sungLin(c, -220, 0, 220, 0, [
        P.merah[2],
        P.merah[1],
        P.merah[1],
        P.merah[2],
      ]);
      jalur(c, [
        [-220, -62],
        [-220, -250],
        [220, -250],
        [220, -62],
      ]);
      c.fill();
      c.stroke();

      [
        [-260, -250],
        [-200, -300],
        [-140, -345],
      ].forEach(([x, y]) => {
        c.fillStyle = sungLin(c, 0, y - 30, 0, y, P.emas);
        jalur(c, [
          [x, y],
          [-x, y],
          [-x + 40, y - 45],
          [x - 40, y - 45],
        ]);
        c.fill();
        c.stroke();
      });

      c.fillStyle = sungLin(c, 0, -400, 0, -345, P.emas);
      jalur(c, [
        [-60, -390],
        [0, -440],
        [60, -390],
        [60, -370],
        [-60, -370],
      ]);
      c.fill();
      c.stroke();

      // Double golden Kraton doors
      c.fillStyle = '#120A06';
      jalur(c, [
        [-80, -62],
        [-80, -190],
        [0, -225],
        [80, -190],
        [80, -62],
      ]);
      c.fill();
      c.fillStyle = sungLin(c, -80, 0, 0, 0, P.emas);
      jalur(c, [
        [-74, -66],
        [-74, -186],
        [-6, -216],
        [-6, -66],
      ]);
      c.fill();
      c.fillStyle = sungLin(c, 80, 0, 0, 0, P.emas);
      jalur(c, [
        [74, -66],
        [74, -186],
        [6, -216],
        [6, -66],
      ]);
      c.fill();

      // Gapura tatahan perforations
      tatah(c, () => {
        [-150, -120, -90].forEach((y) => {
          for (let x = -200; x <= 200; x += 40) {
            if (Math.abs(x) > 90) bulat(c, x, y, 5.2);
          }
        });
        deret(c, [[-290, -30], [290, -30]], 24, 5);
        [-1, 1].forEach((s) => {
          bulat(c, s * 40, -150, 6);
          bulat(c, s * 40, -110, 6);
        });
      });

      // Pohon Hayat (Tree of Life) golden trunk
      c.strokeStyle = P.tinta;
      c.lineWidth = 34;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -440);
      c.lineTo(0, -1010);
      c.stroke();
      c.strokeStyle = sungLin(c, -14, 0, 14, 0, [
        P.emas[2],
        P.emas[1],
        P.emas[0],
        P.emas[1],
      ]);
      c.lineWidth = 26;
      c.beginPath();
      c.moveTo(0, -440);
      c.lineTo(0, -1010);
      c.stroke();

      // Spiral foliage branches + leaves + red blossoms
      const cab: Array<[number, number, number]> = [
        [-480, 300, 70],
        [-570, 290, 60],
        [-660, 270, 55],
        [-750, 240, 50],
        [-840, 190, 44],
        [-925, 130, 36],
        [-990, 70, 26],
      ];
      cab.forEach(([y, pj, n], i) =>
        [-1, 1].forEach((s) => {
          const pts = cabangSpiral(s, y, pj, n);
          garis(c, pts, 15, P.tinta);
          garis(c, pts, 10, i % 2 ? P.emas[1] : P.hijau[1]);
          pts.forEach((p, j) => {
            if (j % 3 || j < 3) return;
            const nextP = pts[Math.min(pts.length - 1, j + 1)];
            const an = Math.atan2(nextP[1] - p[1], nextP[0] - p[0]);
            c.save();
            c.translate(p[0], p[1]);
            c.rotate(an - (PI / 2) * (j % 2 ? 1 : -1) * 0.8);
            c.fillStyle = sungLin(
              c,
              0,
              0,
              0,
              -34,
              j % 2
                ? [P.hijau[0], P.hijau[1], P.hijau[2]]
                : [P.emas[0], P.emas[1], P.emas[2]]
            );
            c.beginPath();
            c.ellipse(0, -20, 10, 22, 0, 0, TAU);
            c.fill();
            c.strokeStyle = P.tinta;
            c.lineWidth = 2.5;
            c.stroke();
            c.restore();
          });
          const e = pts[pts.length - 1];
          c.fillStyle = P.merah[1];
          bulat(c, e[0], e[1], 10);
          c.fillStyle = P.emas[0];
          bulat(c, e[0], e[1], 4);
        })
      );

      // Trunk & leaf tatahan
      tatah(c, () => {
        deret(c, [[0, -460], [0, -1000]], 26, 4.8);
      });

      // Twin golden birds at the summit (lovebirds symbol for wedding!)
      [-1, 1].forEach((s) => {
        c.fillStyle = sungLin(c, s * 60, -1010, s * 130, -960, P.emas);
        halus(c, [
          [s * 40, -990],
          [s * 90, -1030],
          [s * 140, -1010],
          [s * 120, -985],
          [s * 150, -960],
          [s * 90, -965],
        ]);
        c.fill();
        c.strokeStyle = P.tinta;
        c.lineWidth = 3;
        c.stroke();
      });

      // Center ornamental lotus medallion (festive wedding adaptation)
      c.save();
      c.translate(0, -610);
      c.fillStyle = sungRad(c, 0, 0, 8, 86, [P.emas[0], P.emas[1], P.emas[2], P.merah[2]]);
      for (let i = 0; i < 8; i++) {
        c.save();
        c.rotate((i * TAU) / 8);
        c.beginPath();
        c.ellipse(0, -46, 20, 38, 0, 0, TAU);
        c.fill();
        c.strokeStyle = P.tinta;
        c.lineWidth = 3;
        c.stroke();
        c.restore();
      }
      c.fillStyle = sungRad(c, 0, 0, 4, 34, [P.emas[0], P.emas[1], P.merah[1]]);
      bulat(c, 0, 0, 34);
      c.strokeStyle = P.tinta;
      c.lineWidth = 3.5;
      c.stroke();
      tatah(c, () => {
        bulat(c, 0, 0, 10);
      });
      c.restore();

      // Inner gold filigree rim
      bentukGunungan(c, 0.905);
      c.strokeStyle = P.emas[1];
      c.lineWidth = 3.2;
      c.stroke();
    },
    0.85
  );

  // Back of Gunungan: Golden flames on royal crimson (shown when Y-axis spins past 90deg!)
  const back = buildSprite(
    800,
    1160,
    400,
    1130,
    (c) => {
      bentukGunungan(c, 1);
      c.fillStyle = sungLin(c, 0, -1100, 0, 0, P.emas);
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = P.tinta;
      c.stroke();

      bentukGunungan(c, 0.93);
      c.fillStyle = sungLin(c, 0, -1060, 0, -20, [
        P.merah[0],
        P.merah[1],
        P.merah[2],
        P.merah[3],
      ]);
      c.fill();

      c.save();
      bentukGunungan(c, 0.93);
      c.clip();
      for (let i = -5; i <= 5; i++) {
        const x = i * 64;
        const tg = 1040 - Math.abs(i) * 70;
        const pts: Array<[number, number]> = [];
        for (let k = 0; k <= 20; k++) {
          const s = k / 20;
          pts.push([x + Math.sin(s * 9 + i) * 26 * (1 - s * 0.4), -20 - s * tg]);
        }
        garis(c, pts, 40 - Math.abs(i) * 2, P.tinta);
        garis(
          c,
          pts,
          32 - Math.abs(i) * 2,
          sungLin(c, 0, -20, 0, -20 - tg, [
            P.emas[2],
            P.emas[1],
            P.emas[0],
            P.tembaga[0],
          ])
        );
        tatah(c, () => deret(c, pts, 32, 5, 'biji'));
      }
      c.restore();

      tatah(c, () => {
        c.save();
        bentukGunungan(c, 0.965);
        c.lineWidth = 7;
        c.setLineDash([3, 15]);
        c.lineCap = 'round';
        c.stroke();
        c.restore();
      });
    },
    0.85
  );

  cachedGunungan = { front, back };
  return cachedGunungan;
}

/** Flickering Blencong oil-lamp curve (direct port of `lampu(t)` in wayang/scene.html) */
export const blencongFlicker = (t: number): number =>
  0.82 +
  0.07 * Math.sin(t * 11.3) +
  0.05 * Math.sin(t * 23.7 + 1.3) +
  0.04 * Math.sin(t * 5.1 + 0.4) +
  0.02 * nz(t * 3, 9);

/** Draws a Batik Parang band (top/bottom plangitan frame) */
export function drawParangBand(
  c: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  h: number,
  baseColor = '#2A0D09',
  motifColor = '#C8922A'
) {
  c.save();
  c.beginPath();
  c.rect(x0, y, x1 - x0, h);
  c.clip();
  c.fillStyle = baseColor;
  c.fillRect(x0, y, x1 - x0, h);
  c.strokeStyle = motifColor;
  c.lineWidth = Math.max(2, h * 0.14);
  c.lineCap = 'round';
  const s = Math.max(24, h * 0.95);
  for (let x = x0 - h * 2; x < x1 + h; x += s) {
    c.beginPath();
    c.moveTo(x, y + h);
    c.bezierCurveTo(
      x + s * 0.2,
      y + h * 0.55,
      x + s * 0.55,
      y + h * 0.75,
      x + s * 0.7,
      y + h * 0.3
    );
    c.bezierCurveTo(
      x + s * 0.8,
      y,
      x + s * 1.05,
      y + h * 0.1,
      x + s * 1.1,
      y
    );
    c.stroke();
    c.fillStyle = motifColor;
    bulat(c, x + s * 0.42, y + h * 0.32, h * 0.085);
  }
  // Thin golden borders
  c.fillStyle = '#F2C95A';
  c.fillRect(x0, y, x1 - x0, 2);
  c.fillRect(x0, y + h - 2, x1 - x0, 2);
  c.restore();
}

/** Draws spinning 3D Gunungan (real museum-grade gilded artifact with smooth procedural fallback) */
export function drawSpinningGunungan(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  phi: number,
  angle: number,
  alpha = 1
) {
  const cs = Math.cos(phi);
  const sx = Math.max(0.03, Math.abs(cs)) * scale;
  const realImg = getPrefabImg(cs >= 0 ? 'gununganFront' : 'gununganBack');

  if (realImg) {
    // Match exact vertical anchor (~1120px tall, origin at bottom handle tip) so every existing layout aligns 1:1
    const targetH = 1140;
    const aspect = realImg.naturalWidth / Math.max(1, realImg.naturalHeight);
    const targetW = targetH * aspect;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    if (angle) c.rotate(angle);
    c.scale(sx, scale);
    c.drawImage(realImg, -targetW * 0.5, -targetH * 0.96, targetW, targetH);
    c.restore();
    return;
  }

  const sprites = getGununganSprites();
  if (!sprites) return;
  const sprite = cs >= 0 ? sprites.front : sprites.back;

  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.scale(sx, scale);
  c.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.w, sprite.h);
  c.restore();
}

/* ========================================================================== */
/* 2. KOLASE KERTAS MALAM (TORN PAPER CRAFT + 8FPS BOIL) ENGINE               */
/* ========================================================================== */

/** 8fps stop-motion jitter (direct port of `boil(t, id)` in kertas-malam.md) */
export function paperBoil(
  t: number,
  id: number,
  strength = 1
): { dx: number; dy: number; rot: number } {
  const step = Math.floor(t * 8);
  const r = rng(step * 97 + id * 31 + 13);
  return {
    dx: (r() - 0.5) * 2.6 * strength,
    dy: (r() - 0.5) * 2.6 * strength,
    rot: (r() - 0.5) * 0.012 * strength,
  };
}

/** Draws a torn-edge paper polygon with white paper fiber rim (`#EEE6D2`) & drop shadow */
export function drawTornPaperLayer(
  c: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fillColor: string,
  seed: number,
  tearAmp = 5
) {
  const r = rng(seed);
  const torn: Array<[number, number]> = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(2, Math.min(28, Math.floor(dist / 26)));
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      const nx = a[0] + (b[0] - a[0]) * k;
      const ny = a[1] + (b[1] - a[1]) * k;
      const jitter = s === 0 ? 0 : (r() - 0.5) * tearAmp * 2;
      torn.push([nx + jitter * 0.45, ny + jitter]);
    }
  }

  c.save();
  c.shadowColor = 'rgba(4, 7, 24, 0.52)';
  c.shadowOffsetX = 6;
  c.shadowOffsetY = 9;
  c.shadowBlur = 14;

  // Exposed white paper fiber rim
  jalur(c, torn, true);
  c.lineWidth = 4.5;
  c.strokeStyle = '#EEE6D2';
  c.stroke();

  c.shadowColor = 'transparent';
  c.fillStyle = fillColor;
  c.fill();
  c.restore();
}

/* ========================================================================== */
/* 3. SURYA MAJAPAHIT / ROYAL MANDALA ENGINE (Sunggingan + Tatahan Iris)      */
/* ========================================================================== */

let cachedMandala: {
  outerRing: CachedSprite;
  innerLotus: CachedSprite;
} | null = null;

export function getMandalaSprites(): {
  outerRing: CachedSprite;
  innerLotus: CachedSprite;
} | null {
  if (typeof document === 'undefined') return null;
  if (cachedMandala) return cachedMandala;

  const P = P_WAYANG;
  const outerRing = buildSprite(
    900,
    900,
    450,
    450,
    (c) => {
      // 16 alternating Surya Majapahit sun flames + lotus petals
      for (let i = 0; i < 16; i++) {
        c.save();
        c.rotate((i * TAU) / 16);
        const isMajor = i % 2 === 0;
        const len = isMajor ? 415 : 355;
        c.fillStyle = sungLin(
          c,
          0,
          -140,
          0,
          -len,
          isMajor
            ? [P.emas[2], P.emas[1], P.emas[0], '#FFFDF5']
            : [P.merah[3], P.merah[1], P.emas[1], P.emas[0]]
        );
        c.beginPath();
        c.moveTo(0, -len);
        c.bezierCurveTo(38, -len * 0.72, 54, -220, 26, -150);
        c.lineTo(-26, -150);
        c.bezierCurveTo(-54, -220, -38, -len * 0.72, 0, -len);
        c.closePath();
        c.fill();
        c.strokeStyle = P.tinta;
        c.lineWidth = 3.2;
        c.stroke();
        c.restore();
      }

      // Main ring plate
      c.fillStyle = sungRad(c, 0, 0, 110, 275, [
        '#2B1209',
        P.merah[2],
        P.emas[2],
        P.emas[0],
      ]);
      bulat(c, 0, 0, 265);
      c.strokeStyle = P.tinta;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 265, 0, TAU);
      c.stroke();

      // Genuine tatahan circular perforations around outer wheel
      tatah(c, () => {
        for (let i = 0; i < 32; i++) {
          const a = (i * TAU) / 32;
          bulat(c, Math.cos(a) * 238, Math.sin(a) * 238, 6.2);
        }
        for (let i = 0; i < 16; i++) {
          const a = (i * TAU) / 16;
          biji(c, Math.cos(a) * 305, Math.sin(a) * 305, 11, 5, a);
        }
        bulat(c, 0, 0, 126);
      });
    },
    0.85
  );

  const innerLotus = buildSprite(
    520,
    520,
    260,
    260,
    (c) => {
      for (let i = 0; i < 12; i++) {
        c.save();
        c.rotate((i * TAU) / 12);
        c.fillStyle = sungLin(c, 0, -40, 0, -220, [
          P.emas[3],
          P.emas[1],
          P.emas[0],
        ]);
        c.beginPath();
        c.moveTo(0, -220);
        c.quadraticCurveTo(44, -145, 22, -62);
        c.lineTo(-22, -62);
        c.quadraticCurveTo(-44, -145, 0, -220);
        c.closePath();
        c.fill();
        c.strokeStyle = P.tinta;
        c.lineWidth = 3;
        c.stroke();
        c.restore();
      }
      c.fillStyle = sungRad(c, 0, 0, 10, 92, [P.emas[0], P.emas[1], P.merah[1]]);
      bulat(c, 0, 0, 88);
      tatah(c, () => {
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12;
          bulat(c, Math.cos(a) * 145, Math.sin(a) * 145, 6);
        }
        bulat(c, 0, 0, 38);
      });
    },
    0.9
  );

  cachedMandala = { outerRing, innerLotus };
  return cachedMandala;
}

export function drawSuryaMandala(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  rotOuter: number,
  rotInner: number,
  alpha = 1
) {
  const realMandala = getPrefabImg('mandalaSurya');
  if (realMandala) {
    const dim = 880;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    c.save();
    c.rotate(rotOuter);
    c.scale(scale, scale);
    c.drawImage(realMandala, -dim * 0.5, -dim * 0.5, dim, dim);
    c.restore();

    // Subtle counter-rotating golden shimmer echo
    c.save();
    c.globalAlpha = alpha * 0.28;
    c.rotate(rotInner);
    c.scale(scale * 0.62, scale * 0.62);
    c.drawImage(realMandala, -dim * 0.5, -dim * 0.5, dim, dim);
    c.restore();
    c.restore();
    return;
  }

  const sprites = getMandalaSprites();
  if (!sprites) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(cx, cy);
  c.save();
  c.rotate(rotOuter);
  c.scale(scale, scale);
  c.drawImage(
    sprites.outerRing.canvas,
    -sprites.outerRing.ox,
    -sprites.outerRing.oy,
    sprites.outerRing.w,
    sprites.outerRing.h
  );
  c.restore();

  c.save();
  c.rotate(rotInner);
  c.scale(scale * 0.96, scale * 0.96);
  c.drawImage(
    sprites.innerLotus.canvas,
    -sprites.innerLotus.ox,
    -sprites.innerLotus.oy,
    sprites.innerLotus.w,
    sprites.innerLotus.h
  );
  c.restore();
  c.restore();
}

/* ========================================================================== */
/* 4. AMPLOP & SEGEL LILIN (TACTILE PAPER-CRAFT ENVELOPE OPENING)             */
/* ========================================================================== */

export function drawEnvelopeCurtainStage(
  c: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  dur: number,
  monogramText: string
): number {
  const inRaw = Math.max(0, Math.min(1, t / 0.24));
  const inK = 1 - Math.pow(1 - inRaw, 3);
  const flapRaw = Math.max(0, Math.min(1, (t - 0.42) / 0.54));
  const flapEase =
    flapRaw < 0.5
      ? 4 * flapRaw * flapRaw * flapRaw
      : 1 - Math.pow(-2 * flapRaw + 2, 3) / 2;
  const outStart = Math.max(1.42, dur - 0.58);
  const outRaw = Math.max(0, Math.min(1, (t - outStart) / Math.max(0.2, dur - outStart)));
  const outEase = outRaw * outRaw * (3 - 2 * outRaw);

  // Unified stage opacity returned to the host <canvas> element so the GPU fades
  // the entire envelope as ONE flat bitmap (eliminating per-polygon seam bleed-through!)
  const stageOpacity = Math.min(inK, 1 - outEase);
  if (stageOpacity <= 0.004) return 0;

  // Warm kraft paper vignette stage — drawn 100% opaque onto canvas
  c.save();
  const bg = c.createRadialGradient(
    W * 0.5,
    H * 0.48,
    40,
    W * 0.5,
    H * 0.5,
    Math.max(W, H) * 0.78
  );
  bg.addColorStop(0, '#3D2719');
  bg.addColorStop(0.55, '#24160D');
  bg.addColorStop(1, '#120A06');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.restore();

  // Envelope dimensions — gentle continuous 60fps float
  const envW = Math.min(W * 0.84, 560);
  const envH = Math.min(H * 0.44, 340);
  const cx = W * 0.5;
  const floatY = Math.sin(t * 2.4) * 2.0 * (1 - outEase);
  const riseIn = Math.max(0, Math.min(1, t / 0.42));
  const riseInEase = 1 - Math.pow(1 - riseIn, 3);
  const cy = H * 0.52 + (1 - riseInEase) * 68 + outEase * (H * 0.16) + floatY;
  const left = cx - envW * 0.5;
  const top = cy - envH * 0.5;

  c.save();

  // Fast layered faux drop shadow (avoids expensive Canvas shadowBlur=32 per frame!)
  c.fillStyle = 'rgba(0, 0, 0, 0.28)';
  c.beginPath();
  c.roundRect(left - 6, top + 14, envW + 12, envH + 8, 18);
  c.fill();
  c.fillStyle = 'rgba(0, 0, 0, 0.16)';
  c.beginPath();
  c.roundRect(left - 14, top + 22, envW + 28, envH + 14, 22);
  c.fill();

  const flapScaleY = 1 - flapEase * 1.88;
  const drawTopFlap = () => {
    c.save();
    c.translate(cx, top);
    c.scale(1, flapScaleY);
    c.fillStyle = flapScaleY >= 0 ? '#F7EDD9' : '#DFCAA5';
    c.strokeStyle = '#FFF8EA';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-envW * 0.5, 0);
    c.lineTo(envW * 0.5, 0);
    c.lineTo(0, envH * 0.58);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  };

  // Back interior of envelope
  c.fillStyle = '#E5D3B3';
  c.beginPath();
  c.roundRect(left, top, envW, envH, 14);
  c.fill();

  // True 3D z-order: once the top flap flips UP (flapScaleY < 0), draw it BEHIND the rising invitation card!
  if (flapScaleY < 0) {
    drawTopFlap();
  }

  // Inner golden invitation card peeking & rising smoothly once flap opens
  const cardLift = Math.max(0, Math.min(1, (t - 0.68) / 0.52));
  const cardLiftEase = 1 - Math.pow(1 - cardLift, 3);
  if (cardLiftEase > 0.01) {
    const cardY = top + 16 - cardLiftEase * (envH * 0.52);
    c.save();
    c.fillStyle = '#FFFDF9';
    c.strokeStyle = '#D4AF37';
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(left + 18, cardY, envW - 36, envH * 0.86, 10);
    c.fill();
    c.stroke();

    // Inner filigree border on rising card
    c.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    c.lineWidth = 1;
    c.strokeRect(left + 28, cardY + 10, envW - 56, envH * 0.86 - 20);

    // Radiant golden aura bursting out of open envelope
    const glow = c.createRadialGradient(cx, top, 10, cx, top, envW * 0.6);
    glow.addColorStop(0, `rgba(255, 232, 160, ${0.42 * cardLiftEase})`);
    glow.addColorStop(1, 'rgba(255, 232, 160, 0)');
    c.fillStyle = glow;
    c.fillRect(left - 60, top - 140, envW + 120, 220);
    c.restore();
  }

  // Front envelope pockets (left, right, bottom folds)
  c.fillStyle = '#F3E7CF';
  c.beginPath();
  c.moveTo(left, top);
  c.lineTo(cx, cy + 12);
  c.lineTo(left, top + envH);
  c.closePath();
  c.fill();

  c.fillStyle = '#EFE0C4';
  c.beginPath();
  c.moveTo(left + envW, top);
  c.lineTo(cx, cy + 12);
  c.lineTo(left + envW, top + envH);
  c.closePath();
  c.fill();

  c.fillStyle = '#FAF2E1';
  c.beginPath();
  c.moveTo(left, top + envH);
  c.lineTo(cx, cy - 14);
  c.lineTo(left + envW, top + envH);
  c.closePath();
  c.fill();

  // Subtle gold fold lines
  c.strokeStyle = 'rgba(182, 141, 64, 0.35)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(left, top + envH);
  c.lineTo(cx, cy - 14);
  c.lineTo(left + envW, top + envH);
  c.stroke();

  // Closed flap draws in FRONT of front pockets until it flips open
  if (flapScaleY >= 0) {
    drawTopFlap();
  }

  // Embossed Crimson & Gold Wax Seal (smooth fade & lift — zero shadowBlur cost)
  const sealFade = 1 - Math.max(0, Math.min(1, (t - 0.38) / 0.28));
  if (sealFade > 0.01) {
    const sealR = Math.min(envW * 0.088, 42);
    const sealY = top + envH * 0.52 - (1 - sealFade) * 26;
    const sealScale = 1 + (1 - sealFade) * 0.22;

    c.save();
    c.globalAlpha = sealFade;
    c.translate(cx, sealY);
    c.scale(sealScale, sealScale);

    // Lightweight faux shadow under wax seal
    c.fillStyle = 'rgba(20, 8, 4, 0.32)';
    c.beginPath();
    c.arc(0, 5, sealR * 1.04, 0, TAU);
    c.fill();

    // Real macro-photographed embossed gold wax seal with crisp center monogram (procedural fallback)
    const realSeal = getPrefabImg('waxSeal');
    if (realSeal) {
      const sealDim = sealR * 2.38;
      c.drawImage(realSeal, -sealDim * 0.5, -sealDim * 0.5, sealDim, sealDim);
      c.fillStyle = '#3B230B';
      c.font = `italic 700 ${Math.round(sealR * 0.56)}px Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(monogramText, 0, 2);
    } else {
      c.fillStyle = sungRad(c, -8, -8, 6, sealR, ['#D8472D', '#A3271C', '#6B130D']);
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        const rr = sealR * (0.94 + 0.08 * Math.sin(a * 5 + 0.6));
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();

      // Gold inner seal ring + monogram
      c.strokeStyle = '#F2C95A';
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(0, 0, sealR * 0.72, 0, TAU);
      c.stroke();

      c.fillStyle = '#FFF1BE';
      c.font = `italic 700 ${Math.round(sealR * 0.62)}px Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(monogramText, 0, 2);
    }
    c.restore();
  }

  c.restore();
  return stageOpacity;
}

/* ========================================================================== */
/* 5. BOTANICAL SILK & 3D TUMBLING SAKURA PETALS ENGINE                       */
/* ========================================================================== */

export function drawSakuraPetal3D(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotZ: number,
  tumblePhase: number,
  color: string,
  alpha: number
) {
  const tilt = 0.32 + 0.68 * Math.abs(Math.cos(tumblePhase));
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(rotZ);
  c.scale(1, tilt);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -size);
  c.bezierCurveTo(size * 0.85, -size * 0.65, size * 0.75, size * 0.6, 0, size);
  c.bezierCurveTo(-size * 0.75, size * 0.6, -size * 0.85, -size * 0.65, 0, -size);
  c.closePath();
  c.fill();
  // Soft inner petal highlight
  c.fillStyle = 'rgba(255,255,255,0.38)';
  c.beginPath();
  c.ellipse(-size * 0.16, -size * 0.15, size * 0.18, size * 0.42, -0.25, 0, TAU);
  c.fill();
  c.restore();
}

export function drawBotanicalBranch(
  c: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  dir: 1 | -1,
  len: number,
  t: number,
  seed: number,
  alpha = 1
) {
  const sway = nz(t * 0.9, seed) * 0.06;
  c.save();
  c.globalAlpha = alpha;
  c.translate(startX, startY);
  c.rotate(sway);

  // Curved olive/sakura woody stem
  c.strokeStyle = '#5D4738';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(dir * len * 0.45, len * 0.18, dir * len, len * 0.08);
  c.stroke();

  // Layered leaves & sakura blossoms along the branch
  for (let i = 1; i <= 7; i++) {
    const k = i / 7;
    const bx = dir * len * k;
    const by = len * (0.18 * 2 * k * (1 - k) + 0.08 * k * k);
    const side = i % 2 === 0 ? 1 : -1;
    const leafSway = Math.sin(t * 2.2 + i + seed) * 0.08;

    c.save();
    c.translate(bx, by);
    c.rotate(dir * side * 0.68 + leafSway);
    c.fillStyle = i % 3 === 0 ? '#5D8768' : '#7BA484';
    c.beginPath();
    c.ellipse(dir * 16, 0, 18, 8, 0, 0, TAU);
    c.fill();
    c.restore();

    if (i % 2 === 1) {
      // 5-petal sakura bloom
      c.save();
      c.translate(bx, by - 4);
      c.rotate(t * 0.25 + i);
      for (let p = 0; p < 5; p++) {
        c.save();
        c.rotate((p * TAU) / 5);
        c.fillStyle = p % 2 === 0 ? '#FCE4EC' : '#F8BBD0';
        c.beginPath();
        c.ellipse(0, -10, 5.5, 9, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.fillStyle = '#F2C95A';
      bulat(c, 0, 0, 3.8);
      c.restore();
    }
  }
  c.restore();
}

/* ========================================================================== */
/* 6. CELEBRATION GOLD FOIL & PETAL BURST (RSVP / Gift / Check-In Delight!)   */
/* ========================================================================== */

export function launchCelebrationCanvasBurst(
  colors: string[] = ['#FFF1BE', '#F2C95A', '#D4AF37', '#FAD4DC', '#C5A059']
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:160;';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const rand = rng(Date.now() & 0xffff);
  const count = W < 640 ? 44 : 68;
  const pieces = Array.from({ length: count }, (_, idx) => {
    const angle = -Math.PI * 0.5 + (rand() - 0.5) * 1.45;
    const speed = 340 + rand() * 520;
    return {
      x: W * (0.25 + rand() * 0.5),
      y: H * 0.72,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      size: 5 + rand() * 7,
      rot: rand() * TAU,
      vrot: (rand() - 0.5) * 9,
      tumble: rand() * TAU,
      vtumble: 4 + rand() * 7,
      color: colors[idx % colors.length],
      isFoil: idx % 2 === 0,
    };
  });

  const start = performance.now();
  const maxMs = 2300;
  let last = start;

  const step = (now: number) => {
    const elapsed = now - start;
    if (elapsed >= maxMs) {
      canvas.remove();
      return;
    }
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const fade = elapsed > 1550 ? Math.max(0, 1 - (elapsed - 1550) / 750) : 1;

    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      p.vy += 680 * dt; // gravity
      p.vx *= 0.985; // air drag
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.tumble += p.vtumble * dt;

      if (p.isFoil) {
        const sx = 0.25 + 0.75 * Math.abs(Math.cos(p.tumble));
        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(sx, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
        ctx.restore();
      } else {
        drawSakuraPetal3D(
          ctx,
          p.x,
          p.y,
          p.size * 0.85,
          p.rot,
          p.tumble,
          p.color,
          fade * 0.92
        );
      }
    }

    window.requestAnimationFrame(step);
  };

  window.requestAnimationFrame(step);
}

