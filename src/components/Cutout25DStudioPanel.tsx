'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Eye,
  Loader2,
  Paintbrush,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { WeddingSettings } from '@/types';
import { autoCutoutPerson25D } from '@/lib/cutout25d';
import { resolveCinema3DWorld } from '@/lib/cinema3dWorlds';

interface Cutout25DStudioPanelProps {
  settings: WeddingSettings;
  onUpdateSettings: (patch: Partial<WeddingSettings>) => void;
}

type CutoutSlotKey = 'coupleCutoutUrl' | 'groomCutoutUrl' | 'brideCutoutUrl';

interface BrushEditorModalProps {
  slotLabel: string;
  cutoutSrc: string;
  originalSrc?: string;
  stageBackdropUrl: string;
  onCancel: () => void;
  onSave: (refinedDataUrl: string) => void;
}

const BrushTouchUpModal: React.FC<BrushEditorModalProps> = ({
  slotLabel,
  cutoutSrc,
  originalSrc,
  stageBackdropUrl,
  onCancel,
  onSave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [tool, setTool] = useState<'erase' | 'restore'>('erase');
  const [brushSize, setBrushSize] = useState<number>(28);
  const [previewBg, setPreviewBg] = useState<'stage' | 'checker'>('stage');
  const [undoCount, setUndoCount] = useState<number>(0);
  const [hasOriginal, setHasOriginal] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cw = Math.max(64, img.naturalWidth || img.width);
      const ch = Math.max(64, img.naturalHeight || img.height);
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        undoStackRef.current = [ctx.getImageData(0, 0, cw, ch)];
        setUndoCount(0);
      }

      if (originalSrc) {
        const oImg = new Image();
        oImg.crossOrigin = 'anonymous';
        oImg.onload = () => {
          if (!active) return;
          const oc = document.createElement('canvas');
          oc.width = cw;
          oc.height = ch;
          const octx = oc.getContext('2d', { willReadFrequently: true });
          if (octx) {
            octx.drawImage(oImg, 0, 0, cw, ch);
            origCanvasRef.current = oc;
            setHasOriginal(true);
          }
        };
        oImg.src = originalSrc;
      }
      setLoading(false);
    };
    img.onerror = () => setLoading(false);
    img.src = cutoutSrc;

    return () => {
      active = false;
    };
  }, [cutoutSrc, originalSrc]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const applyDab = useCallback(
    (x: number, y: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const radius = Math.max(4, (brushSize / 2) * (canvas.width / 460));

      if (tool === 'erase') {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        const grad = ctx.createRadialGradient(x, y, radius * 0.45, x, y, radius);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.75, 'rgba(0,0,0,0.82)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (tool === 'restore' && origCanvasRef.current) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(origCanvasRef.current, 0, 0);
        ctx.restore();
      }
    },
    [brushSize, tool]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (canvas && ctx) {
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const stack = undoStackRef.current;
      stack.push(snap);
      if (stack.length > 16) stack.shift();
      setUndoCount(stack.length - 1);
    }
    drawingRef.current = true;
    const pt = toCanvasCoords(e);
    lastPtRef.current = pt;
    applyDab(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const pt = toCanvasCoords(e);
    const prev = lastPtRef.current || pt;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const step = Math.max(2, brushSize * 0.25);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      applyDab(prev.x + (pt.x - prev.x) * u, prev.y + (pt.y - prev.y) * u);
    }
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx || undoStackRef.current.length <= 1) return;
    const prev = undoStackRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
      setUndoCount(Math.max(0, undoStackRef.current.length - 1));
    }
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let out = canvas.toDataURL('image/webp', 0.9);
    if (!out.startsWith('data:image/webp')) {
      out = canvas.toDataURL('image/png');
    }
    onSave(out);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-[#D4AF37]/45 bg-stone-950 text-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-[#F9E8BE] flex items-center gap-1.5">
              <Paintbrush className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Rapikan Manual — {slotLabel}</span>
            </p>
            <p className="text-[10px] text-stone-400">
              Usap pakai mouse / jari untuk hapus sisa latar atau pulihkan detail gaun &amp; rambut.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('erase')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                tool === 'erase'
                  ? 'bg-rose-500 text-white'
                  : 'bg-white/10 text-stone-200 hover:bg-white/20'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Hapus Latar</span>
            </button>
            <button
              type="button"
              disabled={!hasOriginal}
              onClick={() => setTool('restore')}
              title={
                hasOriginal
                  ? 'Pulihkan area foto asli yang terpotong'
                  : 'Tersedia setelah memotong foto dengan Potong AI'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors disabled:opacity-40 ${
                tool === 'restore'
                  ? 'bg-emerald-500 text-stone-950'
                  : 'bg-white/10 text-stone-200 hover:bg-white/20'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Pulihkan Foto</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-[11px] text-stone-300">
              <span>Kuas</span>
              <input
                type="range"
                min={8}
                max={64}
                step={2}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-20 accent-[#D4AF37]"
              />
              <span className="font-mono text-[10px] text-[#F9E8BE] w-7">
                {brushSize}px
              </span>
            </label>

            <button
              type="button"
              disabled={undoCount <= 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-[11px] font-bold cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Urungkan</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setPreviewBg((p) => (p === 'stage' ? 'checker' : 'stage'))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{previewBg === 'stage' ? 'Latar 3D' : 'Transparan'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Canvas Area */}
        <div
          className="relative flex-1 min-h-[320px] max-h-[58vh] flex items-center justify-center p-4 overflow-hidden select-none"
          style={
            previewBg === 'stage'
              ? {
                  backgroundImage: `url(${stageBackdropUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {
                  backgroundColor: '#1f1f1f',
                  backgroundImage:
                    'linear-gradient(45deg, #2d2d2d 25%, transparent 25%), linear-gradient(-45deg, #2d2d2d 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d2d2d 75%), linear-gradient(-45deg, transparent 75%, #2d2d2d 75%)',
                  backgroundSize: '18px 18px',
                  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
                }
          }
        >
          {loading && (
            <Loader2 className="w-6 h-6 animate-spin text-[#D4AF37]" />
          )}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-h-[52vh] max-w-full w-auto h-auto touch-none cursor-crosshair drop-shadow-[0_10px_22px_rgba(0,0,0,0.75)] ${
              loading ? 'hidden' : 'block'
            }`}
          />
        </div>

        <div className="px-4 py-3 border-t border-white/10 flex items-center justify-end gap-2 bg-stone-950">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-stone-200 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#e5c14e] text-stone-950 text-xs font-extrabold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Simpan Standee</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const Cutout25DStudioPanel: React.FC<Cutout25DStudioPanelProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [busySlot, setBusySlot] = useState<CutoutSlotKey | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [threshold, setThreshold] = useState<number>(0.45);
  const [edgeShrinkPx, setEdgeShrinkPx] = useState<number>(1);
  const [softWaistFade, setSoftWaistFade] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [alignedOriginals, setAlignedOriginals] = useState<
    Partial<Record<CutoutSlotKey, string>>
  >({});
  const [touchUpSlot, setTouchUpSlot] = useState<CutoutSlotKey | null>(null);

  const world = resolveCinema3DWorld(settings);

  const runCutoutFromSrc = async (slot: CutoutSlotKey, sourceUrl: string) => {
    setBusySlot(slot);
    setErrorMsg('');
    setStatusMsg('Menyiapkan AI Studio ISNet 2.5D...');
    try {
      const res = await autoCutoutPerson25D(sourceUrl, {
        threshold,
        edgeShrinkPx,
        maxHeight: 1024,
        bottomFadeFraction: softWaistFade ? 0.12 : 0,
        onStatus: (m) => setStatusMsg(m),
      });
      onUpdateSettings({ [slot]: res.dataUrl });
      if (res.alignedOriginalDataUrl) {
        setAlignedOriginals((prev) => ({
          ...prev,
          [slot]: res.alignedOriginalDataUrl,
        }));
      }
      setStatusMsg(
        res.engine === 'isnet-studio'
          ? 'Berhasil! Dipotong presisi pakai ISNet Studio AI + anti-halo. Klik "Rapikan" jika ingin touch-up manual.'
          : res.engine === 'mediapipe-ai'
            ? 'Berhasil! Dipotong pakai MediaPipe AI + anti-halo. Klik "Rapikan" jika ingin touch-up manual.'
            : 'Berhasil! Dipotong mode offline (Smart Backdrop). Klik "Rapikan" atau gunakan tombol "PNG Siap".'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memotong latar. Coba unggah foto langsung dari perangkat.'
      );
    } finally {
      setBusySlot(null);
    }
  };

  const handleFilePick = (slot: CutoutSlotKey, file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runCutoutFromSrc(slot, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  /** Direct upload for PNG/WebP cutouts already trimmed in Gemini / Photoshop / Canva */
  const handleDirectTransparentPick = (
    slot: CutoutSlotKey,
    file?: File | null
  ) => {
    if (!file) return;
    setBusySlot(slot);
    setErrorMsg('');
    setStatusMsg('Memasang PNG/WebP transparan langsung ke panggung 3D...');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setBusySlot(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxH = 1024;
        const sc = Math.min(
          1,
          maxH / Math.max(1, img.naturalHeight || img.height)
        );
        const cw = Math.max(
          64,
          Math.round((img.naturalWidth || img.width) * sc)
        );
        const ch = Math.max(
          64,
          Math.round((img.naturalHeight || img.height) * sc)
        );
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, cw, ch);
          let out = canvas.toDataURL('image/webp', 0.9);
          if (!out.startsWith('data:image/webp'))
            out = canvas.toDataURL('image/png');
          onUpdateSettings({ [slot]: out });
          setStatusMsg(
            'Berhasil! PNG/WebP transparan langsung terpasang tanpa potong ulang.'
          );
        }
        setBusySlot(null);
      };
      img.onerror = () => {
        setErrorMsg('Gagal membaca file PNG/WebP transparan.');
        setBusySlot(null);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const slots: Array<{
    key: CutoutSlotKey;
    label: string;
    hint: string;
    existingPhotoSrc?: string;
    fallbackPreview: string;
  }> = [
    {
      key: 'coupleCutoutUrl',
      label: 'Standee Pasangan 2.5D',
      hint: 'Berdiri di panggung bulat utama ruang 3D',
      existingPhotoSrc: settings.heroPrewedUrl || settings.coverBgUrl,
      fallbackPreview: world.plates.coupleCutout,
    },
    {
      key: 'groomCutoutUrl',
      label: 'Standee Mempelai Pria',
      hint: 'Muncul saat spotlight Mempelai Pria',
      existingPhotoSrc: settings.groomPhotoUrl,
      fallbackPreview: world.plates.groomCutout,
    },
    {
      key: 'brideCutoutUrl',
      label: 'Standee Mempelai Wanita',
      hint: 'Muncul saat spotlight Mempelai Wanita',
      existingPhotoSrc: settings.bridePhotoUrl,
      fallbackPreview: world.plates.brideCutout,
    },
  ];

  const activeTouchUpMeta = touchUpSlot
    ? slots.find((s) => s.key === touchUpSlot) || null
    : null;

  return (
    <div className="mt-4 rounded-2xl border border-[#D4AF37]/35 bg-stone-950/90 p-3.5 sm:p-4 text-white space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F9E8BE] flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Studio Potong Standee 2.5D (ISNet AI + Kuas Rapikan)</span>
          </p>
          <p className="text-[11px] text-stone-300 mt-0.5">
            Otomatis hapus latar presisi tinggi (rambut, gaun, anti-halo) + bisa rapikan detail pakai kuas hapus/pulihkan, atau unggah langsung PNG transparan.
          </p>
        </div>
      </div>

      {/* Precision sliders + Anti-Halo Shrink + Half-Body Soft Waist Fade */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white/5 rounded-xl p-2.5 border border-white/10 items-center">
        <label className="block text-[11px] text-stone-300 space-y-1">
          <div className="flex justify-between">
            <span>Ketegasan Potong</span>
            <span className="font-bold text-[#F9E8BE]">
              {Math.round(threshold * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={0.75}
            step={0.02}
            value={threshold}
            onChange={(e) => setThreshold(parseFloat(e.target.value))}
            className="w-full accent-[#D4AF37]"
          />
        </label>
        <label className="block text-[11px] text-stone-300 space-y-1">
          <div className="flex justify-between">
            <span>Kikis Tepi (Anti-Halo)</span>
            <span className="font-bold text-[#F9E8BE]">{edgeShrinkPx} px</span>
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={1}
            value={edgeShrinkPx}
            onChange={(e) => setEdgeShrinkPx(parseInt(e.target.value, 10))}
            className="w-full accent-[#D4AF37]"
          />
        </label>
        <label className="flex items-center gap-2 text-[11px] text-stone-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={softWaistFade}
            onChange={(e) => setSoftWaistFade(e.target.checked)}
            className="accent-[#D4AF37] rounded"
          />
          <span>Gradasi bawah lembut (foto setengah badan)</span>
        </label>
      </div>

      {statusMsg && (
        <p className="text-[11px] text-[#F9E8BE] flex items-center gap-1.5">
          {busySlot ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37] shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          )}
          <span>{statusMsg}</span>
        </p>
      )}
      {errorMsg && (
        <p className="text-[11px] text-rose-300 font-medium">{errorMsg}</p>
      )}

      {/* 3 Cutout Slots with Mini 3D Courtyard Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {slots.map((slot) => {
          const currentVal = (settings[slot.key] || '').trim();
          const isBusy = busySlot === slot.key;
          const previewSrc = currentVal || slot.fallbackPreview;
          return (
            <div
              key={slot.key}
              className="rounded-xl border border-white/15 bg-white/5 p-2.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold text-white truncate">
                    {slot.label}
                  </p>
                  {currentVal && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                      Custom 2.5D
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-stone-400 mt-0.5">{slot.hint}</p>
              </div>

              {/* Mini preview standing inside the active 3D world hall */}
              <div
                className="relative h-32 rounded-lg overflow-hidden border border-white/15 flex items-end justify-center bg-cover bg-center"
                style={{
                  backgroundImage: `url(${
                    world.cinemaPosterUrl || world.plates.courtyard
                  })`,
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />
                <img
                  src={previewSrc}
                  alt={slot.label}
                  className="relative z-10 max-h-[88%] max-w-[88%] object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <label
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#e1be4c] text-stone-950 text-[10px] font-extrabold cursor-pointer transition-colors"
                  title="Unggah foto biasa (punya background) — ISNet Studio AI otomatis menghapus latar presisi tinggi"
                >
                  {isBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Scissors className="w-3 h-3" />
                  )}
                  <span>Potong AI</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={Boolean(busySlot)}
                    onChange={(e) => {
                      handleFilePick(slot.key, e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                <label
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold cursor-pointer transition-colors"
                  title="Unggah PNG/WebP transparan yang sudah dipotong di Gemini / Photoshop"
                >
                  <Upload className="w-3 h-3" />
                  <span>PNG Siap</span>
                  <input
                    type="file"
                    accept="image/png,image/webp"
                    className="hidden"
                    disabled={Boolean(busySlot)}
                    onChange={(e) => {
                      handleDirectTransparentPick(slot.key, e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                {currentVal && (
                  <button
                    type="button"
                    disabled={Boolean(busySlot)}
                    onClick={() => setTouchUpSlot(slot.key)}
                    className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[10px] font-extrabold cursor-pointer transition-colors"
                    title="Rapikan sisa latar atau pulihkan bagian terpotong pakai kuas manual"
                  >
                    <Paintbrush className="w-3 h-3" />
                    <span>Rapikan Kuas (Hapus / Pulihkan)</span>
                  </button>
                )}

                {slot.existingPhotoSrc && (
                  <button
                    type="button"
                    disabled={Boolean(busySlot)}
                    onClick={() =>
                      runCutoutFromSrc(slot.key, slot.existingPhotoSrc!)
                    }
                    className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F9E8BE] text-[10px] font-bold cursor-pointer disabled:opacity-50"
                    title="Potong latar otomatis dari foto profil/sampul yang sudah ada"
                  >
                    <Sparkles className="w-3 h-3" />
                  </button>
                )}

                {currentVal && (
                  <button
                    type="button"
                    disabled={Boolean(busySlot)}
                    onClick={() => onUpdateSettings({ [slot.key]: '' })}
                    className="px-2 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[10px] font-bold cursor-pointer"
                    title="Reset ke standee default dunia 3D"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Eraser / Restore Brush Modal */}
      {touchUpSlot && activeTouchUpMeta && (
        <BrushTouchUpModal
          slotLabel={activeTouchUpMeta.label}
          cutoutSrc={
            (settings[touchUpSlot] || '').trim() ||
            activeTouchUpMeta.fallbackPreview
          }
          originalSrc={alignedOriginals[touchUpSlot]}
          stageBackdropUrl={world.cinemaPosterUrl || world.plates.courtyard}
          onCancel={() => setTouchUpSlot(null)}
          onSave={(refinedDataUrl) => {
            onUpdateSettings({ [touchUpSlot]: refinedDataUrl });
            setTouchUpSlot(null);
            setStatusMsg(
              'Berhasil! Standee hasil rapikan kuas manual langsung terpasang di panggung 3D.'
            );
          }}
        />
      )}
    </div>
  );
};
