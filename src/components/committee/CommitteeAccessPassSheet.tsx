'use client';

import React, { useEffect, useState } from 'react';
import {
  Copy,
  Eye,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CommitteeAccessPass,
  CommitteeHubConfig,
  CommitteePermissionScope,
} from '@/types';
import {
  ALL_COMMITTEE_SCOPES,
  buildCommitteeWaShareMessage,
  COMMITTEE_PASS_PRESETS,
  COMMITTEE_SCOPE_LABELS,
  createCommitteeAccessPass,
  generateCommitteePin,
  generateCommitteeShareToken,
  isValidCommitteePin,
  normalizeCommitteePin,
} from '@/lib/committeeHub';

interface CommitteeAccessPassSheetProps {
  hub: CommitteeHubConfig;
  eventLabel: string;
  siteOrigin: string;
  onSaveHub: (nextHub: CommitteeHubConfig, toastMsg?: string) => Promise<void> | void;
  onCopyFeedback: (msg: string) => void;
  onOpenTeamAccounts?: () => void;
}

export const CommitteeAccessPassSheet: React.FC<CommitteeAccessPassSheetProps> = ({
  hub,
  eventLabel,
  siteOrigin,
  onSaveHub,
  onCopyFeedback,
  onOpenTeamAccounts,
}) => {
  const cleanOrigin = (siteOrigin || 'https://meplan.biz.id').replace(/\/+$/, '');
  const masterShareUrl = `${cleanOrigin}/panitia/${hub.access.shareToken}`;
  const [masterPinDraft, setMasterPinDraft] = useState(hub.access.pinCode || '');

  // Create custom pass modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [passLabelDraft, setPassLabelDraft] = useState('');
  const [passHintDraft, setPassHintDraft] = useState('');
  const [passPinDraft, setPassPinDraft] = useState(() => generateCommitteePin(6));
  const [passScopesDraft, setPassScopesDraft] = useState<CommitteePermissionScope[]>([
    'rundown',
  ]);
  const [passAllowUploadDraft, setPassAllowUploadDraft] = useState(false);

  // Inline PIN drafts per pass
  const [passPinInputs, setPassPinInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (hub.access.pinCode) setMasterPinDraft(hub.access.pinCode);
  }, [hub.access.pinCode]);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const p of hub.accessPasses || []) {
      map[p.id] = p.pinCode || '';
    }
    setPassPinInputs(map);
  }, [hub.accessPasses]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onCopyFeedback(label);
    } catch {
      onCopyFeedback('Gagal menyalin otomatis. Silakan salin manual.');
    }
  };

  const handleSaveMasterPin = async () => {
    const clean = normalizeCommitteePin(masterPinDraft);
    if (!isValidCommitteePin(clean)) {
      onCopyFeedback('PIN harus 4–8 karakter (huruf atau angka).');
      return;
    }
    setMasterPinDraft(clean);
    await onSaveHub(
      {
        ...hub,
        access: {
          ...hub.access,
          pinCode: clean,
          updatedAt: new Date().toISOString(),
        },
      },
      `PIN Master disimpan & dienkripsi AES-256 (${clean}). Sesi lama keluar otomatis.`
    );
  };

  const handleCreatePresetPass = async (presetId: string) => {
    const preset = COMMITTEE_PASS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const created = createCommitteeAccessPass({
      label: preset.label,
      divisionHint: preset.divisionHint,
      scopes: preset.scopes,
      allowUpload: preset.allowUpload,
    });
    await onSaveHub(
      {
        ...hub,
        accessPasses: [...(hub.accessPasses || []), created],
      },
      `Pass "${created.label}" siap dipakai! Link 21-kar & PIN terenkripsi sudah dibuat.`
    );
  };

  const handleCreateCustomPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passLabelDraft.trim()) return;
    const cleanPin = normalizeCommitteePin(passPinDraft);
    if (!isValidCommitteePin(cleanPin)) {
      onCopyFeedback('PIN harus 4–8 karakter.');
      return;
    }
    const created = createCommitteeAccessPass({
      label: passLabelDraft.trim(),
      divisionHint: passHintDraft.trim(),
      scopes: passScopesDraft,
      allowUpload: passAllowUploadDraft,
      pinCode: cleanPin,
    });
    setShowCreateModal(false);
    setPassLabelDraft('');
    setPassHintDraft('');
    setPassPinDraft(generateCommitteePin(6));
    await onSaveHub(
      {
        ...hub,
        accessPasses: [...(hub.accessPasses || []), created],
      },
      `Pass khusus "${created.label}" berhasil dibuat.`
    );
  };

  const updatePass = async (
    passId: string,
    updater: (p: CommitteeAccessPass) => CommitteeAccessPass,
    toastMsg?: string
  ) => {
    await onSaveHub(
      {
        ...hub,
        accessPasses: (hub.accessPasses || []).map((p) =>
          p.id === passId ? updater(p) : p
        ),
      },
      toastMsg
    );
  };

  const passes = hub.accessPasses || [];

  return (
    <div className="space-y-4">
      {onOpenTeamAccounts && (
        <div className="rounded-3xl bg-gradient-to-r from-[#FAF3E3] via-[#FFFDF9] to-[#FAF3E3] border border-[#D4AF37]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-[#D4AF37] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-[#1C1610]">
                Akun Login Tim &amp; Izin Per-Modul (Username / Email Google + Password/PIN)
              </p>
              <p className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                Buat peran custom bebas sesuai kebutuhan acara Anda, lalu centang langsung menu apa saja yang boleh dibuka tiap panitia (Checklist, Anggaran, Tamu, Ruang Panitia, Tema/Musik, Jadwal, atau Delegasi Kelola Tim).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenTeamAccounts}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-[#FAF6EE] text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Kelola Akun Login Tim &rarr;</span>
          </button>
        </div>
      )}

      {/* MASTER PASS CARD */}
      <div className="rounded-3xl bg-white border border-[#D4AF37]/45 p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/45 flex items-center justify-center text-[#8B6914] shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-extrabold text-[#1C1610]">
                  Master Pass — Koordinator / EO Lead
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[#1C1610] text-[#FAF6EE] text-[10px] font-bold">
                  Akses Semua Modul
                </span>
              </div>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Link acak 21 karakter + PIN terenkripsi AES-256-GCM. Untuk kru per seksi (MC, Dekor, LO), buat Pass Tim terpisah di bawah biar nggak salah edit modul orang lain.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={hub.access.enabled}
              onChange={(e) =>
                void onSaveHub(
                  {
                    ...hub,
                    access: {
                      ...hub.access,
                      enabled: e.target.checked,
                      updatedAt: new Date().toISOString(),
                    },
                  },
                  e.target.checked
                    ? 'Akses Ruang Panitia diaktifkan.'
                    : 'Seluruh akses Ruang Panitia dimatikan sementara.'
                )
              }
              className="w-4 h-4 accent-[#C5A059] rounded"
            />
            <span>{hub.access.enabled ? 'Aktif' : 'Nonaktif'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#8B6914]">
              <span className="inline-flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5" /> Link Master (21-Kar Base62)
              </span>
              <span className="font-mono text-[10px] truncate max-w-[140px]">
                {hub.access.shareToken}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={masterShareUrl}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-mono text-stone-800"
              />
              <button
                type="button"
                onClick={() => void copyText(masterShareUrl, 'Link Master disalin!')}
                className="px-3 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Salin
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-0.5">
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    buildCommitteeWaShareMessage({
                      eventLabel,
                      shareUrl: masterShareUrl,
                      pinCode: hub.access.pinCode,
                      allowPanitiaEdit: hub.access.allowPanitiaEdit,
                      passLabel: 'Koordinator Utama (Master)',
                      requirePin: hub.access.requirePin !== false,
                    }),
                    'Pesan WA Master Pass disalin!'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3 h-3" /> Salin Pesan WA
              </button>
              <a
                href={masterShareUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Eye className="w-3 h-3" /> Buka Portal
              </a>
              <button
                type="button"
                onClick={() =>
                  void onSaveHub(
                    {
                      ...hub,
                      access: {
                        ...hub.access,
                        shareToken: generateCommitteeShareToken(21),
                        updatedAt: new Date().toISOString(),
                      },
                    },
                    'Link Master 21-kar baru dibuat. Link lama langsung hangus.'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-stone-200 hover:border-rose-300 text-stone-600 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Putar Link
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/30 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#8B6914]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> PIN Master (AES-256)
              </span>
              <button
                type="button"
                onClick={() => {
                  const p = generateCommitteePin(6);
                  setMasterPinDraft(p);
                  void onSaveHub(
                    {
                      ...hub,
                      access: {
                        ...hub.access,
                        pinCode: p,
                        updatedAt: new Date().toISOString(),
                      },
                    },
                    `PIN Master acak baru: ${p}`
                  );
                }}
                className="underline hover:text-[#1C1610] cursor-pointer"
              >
                Acak PIN
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={masterPinDraft}
                maxLength={8}
                onChange={(e) =>
                  setMasterPinDraft(e.target.value.replace(/[^0-9A-Za-z]/g, ''))
                }
                placeholder="Contoh: 191226"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-stone-200 text-sm font-mono font-extrabold tracking-widest text-[#1C1610]"
              />
              <button
                type="button"
                onClick={() => void handleSaveMasterPin()}
                className="px-3 py-2 rounded-xl bg-[#C5A059] hover:bg-[#B28B42] text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Simpan PIN
              </button>
            </div>
            <div className="flex flex-col gap-1 pt-0.5 text-[11px] text-stone-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hub.access.allowPanitiaEdit}
                  onChange={(e) =>
                    void onSaveHub(
                      {
                        ...hub,
                        access: { ...hub.access, allowPanitiaEdit: e.target.checked },
                      },
                      e.target.checked
                        ? 'Master Pass diizinkan mengedit semua modul.'
                        : 'Master Pass disetel Baca & Komentar saja.'
                    )
                  }
                  className="accent-[#C5A059]"
                />
                <span>Izinkan edit modul (Master Pass)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hub.access.allowPanitiaUpload}
                  onChange={(e) =>
                    void onSaveHub(
                      {
                        ...hub,
                        access: { ...hub.access, allowPanitiaUpload: e.target.checked },
                      },
                      e.target.checked
                        ? 'Upload foto/denah Master Pass diaktifkan.'
                        : 'Upload foto/denah Master Pass dimatikan.'
                    )
                  }
                  className="accent-[#C5A059]"
                />
                <span>Izinkan upload denah &amp; foto (Master Pass)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hub.access.requirePin === false}
                  onChange={(e) =>
                    void onSaveHub(
                      {
                        ...hub,
                        access: {
                          ...hub.access,
                          requirePin: !e.target.checked,
                          updatedAt: new Date().toISOString(),
                        },
                      },
                      e.target.checked
                        ? 'Mode Buka Langsung Tanpa PIN aktif untuk Link Master (tetap dilindungi Cloudflare & link 21-kar).'
                        : 'Wajib PIN diaktifkan kembali untuk Link Master.'
                    )
                  }
                  className="accent-emerald-600"
                />
                <span>Buka langsung dari link WA tanpa ketik PIN</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* SCOPED MULTI-CREW / EO ACCESS PASSES */}
      <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#C5A059]" />
              Pass Khusus Per Tim / Kru EO ({passes.length})
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Bagi link &amp; PIN terpisah per tim (misal MC khusus edit naskah, Venue khusus denah, LO baca live saja). Kerja bareng puluhan kru tanpa saling timpa!
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPassPinDraft(generateCommitteePin(6));
              setShowCreateModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#1C1610] hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Pass Kustom
          </button>
        </div>

        {/* 1-Click EO Team Presets */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-stone-600">
            Tambah cepat 1 klik sesuai peran EO / Panitia:
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {COMMITTEE_PASS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => void handleCreatePresetPass(preset.id)}
                title={preset.description}
                className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] hover:bg-[#F3E5C8] border border-[#D4AF37]/40 text-[#8B6914] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Existing Scoped Passes Grid */}
        {passes.length === 0 ? (
          <div className="rounded-2xl bg-stone-50 border border-dashed border-stone-200 p-4 text-center text-xs text-stone-500">
            Belum ada pass khusus per tim. Klik salah satu preset di atas untuk langsung membuat link &amp; PIN terpisah (misal khusus MC atau Tim Acara).
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {passes.map((pass) => {
              const pUrl = `${cleanOrigin}/panitia/${pass.shareToken}`;
              const pinVal = passPinInputs[pass.id] ?? pass.pinCode ?? '';
              return (
                <div
                  key={pass.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    pass.enabled
                      ? 'bg-[#FAF6EE]/65 border-[#D4AF37]/40'
                      : 'bg-stone-50 border-stone-200 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#1C1610] truncate">
                        {pass.label}
                      </div>
                      <div className="flex items-center gap-1 flex-wrap mt-1">
                        {pass.scopes.length === 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-bold">
                            Baca Live + Komentar
                          </span>
                        ) : (
                          pass.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-2 py-0.5 rounded-full bg-white border border-[#D4AF37]/40 text-[#8B6914] text-[10px] font-bold"
                            >
                              Edit: {COMMITTEE_SCOPE_LABELS[sc]}
                            </span>
                          ))
                        )}
                        {pass.allowUpload && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Upload ✓
                          </span>
                        )}
                        {pass.requirePin === false && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                            ⚡ Buka Langsung Tanpa PIN
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pass.enabled}
                          onChange={(e) =>
                            void updatePass(
                              pass.id,
                              (p) => ({
                                ...p,
                                enabled: e.target.checked,
                                updatedAt: new Date().toISOString(),
                              }),
                              e.target.checked
                                ? `Pass "${pass.label}" diaktifkan.`
                                : `Pass "${pass.label}" dinonaktifkan.`
                            )
                          }
                          className="accent-[#C5A059]"
                        />
                        <span>{pass.enabled ? 'On' : 'Off'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveHub(
                            {
                              ...hub,
                              accessPasses: passes.filter((x) => x.id !== pass.id),
                            },
                            `Pass "${pass.label}" dihapus.`
                          )
                        }
                        title="Hapus pass ini"
                        className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Pass PIN + Actions */}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={8}
                      value={pinVal}
                      onChange={(e) =>
                        setPassPinInputs((prev) => ({
                          ...prev,
                          [pass.id]: e.target.value.replace(/[^0-9A-Za-z]/g, ''),
                        }))
                      }
                      aria-label={`PIN ${pass.label}`}
                      className="w-28 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-mono font-extrabold tracking-widest text-[#1C1610]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = normalizeCommitteePin(pinVal);
                        if (!isValidCommitteePin(clean)) {
                          onCopyFeedback('PIN harus 4–8 karakter.');
                          return;
                        }
                        void updatePass(
                          pass.id,
                          (p) => ({
                            ...p,
                            pinCode: clean,
                            updatedAt: new Date().toISOString(),
                          }),
                          `PIN "${pass.label}" disimpan (${clean}).`
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-[#C5A059] text-[11px] font-bold text-stone-700 cursor-pointer"
                    >
                      Simpan PIN
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updatePass(
                          pass.id,
                          (p) => ({
                            ...p,
                            shareToken: generateCommitteeShareToken(21),
                            updatedAt: new Date().toISOString(),
                          }),
                          `Link baru untuk "${pass.label}" dibuat.`
                        )
                      }
                      title="Putar link baru khusus tim ini"
                      className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-rose-300 text-stone-500 hover:text-rose-600 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pass.requirePin === false}
                      onChange={(e) =>
                        void updatePass(
                          pass.id,
                          (p) => ({
                            ...p,
                            requirePin: !e.target.checked,
                            updatedAt: new Date().toISOString(),
                          }),
                          e.target.checked
                            ? `Pass "${pass.label}" bisa dibuka langsung dari link WA tanpa ketik PIN.`
                            : `Pass "${pass.label}" kembali mewajibkan PIN.`
                        )
                      }
                      className="accent-emerald-600"
                    />
                    <span>Buka langsung dari link WA tanpa ketik PIN</span>
                  </label>

                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          buildCommitteeWaShareMessage({
                            eventLabel,
                            shareUrl: pUrl,
                            pinCode: pass.pinCode,
                            allowPanitiaEdit: pass.scopes.length > 0,
                            passLabel: pass.label,
                            scopes: pass.scopes,
                            requirePin: pass.requirePin !== false,
                          }),
                          `Pesan WA untuk "${pass.label}" disalin!`
                        )
                      }
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Salin Pesan WA Tim
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(pUrl, `Link "${pass.label}" disalin!`)}
                      className="py-1.5 px-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Link
                    </button>
                    <a
                      href={pUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="py-1.5 px-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Buka
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE CUSTOM PASS MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateCustomPass}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#D4AF37]/40 p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif text-lg font-bold text-[#1C1610]">
                Buat Pass Tim / Kru EO Kustom
              </h4>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-xl bg-stone-100 text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Nama Pass / Tim *
                </label>
                <input
                  type="text"
                  required
                  value={passLabelDraft}
                  onChange={(e) => setPassLabelDraft(e.target.value)}
                  placeholder="Contoh: Tim Dokumentasi & Foto VIP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Label Seksi (opsional)
                  </label>
                  <input
                    type="text"
                    value={passHintDraft}
                    onChange={(e) => setPassHintDraft(e.target.value)}
                    placeholder="cth: Dokumentasi"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    PIN Akses (4–8 kar) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={passPinDraft}
                    onChange={(e) =>
                      setPassPinDraft(e.target.value.replace(/[^0-9A-Za-z]/g, ''))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs font-mono font-extrabold tracking-widest"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-stone-700">
                  Pilih Modul yang Boleh Diedit Tim Ini:
                </div>
                <p className="text-[11px] text-stone-500">
                  Kosongkan semua bila tim ini cukup <b>Baca Live + Komentar</b> saja.
                </p>
                <div className="space-y-1.5 pt-1">
                  {ALL_COMMITTEE_SCOPES.map((sc) => {
                    const checked = passScopesDraft.includes(sc);
                    return (
                      <label
                        key={sc}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#FAF6EE]/80 border border-stone-200 text-xs font-semibold text-stone-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPassScopesDraft((p) => [...p, sc]);
                            } else {
                              setPassScopesDraft((p) => p.filter((x) => x !== sc));
                            }
                          }}
                          className="accent-[#C5A059] w-4 h-4"
                        />
                        <span>{COMMITTEE_SCOPE_LABELS[sc]}</span>
                      </label>
                    );
                  })}
                  <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={passAllowUploadDraft}
                      onChange={(e) => setPassAllowUploadDraft(e.target.checked)}
                      className="accent-emerald-600 w-4 h-4"
                    />
                    <span>Izinkan upload foto &amp; denah gedung</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] text-white text-xs font-extrabold cursor-pointer"
              >
                Simpan &amp; Buat Link
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
