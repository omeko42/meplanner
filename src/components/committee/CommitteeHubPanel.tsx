'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  Pin,
  Play,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  CommitteeAssetCategory,
  CommitteeCommentTarget,
  CommitteeDivision,
  CommitteeHubConfig,
  CommitteePermissionScope,
  CommitteePronunciationItem,
  CommitteeRundownItem,
  CommitteeRundownStatus,
  CommitteeScriptStatus,
  CommitteeVenueAsset,
  VenueMapPin,
  WeddingSettings,
} from '@/types';
import {
  ALL_COMMITTEE_SCOPES,
  buildCommitteeTemplatePreset,
  calcDurationLabel,
  COMMITTEE_SCOPE_LABELS,
  CommitteeTemplatePresetId,
  makeCommitteeId,
  shiftTimeString,
} from '@/lib/committeeHub';
import type { CommitteeAtomicOp } from '@/lib/committeeOps';
import { CommitteeAccessPassSheet } from '@/components/committee/CommitteeAccessPassSheet';

export interface CommitteeVendorContactItem {
  id: string;
  category: string;
  itemName: string;
  vendorName: string;
  vendorContact: string;
}

export interface CommitteePresenceInfo {
  actorName: string;
  passLabel: string;
  activeTab: string;
  editingTargetKey?: string;
  lastSeenAt: number;
}

interface CommitteeHubPanelProps {
  hub: CommitteeHubConfig;
  eventLabel: string;
  actorName: string;
  passLabel?: string;
  /** True when opened inside Admin Dashboard by owner/superadmin. */
  isOwnerAdmin: boolean;
  /** Granular modules this user is permitted to edit. */
  allowedScopes: CommitteePermissionScope[];
  /** True when user can upload venue floor plans & photos. */
  canUpload: boolean;
  /** True on standalone /panitia/[token] portal (enables fixed mobile thumb bottom dock). */
  isStandalonePortal?: boolean;
  /** Optional settings reference for template generation in Admin mode. */
  settingsForTemplate?: Partial<WeddingSettings>;
  /** Sanitized vendor contacts (strictly non-financial). */
  vendorContacts: CommitteeVendorContactItem[];
  /** Live active crew members & soft-lock targets from server heartbeat. */
  presence?: CommitteePresenceInfo[];
  /** Base URL for share link (e.g. https://meplan.biz.id). */
  siteOrigin: string;
  /** Atomic operation dispatcher (NEVER overwrites other crew's edits!). */
  onDispatchOp: (op: CommitteeAtomicOp, toastMessage?: string) => Promise<void>;
  /** Full hub saver (strictly for Owner Admin: templates, access passes & PINs). */
  onSaveHub?: (nextHub: CommitteeHubConfig, toastMessage?: string) => Promise<void> | void;
  /** Upload image file to cloud storage and return public URL. */
  onUploadImage: (file: File) => Promise<string>;
  /** Optional refresh button callback. */
  onRefresh?: () => Promise<void> | void;
  /** Notify parent of active editing target for soft-lock heartbeat (e.g. 'script:<id>'). */
  onEditingTargetChange?: (targetKey: string | null) => void;
  /** Notify parent of current sub-tab for presence display. */
  onActiveTabChange?: (tab: string) => void;
  /** Suppress inline notice banner when host page already renders global toasts. */
  suppressInlineNotice?: boolean;
  /** Optional external toast notifier (used in Admin Dashboard). */
  onNotify?: (message: string) => void;
  /** Optional shortcut to jump to Registered Team Accounts & Granular Permissions manager. */
  onOpenTeamAccounts?: () => void;
  isSaving?: boolean;
  isRefreshing?: boolean;
}

type CommitteeSubTab =
  | 'overview'
  | 'rundown'
  | 'divisions'
  | 'venue'
  | 'scripts'
  | 'discussion'
  | 'access';

const PIN_COLOR_MAP: Record<
  NonNullable<VenueMapPin['color']>,
  { bg: string; ring: string; label: string }
> = {
  gold: { bg: 'bg-[#C5A059]', ring: 'ring-[#FAF3E3]', label: 'Emas' },
  emerald: { bg: 'bg-emerald-600', ring: 'ring-emerald-100', label: 'Hijau' },
  sky: { bg: 'bg-sky-600', ring: 'ring-sky-100', label: 'Biru' },
  rose: { bg: 'bg-rose-600', ring: 'ring-rose-100', label: 'Merah' },
  violet: { bg: 'bg-violet-600', ring: 'ring-violet-100', label: 'Ungu' },
};

const ASSET_CATEGORY_LABELS: Record<CommitteeAssetCategory, string> = {
  DENAH: 'Denah Gedung / Lokasi',
  BAGAN_PANITIA: 'Bagan Susunan Panitia',
  FOTO_VENUE: 'Foto Area Venue',
  LAINNYA: 'Dokumen Visual Lain',
};

const COMMENT_TARGET_LABELS: Record<CommitteeCommentTarget, string> = {
  RUNDOWN: 'Rundown',
  SCRIPT: 'Naskah MC',
  VENUE: 'Denah',
  DIVISION: 'Tim',
  GENERAL: 'Umum',
};

function formatWaHref(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCueHighlightedLines(content: string): React.ReactNode {
  return String(content || '')
    .split('\n')
    .map((line, lineIdx) => {
      const parts = line.split(/(\[CUE[^\]]*\])/gi);
      return (
        <p key={lineIdx} className="leading-relaxed min-h-[1.25em] text-stone-800">
          {parts.map((part, pIdx) =>
            /^\[CUE[^\]]*\]$/i.test(part) ? (
              <span
                key={pIdx}
                className="inline-flex items-center px-2 py-0.5 mx-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs align-middle"
              >
                {part}
              </span>
            ) : (
              <React.Fragment key={pIdx}>{part}</React.Fragment>
            )
          )}
        </p>
      );
    });
}

/** Mobile-first slide-up Bottom Sheet on HP, centered dialog on Desktop */
const SheetModal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#D4AF37]/40 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-stone-300" />
        </div>
        <div className="px-5 py-3.5 border-b border-stone-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-serif text-lg font-bold text-[#1C1610] leading-snug">
              {title}
            </h4>
            {subtitle && (
              <p className="text-[11px] text-stone-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-3">{children}</div>
      </div>
    </div>
  );
};

export const CommitteeHubPanel: React.FC<CommitteeHubPanelProps> = ({
  hub,
  eventLabel,
  actorName,
  passLabel,
  isOwnerAdmin,
  allowedScopes,
  canUpload,
  isStandalonePortal = false,
  settingsForTemplate,
  vendorContacts,
  presence = [],
  siteOrigin,
  onDispatchOp,
  onSaveHub,
  onUploadImage,
  onRefresh,
  onEditingTargetChange,
  onActiveTabChange,
  suppressInlineNotice = false,
  onNotify,
  onOpenTeamAccounts,
  isSaving = false,
  isRefreshing = false,
}) => {
  const [subTab, setSubTab] = useState<CommitteeSubTab>('overview');
  const [localNotice, setLocalNotice] = useState('');
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);

  // Scope flags
  const canRundown = isOwnerAdmin || allowedScopes.includes('rundown');
  const canDivisions = isOwnerAdmin || allowedScopes.includes('divisions');
  const canVenue = isOwnerAdmin || allowedScopes.includes('venue');
  const canScripts = isOwnerAdmin || allowedScopes.includes('scripts');
  const canBriefing = isOwnerAdmin || allowedScopes.includes('briefing');
  const canModerate = isOwnerAdmin || allowedScopes.length > 0;

  // Overview modals (Briefing & Meeting Note)
  const [showAnnSheet, setShowAnnSheet] = useState(false);
  const [annDraft, setAnnDraft] = useState({ title: '', body: '', pinned: true });
  const [showMtgSheet, setShowMtgSheet] = useState(false);
  const [mtgDraft, setMtgDraft] = useState({ dateLabel: '', summary: '' });
  const [actionDraftByMtg, setActionDraftByMtg] = useState<
    Record<string, { task: string; pic: string }>
  >({});

  // Rundown state & bottom sheets
  const [activeSessionId, setActiveSessionId] = useState(hub.rundowns[0]?.id || '');
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [showSessionSheet, setShowSessionSheet] = useState(false);
  const [sessionSheetDraft, setSessionSheetDraft] = useState<{
    id?: string;
    name: string;
    dateLabel: string;
    venueLabel: string;
  }>({ name: '', dateLabel: '', venueLabel: '' });
  const [showAgendaSheet, setShowAgendaSheet] = useState(false);
  const [agendaDraft, setAgendaDraft] = useState<{
    id?: string;
    startTime: string;
    endTime: string;
    title: string;
    pic: string;
    location: string;
    notes: string;
    status: CommitteeRundownStatus;
  }>({
    startTime: '08:00',
    endTime: '08:30',
    title: '',
    pic: '',
    location: '',
    notes: '',
    status: 'BELUM',
  });
  const [showEquipList, setShowEquipList] = useState(true);
  const [newEquipLabel, setNewEquipLabel] = useState('');
  const [newEquipPic, setNewEquipPic] = useState('');

  // Divisions & Members sheets
  const [showDivSheet, setShowDivSheet] = useState(false);
  const [divDraft, setDivDraft] = useState<{ id?: string; name: string; jobdesk: string }>({
    name: '',
    jobdesk: '',
  });
  const [memberSheetDiv, setMemberSheetDiv] = useState<CommitteeDivision | null>(null);
  const [memberDraft, setMemberDraft] = useState({ name: '', roleTitle: '', phone: '' });

  // Venue upload sheet & interactive pins
  const [showUploadSheet, setShowUploadSheet] = useState(false);
  const [uploadDraft, setUploadDraft] = useState<{
    title: string;
    category: CommitteeAssetCategory;
    description: string;
  }>({ title: '', category: 'DENAH', description: '' });
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState(hub.venueAssets[0]?.id || '');
  const [pinModeActive, setPinModeActive] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [pinColorDraft, setPinColorDraft] = useState<NonNullable<VenueMapPin['color']>>('gold');
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pendingPinLabel, setPendingPinLabel] = useState('');
  const [pendingPinNote, setPendingPinNote] = useState('');
  const [newZoneLabel, setNewZoneLabel] = useState('');
  const [lightboxAsset, setLightboxAsset] = useState<CommitteeVenueAsset | null>(null);
  const assetFileInputRef = useRef<HTMLInputElement | null>(null);

  // Scripts & Pronunciations
  const [activeScriptId, setActiveScriptId] = useState(hub.scripts[0]?.id || '');
  const [isEditingScript, setIsEditingScript] = useState(false);
  const [scriptDraftTitle, setScriptDraftTitle] = useState('');
  const [scriptDraftContent, setScriptDraftContent] = useState('');
  const [scriptDirty, setScriptDirty] = useState(false);
  const [showNewScriptSheet, setShowNewScriptSheet] = useState(false);
  const [newScriptDraft, setNewScriptDraft] = useState({ title: '', sessionLabel: '' });
  const [showPronSheet, setShowPronSheet] = useState(false);
  const [pronDraft, setPronDraft] = useState<Partial<CommitteePronunciationItem>>({});

  // Discussion
  const [commentTarget, setCommentTarget] = useState<CommitteeCommentTarget>('GENERAL');
  const [commentMessage, setCommentMessage] = useState('');
  const [commentFilter, setCommentFilter] = useState<'ALL' | CommitteeCommentTarget>('ALL');

  const notify = (msg: string) => {
    setLocalNotice(msg);
    setTimeout(() => {
      setLocalNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const dispatch = async (op: CommitteeAtomicOp, toastMsg?: string) => {
    try {
      await onDispatchOp(op, toastMsg);
      if (toastMsg && !suppressInlineNotice) notify(toastMsg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    }
  };

  useEffect(() => {
    onActiveTabChange?.(subTab);
  }, [subTab, onActiveTabChange]);

  const activeSession = useMemo(
    () => hub.rundowns.find((s) => s.id === activeSessionId) || hub.rundowns[0] || null,
    [hub.rundowns, activeSessionId]
  );

  const activeAsset = useMemo(
    () => hub.venueAssets.find((a) => a.id === selectedAssetId) || hub.venueAssets[0] || null,
    [hub.venueAssets, selectedAssetId]
  );

  const activeScript = useMemo(
    () => hub.scripts.find((s) => s.id === activeScriptId) || hub.scripts[0] || null,
    [hub.scripts, activeScriptId]
  );

  useEffect(() => {
    if (activeScript && !scriptDirty) {
      setScriptDraftTitle(activeScript.title || '');
      setScriptDraftContent(activeScript.content || '');
    }
  }, [activeScript?.id, activeScript?.updatedAt, activeScript?.title, activeScript?.content, scriptDirty]);

  // Report live soft-lock target to parent heartbeat when editing a script or rundown item
  useEffect(() => {
    if (isEditingScript && activeScript) {
      onEditingTargetChange?.(`script:${activeScript.id}`);
    } else if (showAgendaSheet && agendaDraft.id) {
      onEditingTargetChange?.(`rundown:${agendaDraft.id}`);
    } else {
      onEditingTargetChange?.(null);
    }
  }, [isEditingScript, activeScript, showAgendaSheet, agendaDraft.id, onEditingTargetChange]);

  // Helper to check if ANOTHER crew member is currently editing a specific target
  const getOtherEditorLock = (targetKey: string): CommitteePresenceInfo | undefined =>
    presence.find(
      (p) =>
        p.editingTargetKey === targetKey &&
        p.actorName.toLowerCase() !== actorName.toLowerCase()
    );

  // Live Hari-H Spotlight ("Sedang Berjalan" & "Berikutnya")
  const liveSpotlight = useMemo(() => {
    for (const ses of hub.rundowns) {
      const runningIdx = ses.items.findIndex((i) => i.status === 'BERJALAN');
      if (runningIdx >= 0) {
        const nextItem = ses.items.find(
          (i, pos) => pos > runningIdx && i.status !== 'SELESAI'
        );
        return {
          session: ses,
          current: ses.items[runningIdx],
          next: nextItem || null,
          isRunning: true,
        };
      }
    }
    for (const ses of hub.rundowns) {
      const upcomingIdx = ses.items.findIndex((i) => i.status === 'BELUM');
      if (upcomingIdx >= 0) {
        const nextItem = ses.items.find(
          (i, pos) => pos > upcomingIdx && i.status === 'BELUM'
        );
        return {
          session: ses,
          current: ses.items[upcomingIdx],
          next: nextItem || null,
          isRunning: false,
        };
      }
    }
    return null;
  }, [hub.rundowns]);

  const stats = useMemo(() => {
    const totalAgenda = hub.rundowns.reduce((s, r) => s + r.items.length, 0);
    const doneAgenda = hub.rundowns.reduce(
      (s, r) => s + r.items.filter((i) => i.status === 'SELESAI').length,
      0
    );
    const totalMembers = hub.divisions.reduce((s, d) => s + d.members.length, 0);
    const finalScripts = hub.scripts.filter((s) => s.status === 'FINAL').length;
    const openComments = hub.comments.filter((c) => c.status !== 'RESOLVED').length;
    const passCount = (hub.accessPasses || []).length;
    return {
      totalAgenda,
      doneAgenda,
      totalMembers,
      finalScripts,
      openComments,
      passCount,
    };
  }, [hub]);

  const flushScriptDraft = async (showMsg = false) => {
    if (!activeScript || !canScripts) return;
    const cleanTitle = scriptDraftTitle.trim() || activeScript.title;
    if (cleanTitle === activeScript.title && scriptDraftContent === activeScript.content) {
      setScriptDirty(false);
      return;
    }
    setScriptDirty(false);
    await dispatch(
      {
        type: 'UPSERT_SCRIPT',
        script: {
          id: activeScript.id,
          title: cleanTitle,
          sessionLabel: activeScript.sessionLabel,
          status: activeScript.status,
          content: scriptDraftContent,
        },
      },
      showMsg ? 'Naskah MC tersimpan (anti-timpa).' : undefined
    );
  };

  const handleApplyTemplate = async (preset: CommitteeTemplatePresetId) => {
    if (!onSaveHub) return;
    const fresh = buildCommitteeTemplatePreset(preset, settingsForTemplate, hub.access);
    setShowTemplatePicker(false);
    setActiveSessionId(fresh.rundowns[0]?.id || '');
    setActiveScriptId(fresh.scripts[0]?.id || '');
    await onSaveHub(
      {
        ...fresh,
        accessPasses: hub.accessPasses || [],
        venueAssets: hub.venueAssets,
      },
      'Template Ruang Panitia diterapkan (Pass tim & denah tetap aman).'
    );
  };

  // --- Print helpers ---
  const handlePrintRundown = () => {
    if (!activeSession || typeof window === 'undefined') return;
    const rowsHtml = activeSession.items
      .map(
        (it, idx) => `<tr>
          <td style="padding:8px;border:1px solid #d6c7a9;text-align:center;">${idx + 1}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;white-space:nowrap;font-weight:700;">${escapeHtml(it.startTime)} – ${escapeHtml(it.endTime)}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;"><div style="font-weight:700;">${escapeHtml(it.title)}</div>${it.notes ? `<div style="font-size:11px;color:#57534e;margin-top:2px;">${escapeHtml(it.notes)}</div>` : ''}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;">${escapeHtml(it.pic)}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;">${escapeHtml(it.location || '-')}</td>
        </tr>`
      )
      .join('');
    const equipHtml = (activeSession.equipmentChecklist || [])
      .map(
        (eq) =>
          `<li style="margin:4px 0;">[${eq.checked ? '✓' : ' '}] ${escapeHtml(eq.label)}${eq.pic ? ` <em>(${escapeHtml(eq.pic)})</em>` : ''}</li>`
      )
      .join('');
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) return;
    win.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rundown - ${escapeHtml(activeSession.name)}</title></head><body style="font-family:system-ui,sans-serif;padding:28px;color:#1c1917;">
      <div style="border-bottom:2px solid #C5A059;padding-bottom:10px;margin-bottom:16px;">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8B6914;font-weight:700;">MEPlan • Ruang Panitia</div>
        <h1 style="margin:4px 0;font-size:22px;">${escapeHtml(eventLabel)} — ${escapeHtml(activeSession.name)}</h1>
        <div style="font-size:13px;color:#57534e;">${escapeHtml(activeSession.dateLabel || '')}${activeSession.venueLabel ? ` • ${escapeHtml(activeSession.venueLabel)}` : ''}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="background:#FAF6EE;"><th style="padding:8px;border:1px solid #d6c7a9;width:36px;">No</th><th style="padding:8px;border:1px solid #d6c7a9;width:110px;">Waktu</th><th style="padding:8px;border:1px solid #d6c7a9;text-align:left;">Kegiatan & Catatan</th><th style="padding:8px;border:1px solid #d6c7a9;width:150px;text-align:left;">PIC</th><th style="padding:8px;border:1px solid #d6c7a9;width:130px;text-align:left;">Lokasi</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${equipHtml ? `<h3 style="margin-top:20px;font-size:15px;">Checklist Perlengkapan</h3><ul style="font-size:13px;padding-left:18px;">${equipHtml}</ul>` : ''}
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  const handlePrintScript = () => {
    if (!activeScript || typeof window === 'undefined') return;
    const formattedBody = escapeHtml(scriptDraftContent || activeScript.content)
      .replace(
        /(\[CUE[^\]]*\])/gi,
        '<span style="background:#fef3c7;border:1px solid #f59e0b;padding:2px 6px;border-radius:4px;font-weight:700;font-size:12px;">$1</span>'
      )
      .replace(/\n/g, '<br/>');
    const pronRows = (hub.pronunciations || [])
      .map(
        (p) => `<tr><td style="padding:6px 8px;border:1px solid #d6c7a9;font-weight:600;">${escapeHtml(p.roleLabel)}</td><td style="padding:6px 8px;border:1px solid #d6c7a9;">${escapeHtml(p.fullNameAndTitle)}</td><td style="padding:6px 8px;border:1px solid #d6c7a9;color:#57534e;">${escapeHtml(p.pronunciationNote || '-')}</td></tr>`
      )
      .join('');
    const win = window.open('', '_blank', 'width=840,height=740');
    if (!win) return;
    win.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(activeScript.title)}</title></head><body style="font-family:Georgia,serif;padding:32px;color:#1c1917;line-height:1.7;">
      <div style="border-bottom:2px solid #C5A059;padding-bottom:10px;margin-bottom:20px;font-family:system-ui,sans-serif;">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8B6914;font-weight:700;">MEPlan • Naskah MC (${escapeHtml(activeScript.status)})</div>
        <h1 style="margin:4px 0;font-size:22px;">${escapeHtml(scriptDraftTitle || activeScript.title)}</h1>
        <div style="font-size:13px;color:#57534e;">${escapeHtml(eventLabel)}${activeScript.sessionLabel ? ` • ${escapeHtml(activeScript.sessionLabel)}` : ''}</div>
      </div>
      <div style="font-size:15px;">${formattedBody}</div>
      ${pronRows ? `<div style="margin-top:28px;font-family:system-ui,sans-serif;"><h3 style="font-size:15px;margin-bottom:8px;">Tabel Cek Pelafalan Nama & Gelar</h3><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background:#FAF6EE;"><th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Peran</th><th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Nama Lengkap & Gelar</th><th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Catatan</th></tr></thead><tbody>${pronRows}</tbody></table></div>` : ''}
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  // --- Venue upload ---
  const handleAssetFileSelected = async (file: File) => {
    if (!canUpload || !canVenue) {
      notify('Pass ini tidak memiliki izin upload denah/foto.');
      return;
    }
    setIsUploadingAsset(true);
    try {
      const publicUrl = await onUploadImage(file);
      const newId = makeCommitteeId('ast');
      const cleanTitle =
        uploadDraft.title.trim() || file.name.replace(/\.[^.]+$/, '');
      setShowUploadSheet(false);
      setUploadDraft({ title: '', category: 'DENAH', description: '' });
      setSelectedAssetId(newId);
      await dispatch(
        {
          type: 'ADD_ASSET',
          asset: {
            id: newId,
            title: cleanTitle,
            category: uploadDraft.category,
            imageUrl: publicUrl,
            description: uploadDraft.description.trim(),
            pins: [],
          },
        },
        `Gambar "${cleanTitle}" berhasil diunggah.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setIsUploadingAsset(false);
      if (assetFileInputRef.current) assetFileInputRef.current.value = '';
    }
  };

  const handleImageClickForPin = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinModeActive || !canVenue || !activeAsset) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = Math.max(
      2,
      Math.min(98, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10)
    );
    const yPercent = Math.max(
      2,
      Math.min(98, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10)
    );
    setPendingPinCoord({ x: xPercent, y: yPercent });
    setPendingPinLabel('');
    setPendingPinNote('');
  };

  const navItems: Array<{
    id: CommitteeSubTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    {
      id: 'overview',
      label: 'Beranda Live',
      shortLabel: 'Live',
      icon: Radio,
    },
    {
      id: 'rundown',
      label: 'Rundown',
      shortLabel: 'Rundown',
      icon: Clock,
      badge: `${hub.rundowns.length}`,
    },
    {
      id: 'divisions',
      label: 'Tim & Kontak',
      shortLabel: 'Tim',
      icon: Users,
      badge: `${stats.totalMembers}`,
    },
    {
      id: 'venue',
      label: 'Denah & Foto',
      shortLabel: 'Denah',
      icon: ImageIcon,
      badge: `${hub.venueAssets.length}`,
    },
    {
      id: 'scripts',
      label: 'Naskah MC',
      shortLabel: 'Naskah',
      icon: BookOpen,
      badge: `${hub.scripts.length}`,
    },
    {
      id: 'discussion',
      label: 'Diskusi',
      shortLabel: 'Diskusi',
      icon: MessageSquare,
      badge: stats.openComments > 0 ? `${stats.openComments}` : undefined,
    },
    ...(isOwnerAdmin
      ? [
          {
            id: 'access' as CommitteeSubTab,
            label: 'Akses & Pass Tim',
            shortLabel: 'Akses',
            icon: KeyRound,
            badge: `${1 + stats.passCount}`,
          },
        ]
      : []),
  ];

  const scopeSummaryLabel = isOwnerAdmin
    ? 'Pemilik Acara • Akses Penuh'
    : allowedScopes.length === ALL_COMMITTEE_SCOPES.length
      ? `${passLabel || 'Master Pass'} • Edit Semua Modul`
      : allowedScopes.length > 0
        ? `${passLabel || 'Pass Tim'} • Edit: ${allowedScopes
            .map((s) => COMMITTEE_SCOPE_LABELS[s].split(' ')[0])
            .join(', ')}`
        : `${passLabel || 'Kru Lapangan'} • Baca Live & Komentar`;

  const filteredComments = useMemo(() => {
    if (commentFilter === 'ALL') return hub.comments;
    return hub.comments.filter((c) => c.targetType === commentFilter);
  }, [hub.comments, commentFilter]);

  return (
    <div className={`space-y-4 ${isStandalonePortal ? 'pb-20 md:pb-6' : ''}`}>
      {/* COMPACT EDITORIAL HEADER */}
      <div className="rounded-3xl bg-gradient-to-br from-[#FAF6EE] via-white to-[#F6EBD4]/60 border border-[#D4AF37]/40 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1C1610] text-[#FAF6EE] text-[10px] font-extrabold tracking-wide">
                <Users className="w-3 h-3 text-[#D4AF37]" />
                {scopeSummaryLabel}
              </span>
              {presence.length > 0 && (
                <span
                  title={presence.map((p) => `${p.actorName} (${p.passLabel})`).join('\n')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {presence.length} Aktif
                </span>
              )}
              {isSaving ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B6914]">
                  <Loader2 className="w-3 h-3 animate-spin" /> Sinkron...
                </span>
              ) : (
                <span className="text-[10px] text-stone-500">
                  Rev #{hub.revision || 1}
                  {hub.updatedBy ? ` • ${hub.updatedBy}` : ''}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 font-serif text-xl sm:text-2xl font-bold text-[#1C1610] leading-tight">
              Ruang Panitia — {eventLabel}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onRefresh && (
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={isRefreshing}
                className="px-3 py-2 rounded-xl bg-white hover:bg-[#FAF6EE] border border-[#D4AF37]/40 text-[#8B6914] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            )}
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => setShowTemplatePicker((v) => !v)}
                className="px-3 py-2 rounded-xl bg-white hover:bg-[#FAF6EE] border border-[#D4AF37]/45 text-[#8B6914] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Template</span>
              </button>
            )}
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => setSubTab('access')}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Link &amp; Pass Tim ({1 + stats.passCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* TEMPLATE PICKER DRAWER (Owner Admin) */}
        {isOwnerAdmin && showTemplatePicker && (
          <div className="pt-3 border-t border-[#D4AF37]/30 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-stone-800">
                Pilih kerangka awal Ruang Panitia (Pass tim &amp; denah yg sudah diupload tetap aman):
              </p>
              <button
                type="button"
                onClick={() => setShowTemplatePicker(false)}
                className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {[
                {
                  id: 'GEREJA_RESEPSI' as CommitteeTemplatePresetId,
                  title: 'Pemberkatan Gereja + Resepsi',
                  desc: '2 sesi rundown, perlengkapan gereja, 7 seksi, skrip MC & cek Pendeta/Romo.',
                },
                {
                  id: 'AKAD_RESEPSI' as CommitteeTemplatePresetId,
                  title: 'Akad Nikah + Resepsi',
                  desc: '2 sesi Akad/KUA & Resepsi, mahar, 7 seksi, skrip MC & Penghulu.',
                },
                {
                  id: 'ACARA_UMUM' as CommitteeTemplatePresetId,
                  title: 'Acara Umum / Wisuda / Ultah',
                  desc: '1 sesi fleksibel, 6 seksi inti, skrip MC & daftar tokoh.',
                },
                {
                  id: 'KOSONG' as CommitteeTemplatePresetId,
                  title: 'Mulai Kosong (Custom)',
                  desc: 'Susun sendiri semua sesi, seksi, dan naskah dari awal.',
                },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleApplyTemplate(tpl.id)}
                  className="text-left p-3 rounded-2xl bg-white hover:bg-[#FAF6EE] border border-stone-200 hover:border-[#C5A059] transition-all cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-[#1C1610]">{tpl.title}</div>
                  <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* INLINE NOTICE (Standalone Portal) */}
        {!suppressInlineNotice && localNotice && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{localNotice}</span>
          </div>
        )}
      </div>

      {/* DESKTOP / ADMIN HORIZONTAL PILL BAR (Hidden on mobile standalone where fixed thumb dock takes over!) */}
      <div
        className={`${
          isStandalonePortal ? 'hidden md:flex' : 'flex'
        } items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar`}
      >
        {navItems.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-[#1C1610] text-[#FAF6EE] shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:border-[#C5A059]/60 hover:text-[#1C1610]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
              {t.badge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    active ? 'bg-[#C5A059] text-white' : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: BERANDA LIVE COMMAND CENTER, ALUR 4 LANGKAH & BRIEFING         */}
      {/* ===================================================================== */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* HARI-H LIVE SPOTLIGHT ("SEDANG BERJALAN" & "BERIKUTNYA") */}
          {liveSpotlight && (
            <div className="rounded-3xl bg-[#1C1610] text-[#FAF6EE] p-4 sm:p-5 shadow-md space-y-3 border border-[#C5A059]/40">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    liveSpotlight.isRunning
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-[#C5A059]/20 text-[#F3D79A] border border-[#C5A059]/40'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveSpotlight.isRunning ? 'bg-emerald-400 animate-ping' : 'bg-[#D4AF37]'
                    }`}
                  />
                  {liveSpotlight.isRunning
                    ? `Sedang Berjalan • ${liveSpotlight.session.name}`
                    : `Agenda Berikutnya • ${liveSpotlight.session.name}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSessionId(liveSpotlight.session.id);
                    setIsLiveMode(true);
                    setSubTab('rundown');
                  }}
                  className="text-[11px] font-bold text-[#F3D79A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Buka Rundown Live <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono font-bold text-[#D4AF37]">
                    {liveSpotlight.current.startTime} – {liveSpotlight.current.endTime} WIB
                    {liveSpotlight.current.location
                      ? ` • ${liveSpotlight.current.location}`
                      : ''}
                  </div>
                  <h3 className="font-serif text-lg sm:text-xl font-bold text-white leading-snug">
                    {liveSpotlight.current.title}
                  </h3>
                  <div className="text-xs text-stone-300">
                    PIC: <b className="text-white">{liveSpotlight.current.pic}</b>
                    {liveSpotlight.current.notes ? ` — ${liveSpotlight.current.notes}` : ''}
                  </div>
                </div>

                {canRundown && (
                  <div className="flex items-center gap-2 shrink-0">
                    {!liveSpotlight.isRunning ? (
                      <button
                        type="button"
                        onClick={() =>
                          void dispatch(
                            {
                              type: 'SET_RUNDOWN_STATUS',
                              sessionId: liveSpotlight.session.id,
                              itemId: liveSpotlight.current.id,
                              status: 'BERJALAN',
                            },
                            `Mulai Live: ${liveSpotlight.current.title}`
                          )
                        }
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5" /> Mulai Sekarang
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void dispatch(
                            {
                              type: 'ADVANCE_LIVE_RUNDOWN',
                              sessionId: liveSpotlight.session.id,
                              currentItemId: liveSpotlight.current.id,
                            },
                            'Agenda selesai, lanjut ke sesi berikutnya!'
                          )
                        }
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Selesai &amp; Lanjut
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {liveSpotlight.next && (
                <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-stone-300">
                  <div className="min-w-0 truncate">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-stone-400 mr-2">
                      Siap-Siap Berikutnya:
                    </span>
                    <span className="font-mono text-[#F3D79A] mr-1.5">
                      {liveSpotlight.next.startTime}
                    </span>
                    <span className="font-semibold text-white">
                      {liveSpotlight.next.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-400 shrink-0 hidden sm:inline">
                    PIC: {liveSpotlight.next.pic}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 4-STEP INTERACTIVE SETUP FLOW (OWNER ADMIN) */}
          {isOwnerAdmin && (
            <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#8B6914]">
                  Alur Persiapan Ruang Panitia (4 Langkah)
                </h3>
                <span className="text-[11px] text-stone-500">Tap langkah untuk langsung atur</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  {
                    step: '1',
                    title: 'Bagi Pass Tim EO',
                    sub:
                      stats.passCount > 0
                        ? `${stats.passCount} pass tim + Master`
                        : 'Pisah akses MC, Acara, Venue',
                    done: stats.passCount > 0,
                    target: 'access' as CommitteeSubTab,
                  },
                  {
                    step: '2',
                    title: 'Susun Rundown',
                    sub: `${stats.totalAgenda} agenda di ${hub.rundowns.length} sesi`,
                    done: stats.totalAgenda > 0,
                    target: 'rundown' as CommitteeSubTab,
                  },
                  {
                    step: '3',
                    title: 'Upload Denah',
                    sub:
                      hub.venueAssets.length > 0
                        ? `${hub.venueAssets.length} file terunggah`
                        : 'Denah gedung & pin lokasi',
                    done: hub.venueAssets.length > 0,
                    target: 'venue' as CommitteeSubTab,
                  },
                  {
                    step: '4',
                    title: 'Finalisasi Skrip MC',
                    sub: `${stats.finalScripts}/${hub.scripts.length} naskah final`,
                    done: hub.scripts.length > 0 && stats.finalScripts === hub.scripts.length,
                    target: 'scripts' as CommitteeSubTab,
                  },
                ].map((st) => (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setSubTab(st.target)}
                    className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                      st.done
                        ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-400'
                        : 'bg-[#FAF6EE]/60 border-stone-200 hover:border-[#C5A059]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center ${
                          st.done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#1C1610] text-white'
                        }`}
                      >
                        {st.done ? '✓' : st.step}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                    </div>
                    <div className="mt-2 text-xs font-extrabold text-[#1C1610]">
                      {st.title}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                      {st.sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TWO COLUMNS: BRIEFING + NOTULENSI RAPAT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Papan Briefing / Pengumuman */}
            <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#C5A059]" />
                  Briefing &amp; Info Penting
                </h3>
                {canBriefing && (
                  <button
                    type="button"
                    onClick={() => setShowAnnSheet(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Posting
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {hub.announcements.length === 0 ? (
                  <p className="text-xs text-stone-500 py-5 text-center">
                    Belum ada info briefing (dresscode, jam kumpul, dll).
                  </p>
                ) : (
                  [...hub.announcements]
                    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
                    .map((ann) => {
                      const ackList = ann.ackBy || [];
                      const alreadyAck = ackList.some(
                        (n) => n.toLowerCase() === actorName.toLowerCase()
                      );
                      return (
                        <div
                          key={ann.id}
                          className={`rounded-2xl p-3.5 border ${
                            ann.pinned
                              ? 'bg-[#FAF6EE]/90 border-[#D4AF37]/50'
                              : 'bg-stone-50/70 border-stone-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {ann.pinned && (
                                  <Pin className="w-3 h-3 text-[#8B6914] shrink-0" />
                                )}
                                <h4 className="text-xs font-extrabold text-[#1C1610]">
                                  {ann.title}
                                </h4>
                              </div>
                              <p className="text-xs text-stone-700 mt-1 whitespace-pre-wrap leading-relaxed">
                                {ann.body}
                              </p>
                            </div>
                            {canBriefing && (
                              <button
                                type="button"
                                onClick={() =>
                                  void dispatch({
                                    type: 'DELETE_ANNOUNCEMENT',
                                    announcementId: ann.id,
                                  })
                                }
                                className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                                title="Hapus pengumuman"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-2.5 pt-2 border-t border-stone-200/70 flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] text-stone-500">
                              {ann.author} • Dibaca <b>{ackList.length}</b> kru
                            </span>
                            <button
                              type="button"
                              disabled={alreadyAck}
                              onClick={() =>
                                void dispatch(
                                  { type: 'ACK_ANNOUNCEMENT', announcementId: ann.id },
                                  'Ditandai sudah dibaca.'
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                alreadyAck
                                  ? 'bg-emerald-100 text-emerald-700 cursor-default'
                                  : 'bg-white border border-stone-300 text-stone-700 hover:border-emerald-500 hover:text-emerald-700'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              {alreadyAck ? 'Sudah Dibaca' : 'Tandai Sudah Baca'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>

            {/* Notulensi Rapat & Action Items */}
            <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#C5A059]" />
                  Notulen Rapat &amp; Tugas H-7
                </h3>
                {canBriefing && (
                  <button
                    type="button"
                    onClick={() => setShowMtgSheet(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Notulen
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {hub.meetingNotes.length === 0 ? (
                  <p className="text-xs text-stone-500 py-5 text-center">
                    Belum ada catatan rapat panitia.
                  </p>
                ) : (
                  hub.meetingNotes.map((mtg) => {
                    const draft = actionDraftByMtg[mtg.id] || { task: '', pic: '' };
                    return (
                      <div
                        key={mtg.id}
                        className="rounded-2xl border border-stone-200 p-3.5 space-y-2.5 bg-stone-50/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold text-[#1C1610]">
                              {mtg.dateLabel}
                            </h4>
                            {mtg.summary && (
                              <p className="text-xs text-stone-600 mt-0.5 whitespace-pre-wrap">
                                {mtg.summary}
                              </p>
                            )}
                          </div>
                          {canBriefing && (
                            <button
                              type="button"
                              onClick={() =>
                                void dispatch({
                                  type: 'DELETE_MEETING_NOTE',
                                  noteId: mtg.id,
                                })
                              }
                              className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {(mtg.actionItems || []).map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white border border-stone-200/80"
                            >
                              <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canBriefing}
                                  checked={act.done}
                                  onChange={(e) =>
                                    void dispatch({
                                      type: 'TOGGLE_ACTION_ITEM',
                                      noteId: mtg.id,
                                      actionId: act.id,
                                      done: e.target.checked,
                                    })
                                  }
                                  className="accent-emerald-600 w-4 h-4 shrink-0"
                                />
                                <span
                                  className={`text-xs leading-snug ${
                                    act.done
                                      ? 'line-through text-stone-400'
                                      : 'text-stone-800 font-medium'
                                  }`}
                                >
                                  {act.task}
                                </span>
                              </label>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {act.pic && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#FAF3E3] text-[#8B6914] text-[10px] font-bold">
                                    {act.pic}
                                  </span>
                                )}
                                {canBriefing && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void dispatch({
                                        type: 'DELETE_ACTION_ITEM',
                                        noteId: mtg.id,
                                        actionId: act.id,
                                      })
                                    }
                                    className="text-stone-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {canBriefing && (
                          <div className="flex gap-1.5 pt-1">
                            <input
                              type="text"
                              value={draft.task}
                              onChange={(e) =>
                                setActionDraftByMtg((p) => ({
                                  ...p,
                                  [mtg.id]: { ...draft, task: e.target.value },
                                }))
                              }
                              placeholder="Tambah tugas..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                            />
                            <input
                              type="text"
                              value={draft.pic}
                              onChange={(e) =>
                                setActionDraftByMtg((p) => ({
                                  ...p,
                                  [mtg.id]: { ...draft, pic: e.target.value },
                                }))
                              }
                              placeholder="PIC"
                              className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!draft.task.trim()) return;
                                const t = draft.task.trim();
                                const p = draft.pic.trim();
                                setActionDraftByMtg((prev) => ({
                                  ...prev,
                                  [mtg.id]: { task: '', pic: '' },
                                }));
                                void dispatch({
                                  type: 'ADD_ACTION_ITEM',
                                  noteId: mtg.id,
                                  task: t,
                                  pic: p || 'Panitia',
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#C5A059] text-white text-xs font-bold shrink-0 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* LIVE MULTI-CREW ACTIVITY FEED */}
          {(hub.activityLog || []).length > 0 && (
            <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#C5A059]" />
                Riwayat Perubahan Tim Terbaru
              </h3>
              <div className="divide-y divide-stone-100">
                {(hub.activityLog || []).slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-extrabold text-[#1C1610]">{log.actor}</span>
                      {log.roleBadge && (
                        <span className="ml-1 text-[10px] text-[#8B6914] font-semibold">
                          ({log.roleBadge})
                        </span>
                      )}
                      <span className="text-stone-600 ml-1.5">{log.summary}</span>
                    </div>
                    <span className="text-[10px] text-stone-400 shrink-0">
                      {formatShortTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: RUNDOWN ACARA + MODE LIVE HARI-H + BOTTOM-SHEET EDITOR         */}
      {/* ===================================================================== */}
      {subTab === 'rundown' && (
        <div className="space-y-3.5">
          {!canRundown && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-stone-100 border border-stone-200 text-stone-600 text-xs flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Mode lihat saja untuk Rundown. Jika perlu revisi jam/kegiatan, kirim catatan di tab <b>Diskusi</b>.
              </span>
            </div>
          )}

          {/* Session Switcher + Quick Action Bar */}
          <div className="rounded-3xl bg-white border border-stone-200 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {hub.rundowns.map((ses) => {
                const active = activeSession?.id === ses.id;
                return (
                  <button
                    key={ses.id}
                    type="button"
                    onClick={() => setActiveSessionId(ses.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? 'bg-[#C5A059] text-white shadow-xs'
                        : 'bg-[#FAF6EE] text-stone-700 hover:bg-[#F3E5C8]'
                    }`}
                  >
                    {ses.name}
                  </button>
                );
              })}
              {canRundown && (
                <button
                  type="button"
                  onClick={() => {
                    setSessionSheetDraft({
                      name: '',
                      dateLabel: activeSession?.dateLabel || '',
                      venueLabel: '',
                    });
                    setShowSessionSheet(true);
                  }}
                  className="shrink-0 px-3 py-2 rounded-xl border border-dashed border-[#C5A059] text-[#8B6914] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Sesi
                </button>
              )}
            </div>

            {activeSession && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-stone-100">
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <div className="text-xs text-stone-600">
                    <span className="font-bold text-[#1C1610]">
                      {activeSession.dateLabel || 'Tanggal belum diisi'}
                    </span>
                    {activeSession.venueLabel ? ` • ${activeSession.venueLabel}` : ''}
                  </div>
                  {canRundown && (
                    <button
                      type="button"
                      onClick={() => {
                        setSessionSheetDraft({
                          id: activeSession.id,
                          name: activeSession.name,
                          dateLabel: activeSession.dateLabel || '',
                          venueLabel: activeSession.venueLabel || '',
                        });
                        setShowSessionSheet(true);
                      }}
                      className="text-[11px] font-bold text-[#8B6914] underline cursor-pointer"
                    >
                      Ubah Info Sesi
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {canRundown && (
                    <button
                      type="button"
                      onClick={() => {
                        const lastItem = activeSession.items[activeSession.items.length - 1];
                        const start = lastItem?.endTime || '08:00';
                        setAgendaDraft({
                          startTime: start,
                          endTime: shiftTimeString(start, 30),
                          title: '',
                          pic: '',
                          location: activeSession.venueLabel || '',
                          notes: '',
                          status: 'BELUM',
                        });
                        setShowAgendaSheet(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Agenda
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsLiveMode((v) => !v)}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                      isLiveMode
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isLiveMode ? 'Live: ON' : 'Mode Live'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintRundown}
                    className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              </div>
            )}

            {/* Mode Live Time-Shift Bar */}
            {isLiveMode && activeSession && canRundown && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-emerald-900">
                  <b>Geser Cepat Hari-H:</b> Ubah semua jadwal yang belum selesai:
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[-10, -5, 5, 10, 15].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        void dispatch(
                          {
                            type: 'SHIFT_RUNDOWN_TIMES',
                            sessionId: activeSession.id,
                            deltaMinutes: delta,
                          },
                          `Jadwal digeser ${delta > 0 ? `+${delta}` : delta} menit.`
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                        delta > 0
                          ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                          : 'bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}
                    >
                      {delta > 0 ? `+${delta}m` : `${delta}m`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Clean Timeline Cards */}
          {activeSession && (
            <div className="space-y-2.5">
              {activeSession.items.length === 0 ? (
                <div className="rounded-3xl bg-white border border-dashed border-stone-300 p-8 text-center space-y-2">
                  <Clock className="w-7 h-7 mx-auto text-stone-300" />
                  <p className="text-xs font-bold text-stone-600">
                    Belum ada agenda di sesi ini.
                  </p>
                </div>
              ) : (
                activeSession.items.map((item, idx) => {
                  const dur = calcDurationLabel(item.startTime, item.endTime);
                  const otherLock = getOtherEditorLock(`rundown:${item.id}`);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3.5 transition-all ${
                        item.status === 'BERJALAN'
                          ? 'bg-amber-50/80 border-amber-400 shadow-xs ring-1 ring-amber-300'
                          : item.status === 'SELESAI'
                            ? 'bg-stone-50/70 border-stone-200/80 opacity-75'
                            : 'bg-white border-stone-200'
                      }`}
                    >
                      {otherLock && (
                        <div className="mb-2 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold">
                          Sedang diedit oleh {otherLock.actorName} ({otherLock.passLabel})
                        </div>
                      )}
                      <div className="flex items-start gap-3">
                        <div className="shrink-0 text-center px-2.5 py-1.5 rounded-xl bg-[#FAF6EE] border border-[#D4AF37]/35 min-w-[78px]">
                          <div className="text-xs font-mono font-extrabold text-[#1C1610]">
                            {item.startTime}
                          </div>
                          <div className="text-[10px] font-mono text-stone-500">
                            {item.endTime}
                          </div>
                          {dur && (
                            <div className="text-[9px] font-bold text-[#8B6914] mt-0.5">
                              {dur}
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <h4
                            className={`text-sm font-extrabold leading-snug ${
                              item.status === 'SELESAI'
                                ? 'line-through text-stone-500'
                                : 'text-[#1C1610]'
                            }`}
                          >
                            {item.title}
                          </h4>
                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span className="px-2 py-0.5 rounded-full bg-[#FAF3E3] text-[#8B6914] font-bold">
                              PIC: {item.pic}
                            </span>
                            {item.location && (
                              <span className="inline-flex items-center gap-0.5 text-stone-500">
                                <MapPin className="w-3 h-3" /> {item.location}
                              </span>
                            )}
                          </div>
                          {item.notes && (
                            <p className="text-xs text-stone-600 leading-snug">{item.notes}</p>
                          )}

                          {/* Touch-friendly Action Bar */}
                          <div className="pt-1.5 flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1">
                              {(['BELUM', 'BERJALAN', 'SELESAI'] as CommitteeRundownStatus[]).map(
                                (st) => {
                                  const active = item.status === st;
                                  const label =
                                    st === 'BELUM'
                                      ? 'Belum'
                                      : st === 'BERJALAN'
                                        ? 'Jalan'
                                        : 'Selesai ✓';
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={!canRundown}
                                      onClick={() =>
                                        void dispatch({
                                          type: 'SET_RUNDOWN_STATUS',
                                          sessionId: activeSession.id,
                                          itemId: item.id,
                                          status: st,
                                        })
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:cursor-default ${
                                        active
                                          ? st === 'BERJALAN'
                                            ? 'bg-amber-500 text-white'
                                            : st === 'SELESAI'
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-stone-800 text-white'
                                          : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                }
                              )}
                            </div>

                            {canRundown && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    void dispatch({
                                      type: 'REORDER_RUNDOWN_ITEM',
                                      sessionId: activeSession.id,
                                      itemId: item.id,
                                      direction: -1,
                                    })
                                  }
                                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 disabled:opacity-30 cursor-pointer"
                                  title="Geser atas"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === activeSession.items.length - 1}
                                  onClick={() =>
                                    void dispatch({
                                      type: 'REORDER_RUNDOWN_ITEM',
                                      sessionId: activeSession.id,
                                      itemId: item.id,
                                      direction: 1,
                                    })
                                  }
                                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 disabled:opacity-30 cursor-pointer"
                                  title="Geser bawah"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAgendaDraft({
                                      id: item.id,
                                      startTime: item.startTime,
                                      endTime: item.endTime,
                                      title: item.title,
                                      pic: item.pic,
                                      location: item.location || '',
                                      notes: item.notes || '',
                                      status: item.status,
                                    });
                                    setShowAgendaSheet(true);
                                  }}
                                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#FAF3E3] text-stone-600 hover:text-[#8B6914] cursor-pointer"
                                  title="Edit agenda"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void dispatch(
                                      {
                                        type: 'DELETE_RUNDOWN_ITEM',
                                        sessionId: activeSession.id,
                                        itemId: item.id,
                                      },
                                      'Agenda dihapus.'
                                    )
                                  }
                                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-rose-50 text-stone-500 hover:text-rose-600 cursor-pointer"
                                  title="Hapus agenda"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Collapsible Equipment Checklist */}
              <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowEquipList((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <h4 className="text-xs font-extrabold text-[#1C1610] leading-snug min-w-0">
                    Checklist Perlengkapan — {activeSession.name}
                  </h4>
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#FAF6EE] border border-[#D4AF37]/35 text-[11px] font-bold text-[#8B6914]">
                    {activeSession.equipmentChecklist.filter((e) => e.checked).length}/
                    {activeSession.equipmentChecklist.length} siap
                  </span>
                </button>

                {showEquipList && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {activeSession.equipmentChecklist.map((eq) => (
                        <div
                          key={eq.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF6EE]/70 border border-stone-200"
                        >
                          <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!canRundown}
                              checked={eq.checked}
                              onChange={(e) =>
                                void dispatch({
                                  type: 'TOGGLE_EQUIPMENT',
                                  sessionId: activeSession.id,
                                  equipId: eq.id,
                                  checked: e.target.checked,
                                })
                              }
                              className="accent-emerald-600 w-4 h-4 shrink-0"
                            />
                            <span
                              className={`text-xs leading-snug ${
                                eq.checked
                                  ? 'line-through text-stone-400'
                                  : 'text-stone-800 font-medium'
                              }`}
                            >
                              {eq.label}
                            </span>
                          </label>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {eq.pic && (
                              <span className="text-[10px] font-bold text-[#8B6914]">
                                {eq.pic}
                              </span>
                            )}
                            {canRundown && (
                              <button
                                type="button"
                                onClick={() =>
                                  void dispatch({
                                    type: 'DELETE_EQUIPMENT',
                                    sessionId: activeSession.id,
                                    equipId: eq.id,
                                  })
                                }
                                className="text-stone-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {canRundown && (
                      <div className="flex flex-col sm:flex-row gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newEquipLabel}
                          onChange={(e) => setNewEquipLabel(e.target.value)}
                          placeholder="Tambah perlengkapan wajib..."
                          className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newEquipPic}
                            onChange={(e) => setNewEquipPic(e.target.value)}
                            placeholder="PIC"
                            className="flex-1 sm:w-28 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newEquipLabel.trim()) return;
                              const lbl = newEquipLabel.trim();
                              const pc = newEquipPic.trim();
                              setNewEquipLabel('');
                              setNewEquipPic('');
                              void dispatch({
                                type: 'ADD_EQUIPMENT',
                                sessionId: activeSession.id,
                                label: lbl,
                                pic: pc || 'Perlengkapan',
                              });
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#C5A059] text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            + Tambah
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: TIM PANITIA, BAGAN OTOMATIS & DIREKTORI VENDOR                 */}
      {/* ===================================================================== */}
      {subTab === 'divisions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-extrabold text-[#1C1610]">
                Susunan Panitia ({hub.divisions.length} Seksi • {stats.totalMembers} Orang)
              </h3>
              <p className="text-[11px] text-stone-500">
                Bagan terbentuk otomatis; tap tombol WA/Telp untuk langsung hubungi kru saat hari-H.
              </p>
            </div>
            {canDivisions && (
              <button
                type="button"
                onClick={() => {
                  setDivDraft({ name: '', jobdesk: '' });
                  setShowDivSheet(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Seksi
              </button>
            )}
          </div>

          {/* Compact Visual Org Chart */}
          {hub.divisions.length > 0 && (
            <div className="rounded-3xl bg-gradient-to-b from-[#FAF6EE] to-white border border-[#D4AF37]/35 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {hub.divisions.map((div) => (
                  <div
                    key={`org-${div.id}`}
                    className="rounded-2xl bg-white border border-[#D4AF37]/30 p-2.5 text-center"
                  >
                    <div className="text-[11px] font-extrabold text-[#8B6914] truncate">
                      {div.name}
                    </div>
                    <div className="text-[11px] text-stone-700 mt-0.5 font-semibold truncate">
                      {div.members.length > 0
                        ? div.members.map((m) => m.name).join(', ')
                        : 'Belum diisi'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clean Division Cards (No cramped inline forms!) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hub.divisions.map((div) => (
              <div
                key={div.id}
                className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-[#1C1610]">{div.name}</h4>
                      {div.jobdesk && (
                        <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                          {div.jobdesk}
                        </p>
                      )}
                    </div>
                    {canDivisions && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDivDraft({
                              id: div.id,
                              name: div.name,
                              jobdesk: div.jobdesk,
                            });
                            setShowDivSheet(true);
                          }}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-[#8B6914] hover:bg-[#FAF6EE] cursor-pointer"
                          title="Edit seksi"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void dispatch(
                              { type: 'DELETE_DIVISION', divisionId: div.id },
                              `Seksi "${div.name}" dihapus.`
                            )
                          }
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Hapus seksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {div.members.length === 0 ? (
                      <p className="text-[11px] italic text-stone-400 py-1">
                        Belum ada personel di seksi ini.
                      </p>
                    ) : (
                      div.members.map((m) => {
                        const waUrl = formatWaHref(m.phone);
                        return (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF6EE]/70 border border-stone-200/80"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#1C1610] truncate">
                                {m.name}
                                {m.roleTitle && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-white border border-stone-200 text-[10px] font-semibold text-[#8B6914]">
                                    {m.roleTitle}
                                  </span>
                                )}
                              </div>
                              {m.phone && (
                                <div className="text-[11px] text-stone-500 font-mono">
                                  {m.phone}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  WA
                                </a>
                              )}
                              {m.phone && (
                                <a
                                  href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}
                                  className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-600"
                                  title="Telepon"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {canDivisions && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void dispatch({
                                      type: 'DELETE_MEMBER',
                                      divisionId: div.id,
                                      memberId: m.id,
                                    })
                                  }
                                  className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {canDivisions && (
                  <button
                    type="button"
                    onClick={() => {
                      setMemberDraft({ name: '', roleTitle: '', phone: '' });
                      setMemberSheetDiv(div);
                    }}
                    className="w-full py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#F3E5C8] border border-[#D4AF37]/35 text-[#8B6914] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Anggota
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Non-Financial Vendor Contact Directory */}
          <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#1C1610]">
                  Direktori Kontak Vendor Hari-H
                </h3>
                <p className="text-[11px] text-stone-500">
                  Otomatis dari daftar vendor — nominal harga &amp; pembayaran disembunyikan.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 text-[11px] font-bold shrink-0">
                {vendorContacts.length} Vendor
              </span>
            </div>
            {vendorContacts.length === 0 ? (
              <p className="text-xs text-stone-500 py-2">
                Belum ada kontak vendor tercatat.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {vendorContacts.map((v) => {
                  const waUrl = formatWaHref(v.vendorContact);
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-stone-200 p-3 flex items-center justify-between gap-2 bg-stone-50/50"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B6914]">
                          {v.category}
                        </span>
                        <div className="text-xs font-bold text-[#1C1610] truncate">
                          {v.vendorName || v.itemName}
                        </div>
                        {v.vendorContact && (
                          <div className="text-[11px] text-stone-500 font-mono truncate">
                            {v.vendorContact}
                          </div>
                        )}
                      </div>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0"
                        >
                          WA
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: DENAH GEDUNG & FOTO VENUE + PIN ANOTASI RAMAH SENTUH           */}
      {/* ===================================================================== */}
      {subTab === 'venue' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-extrabold text-[#1C1610]">
                Denah Gedung, Bagan &amp; Foto Venue ({hub.venueAssets.length})
              </h3>
              <p className="text-[11px] text-stone-500">
                Tap pin bernomor di denah untuk lihat posisi tiap seksi &amp; catatan area.
              </p>
            </div>
            {canVenue && canUpload && (
              <button
                type="button"
                onClick={() => setShowUploadSheet(true)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Denah / Foto
              </button>
            )}
          </div>

          {hub.venueAssets.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-stone-300 p-8 text-center space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto text-stone-300" />
              <p className="text-sm font-bold text-stone-700">
                Belum ada denah atau foto lokasi.
              </p>
              <p className="text-xs text-stone-500">
                Upload denah ruangan atau foto area acara, lalu tandai titik penting pakai Pin Anotasi.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Compact Horizontal Selector Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {hub.venueAssets.map((ast) => {
                  const active = activeAsset?.id === ast.id;
                  return (
                    <button
                      key={ast.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssetId(ast.id);
                        setPendingPinCoord(null);
                        setSelectedPinId(null);
                      }}
                      className={`shrink-0 flex items-center gap-2.5 p-2 pr-3 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FAF6EE] border-[#C5A059] ring-1 ring-[#C5A059]'
                          : 'bg-white border-stone-200'
                      }`}
                    >
                      <img
                        src={ast.imageUrl}
                        alt={ast.title}
                        className="w-10 h-10 rounded-xl object-cover bg-stone-100 shrink-0"
                      />
                      <div className="text-left min-w-0 max-w-[160px]">
                        <div className="text-xs font-extrabold text-[#1C1610] truncate">
                          {ast.title}
                        </div>
                        <div className="text-[10px] text-stone-500">
                          {(ast.pins || []).length} pin • {ASSET_CATEGORY_LABELS[ast.category].split(' ')[0]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeAsset && (
                <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#1C1610]">
                        {activeAsset.title}
                      </h4>
                      {activeAsset.description && (
                        <p className="text-xs text-stone-600">{activeAsset.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canVenue && (
                        <button
                          type="button"
                          onClick={() => {
                            setPinModeActive((v) => !v);
                            setPendingPinCoord(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                            pinModeActive
                              ? 'bg-[#C5A059] text-white'
                              : 'bg-[#FAF6EE] text-[#8B6914] border border-[#D4AF37]/40'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          {pinModeActive ? 'Tap Gambar...' : '+ Pin Lokasi'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLightboxAsset(activeAsset)}
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Zoom
                      </button>
                      <a
                        href={activeAsset.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh
                      </a>
                      {canVenue && (
                        <button
                          type="button"
                          onClick={() => {
                            const rem = hub.venueAssets.filter((a) => a.id !== activeAsset.id);
                            setSelectedAssetId(rem[0]?.id || '');
                            void dispatch(
                              { type: 'DELETE_ASSET', assetId: activeAsset.id },
                              'Gambar dihapus.'
                            );
                          }}
                          className="p-1.5 rounded-xl bg-rose-50 text-rose-600 cursor-pointer"
                          title="Hapus gambar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive Map Canvas */}
                  <div
                    onClick={(e) => {
                      if (pinModeActive) handleImageClickForPin(e);
                      else setSelectedPinId(null);
                    }}
                    className={`relative w-full rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 select-none ${
                      pinModeActive ? 'cursor-crosshair ring-2 ring-[#C5A059]' : ''
                    }`}
                  >
                    <img
                      src={activeAsset.imageUrl}
                      alt={activeAsset.title}
                      className="w-full max-h-[480px] object-contain mx-auto block"
                    />
                    {(activeAsset.pins || []).map((pin, pIdx) => {
                      const col = PIN_COLOR_MAP[pin.color || 'gold'];
                      const isSel = selectedPinId === pin.id;
                      return (
                        <button
                          key={pin.id}
                          type="button"
                          style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPinId((prev) => (prev === pin.id ? null : pin.id));
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 group z-10 cursor-pointer focus:outline-none"
                        >
                          <div
                            className={`w-7 h-7 rounded-full ${col.bg} text-white text-xs font-extrabold flex items-center justify-center shadow-md ring-2 ${col.ring} ${
                              isSel ? 'scale-110 ring-[#1C1610]' : ''
                            }`}
                          >
                            {pIdx + 1}
                          </div>
                          <div
                            className={`pointer-events-none transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 px-2.5 py-1 rounded-lg bg-stone-950/92 text-white text-[11px] font-bold whitespace-nowrap shadow-lg ${
                              isSel ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <div>{pin.label}</div>
                            {pin.note && isSel && (
                              <div className="text-[10px] font-normal text-stone-300">
                                {pin.note}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                    {pendingPinCoord && (
                      <div
                        style={{ left: `${pendingPinCoord.x}%`, top: `${pendingPinCoord.y}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#1C1610] text-white text-xs font-bold flex items-center justify-center animate-bounce ring-2 ring-white z-20"
                      >
                        +
                      </div>
                    )}
                  </div>

                  {pendingPinCoord && canVenue && (
                    <div className="rounded-2xl bg-[#FAF6EE] border border-[#C5A059]/60 p-3 space-y-2">
                      <div className="text-xs font-extrabold text-[#8B6914]">
                        Simpan Pin di Titik Terpilih
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={pendingPinLabel}
                          onChange={(e) => setPendingPinLabel(e.target.value)}
                          placeholder="Label (cth: Meja Penerima Tamu)"
                          className="px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
                        />
                        <input
                          type="text"
                          value={pendingPinNote}
                          onChange={(e) => setPendingPinNote(e.target.value)}
                          placeholder="Catatan (opsional)"
                          className="px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          {(Object.keys(PIN_COLOR_MAP) as Array<NonNullable<VenueMapPin['color']>>).map(
                            (cKey) => (
                              <button
                                key={cKey}
                                type="button"
                                onClick={() => setPinColorDraft(cKey)}
                                className={`w-6 h-6 rounded-full ${PIN_COLOR_MAP[cKey].bg} cursor-pointer ${
                                  pinColorDraft === cKey
                                    ? 'ring-2 ring-offset-1 ring-[#1C1610]'
                                    : 'opacity-70'
                                }`}
                              />
                            )
                          )}
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingPinCoord(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!pendingPinLabel.trim()) return;
                            const newPinId = makeCommitteeId('pin');
                            const lbl = pendingPinLabel.trim();
                            const nt = pendingPinNote.trim();
                            const coord = pendingPinCoord;
                            setPendingPinCoord(null);
                            setPendingPinLabel('');
                            setPendingPinNote('');
                            setPinModeActive(false);
                            setSelectedPinId(newPinId);
                            void dispatch(
                              {
                                type: 'ADD_PIN',
                                assetId: activeAsset.id,
                                pin: {
                                  id: newPinId,
                                  xPercent: coord.x,
                                  yPercent: coord.y,
                                  label: lbl,
                                  note: nt,
                                  color: pinColorDraft,
                                },
                              },
                              `Pin "${lbl}" ditandai.`
                            );
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                        >
                          Pasang Pin
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Legend */}
                  {(activeAsset.pins || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(activeAsset.pins || []).map((pin, pIdx) => {
                        const col = PIN_COLOR_MAP[pin.color || 'gold'];
                        return (
                          <div
                            key={pin.id}
                            onClick={() => setSelectedPinId(pin.id)}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
                              selectedPinId === pin.id
                                ? 'bg-[#FAF6EE] border-[#C5A059]'
                                : 'bg-stone-50 border-stone-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-full ${col.bg} text-white text-[10px] font-extrabold flex items-center justify-center shrink-0`}
                              >
                                {pIdx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#1C1610] truncate">
                                  {pin.label}
                                </div>
                                {pin.note && (
                                  <div className="text-[10px] text-stone-500 truncate">
                                    {pin.note}
                                  </div>
                                )}
                              </div>
                            </div>
                            {canVenue && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void dispatch({
                                    type: 'DELETE_PIN',
                                    assetId: activeAsset.id,
                                    pinId: pin.id,
                                  });
                                }}
                                className="text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Zone Checklist */}
                  <div className="pt-2 border-t border-stone-100 space-y-2">
                    <div className="text-[11px] font-extrabold text-stone-700">
                      Checklist Kesiapan Zona:
                    </div>
                    <div className="space-y-1.5">
                      {(activeAsset.zoneChecklist || []).map((zn) => (
                        <div
                          key={zn.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF6EE]/60 border border-stone-200/70"
                        >
                          <label className="flex items-center gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              disabled={!canVenue}
                              checked={zn.checked}
                              onChange={(e) =>
                                void dispatch({
                                  type: 'TOGGLE_ZONE',
                                  assetId: activeAsset.id,
                                  zoneId: zn.id,
                                  checked: e.target.checked,
                                })
                              }
                              className="accent-emerald-600 w-4 h-4 shrink-0"
                            />
                            <span
                              className={`text-xs leading-snug ${
                                zn.checked ? 'line-through text-stone-400' : 'text-stone-800'
                              }`}
                            >
                              {zn.label}
                            </span>
                          </label>
                          {canVenue && (
                            <button
                              type="button"
                              onClick={() =>
                                void dispatch({
                                  type: 'DELETE_ZONE',
                                  assetId: activeAsset.id,
                                  zoneId: zn.id,
                                })
                              }
                              className="text-stone-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {canVenue && (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newZoneLabel}
                          onChange={(e) => setNewZoneLabel(e.target.value)}
                          placeholder="Tambah cek zona (cth: AC & listrik panggung)..."
                          className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newZoneLabel.trim()) return;
                            const lbl = newZoneLabel.trim();
                            setNewZoneLabel('');
                            void dispatch({
                              type: 'ADD_ZONE',
                              assetId: activeAsset.id,
                              label: lbl,
                            });
                          }}
                          className="px-3.5 py-2 rounded-xl bg-[#C5A059] text-white text-xs font-bold cursor-pointer"
                        >
                          + Cek
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: NASKAH MC + CUE HIGHLIGHT + SOFT-LOCK + CEK PELAFALAN NAMA     */}
      {/* ===================================================================== */}
      {subTab === 'scripts' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {hub.scripts.map((scr) => {
                  const active = activeScript?.id === scr.id;
                  return (
                    <button
                      key={scr.id}
                      type="button"
                      onClick={async () => {
                        if (isEditingScript && scriptDirty) await flushScriptDraft();
                        setIsEditingScript(false);
                        setActiveScriptId(scr.id);
                      }}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-[#1C1610] text-white'
                          : 'bg-[#FAF6EE] text-stone-700 hover:bg-[#F3E5C8]'
                      }`}
                    >
                      <span>{scr.title}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                          scr.status === 'FINAL'
                            ? 'bg-emerald-500 text-white'
                            : scr.status === 'REVIEW'
                              ? 'bg-amber-400 text-stone-950'
                              : 'bg-stone-300 text-stone-800'
                        }`}
                      >
                        {scr.status}
                      </span>
                    </button>
                  );
                })}
                {canScripts && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewScriptDraft({ title: '', sessionLabel: '' });
                      setShowNewScriptSheet(true);
                    }}
                    className="shrink-0 px-3 py-2 rounded-xl border border-dashed border-[#C5A059] text-[#8B6914] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Naskah
                  </button>
                )}
              </div>

              {activeScript && (
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {canScripts && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (isEditingScript && scriptDirty) {
                          await flushScriptDraft(true);
                        }
                        setIsEditingScript((v) => !v);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        isEditingScript
                          ? 'bg-[#1C1610] text-white'
                          : 'bg-[#FAF6EE] border border-[#D4AF37]/45 text-[#8B6914]'
                      }`}
                    >
                      {isEditingScript ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Selesai &amp; Baca MC
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-3.5 h-3.5" /> Edit Naskah
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePrintScript}
                    className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              )}
            </div>

            {activeScript ? (
              <div className="space-y-3 pt-1">
                {/* Soft-lock indicator when another crew is editing this exact script */}
                {(() => {
                  const lock = getOtherEditorLock(`script:${activeScript.id}`);
                  return lock ? (
                    <div className="px-3 py-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Naskah ini sedang diedit oleh {lock.actorName} ({lock.passLabel}). Tunggu sebentar atau klik Sync sebelum mengedit agar tidak bentrok.
                      </span>
                    </div>
                  ) : null;
                })()}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-100">
                  <div className="flex-1 min-w-0">
                    {isEditingScript && canScripts ? (
                      <input
                        type="text"
                        value={scriptDraftTitle}
                        onChange={(e) => {
                          setScriptDraftTitle(e.target.value);
                          setScriptDirty(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-sm font-extrabold text-[#1C1610]"
                      />
                    ) : (
                      <h3 className="font-serif text-base sm:text-lg font-bold text-[#1C1610] leading-snug">
                        {scriptDraftTitle || activeScript.title}
                      </h3>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      disabled={!canScripts}
                      value={activeScript.status}
                      onChange={(e) =>
                        void dispatch(
                          {
                            type: 'UPSERT_SCRIPT',
                            script: {
                              id: activeScript.id,
                              title: scriptDraftTitle || activeScript.title,
                              content: scriptDraftContent || activeScript.content,
                              status: e.target.value as CommitteeScriptStatus,
                            },
                          },
                          `Status naskah → ${e.target.value}`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 text-xs font-bold bg-white cursor-pointer"
                    >
                      <option value="DRAFT">Draft</option>
                      <option value="REVIEW">Review</option>
                      <option value="FINAL">Final ✓</option>
                    </select>
                    {canScripts && (
                      <button
                        type="button"
                        onClick={() => {
                          const rem = hub.scripts.filter((s) => s.id !== activeScript.id);
                          setActiveScriptId(rem[0]?.id || '');
                          setIsEditingScript(false);
                          void dispatch(
                            { type: 'DELETE_SCRIPT', scriptId: activeScript.id },
                            'Naskah dihapus.'
                          );
                        }}
                        className="p-1.5 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Hapus naskah"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {!isEditingScript || !canScripts ? (
                  <div className="rounded-2xl bg-[#FAF6EE]/60 border border-[#D4AF37]/35 p-4 sm:p-6 space-y-2 text-sm sm:text-base font-serif">
                    {renderCueHighlightedLines(scriptDraftContent || activeScript.content)}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-stone-500">
                      <span>
                        Gunakan <code className="px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">[CUE: ...]</code> buat aba-aba musik/LO.
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setScriptDraftContent(
                              (c) => `${c}\n[CUE: Musik / Lampu / LO — isi aba-aba]\n`
                            );
                            setScriptDirty(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer"
                        >
                          + [CUE]
                        </button>
                        <button
                          type="button"
                          onClick={() => void flushScriptDraft(true)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            scriptDirty
                              ? 'bg-[#1C1610] text-white'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {scriptDirty ? 'Simpan Naskah' : 'Tersimpan ✓'}
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={12}
                      value={scriptDraftContent}
                      onChange={(e) => {
                        setScriptDraftContent(e.target.value);
                        setScriptDirty(true);
                      }}
                      className="w-full px-4 py-3 rounded-2xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm leading-relaxed"
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-stone-500 py-6 text-center">
                Belum ada naskah bacaan MC.
              </p>
            )}
          </div>

          {/* Pronunciation Check Table */}
          <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#1C1610]">
                  Cek Pelafalan Nama &amp; Gelar Penting
                </h3>
                <p className="text-[11px] text-stone-500">
                  Panduan cepat MC agar tidak salah sebut gelar tokoh/keluarga.
                </p>
              </div>
              {canScripts && (
                <button
                  type="button"
                  onClick={() => {
                    setPronDraft({});
                    setShowPronSheet(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Nama
                </button>
              )}
            </div>

            <div className="space-y-2">
              {hub.pronunciations.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-2 p-3 rounded-2xl bg-[#FAF6EE]/65 border border-stone-200/80"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-extrabold text-[#8B6914]">
                      {p.roleLabel}
                    </div>
                    <div className="text-xs font-bold text-[#1C1610]">
                      {p.fullNameAndTitle}
                    </div>
                    {p.pronunciationNote && (
                      <div className="text-[11px] text-stone-600">{p.pronunciationNote}</div>
                    )}
                  </div>
                  {canScripts && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPronDraft({ ...p });
                          setShowPronSheet(true);
                        }}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-[#8B6914] hover:bg-white cursor-pointer"
                        title="Edit nama & gelar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatch({ type: 'DELETE_PRONUNCIATION', itemId: p.id })
                        }
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                        title="Hapus"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: DISKUSI & MASUKAN PANITIA                                      */}
      {/* ===================================================================== */}
      {subTab === 'discussion' && (
        <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#1C1610]">
                Diskusi &amp; Usulan Revisi Tim
              </h3>
              <p className="text-[11px] text-stone-500">
                Terbuka untuk seluruh kru (termasuk pass baca-saja) agar masukan nggak tenggelam di grup WA.
              </p>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['ALL', 'RUNDOWN', 'SCRIPT', 'VENUE', 'DIVISION', 'GENERAL'] as const).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCommentFilter(f)}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      commentFilter === f
                        ? 'bg-[#1C1610] text-white'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {f === 'ALL' ? 'Semua' : COMMENT_TARGET_LABELS[f]}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/35 p-3 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(Object.keys(COMMENT_TARGET_LABELS) as CommitteeCommentTarget[]).map((tgt) => (
                <button
                  key={tgt}
                  type="button"
                  onClick={() => setCommentTarget(tgt)}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    commentTarget === tgt
                      ? 'bg-[#C5A059] text-white'
                      : 'bg-white border border-stone-200 text-stone-600'
                  }`}
                >
                  {COMMENT_TARGET_LABELS[tgt]}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={commentMessage}
                onChange={(e) => setCommentMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && commentMessage.trim()) {
                    e.preventDefault();
                    const msg = commentMessage.trim();
                    setCommentMessage('');
                    void dispatch(
                      { type: 'ADD_COMMENT', targetType: commentTarget, message: msg },
                      'Masukan terkirim.'
                    );
                  }
                }}
                placeholder={`Tulis masukan sebagai ${actorName}...`}
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white border border-stone-200 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!commentMessage.trim()) return;
                  const msg = commentMessage.trim();
                  setCommentMessage('');
                  void dispatch(
                    { type: 'ADD_COMMENT', targetType: commentTarget, message: msg },
                    'Masukan terkirim.'
                  );
                }}
                className="px-4 py-2.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Kirim
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {filteredComments.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6">
                Belum ada diskusi di kategori ini.
              </p>
            ) : (
              filteredComments.map((cmt) => {
                const resolved = cmt.status === 'RESOLVED';
                return (
                  <div
                    key={cmt.id}
                    className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                      resolved ? 'bg-stone-50 border-stone-200 opacity-75' : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-[#1C1610]">
                          {cmt.author}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF3E3] text-[#8B6914] text-[10px] font-bold">
                          {COMMENT_TARGET_LABELS[cmt.targetType]}
                        </span>
                        <span className="text-[10px] text-stone-400">
                          {formatShortTime(cmt.createdAt)}
                        </span>
                        {resolved && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            Selesai ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                        {cmt.message}
                      </p>
                    </div>
                    {canModerate && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void dispatch({
                              type: 'TOGGLE_COMMENT_STATUS',
                              commentId: cmt.id,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 text-stone-700 hover:text-emerald-700 text-[11px] font-bold cursor-pointer"
                        >
                          {resolved ? 'Buka' : 'Selesai ✓'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void dispatch({
                              type: 'DELETE_COMMENT',
                              commentId: cmt.id,
                            })
                          }
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: AKSES MULTI-PASS TIM / EO (OWNER ADMIN ONLY)                   */}
      {/* ===================================================================== */}
      {subTab === 'access' && isOwnerAdmin && onSaveHub && (
        <CommitteeAccessPassSheet
          hub={hub}
          eventLabel={eventLabel}
          siteOrigin={siteOrigin}
          onSaveHub={onSaveHub}
          onOpenTeamAccounts={onOpenTeamAccounts}
          onCopyFeedback={(m) => {
            if (onNotify) onNotify(m);
            else notify(m);
          }}
        />
      )}

      {/* ===================================================================== */}
      {/* FIXED MOBILE THUMB-ZONE BOTTOM DOCK (Standalone /panitia/[token])     */}
      {/* ===================================================================== */}
      {isStandalonePortal && (
        <nav
          aria-label="Navigasi Ruang Panitia Mobile"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-[#D4AF37]/35 shadow-[0_-6px_24px_rgba(28,22,16,0.08)] px-1 pt-1.5 pb-2"
        >
          <div className="grid grid-cols-6 gap-0.5">
            {navItems.slice(0, 6).map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={`mob-${t.id}`}
                  type="button"
                  onClick={() => {
                    setSubTab(t.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-[#1C1610] text-[#FAF6EE]'
                      : 'text-stone-500 hover:bg-[#FAF6EE]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-stone-400'}`}
                  />
                  <span className="text-[10px] font-bold leading-tight truncate max-w-full">
                    {t.shortLabel}
                  </span>
                  {t.id === 'discussion' && stats.openComments > 0 && !active && (
                    <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-rose-500" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* ===================================================================== */}
      {/* CLEAN MOBILE-FIRST BOTTOM-SHEET MODALS                                */}
      {/* ===================================================================== */}

      {/* 1. Briefing Sheet */}
      <SheetModal
        open={showAnnSheet}
        title="Posting Briefing / Info Penting"
        subtitle="Muncul di Beranda Live seluruh tim panitia"
        onClose={() => setShowAnnSheet(false)}
      >
        <input
          type="text"
          value={annDraft.title}
          onChange={(e) => setAnnDraft((d) => ({ ...d, title: e.target.value }))}
          placeholder="Judul (cth: Dresscode Panitia & Jam Kumpul)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <textarea
          rows={3}
          value={annDraft.body}
          onChange={(e) => setAnnDraft((d) => ({ ...d, body: e.target.value }))}
          placeholder="Tulis info penting untuk seluruh tim..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm resize-none"
        />
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={annDraft.pinned}
            onChange={(e) => setAnnDraft((d) => ({ ...d, pinned: e.target.checked }))}
            className="accent-[#C5A059] w-4 h-4"
          />
          Sematkan di posisi paling atas
        </label>
        <button
          type="button"
          onClick={() => {
            if (!annDraft.title.trim() && !annDraft.body.trim()) return;
            const payload = { ...annDraft };
            setShowAnnSheet(false);
            setAnnDraft({ title: '', body: '', pinned: true });
            void dispatch(
              {
                type: 'ADD_ANNOUNCEMENT',
                title: payload.title,
                body: payload.body,
                pinned: payload.pinned,
              },
              'Briefing diposting.'
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Posting Briefing
        </button>
      </SheetModal>

      {/* 2. Meeting Note Sheet */}
      <SheetModal
        open={showMtgSheet}
        title="Tambah Notulensi Rapat"
        onClose={() => setShowMtgSheet(false)}
      >
        <input
          type="text"
          value={mtgDraft.dateLabel}
          onChange={(e) => setMtgDraft((d) => ({ ...d, dateLabel: e.target.value }))}
          placeholder="Judul / Tanggal Rapat (cth: Rapat Final H-3)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <textarea
          rows={3}
          value={mtgDraft.summary}
          onChange={(e) => setMtgDraft((d) => ({ ...d, summary: e.target.value }))}
          placeholder="Ringkasan hasil keputusan rapat..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm resize-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!mtgDraft.dateLabel.trim() && !mtgDraft.summary.trim()) return;
            const p = { ...mtgDraft };
            setShowMtgSheet(false);
            setMtgDraft({ dateLabel: '', summary: '' });
            void dispatch(
              { type: 'ADD_MEETING_NOTE', dateLabel: p.dateLabel, summary: p.summary },
              'Notulen rapat ditambahkan.'
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Simpan Notulen
        </button>
      </SheetModal>

      {/* 3. Rundown Session Sheet */}
      <SheetModal
        open={showSessionSheet}
        title={sessionSheetDraft.id ? 'Ubah Info Sesi' : 'Tambah Sesi Acara Baru'}
        onClose={() => setShowSessionSheet(false)}
      >
        <input
          type="text"
          value={sessionSheetDraft.name}
          onChange={(e) => setSessionSheetDraft((d) => ({ ...d, name: e.target.value }))}
          placeholder="Nama sesi (cth: Acara 2 — Resepsi)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <input
          type="text"
          value={sessionSheetDraft.dateLabel}
          onChange={(e) => setSessionSheetDraft((d) => ({ ...d, dateLabel: e.target.value }))}
          placeholder="Tanggal (cth: Sabtu, 19 Desember 2026)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <input
          type="text"
          value={sessionSheetDraft.venueLabel}
          onChange={(e) => setSessionSheetDraft((d) => ({ ...d, venueLabel: e.target.value }))}
          placeholder="Lokasi / Gedung"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <div className="flex gap-2 pt-1">
          {sessionSheetDraft.id && hub.rundowns.length > 1 && (
            <button
              type="button"
              onClick={() => {
                const delId = sessionSheetDraft.id!;
                setShowSessionSheet(false);
                setActiveSessionId(hub.rundowns.find((s) => s.id !== delId)?.id || '');
                void dispatch({ type: 'DELETE_SESSION', sessionId: delId }, 'Sesi dihapus.');
              }}
              className="px-4 py-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
            >
              Hapus Sesi
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!sessionSheetDraft.name.trim()) return;
              const sid = sessionSheetDraft.id || makeCommitteeId('ses');
              const payload = { ...sessionSheetDraft, id: sid };
              setShowSessionSheet(false);
              setActiveSessionId(sid);
              void dispatch(
                { type: 'UPSERT_SESSION', session: payload },
                'Sesi rundown disimpan.'
              );
            }}
            className="flex-1 py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
          >
            Simpan Sesi
          </button>
        </div>
      </SheetModal>

      {/* 4. Add / Edit Agenda Sheet */}
      <SheetModal
        open={showAgendaSheet}
        title={agendaDraft.id ? 'Edit Agenda Rundown' : 'Tambah Agenda Rundown'}
        subtitle={activeSession?.name}
        onClose={() => setShowAgendaSheet(false)}
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">Mulai</label>
            <input
              type="time"
              value={agendaDraft.startTime}
              onChange={(e) => setAgendaDraft((d) => ({ ...d, startTime: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">Selesai</label>
            <input
              type="time"
              value={agendaDraft.endTime}
              onChange={(e) => setAgendaDraft((d) => ({ ...d, endTime: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
            />
          </div>
        </div>
        <input
          type="text"
          value={agendaDraft.title}
          onChange={(e) => setAgendaDraft((d) => ({ ...d, title: e.target.value }))}
          placeholder="Nama kegiatan *"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={agendaDraft.pic}
            onChange={(e) => setAgendaDraft((d) => ({ ...d, pic: e.target.value }))}
            placeholder="PIC (cth: MC / LO)"
            className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs"
          />
          <input
            type="text"
            value={agendaDraft.location}
            onChange={(e) => setAgendaDraft((d) => ({ ...d, location: e.target.value }))}
            placeholder="Lokasi / Area"
            className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs"
          />
        </div>
        <textarea
          rows={2}
          value={agendaDraft.notes}
          onChange={(e) => setAgendaDraft((d) => ({ ...d, notes: e.target.value }))}
          placeholder="Catatan lapangan / cue musik (opsional)..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs resize-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!activeSession || !agendaDraft.title.trim()) return;
            const payload = { ...agendaDraft };
            setShowAgendaSheet(false);
            void dispatch(
              {
                type: 'UPSERT_RUNDOWN_ITEM',
                sessionId: activeSession.id,
                item: payload,
              },
              payload.id ? 'Agenda diperbarui.' : 'Agenda ditambahkan.'
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Simpan Agenda
        </button>
      </SheetModal>

      {/* 5. Add / Edit Division Sheet */}
      <SheetModal
        open={showDivSheet}
        title={divDraft.id ? 'Ubah Seksi Panitia' : 'Tambah Seksi Panitia'}
        onClose={() => setShowDivSheet(false)}
      >
        <input
          type="text"
          value={divDraft.name}
          onChange={(e) => setDivDraft((d) => ({ ...d, name: e.target.value }))}
          placeholder="Nama seksi (cth: Seksi Acara & LO)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <textarea
          rows={3}
          value={divDraft.jobdesk}
          onChange={(e) => setDivDraft((d) => ({ ...d, jobdesk: e.target.value }))}
          placeholder="Rincian tugas / jobdesk seksi ini..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm resize-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!divDraft.name.trim()) return;
            const p = { ...divDraft };
            setShowDivSheet(false);
            void dispatch(
              { type: 'UPSERT_DIVISION', division: p },
              p.id ? 'Seksi diperbarui.' : 'Seksi baru ditambahkan.'
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Simpan Seksi
        </button>
      </SheetModal>

      {/* 6. Add Member Sheet */}
      <SheetModal
        open={Boolean(memberSheetDiv)}
        title="Tambah Anggota Panitia"
        subtitle={memberSheetDiv?.name}
        onClose={() => setMemberSheetDiv(null)}
      >
        <input
          type="text"
          value={memberDraft.name}
          onChange={(e) => setMemberDraft((d) => ({ ...d, name: e.target.value }))}
          placeholder="Nama lengkap *"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <input
          type="text"
          value={memberDraft.roleTitle}
          onChange={(e) => setMemberDraft((d) => ({ ...d, roleTitle: e.target.value }))}
          placeholder="Peran (cth: Koordinator / LO Pengantin)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <input
          type="tel"
          value={memberDraft.phone}
          onChange={(e) => setMemberDraft((d) => ({ ...d, phone: e.target.value }))}
          placeholder="No WhatsApp (cth: 0812...)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
        />
        <button
          type="button"
          onClick={() => {
            if (!memberSheetDiv || !memberDraft.name.trim()) return;
            const divId = memberSheetDiv.id;
            const mem = { ...memberDraft };
            setMemberSheetDiv(null);
            void dispatch(
              { type: 'ADD_MEMBER', divisionId: divId, member: mem },
              `${mem.name} ditambahkan ke tim.`
            );
          }}
          className="w-full py-3 rounded-xl bg-[#C5A059] text-white text-sm font-extrabold cursor-pointer"
        >
          Simpan Anggota
        </button>
      </SheetModal>

      {/* 7. Upload Venue Sheet */}
      <SheetModal
        open={showUploadSheet}
        title="Upload Denah Gedung / Foto Venue"
        subtitle="JPG, PNG, WEBP • Maksimal 8 MB"
        onClose={() => setShowUploadSheet(false)}
      >
        <input
          type="text"
          value={uploadDraft.title}
          onChange={(e) => setUploadDraft((d) => ({ ...d, title: e.target.value }))}
          placeholder="Judul (cth: Denah Gedung Resepsi Lt. 1)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <select
          value={uploadDraft.category}
          onChange={(e) =>
            setUploadDraft((d) => ({
              ...d,
              category: e.target.value as CommitteeAssetCategory,
            }))
          }
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white"
        >
          {Object.entries(ASSET_CATEGORY_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={uploadDraft.description}
          onChange={(e) => setUploadDraft((d) => ({ ...d, description: e.target.value }))}
          placeholder="Keterangan singkat (opsional)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <input
          ref={assetFileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleAssetFileSelected(f);
          }}
        />
        <button
          type="button"
          disabled={isUploadingAsset}
          onClick={() => assetFileInputRef.current?.click()}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isUploadingAsset ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Mengunggah ke Cloud...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" /> Pilih Foto dari Galeri / File
            </>
          )}
        </button>
      </SheetModal>

      {/* 8. New Script Sheet */}
      <SheetModal
        open={showNewScriptSheet}
        title="Buat Naskah / Draft Bacaan Baru"
        onClose={() => setShowNewScriptSheet(false)}
      >
        <input
          type="text"
          value={newScriptDraft.title}
          onChange={(e) => setNewScriptDraft((d) => ({ ...d, title: e.target.value }))}
          placeholder="Judul (cth: Teks Sambutan Keluarga / Doa)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <input
          type="text"
          value={newScriptDraft.sessionLabel}
          onChange={(e) => setNewScriptDraft((d) => ({ ...d, sessionLabel: e.target.value }))}
          placeholder="Sesi (cth: Pemberkatan / Resepsi)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            if (!newScriptDraft.title.trim()) return;
            const newId = makeCommitteeId('scr');
            const p = { ...newScriptDraft };
            setShowNewScriptSheet(false);
            setActiveScriptId(newId);
            setIsEditingScript(true);
            void dispatch(
              {
                type: 'UPSERT_SCRIPT',
                script: {
                  id: newId,
                  title: p.title.trim(),
                  sessionLabel: p.sessionLabel.trim(),
                  status: 'DRAFT',
                },
              },
              `Naskah "${p.title.trim()}" dibuat.`
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Buat Naskah
        </button>
      </SheetModal>

      {/* 9. Add / Edit Pronunciation Sheet */}
      <SheetModal
        open={showPronSheet}
        title={pronDraft.id ? 'Ubah Nama & Gelar' : 'Tambah Daftar Cek Nama MC'}
        onClose={() => setShowPronSheet(false)}
      >
        <input
          type="text"
          value={pronDraft.roleLabel || ''}
          onChange={(e) => setPronDraft((d) => ({ ...d, roleLabel: e.target.value }))}
          placeholder="Peran (cth: Pendeta / Saksi / Orang Tua) *"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold"
        />
        <input
          type="text"
          value={pronDraft.fullNameAndTitle || ''}
          onChange={(e) => setPronDraft((d) => ({ ...d, fullNameAndTitle: e.target.value }))}
          placeholder="Nama Lengkap & Gelar *"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <input
          type="text"
          value={pronDraft.pronunciationNote || ''}
          onChange={(e) => setPronDraft((d) => ({ ...d, pronunciationNote: e.target.value }))}
          placeholder="Catatan pelafalan / jabatan (opsional)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            if (!pronDraft.roleLabel?.trim() || !pronDraft.fullNameAndTitle?.trim()) return;
            const p = { ...pronDraft };
            setShowPronSheet(false);
            void dispatch(
              {
                type: 'UPSERT_PRONUNCIATION',
                item: {
                  id: p.id,
                  roleLabel: p.roleLabel!.trim(),
                  fullNameAndTitle: p.fullNameAndTitle!.trim(),
                  pronunciationNote: p.pronunciationNote?.trim() || '',
                },
              },
              'Daftar pelafalan nama diperbarui.'
            );
          }}
          className="w-full py-3 rounded-xl bg-[#1C1610] text-white text-sm font-extrabold cursor-pointer"
        >
          Simpan Nama
        </button>
      </SheetModal>

      {/* Lightbox Zoom for Venue Asset */}
      {lightboxAsset && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxAsset(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-3xl overflow-hidden border border-[#D4AF37]/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-stone-950 flex items-center justify-center max-h-[78vh] overflow-hidden">
              <img
                src={lightboxAsset.imageUrl}
                alt={lightboxAsset.title}
                className="w-full max-h-[78vh] object-contain"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-[#1C1610] truncate">
                  {lightboxAsset.title}
                </h4>
                {lightboxAsset.description && (
                  <p className="text-xs text-stone-500 truncate">{lightboxAsset.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxAsset(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
