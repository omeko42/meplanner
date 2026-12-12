'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  CommitteePresenceInfo,
  CommitteeVendorContactItem,
} from '@/components/committee/CommitteeHubPanel';
import { COMMITTEE_SCOPE_LABELS } from '@/lib/committeeHub';
import { applyAtomicCommitteeOp, CommitteeAtomicOp } from '@/lib/committeeOps';
import type {
  CommitteeHubConfig,
  CommitteePermissionScope,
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
  passId?: string;
  passLabel?: string;
  allowedScopes?: CommitteePermissionScope[];
  canEdit?: boolean;
  canUpload?: boolean;
  revision?: number;
  hub?: CommitteeHubConfig;
  vendorContacts?: CommitteeVendorContactItem[];
  presence?: CommitteePresenceInfo[];
}

const LOCAL_ACTOR_STORAGE_KEY = 'meplan_committee_actor_name';

export const CommitteePortalClient: React.FC<CommitteePortalClientProps> = ({
  initialToken = '',
}) => {
  const [activeToken, setActiveToken] = useState<string>(initialToken.trim());
  const [pinInput, setPinInput] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [actorNameInput, setActorNameInput] = useState<string>('');

  const [isCheckingMeta, setIsCheckingMeta] = useState<boolean>(Boolean(initialToken.trim()));
  const [metaFound, setMetaFound] = useState<boolean>(true);
  const [metaEnabled, setMetaEnabled] = useState<boolean>(true);
  const [eventLabel, setEventLabel] = useState<string>('');
  const [metaPassLabel, setMetaPassLabel] = useState<string>('');
  const [metaDivisionHint, setMetaDivisionHint] = useState<string>('');
  const [metaAllowedScopes, setMetaAllowedScopes] = useState<CommitteePermissionScope[]>([]);
  const [authError, setAuthError] = useState<string>('');
  const [isSubmittingPin, setIsSubmittingPin] = useState<boolean>(false);

  // Authenticated workspace state
  const [workspace, setWorkspace] = useState<{
    eventLabel: string;
    actorName: string;
    isAdmin: boolean;
    passLabel: string;
    allowedScopes: CommitteePermissionScope[];
    canUpload: boolean;
    revision: number;
    hub: CommitteeHubConfig;
    vendorContacts: CommitteeVendorContactItem[];
    presence: CommitteePresenceInfo[];
  } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const activeTabRef = useRef<string>('overview');
  const editingTargetRef = useRef<string | null>(null);
  const localRevRef = useRef<number>(1);

  useEffect(() => {
    try {
      const savedName = window.localStorage.getItem(LOCAL_ACTOR_STORAGE_KEY);
      if (savedName) setActorNameInput(savedName);
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadWorkspace = useCallback(async (tok: string, silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const params = new URLSearchParams({
        token: tok,
        tab: activeTabRef.current,
      });
      if (editingTargetRef.current) {
        params.set('editing', editingTargetRef.current);
      }
      const res = await fetch(`/api/committee/workspace?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as WorkspaceResponse;
      if (!res.ok || !data.success || !data.hub) {
        if (res.status === 401) {
          setWorkspace(null);
          setAuthError(data.error || 'Sesi berakhir. Silakan masukkan PIN kembali.');
        }
        return false;
      }
      const rev = data.revision || data.hub.revision || 1;
      localRevRef.current = rev;
      setWorkspace({
        eventLabel: data.eventLabel || 'Acara Anda',
        actorName: data.actorName || 'Panitia',
        isAdmin: Boolean(data.isAdmin),
        passLabel: data.passLabel || 'Panitia',
        allowedScopes: Array.isArray(data.allowedScopes) ? data.allowedScopes : [],
        canUpload: Boolean(data.canUpload),
        revision: rev,
        hub: data.hub,
        vendorContacts: data.vendorContacts || [],
        presence: data.presence || [],
      });
      setEventLabel(data.eventLabel || '');
      setActiveToken(tok);
      setAuthError('');
      return true;
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Initial link metadata & cookie check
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
          passLabel?: string;
          passDivisionHint?: string;
          allowedScopes?: CommitteePermissionScope[];
          alreadyAuthenticated?: boolean;
        };
        if (cancelled) return;
        setMetaFound(Boolean(data.found));
        setMetaEnabled(Boolean(data.enabled));
        if (data.eventLabel) setEventLabel(data.eventLabel);
        if (data.passLabel) setMetaPassLabel(data.passLabel);
        if (data.passDivisionHint) setMetaDivisionHint(data.passDivisionHint);
        if (Array.isArray(data.allowedScopes)) setMetaAllowedScopes(data.allowedScopes);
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

  // Smart 12-second Auto-Sync & Presence Heartbeat while tab is visible
  useEffect(() => {
    if (!workspace || !activeToken) return;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/committee/workspace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: activeToken,
            action: 'HEARTBEAT',
            activeTab: activeTabRef.current,
            editingTargetKey: editingTargetRef.current || undefined,
          }),
        });
        if (res.status === 401) {
          setWorkspace(null);
          setAuthError('Sesi berakhir atau PIN telah diperbarui oleh pemilik acara.');
          return;
        }
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          revision?: number;
          presence?: CommitteePresenceInfo[];
        };
        if (res.ok && json.success) {
          if (Array.isArray(json.presence)) {
            setWorkspace((prev) =>
              prev ? { ...prev, presence: json.presence! } : prev
            );
          }
          if (
            typeof json.revision === 'number' &&
            json.revision > localRevRef.current
          ) {
            await loadWorkspace(activeToken, true);
          }
        }
      } catch {
        // Silent heartbeat error; retries on next cycle
      }
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [Boolean(workspace), activeToken, loadWorkspace]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const rawTok = initialToken.trim();
    const rawPin = pinInput.trim();
    const rawActor = actorNameInput.trim();

    if (!rawTok) {
      setAuthError('Buka langsung melalui link terenkripsi Ruang Panitia dari WhatsApp.');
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
          actorName: rawActor || metaDivisionHint || 'Panitia',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.token) {
        setAuthError(json.error || 'Tautan atau PIN salah.');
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

  // Atomic per-item mutation dispatcher (ZERO crew overwrite!)
  const handleDispatchOp = async (op: CommitteeAtomicOp) => {
    if (!activeToken || !workspace) return;

    // Optimistic local preview using exact same reducer
    const optimistic = applyAtomicCommitteeOp(workspace.hub, op, {
      actorName: workspace.actorName,
      roleBadge: workspace.passLabel,
      isAdmin: workspace.isAdmin,
      allowedScopes: workspace.allowedScopes,
      canUpload: workspace.canUpload,
    });
    if (!optimistic.ok) {
      throw new Error(optimistic.error);
    }
    setWorkspace((prev) => (prev ? { ...prev, hub: optimistic.hub } : prev));

    setIsSaving(true);
    try {
      const res = await fetch('/api/committee/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: activeToken,
          action: 'OP',
          op,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        revision?: number;
        hub?: CommitteeHubConfig;
        presence?: CommitteePresenceInfo[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        if (res.status === 401) {
          setWorkspace(null);
          setAuthError(json.error || 'Sesi berakhir. Silakan masukkan PIN kembali.');
        } else {
          // Revert to authoritative cloud state
          await loadWorkspace(activeToken, true);
        }
        throw new Error(json.error || 'Gagal menyimpan perubahan.');
      }
      if (json.hub) {
        const rev = json.revision || json.hub.revision || localRevRef.current + 1;
        localRevRef.current = rev;
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                revision: rev,
                hub: json.hub!,
                presence: json.presence || prev.presence,
              }
            : prev
        );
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
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D4AF37]/30 px-3.5 sm:px-5 py-2.5">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#C5A059] to-[#8B6914] text-white font-serif font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                M
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1C1610] truncate">
                  MEPlan • {workspace.passLabel}
                </div>
                <div className="text-[11px] text-stone-500 truncate">
                  {workspace.eventLabel}
                  <span className="sm:hidden"> • {workspace.actorName}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF6EE] border border-[#D4AF37]/35 text-xs font-bold text-[#8B6914]">
                <User className="w-3.5 h-3.5" />
                {workspace.actorName}
              </span>
              {workspace.isAdmin && (
                <Link
                  href="/admin"
                  className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700"
                >
                  Admin
                </Link>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-stone-200 hover:border-rose-300 text-xs font-bold text-stone-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-3 sm:px-5 py-4">
          <CommitteeHubPanel
            hub={workspace.hub}
            eventLabel={workspace.eventLabel}
            actorName={workspace.actorName}
            passLabel={workspace.passLabel}
            isOwnerAdmin={false}
            allowedScopes={workspace.allowedScopes}
            canUpload={workspace.canUpload}
            isStandalonePortal={true}
            vendorContacts={workspace.vendorContacts}
            presence={workspace.presence}
            siteOrigin={
              typeof window !== 'undefined' && window.location.origin
                ? window.location.origin
                : 'https://meplan.biz.id'
            }
            onDispatchOp={handleDispatchOp}
            onUploadImage={handleUploadImage}
            onRefresh={async () => {
              await loadWorkspace(activeToken);
            }}
            onActiveTabChange={(tab) => {
              activeTabRef.current = tab;
            }}
            onEditingTargetChange={(key) => {
              editingTargetRef.current = key;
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
          {metaPassLabel && metaFound && metaEnabled && (
            <div className="pt-1 flex flex-col items-center gap-1">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/45 text-[#8B6914] text-xs font-extrabold">
                Pass: {metaPassLabel}
              </span>
              <span className="text-[11px] text-stone-500">
                {metaAllowedScopes.length > 0
                  ? `Wewenang edit: ${metaAllowedScopes
                      .map((s) => COMMITTEE_SCOPE_LABELS[s])
                      .join(', ')}`
                  : 'Mode Baca Live Hari-H + Diskusi & Komentar'}
              </span>
            </div>
          )}
        </div>

        {isCheckingMeta ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
            <span>Memeriksa tautan terenkripsi...</span>
          </div>
        ) : !initialToken || !metaFound || !metaEnabled ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
            <div className="text-sm font-extrabold text-rose-900">
              {!metaFound || !initialToken
                ? 'Link Ruang Panitia Tidak Ditemukan'
                : 'Akses Pass Panitia Sedang Dinonaktifkan'}
            </div>
            <p className="text-xs text-rose-700 leading-relaxed">
              Minta pemilik acara / koordinator membagikan link terenkripsi &amp; PIN terbaru lewat WhatsApp.
            </p>
            <div className="pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                Login Akun Terdaftar
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUnlockSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-stone-700">
                Nama Anda (tampil di log &amp; saat edit)
              </label>
              <input
                type="text"
                required
                value={actorNameInput}
                onChange={(e) => setActorNameInput(e.target.value)}
                placeholder={
                  metaDivisionHint
                    ? `Contoh: Budi — ${metaDivisionHint}`
                    : 'Contoh: Budi — Seksi Acara'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-stone-700">
                PIN Akses Tim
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
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
            <span>PIN terenkripsi AES-256 • Anggaran &amp; amplop tersembunyi</span>
          </div>
          <Link href="/login" className="text-xs font-bold text-[#8B6914] hover:underline">
            Punya akun Admin / Panitia terdaftar? Login di sini →
          </Link>
        </div>
      </div>
    </div>
  );
};
