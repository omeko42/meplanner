'use client';

/**
 * Client-side 2.5D Person Background Removal & Trimming Engine.
 *
 * Uses MediaPipe ImageSegmenter (selfie_segmenter) loaded lazily from CDN
 * when the user clicks "Potong Latar 2.5D" — adding 0 KB to initial bundles —
 * with a deterministic border-sampled flood-fill fallback if offline.
 */

export interface Cutout25DOptions {
  /** 0.15..0.85 foreground confidence cutoff (default 0.45) */
  threshold?: number;
  /** Softness of alpha edge transition (default 0.18) */
  feather?: number;
  /** Maximum output height in px (default 960) */
  maxHeight?: number;
  /** Optional soft bottom waist fade (0..0.22, ideal for half-body photos, inspired by MotionFormat cutouts) */
  bottomFadeFraction?: number;
  /** Optional progress callback for UI spinners */
  onStatus?: (msg: string) => void;
}

export interface Cutout25DResult {
  dataUrl: string;
  width: number;
  height: number;
  engine: 'mediapipe-ai' | 'smart-backdrop';
}

interface MediaPipeSegmenter {
  segment: (img: HTMLCanvasElement) => {
    confidenceMasks?: Array<{ getAsFloat32Array: () => Float32Array; width: number; height: number }>;
    categoryMask?: { getAsUint8Array: () => Uint8Array; width: number; height: number };
    close?: () => void;
  };
}

let cachedSegmenterPromise: Promise<MediaPipeSegmenter | null> | null = null;

async function loadMediaPipeSegmenter(): Promise<MediaPipeSegmenter | null> {
  if (typeof window === 'undefined') return null;
  if (cachedSegmenterPromise) return cachedSegmenterPromise;

  cachedSegmenterPromise = (async () => {
    try {
      // Dynamically import ESM bundle from jsDelivr CDN (0 KB added to Next.js bundle)
      const modUrl =
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
      const vision = (await (new Function(
        'u',
        'return import(u)'
      )(modUrl) as Promise<Record<string, unknown>>)) as {
        FilesetResolver: {
          forVisionTasks: (wasmPath: string) => Promise<unknown>;
        };
        ImageSegmenter: {
          createFromOptions: (
            fileset: unknown,
            opts: Record<string, unknown>
          ) => Promise<MediaPipeSegmenter>;
        };
      };

      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );

      const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });

      return segmenter;
    } catch {
      return null;
    }
  })();

  return cachedSegmenterPromise;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar sumber untuk cutout 2.5D'));
    img.src = src;
  });
}

function buildSmartBackdropAlphaMask(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  threshold: number
): Float32Array {
  // Sample 4 corners + top/side border midpoints to estimate studio/solid background color
  const sampleCoords = [
    [4, 4],
    [w - 5, 4],
    [4, Math.floor(h * 0.4)],
    [w - 5, Math.floor(h * 0.4)],
    [Math.floor(w * 0.5), 4],
    [4, h - 5],
    [w - 5, h - 5],
  ];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const [sx, sy] of sampleCoords) {
    const i = (Math.max(0, Math.min(h - 1, sy)) * w + Math.max(0, Math.min(w - 1, sx))) * 4;
    br += rgba[i];
    bg += rgba[i + 1];
    bb += rgba[i + 2];
  }
  br /= sampleCoords.length;
  bg /= sampleCoords.length;
  bb /= sampleCoords.length;

  const colorTol = 34 + (1 - threshold) * 48;
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    const p = idx * 4;
    const dist = Math.hypot(rgba[p] - br, rgba[p + 1] - bg, rgba[p + 2] - bb);
    if (dist <= colorTol) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x < w - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < h - 1) enqueue(x, y + 1);
  }

  const fg = new Float32Array(w * h);
  let bgCount = 0;
  for (let i = 0; i < w * h; i++) {
    if (bgMask[i]) {
      bgCount++;
      fg[i] = 0;
    } else {
      fg[i] = 1;
    }
  }

  // If border flood-fill removed < 6% (busy outdoor background while offline),
  // apply a graceful feathered editorial silhouette mask so subject still pops in 2.5D!
  if (bgCount / (w * h) < 0.06) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x / w - 0.5) * 2;
        const ny = (y / h - 0.56) * 2;
        const radial = Math.hypot(nx * 1.08, ny * 0.88);
        const soft = Math.max(0, Math.min(1, (1.02 - radial) / 0.24));
        fg[y * w + x] = soft;
      }
    }
  }

  return fg;
}

/**
 * Separates foreground person(s) from background, trims transparent borders tightly,
 * softens halo edges, and returns a crisp transparent WebP/PNG data URL.
 */
export async function autoCutoutPerson25D(
  imageSrc: string,
  options: Cutout25DOptions = {}
): Promise<Cutout25DResult> {
  const threshold = options.threshold ?? 0.46;
  const feather = options.feather ?? 0.18;
  const maxHeight = options.maxHeight ?? 960;

  options.onStatus?.('Memuat foto sumber...');
  const img = await loadHtmlImage(imageSrc);

  const scale = Math.min(1, maxHeight / Math.max(1, img.naturalHeight || img.height));
  const w = Math.max(64, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || img.height) * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) throw new Error('Canvas 2D tidak tersedia');
  sctx.drawImage(img, 0, 0, w, h);

  const imgData = sctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  let fgMask: Float32Array | null = null;
  let engine: 'mediapipe-ai' | 'smart-backdrop' = 'smart-backdrop';

  options.onStatus?.('Menjalankan AI pemotong latar 2.5D...');
  const segmenter = await loadMediaPipeSegmenter();
  if (segmenter) {
    try {
      const seg = segmenter.segment(srcCanvas);
      const masks = seg.confidenceMasks;
      if (masks && masks.length > 0) {
        // Selfie segmenter outputs foreground person confidence at index 0 (or 1 when 2 masks)
        const targetMask = masks.length > 1 ? masks[1] : masks[0];
        const raw = targetMask.getAsFloat32Array();
        const mw = targetMask.width;
        const mh = targetMask.height;

        // Check orientation: if center average < border average, invert mask
        let centerSum = 0;
        let centerN = 0;
        let borderSum = 0;
        let borderN = 0;
        for (let y = 0; y < mh; y += 2) {
          for (let x = 0; x < mw; x += 2) {
            const v = raw[y * mw + x];
            if (x > mw * 0.3 && x < mw * 0.7 && y > mh * 0.25 && y < mh * 0.8) {
              centerSum += v;
              centerN++;
            } else if (x < mw * 0.08 || x > mw * 0.92 || y < mh * 0.08) {
              borderSum += v;
              borderN++;
            }
          }
        }
        const invert = centerN > 0 && borderN > 0 && centerSum / centerN < borderSum / borderN;

        // Bilinearly resample confidence mask to (w, h)
        fgMask = new Float32Array(w * h);
        for (let y = 0; y < h; y++) {
          const sy = (y / Math.max(1, h - 1)) * (mh - 1);
          const y0 = Math.floor(sy);
          const y1 = Math.min(mh - 1, y0 + 1);
          const fy = sy - y0;
          for (let x = 0; x < w; x++) {
            const sx = (x / Math.max(1, w - 1)) * (mw - 1);
            const x0 = Math.floor(sx);
            const x1 = Math.min(mw - 1, x0 + 1);
            const fx = sx - x0;
            const c00 = raw[y0 * mw + x0];
            const c10 = raw[y0 * mw + x1];
            const c01 = raw[y1 * mw + x0];
            const c11 = raw[y1 * mw + x1];
            const val =
              (c00 * (1 - fx) + c10 * fx) * (1 - fy) +
              (c01 * (1 - fx) + c11 * fx) * fy;
            fgMask[y * w + x] = invert ? 1 - val : val;
          }
        }
        engine = 'mediapipe-ai';
      }
      seg.close?.();
    } catch {
      fgMask = null;
    }
  }

  if (!fgMask) {
    options.onStatus?.('Memotong latar otomatis (Smart Backdrop)...');
    fgMask = buildSmartBackdropAlphaMask(px, w, h, threshold);
  }

  // Soft box-blur pass on mask for silky natural 2.5D edge feathering
  const blurred = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          sum += fgMask[ny * w + nx];
          cnt++;
        }
      }
      blurred[y * w + x] = sum / cnt;
    }
  }

  // Apply smoothstep cutoff + tight bounding-box measurement
  const lo = Math.max(0.02, threshold - feather * 0.5);
  const hi = Math.min(0.98, threshold + feather * 0.5);
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const t = Math.max(0, Math.min(1, (blurred[idx] - lo) / Math.max(0.01, hi - lo)));
      const smooth = t * t * (3 - 2 * t);
      const a = Math.round(smooth * 255);
      px[idx * 4 + 3] = a < 14 ? 0 : a > 242 ? 255 : a;
      if (a >= 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  sctx.putImageData(imgData, 0, 0);

  // Tightly trim transparent padding so the figure stands cleanly on the 3D dais
  if (maxX <= minX + 16 || maxY <= minY + 16) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }
  const pad = 8;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + pad);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  const octx = outCanvas.getContext('2d');
  if (!octx) throw new Error('Canvas 2D output gagal');
  octx.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, cw, ch);

  // Optional soft bottom waist feather fade (for half-body/waist-up portraits so they float smoothly in 3D!)
  const bottomFade = Math.max(0, Math.min(0.25, options.bottomFadeFraction ?? 0));
  if (bottomFade > 0.01) {
    const outImg = octx.getImageData(0, 0, cw, ch);
    const od = outImg.data;
    const fadeStart = Math.floor(ch * (1 - bottomFade));
    const fadeSpan = Math.max(1, ch - fadeStart);
    for (let y = fadeStart; y < ch; y++) {
      const k = 1 - (y - fadeStart) / fadeSpan;
      for (let x = 0; x < cw; x++) {
        const aIdx = (y * cw + x) * 4 + 3;
        od[aIdx] = Math.round(od[aIdx] * k);
      }
    }
    octx.putImageData(outImg, 0, 0);
  }

  options.onStatus?.('Menyimpan hasil cutout 2.5D...');
  let dataUrl = outCanvas.toDataURL('image/webp', 0.88);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = outCanvas.toDataURL('image/png');
  }

  return { dataUrl, width: cw, height: ch, engine };
}
