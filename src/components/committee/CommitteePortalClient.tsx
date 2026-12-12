'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import {
  CommitteeHubPanel,
  CommitteeVendorContactItem,
} from '@/components/committee/CommitteeHubPanel';
import type {
  CommitteeCommentTarget,
  CommitteeHubConfig,
} from '@/types';

interface CommitteePortalClientProps {
  initialToken?: string;
}

interface WorkspaceResponse {
  success: boolean;
  error?: string;
  clientId?: string;
  eventLabel?: string;
  actorName?: string;
  isAdmin?: boolean;
  canEdit?: boolean;
  canUpload?: boolean;
  hub?: CommitteeHubConfig;
  vendorContacts?: CommitteeVendorContactItem[];
}

const LOCAL_ACTOR_STORAGE_KEY = 'meplan_committee_actor_name';

export const CommitteePortalClient: React.FC<CommitteePortalClientProps> = ({
  initialToken = '',
}) => {
  const [tokenInput, setTokenInput] = useState<string>(initialToken.trim());
  const [activeToken, setActiveToken] = useState<string>(initialToken.trim());
  const [pinInput, setPinInput] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [actorNameInput, setActorNameInput] = useState<string>('');

  const [isCheckingMeta, setIsCheckingMeta] = useState<boolean>(Boolean(initialToken.trim()));
  const [metaFound, setMetaFound] = useState<boolean>(true);
  const [metaEnabled, setMetaEnabled] = useState<boolean>(true);
  const [eventLabel, setEventLabel] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isSubmittingPin, setIsSubmittingPin] = useState<boolean>(false);

  // Authenticated workspace state
  const [workspace, setWorkspace] = useState<{
    eventLabel: string;
    actorName: string;
    isAdmin: boolean;
    canEdit: boolean;
    canUpload: boolean;
    hub: CommitteeHubConfig;
    vendorContacts: CommitteeVendorContactItem[];
  } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  useEffect(() => {
    try {
      const savedName = window.localStorage.getItem(LOCAL_ACTOR_STORAGE_KEY);
      if (savedName) setActorNameInput(savedName);
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadWorkspace = useCallback(async (tok: string) => {
    setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/committee/workspace?token=${encodeURIComponent(tok)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json().catch(() => ({}))) as WorkspaceResponse;
      if (!res.ok || !data.success || !data.hub) {
        if (res.status === 401) {
          setWorkspace(null);
          setAuthError(data.error || 'Sesi berakhir. Silakan masukkan PIN kembali.');
        }
        return false;
      }
      setWorkspace({
        eventLabel: data.eventLabel || 'Acara Anda',
        actorName: data.actorName || 'Panitia',
        isAdmin: Boolean(data.isAdmin),
        canEdit: Boolean(data.canEdit),
        canUpload: Boolean(data.canUpload),
        hub: data.hub,
        vendorContacts: data.vendorContacts || [],
      });
      setEventLabel(data.eventLabel || '');
      setActiveToken(tok);
      setAuthError('');
      return true;
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Check link metadata & existing cookie session on mount when opened via /panitia/[token]
  useEffect(() => {
    const clean = initialToken.trim();
    if (!clean) {
      setIsCheckingMeta(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setIsCheckingMeta(true);
      try {
        const res = await fetch(
          `/api/committee/auth?token=${encodeURIComponent(clean)}`,
          { cache: 'no-store' }
        );
        const data = (await res.json().catch(() => ({}))) as {
          found?: boolean;
          enabled?: boolean;
          eventLabel?: string;
          alreadyAuthenticated?: boolean;
        };
        if (cancelled) return;
        setMetaFound(Boolean(data.found));
        setMetaEnabled(Boolean(data.enabled));
        if (data.eventLabel) setEventLabel(data.eventLabel);
        if (data.found && data.enabled && data.alreadyAuthenticated) {
          await loadWorkspace(clean);
        }
      } catch {
        if (!cancelled) {
          setAuthError('Gagal terhubung ke server. Coba muat ulang halaman.');
        }
      } finally {
        if (!cancelled) setIsCheckingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialToken, loadWorkspace]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const rawTok = (initialToken || tokenInput).trim();
    const rawPin = pinInput.trim();
    const rawActor = actorNameInput.trim();

    if (!rawTok) {
      setAuthError('Masukkan Kode Ruang atau tempel Link Ruang Panitia terlebih dahulu.');
      return;
    }
    if (!rawPin || rawPin.length < 4) {
      setAuthError('Masukkan PIN Panitia (minimal 4 karakter).');
      return;
    }

    setIsSubmittingPin(true);
    try {
      if (rawActor) {
        try {
          window.localStorage.setItem(LOCAL_ACTOR_STORAGE_KEY, rawActor);
        } catch {
          // ignore
        }
      }
      const res = await fetch('/api/committee/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: rawTok,
          pin: rawPin,
          actorName: rawActor || 'Panitia',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.token) {
        setAuthError(json.error || 'Kode ruang atau PIN salah.');
        return;
      }
      setPinInput('');
      await loadWorkspace(json.token);
    } catch {
      setAuthError('Koneksi bermasalah. Silakan coba lagi.');
    } finally {
      setIsSubmittingPin(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/committee/auth', { method: 'DELETE' });
    } catch {
      // ignore
    }
    setWorkspace(null);
    setPinInput('');
  };

  const handleSaveHub = async (nextHub: CommitteeHubConfig) => {
    if (!activeToken) return;
    // Optimistic update for snappy feel
    setWorkspace((prev) => (prev ? { ...prev, hub: nextHub } : prev));
    setIsSaving(true);
    try {
      const res = await fetch('/api/committee/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: activeToken,
          action: 'SAVE_HUB',
          hub: nextHub,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        hub?: CommitteeHubConfig;
        error?: string;
      };
      if (!res.ok || !json.success) {
        if (res.status === 401) {
          setWorkspace(null);
          setAuthError(json.error || 'Sesi berakhir. Silakan masukkan PIN kembali.');
        }
        return;
      }
      if (json.hub) {
        setWorkspace((prev) => (prev ? { ...prev, hub: json.hub! } : prev));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickAddComment = async (
    targetType: CommitteeCommentTarget,
    message: string,
    targetId?: string
  ) => {
    if (!activeToken) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/committee/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: activeToken,
          action: 'ADD_COMMENT',
          comment: { targetType, message, targetId },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        hub?: CommitteeHubConfig;
      };
      if (res.ok && json.success && json.hub) {
        setWorkspace((prev) => (prev ? { ...prev, hub: json.hub! } : prev));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickAckAnnouncement = async (announcementId: string) => {
    if (!activeToken) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/committee/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: activeToken,
          action: 'ACK_ANNOUNCEMENT',
          announcementId,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        hub?: CommitteeHubConfig;
      };
      if (res.ok && json.success && json.hub) {
        setWorkspace((prev) => (prev ? { ...prev, hub: json.hub! } : prev));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadImage = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(
      `/api/committee/upload?token=${encodeURIComponent(activeToken)}`,
      {
        method: 'POST',
        body: formData,
      }
    );
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      publicUrl?: string;
      error?: string;
    };
    if (!res.ok || !json.success || !json.publicUrl) {
      throw new Error(json.error || 'Gagal mengunggah gambar denah/venue.');
    }
    return json.publicUrl;
  };

  // --- AUTHENTICATED PORTAL VIEW ---
  if (workspace) {
    return (
      <div className="min-h-screen bg-[#FAF6EE]/60 text-[#1C1610]">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D4AF37]/30 px-4 py-3">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#C5A059] to-[#8B6914] text-white font-serif font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                M
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1C1610] truncate">
                  MEPlan • Ruang Panitia
                </div>
                <div className="text-[11px] text-stone-500 truncate">
                  {workspace.eventLabel}
                  <span className="sm:hidden"> • {workspace.actorName}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF6EE] border border-[#D4AF37]/35 text-xs font-bold text-[#8B6914]">
                <User className="w-3.5 h-3.5" />
                {workspace.actorName}
              </span>
              {workspace.isAdmin && (
                <Link
                  href="/admin"
                  className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700"
                >
                  Dashboard Admin
                </Link>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-stone-200 hover:border-rose-300 text-xs font-bold text-stone-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-3 sm:px-5 py-5 pb-16">
          <CommitteeHubPanel
            hub={workspace.hub}
            eventLabel={workspace.eventLabel}
            actorName={workspace.actorName}
            isOwnerAdmin={false}
            canEdit={workspace.canEdit}
            canUpload={workspace.canUpload}
            vendorContacts={workspace.vendorContacts}
            siteOrigin={
              typeof window !== 'undefined' && window.location.origin
                ? window.location.origin
                : 'https://meplan.biz.id'
            }
            onSaveHub={handleSaveHub}
            onQuickAddComment={handleQuickAddComment}
            onQuickAckAnnouncement={handleQuickAckAnnouncement}
            onUploadImage={handleUploadImage}
            onRefresh={async () => {
              await loadWorkspace(activeToken);
            }}
            isSaving={isSaving}
            isRefreshing={isRefreshing}
          />
        </main>
      </div>
    );
  }

  // --- PIN GATE / UNLOCK SCREEN ---
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FAF6EE] via-white to-[#F5EBD6]/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#D4AF37]/40 shadow-[0_20px_60px_rgba(140,108,44,0.12)] p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#C5A059] to-[#8B6914] text-white flex items-center justify-center mx-auto shadow-md">
            <Users className="w-6 h-6" />
          </div>
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#8B6914]">
            MEPlan • Ruang Kolaborasi Panitia
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#1C1610]">
            {eventLabel ? `Panitia ${eventLabel}` : 'Masuk Ruang Panitia'}
          </h1>
          <p className="text-xs text-stone-500 leading-relaxed">
            Masukkan nama Anda dan PIN singkat dari pemilik acara untuk membuka rundown, susunan panitia, denah gedung, dan draft bacaan MC.
          </p>
        </div>

        {isCheckingMeta ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
            <span>Memeriksa tautan Ruang Panitia...</span>
          </div>
        ) : initialToken && (!metaFound || !metaEnabled) ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
            <div className="text-sm font-extrabold text-rose-900">
              {!metaFound
                ? 'Link Ruang Panitia Tidak Ditemukan'
                : 'Akses Ruang Panitia Sedang Dinonaktifkan'}
            </div>
            <p className="text-xs text-rose-700 leading-relaxed">
              Minta pemilik acara membagikan link & PIN Ruang Panitia yang terbaru lewat WhatsApp.
            </p>
            <div className="pt-2">
              <Link
                href="/panitia"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                Masukkan Kode Ruang Lain
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUnlockSubmit} className="space-y-3.5">
            {!initialToken && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-stone-700">
                  Kode Ruang (atau tempel Link)
                </label>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Contoh: Ab3k9Pq2Xz"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm font-mono"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-bold text-stone-700">
                Nama / Seksi Anda
              </label>
              <input
                type="text"
                required
                value={actorNameInput}
                onChange={(e) => setActorNameInput(e.target.value)}
                placeholder="Contoh: Budi — Seksi Acara"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-stone-700">
                PIN Panitia
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#C5A059] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="text"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\s+/g, ''))}
                  placeholder="Ketik 4–8 digit PIN"
                  className="w-full pl-10 pr-10 py-3 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-base font-mono font-extrabold tracking-[0.22em] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-sm text-[#1C1610]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  {showPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {authError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmittingPin}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {isSubmittingPin ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi PIN...</span>
                </>
              ) : (
                <>
                  <span>Masuk Ruang Panitia</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-stone-100 flex flex-col items-center gap-2 text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Akses PIN aman • Anggaran &amp; amplop tersembunyi</span>
          </div>
          <Link
            href="/login"
            className="text-xs font-bold text-[#8B6914] hover:underline"
          >
            Punya akun Admin / Panitia terdaftar? Login di sini →
          </Link>
        </div>
      </div>
    </div>
  );
};
