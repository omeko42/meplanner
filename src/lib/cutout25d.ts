'use client';

/**
 * Studio-Grade Client-Side 2.5D Person Background Removal & Edge-Refinement Engine.
 *
 * Neural Matting Cascade (0 KB added to initial Next.js bundle — loaded lazily on demand):
 *   1. Primary:  IMG.LY ISNet ONNX (`@imgly/background-removal@1.7.0`, `isnet_fp16` / `isnet_quint8`)
 *                — same high-resolution ISNet architecture as `rembg`, preserving hair strands,
 *                  kebaya lace, translucent wedding veils, bouquets, and fingers!
 *   2. Fallback: MediaPipe ImageSegmenter (`selfie_segmenter`)
 *   3. Offline:  Deterministic corner-sampled Smart Backdrop flood-fill
 *
 * Photoshop-Grade Post-Processing Pipeline:
 *   - Connected-Component Island Despeckle (deletes stray disconnected background specks/chairs)
 *   - Optional Edge Shrink / Erosion (`edgeShrinkPx: 0..3`) to remove bright backlight wrap
 *   - Edge Color Decontamination (replaces background-tinted semi-transparent border RGB with
 *     nearest opaque foreground RGB -> ZERO ugly white/grey halos on dark 3D stages!)
 *   - Tight transparent-border auto-trim + optional soft bottom waist fade for half-body portraits
 */

export interface Cutout25DOptions {
  /** 0.15..0.85 foreground confidence cutoff (default 0.45) */
  threshold?: number;
  /** Softness of alpha edge transition (default 0.14) */
  feather?: number;
  /** Anti-halo inward edge shrink in pixels (0..3, default 1) */
  edgeShrinkPx?: number;
  /** Maximum output height in px (default 1024) */
  maxHeight?: number;
  /** Optional soft bottom waist fade (0..0.25, ideal for half-body photos) */
  bottomFadeFraction?: number;
  /** Optional progress callback for UI spinners */
  onStatus?: (msg: string) => void;
}

export interface Cutout25DResult {
  dataUrl: string;
  /** Cropped original photo aligned 1:1 with `dataUrl` so the interactive touch-up brush can Restore pixels! */
  alignedOriginalDataUrl: string;
  width: number;
  height: number;
  engine: 'isnet-studio' | 'mediapipe-ai' | 'smart-backdrop';
}

type ImglyRemoveBgFn = (
  source: Blob | HTMLCanvasElement | string,
  config?: {
    model?: 'isnet' | 'isnet_fp16' | 'isnet_quint8';
    device?: 'cpu' | 'gpu';
    output?: { format?: 'image/png' | 'image/webp'; quality?: number };
    progress?: (key: string, current: number, total: number) => void;
  }
) => Promise<Blob>;

interface MediaPipeSegmenter {
  segment: (img: HTMLCanvasElement) => {
    confidenceMasks?: Array<{
      getAsFloat32Array: () => Float32Array;
      width: number;
      height: number;
    }>;
    close?: () => void;
  };
}

let cachedImglyPromise: Promise<ImglyRemoveBgFn | null> | null = null;
let cachedMediaPipePromise: Promise<MediaPipeSegmenter | null> | null = null;

async function loadImglyIsnet(): Promise<ImglyRemoveBgFn | null> {
  if (typeof window === 'undefined') return null;
  if (cachedImglyPromise) return cachedImglyPromise;

  cachedImglyPromise = (async () => {
    try {
      const modUrl =
        'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm';
      const mod = (await (new Function('u', 'return import(u)')(modUrl) as Promise<{
        removeBackground?: ImglyRemoveBgFn;
        default?: ImglyRemoveBgFn;
      }>));
      const fn = mod.removeBackground || mod.default;
      return typeof fn === 'function' ? fn : null;
    } catch {
      return null;
    }
  })();

  return cachedImglyPromise;
}

async function loadMediaPipeSegmenter(): Promise<MediaPipeSegmenter | null> {
  if (typeof window === 'undefined') return null;
  if (cachedMediaPipePromise) return cachedMediaPipePromise;

  cachedMediaPipePromise = (async () => {
    try {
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

      return await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } catch {
      return null;
    }
  })();

  return cachedMediaPipePromise;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Gagal memuat gambar sumber untuk cutout 2.5D'));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Gagal membaca blob hasil AI'));
    reader.onerror = () => reject(new Error('Gagal membaca hasil AI'));
    reader.readAsDataURL(blob);
  });
}

function buildSmartBackdropAlphaMask(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  threshold: number
): Float32Array {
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
    const i =
      (Math.max(0, Math.min(h - 1, sy)) * w +
        Math.max(0, Math.min(w - 1, sx))) *
      4;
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

  if (bgCount / (w * h) < 0.06) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x / w - 0.5) * 2;
        const ny = (y / h - 0.56) * 2;
        const radial = Math.hypot(nx * 1.08, ny * 0.88);
        fg[y * w + x] = Math.max(0, Math.min(1, (1.02 - radial) / 0.24));
      }
    }
  }

  return fg;
}

/**
 * Removes disconnected floating background islands/specks (< 3% of largest subject area)
 * while keeping both bride & groom intact even if standing slightly apart.
 */
function despeckleAlphaIslands(alpha: Float32Array, w: number, h: number): void {
  const n = w * h;
  const labels = new Int32Array(n);
  const sizes: number[] = [0];
  const queue = new Int32Array(n);
  let currentLabel = 0;
  let maxSize = 0;

  for (let i = 0; i < n; i++) {
    if (alpha[i] < 0.12 || labels[i] !== 0) continue;
    currentLabel++;
    let head = 0;
    let tail = 0;
    labels[i] = currentLabel;
    queue[tail++] = i;
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0 && alpha[idx - 1] >= 0.12 && labels[idx - 1] === 0) {
        labels[idx - 1] = currentLabel;
        queue[tail++] = idx - 1;
      }
      if (x < w - 1 && alpha[idx + 1] >= 0.12 && labels[idx + 1] === 0) {
        labels[idx + 1] = currentLabel;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && alpha[idx - w] >= 0.12 && labels[idx - w] === 0) {
        labels[idx - w] = currentLabel;
        queue[tail++] = idx - w;
      }
      if (y < h - 1 && alpha[idx + w] >= 0.12 && labels[idx + w] === 0) {
        labels[idx + w] = currentLabel;
        queue[tail++] = idx + w;
      }
    }
    sizes.push(tail);
    if (tail > maxSize) maxSize = tail;
  }

  const minKeep = Math.max(80, Math.floor(maxSize * 0.03));
  for (let i = 0; i < n; i++) {
    const lbl = labels[i];
    if (lbl > 0 && sizes[lbl] < minKeep) {
      alpha[i] = 0;
    }
  }
}

/** Smooth inward alpha erosion (kills 1–3px light-wrap background rim around subject) */
function erodeAlpha(
  alpha: Float32Array,
  w: number,
  h: number,
  radius: number
): Float32Array {
  const r = Math.max(0, Math.min(3, Math.round(radius)));
  if (r <= 0) return alpha;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let minVal = 1.0;
      for (let dy = -r; dy <= r; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) {
          minVal = 0;
          continue;
        }
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r + 1) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) {
            minVal = 0;
            continue;
          }
          const v = alpha[ny * w + nx];
          if (v < minVal) minVal = v;
        }
      }
      // Blend 72% eroded min + 28% original so hair tips stay silky instead of harsh
      out[y * w + x] = minVal * 0.72 + alpha[y * w + x] * 0.28;
    }
  }
  return out;
}

/**
 * Edge Color Decontamination (Anti-Halo Fringe Killer):
 * Semi-transparent edge pixels carry mixed background color (white/grey/green outline).
 * Replace their RGB with the average of nearby solid interior foreground pixels (a >= 240)!
 */
function decontaminateEdgeColors(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): void {
  const orig = new Uint8ClampedArray(rgba);
  const rad = 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = orig[idx + 3];
      if (a <= 6 || a >= 242) continue;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let dy = -rad; dy <= rad; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 === 0 || d2 > rad * rad) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const nIdx = (ny * w + nx) * 4;
          const na = orig[nIdx + 3];
          if (na >= 240) {
            const weight = 1 / (1 + d2);
            sr += orig[nIdx] * weight;
            sg += orig[nIdx + 1] * weight;
            sb += orig[nIdx + 2] * weight;
            sw += weight;
          }
        }
      }
      if (sw > 0) {
        const blend = 1 - a / 255;
        rgba[idx] = Math.round(orig[idx] * (1 - blend) + (sr / sw) * blend);
        rgba[idx + 1] = Math.round(
          orig[idx + 1] * (1 - blend) + (sg / sw) * blend
        );
        rgba[idx + 2] = Math.round(
          orig[idx + 2] * (1 - blend) + (sb / sw) * blend
        );
      }
    }
  }
}

/**
 * Separates foreground person(s) from background using Studio-Grade ISNet ONNX AI,
 * cleans stray islands, decontaminates anti-halo edge color, trims tightly,
 * and returns crisp transparent WebP/PNG + aligned original photo for manual touch-up!
 */
export async function autoCutoutPerson25D(
  imageSrc: string,
  options: Cutout25DOptions = {}
): Promise<Cutout25DResult> {
  const threshold = options.threshold ?? 0.45;
  const feather = options.feather ?? 0.14;
  const edgeShrinkPx = options.edgeShrinkPx ?? 1;
  const maxHeight = options.maxHeight ?? 1024;

  options.onStatus?.('Memuat foto sumber resolusi tinggi...');
  const img = await loadHtmlImage(imageSrc);

  const scale = Math.min(
    1,
    maxHeight / Math.max(1, img.naturalHeight || img.height)
  );
  const w = Math.max(64, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || img.height) * scale));

  // Keep clean untouched original on its own canvas for 1:1 aligned touch-up Restore brush!
  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true });
  if (!origCtx) throw new Error('Canvas 2D tidak tersedia');
  origCtx.drawImage(img, 0, 0, w, h);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) throw new Error('Canvas 2D tidak tersedia');
  sctx.drawImage(origCanvas, 0, 0);

  const imgData = sctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  let fgMask: Float32Array | null = null;
  let engine: 'isnet-studio' | 'mediapipe-ai' | 'smart-backdrop' =
    'smart-backdrop';

  // ---------------------------------------------------------------------------
  // ENGINE 1 (PRIMARY): IMG.LY ISNET STUDIO NEURAL MATTING (rembg-equivalent!)
  // ---------------------------------------------------------------------------
  options.onStatus?.('Memuat AI ISNet Studio (presisi rambut, kebaya & veil)...');
  const imglyRemoveBg = await loadImglyIsnet();
  if (imglyRemoveBg) {
    try {
      const inputBlob = await new Promise<Blob>((resolve, reject) => {
        origCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Gagal encode input blob'))),
          'image/png'
        );
      });

      const outBlob = await imglyRemoveBg(inputBlob, {
        model: 'isnet_fp16',
        device: 'cpu',
        output: { format: 'image/png', quality: 1 },
        progress: (key, current, total) => {
          if (total > 0 && key.includes('fetch')) {
            const pct = Math.min(99, Math.round((current / total) * 100));
            options.onStatus?.(
              `Mengunduh model AI ISNet Studio (${pct}% — sekali saja, tersimpan di browser)...`
            );
          } else if (key.includes('compute')) {
            options.onStatus?.(
              'AI ISNet sedang memotong detail rambut, gaun & tepi...'
            );
          }
        },
      });

      const outUrl = await blobToDataUrl(outBlob);
      const aiImg = await loadHtmlImage(outUrl);
      const aiCanvas = document.createElement('canvas');
      aiCanvas.width = w;
      aiCanvas.height = h;
      const aiCtx = aiCanvas.getContext('2d', { willReadFrequently: true });
      if (aiCtx) {
        aiCtx.drawImage(aiImg, 0, 0, w, h);
        const aiPx = aiCtx.getImageData(0, 0, w, h).data;
        fgMask = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          fgMask[i] = aiPx[i * 4 + 3] / 255;
        }
        engine = 'isnet-studio';
      }
    } catch {
      fgMask = null;
    }
  }

  // ---------------------------------------------------------------------------
  // ENGINE 2 (FALLBACK): MEDIAPIPE IMAGE SEGMENTER
  // ---------------------------------------------------------------------------
  if (!fgMask) {
    options.onStatus?.('Menjalankan AI pemotong latar cadangan (MediaPipe)...');
    const segmenter = await loadMediaPipeSegmenter();
    if (segmenter) {
      try {
        const seg = segmenter.segment(srcCanvas);
        const masks = seg.confidenceMasks;
        if (masks && masks.length > 0) {
          const targetMask = masks.length > 1 ? masks[1] : masks[0];
          const raw = targetMask.getAsFloat32Array();
          const mw = targetMask.width;
          const mh = targetMask.height;

          let centerSum = 0;
          let centerN = 0;
          let borderSum = 0;
          let borderN = 0;
          for (let y = 0; y < mh; y += 2) {
            for (let x = 0; x < mw; x += 2) {
              const v = raw[y * mw + x];
              if (
                x > mw * 0.3 &&
                x < mw * 0.7 &&
                y > mh * 0.25 &&
                y < mh * 0.8
              ) {
                centerSum += v;
                centerN++;
              } else if (x < mw * 0.08 || x > mw * 0.92 || y < mh * 0.08) {
                borderSum += v;
                borderN++;
              }
            }
          }
          const invert =
            centerN > 0 &&
            borderN > 0 &&
            centerSum / centerN < borderSum / borderN;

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
  }

  // ---------------------------------------------------------------------------
  // ENGINE 3 (OFFLINE FALLBACK): SMART BACKDROP
  // ---------------------------------------------------------------------------
  if (!fgMask) {
    options.onStatus?.('Memotong latar otomatis (Smart Backdrop)...');
    fgMask = buildSmartBackdropAlphaMask(px, w, h, threshold);
  }

  // ---------------------------------------------------------------------------
  // PHOTOSHOP-GRADE POST-PROCESSING: DESPECKLE + ANTI-HALO + COLOR DECONTAMINATION
  // ---------------------------------------------------------------------------
  options.onStatus?.('Merapikan tepi, menghapus halo & membersihkan noda latar...');

  // 1. Remove floating background specks/islands
  despeckleAlphaIslands(fgMask, w, h);

  // 2. Optional inward edge erosion (shrink) to shave light-wrap background outlines
  let refined = edgeShrinkPx > 0 ? erodeAlpha(fgMask, w, h, edgeShrinkPx) : fgMask;

  // 3. For ISNet (already crisp alpha matting), keep natural hair alpha unless user tweaks threshold strongly;
  //    for MediaPipe/Smart Backdrop, apply subtle 3x3 anti-alias feathering + smoothstep cutoff.
  const isNativeMatte = engine === 'isnet-studio';
  if (!isNativeMatte) {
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
            sum += refined[ny * w + nx];
            cnt++;
          }
        }
        blurred[y * w + x] = sum / cnt;
      }
    }
    refined = blurred;
  }

  // Apply threshold/feather curve (kills faint semi-transparent outdoor bokeh haze < 0.20 while preserving crisp hair/lace!)
  const lo = isNativeMatte
    ? Math.max(0.12, (threshold - 0.24) * 0.95)
    : Math.max(0.02, threshold - feather * 0.5);
  const hi = isNativeMatte
    ? Math.min(0.98, Math.max(lo + 0.16, 0.78 + (threshold - 0.45) * 0.55))
    : Math.min(0.98, threshold + feather * 0.5);

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const t = Math.max(
        0,
        Math.min(1, (refined[idx] - lo) / Math.max(0.01, hi - lo))
      );
      const smooth = isNativeMatte ? t : t * t * (3 - 2 * t);
      const a = Math.round(smooth * 255);
      px[idx * 4 + 3] = a < 10 ? 0 : a > 246 ? 255 : a;
      if (a >= 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // 4. Edge Color Decontamination — kills white/grey/colored fringes on dark 3D stages!
  decontaminateEdgeColors(px, w, h);

  sctx.putImageData(imgData, 0, 0);

  // Tight transparent trim
  if (maxX <= minX + 16 || maxY <= minY + 16) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }
  const pad = 10;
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

  // Save matching cropped original photo so the interactive Touch-Up Brush can Restore exact pixels!
  const origCropCanvas = document.createElement('canvas');
  origCropCanvas.width = cw;
  origCropCanvas.height = ch;
  const ocCtx = origCropCanvas.getContext('2d');
  let alignedOriginalDataUrl = '';
  if (ocCtx) {
    ocCtx.drawImage(origCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
    alignedOriginalDataUrl = origCropCanvas.toDataURL('image/jpeg', 0.86);
  }

  // Optional soft bottom waist feather fade (for half-body portraits)
  const bottomFade = Math.max(
    0,
    Math.min(0.25, options.bottomFadeFraction ?? 0)
  );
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

  options.onStatus?.('Menyimpan hasil standee 2.5D resolusi tinggi...');
  let dataUrl = outCanvas.toDataURL('image/webp', 0.9);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = outCanvas.toDataURL('image/png');
  }

  return { dataUrl, alignedOriginalDataUrl, width: cw, height: ch, engine };
}
