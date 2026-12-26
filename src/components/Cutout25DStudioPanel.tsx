'use client';

import React, { useState } from 'react';
import { Loader2, Scissors, Sparkles, Trash2, Upload } from 'lucide-react';
import type { WeddingSettings } from '@/types';
import { autoCutoutPerson25D } from '@/lib/cutout25d';
import { resolveCinema3DWorld } from '@/lib/cinema3dWorlds';

interface Cutout25DStudioPanelProps {
  settings: WeddingSettings;
  onUpdateSettings: (patch: Partial<WeddingSettings>) => void;
}

type CutoutSlotKey = 'coupleCutoutUrl' | 'groomCutoutUrl' | 'brideCutoutUrl';

export const Cutout25DStudioPanel: React.FC<Cutout25DStudioPanelProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [busySlot, setBusySlot] = useState<CutoutSlotKey | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [threshold, setThreshold] = useState<number>(0.46);
  const [feather, setFeather] = useState<number>(0.18);
  const [softWaistFade, setSoftWaistFade] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const world = resolveCinema3DWorld(settings);

  const runCutoutFromSrc = async (slot: CutoutSlotKey, sourceUrl: string) => {
    setBusySlot(slot);
    setErrorMsg('');
    setStatusMsg('Menyiapkan pemotong latar AI 2.5D...');
    try {
      const res = await autoCutoutPerson25D(sourceUrl, {
        threshold,
        feather,
        maxHeight: 920,
        bottomFadeFraction: softWaistFade ? 0.12 : 0,
        onStatus: (m) => setStatusMsg(m),
      });
      onUpdateSettings({ [slot]: res.dataUrl });
      setStatusMsg(
        res.engine === 'mediapipe-ai'
          ? 'Berhasil! Latar belakang dipotong presisi pakai AI 2.5D.'
          : 'Berhasil! Latar dipotong otomatis (Smart Backdrop).'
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

  /** Direct upload for PNG/WebP cutouts already trimmed in Gemini / Photoshop / Canva (preserves exact transparency!) */
  const handleDirectTransparentPick = (slot: CutoutSlotKey, file?: File | null) => {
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
        const maxH = 960;
        const sc = Math.min(1, maxH / Math.max(1, img.naturalHeight || img.height));
        const cw = Math.max(64, Math.round((img.naturalWidth || img.width) * sc));
        const ch = Math.max(64, Math.round((img.naturalHeight || img.height) * sc));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, cw, ch);
          let out = canvas.toDataURL('image/webp', 0.9);
          if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png');
          onUpdateSettings({ [slot]: out });
          setStatusMsg('Berhasil! PNG/WebP transparan langsung terpasang tanpa potong ulang.');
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
      hint: 'Berdiri di panggung utama tengah ruang 3D',
      existingPhotoSrc: settings.heroPrewedUrl || settings.coverBgUrl,
      fallbackPreview: world.plates.coupleCutout,
    },
    {
      key: 'groomCutoutUrl',
      label: 'Standee Mempelai Pria',
      hint: 'Muncul saat kamera belok kiri',
      existingPhotoSrc: settings.groomPhotoUrl,
      fallbackPreview: world.plates.groomCutout,
    },
    {
      key: 'brideCutoutUrl',
      label: 'Standee Mempelai Wanita',
      hint: 'Muncul saat kamera belok kanan',
      existingPhotoSrc: settings.bridePhotoUrl,
      fallbackPreview: world.plates.brideCutout,
    },
  ];

  return (
    <div className="mt-4 rounded-2xl border border-[#D4AF37]/35 bg-stone-950/90 p-3.5 sm:p-4 text-white space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F9E8BE] flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Studio Potong Orang 2.5D (Auto Remove Background)</span>
          </p>
          <p className="text-[11px] text-stone-300 mt-0.5">
            Unggah foto atau potong langsung dari foto yang sudah ada supaya mempelai berdiri 2.5D di dalam ruang 3D WebGL.
          </p>
        </div>
      </div>

      {/* Precision sliders + Half-Body Soft Waist Fade option */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white/5 rounded-xl p-2.5 border border-white/10 items-center">
        <label className="block text-[11px] text-stone-300 space-y-1">
          <div className="flex justify-between">
            <span>Ketegasan Potong</span>
            <span className="font-bold text-[#F9E8BE]">{Math.round(threshold * 100)}%</span>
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
            <span>Kehalusan Tepi</span>
            <span className="font-bold text-[#F9E8BE]">{Math.round(feather * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.35}
            step={0.02}
            value={feather}
            onChange={(e) => setFeather(parseFloat(e.target.value))}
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
          <span>Gradasi bawah lembut (untuk foto setengah badan)</span>
        </label>
      </div>

      {statusMsg && (
        <p className="text-[11px] text-[#F9E8BE] flex items-center gap-1.5">
          {busySlot ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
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

              {/* Mini preview standing inside the active 3D world courtyard! */}
              <div
                className="relative h-32 rounded-lg overflow-hidden border border-white/15 flex items-end justify-center bg-cover bg-center"
                style={{ backgroundImage: `url(${world.plates.courtyard})` }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />
                <img
                  src={previewSrc}
                  alt={slot.label}
                  className="relative z-10 max-h-[88%] max-w-[88%] object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#e1be4c] text-stone-950 text-[10px] font-extrabold cursor-pointer transition-colors" title="Unggah foto biasa (punya background) — AI otomatis menghapus latar">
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

                <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold cursor-pointer transition-colors" title="Unggah PNG/WebP transparan yang sudah dipotong di Gemini / Photoshop">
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

                {slot.existingPhotoSrc && (
                  <button
                    type="button"
                    disabled={Boolean(busySlot)}
                    onClick={() => runCutoutFromSrc(slot.key, slot.existingPhotoSrc!)}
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
    </div>
  );
};
