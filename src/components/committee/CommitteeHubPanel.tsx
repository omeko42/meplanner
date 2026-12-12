'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Pin,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  CommitteeAnnouncement,
  CommitteeAssetCategory,
  CommitteeCommentTarget,
  CommitteeDivision,
  CommitteeHubConfig,
  CommitteeMeetingNote,
  CommitteeMember,
  CommitteePronunciationItem,
  CommitteeRundownItem,
  CommitteeRundownSession,
  CommitteeRundownStatus,
  CommitteeScriptDoc,
  CommitteeScriptStatus,
  CommitteeVenueAsset,
  VenueMapPin,
  WeddingSettings,
} from '@/types';
import {
  buildCommitteeTemplatePreset,
  buildCommitteeWaShareMessage,
  calcDurationLabel,
  CommitteeTemplatePresetId,
  generateCommitteePin,
  generateCommitteeShareToken,
  isValidCommitteePin,
  makeCommitteeId,
  normalizeCommitteePin,
  shiftTimeString,
} from '@/lib/committeeHub';

export interface CommitteeVendorContactItem {
  id: string;
  category: string;
  itemName: string;
  vendorName: string;
  vendorContact: string;
}

interface CommitteeHubPanelProps {
  hub: CommitteeHubConfig;
  eventLabel: string;
  actorName: string;
  /** True when opened inside Admin Dashboard by owner/superadmin (shows PIN & link management + template presets). */
  isOwnerAdmin: boolean;
  /** True when user can edit rundown, divisions, scripts, announcements, meeting notes. */
  canEdit: boolean;
  /** True when user can upload venue floor plans & photos. */
  canUpload: boolean;
  /** Optional settings reference for template generation in Admin mode. */
  settingsForTemplate?: Partial<WeddingSettings>;
  /** Sanitized vendor contacts (strictly non-financial). */
  vendorContacts: CommitteeVendorContactItem[];
  /** Base URL for share link (e.g. https://meplan.biz.id). */
  siteOrigin: string;
  /** Persist full updated hub to cloud/state. */
  onSaveHub: (nextHub: CommitteeHubConfig, toastMessage?: string) => Promise<void> | void;
  /** Optional fast comment action (works even in read-only mode for PIN panitia). */
  onQuickAddComment?: (
    targetType: CommitteeCommentTarget,
    message: string,
    targetId?: string
  ) => Promise<void> | void;
  /** Optional fast ack announcement action (works even in read-only mode for PIN panitia). */
  onQuickAckAnnouncement?: (announcementId: string) => Promise<void> | void;
  /** Upload image file to cloud storage and return public URL. */
  onUploadImage: (file: File) => Promise<string>;
  /** Optional refresh button callback (used in standalone /panitia portal). */
  onRefresh?: () => Promise<void> | void;
  /** Suppress inline green status banner when host page already renders global toast notifications. */
  suppressInlineNotice?: boolean;
  isSaving?: boolean;
  isRefreshing?: boolean;
}

type CommitteeSubTab =
  | 'overview'
  | 'rundown'
  | 'divisions'
  | 'venue'
  | 'scripts'
  | 'discussion';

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
  VENUE: 'Denah / Venue',
  DIVISION: 'Susunan Panitia',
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
    const d = new Date(iso);
    return d.toLocaleString('id-ID', {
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
  const lines = String(content || '').split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\[CUE[^\]]*\])/gi);
    return (
      <p key={lineIdx} className="leading-relaxed min-h-[1.25em] text-stone-800">
        {parts.map((part, pIdx) => {
          if (/^\[CUE[^\]]*\]$/i.test(part)) {
            return (
              <span
                key={pIdx}
                className="inline-flex items-center px-2 py-0.5 mx-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs align-middle"
              >
                {part}
              </span>
            );
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

export const CommitteeHubPanel: React.FC<CommitteeHubPanelProps> = ({
  hub,
  eventLabel,
  actorName,
  isOwnerAdmin,
  canEdit,
  canUpload,
  settingsForTemplate,
  vendorContacts,
  siteOrigin,
  onSaveHub,
  onQuickAddComment,
  onQuickAckAnnouncement,
  onUploadImage,
  onRefresh,
  suppressInlineNotice = false,
  isSaving = false,
  isRefreshing = false,
}) => {
  const [subTab, setSubTab] = useState<CommitteeSubTab>('overview');
  const [localNotice, setLocalNotice] = useState<string>('');

  // PIN editor state (Admin only)
  const [pinDraft, setPinDraft] = useState<string>(hub.access.pinCode || '');
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);

  // Overview: announcement & meeting note creation
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [newAnnPinned, setNewAnnPinned] = useState(true);
  const [newMtgDate, setNewMtgDate] = useState('');
  const [newMtgSummary, setNewMtgSummary] = useState('');
  const [actionDraftByMtg, setActionDraftByMtg] = useState<
    Record<string, { task: string; pic: string }>
  >({});

  // Rundown state
  const [activeSessionId, setActiveSessionId] = useState<string>(
    hub.rundowns[0]?.id || ''
  );
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [showAddSession, setShowAddSession] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemDraft, setEditingItemDraft] = useState<CommitteeRundownItem | null>(null);
  const [sessionMetaDraft, setSessionMetaDraft] = useState({
    name: '',
    dateLabel: '',
    venueLabel: '',
  });
  const [newItemDraft, setNewItemDraft] = useState({
    startTime: '08:00',
    endTime: '08:30',
    title: '',
    pic: '',
    location: '',
    notes: '',
  });
  const [newEquipLabel, setNewEquipLabel] = useState('');
  const [newEquipPic, setNewEquipPic] = useState('');

  // Divisions state
  const [newDivName, setNewDivName] = useState('');
  const [newDivJobdesk, setNewDivJobdesk] = useState('');
  const [memberDraftByDiv, setMemberDraftByDiv] = useState<
    Record<string, { name: string; roleTitle: string; phone: string }>
  >({});

  // Venue assets & interactive pin annotation state
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<CommitteeAssetCategory>('DENAH');
  const [uploadDesc, setUploadDesc] = useState('');
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    hub.venueAssets[0]?.id || ''
  );
  const [pinModeActive, setPinModeActive] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [pinColorDraft, setPinColorDraft] = useState<NonNullable<VenueMapPin['color']>>('gold');
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pendingPinLabel, setPendingPinLabel] = useState('');
  const [pendingPinNote, setPendingPinNote] = useState('');
  const [newZoneLabel, setNewZoneLabel] = useState('');
  const [lightboxAsset, setLightboxAsset] = useState<CommitteeVenueAsset | null>(null);
  const assetFileInputRef = useRef<HTMLInputElement | null>(null);

  // Scripts & Pronunciations state
  const [activeScriptId, setActiveScriptId] = useState<string>(hub.scripts[0]?.id || '');
  const [scriptPreviewMode, setScriptPreviewMode] = useState<boolean>(!canEdit);
  const [scriptDraftTitle, setScriptDraftTitle] = useState('');
  const [scriptDraftContent, setScriptDraftContent] = useState('');
  const [scriptDirty, setScriptDirty] = useState(false);
  const [newScriptTitle, setNewScriptTitle] = useState('');
  const [newScriptSession, setNewScriptSession] = useState('');
  const [showAddScript, setShowAddScript] = useState(false);
  const [newPronRole, setNewPronRole] = useState('');
  const [newPronName, setNewPronName] = useState('');
  const [newPronNote, setNewPronNote] = useState('');
  const [editingPronId, setEditingPronId] = useState<string | null>(null);
  const [editingPronDraft, setEditingPronDraft] = useState<CommitteePronunciationItem | null>(null);

  // Discussion state
  const [commentTarget, setCommentTarget] = useState<CommitteeCommentTarget>('GENERAL');
  const [commentMessage, setCommentMessage] = useState('');
  const [commentFilter, setCommentFilter] = useState<'ALL' | CommitteeCommentTarget>('ALL');

  const notify = (msg: string) => {
    setLocalNotice(msg);
    setTimeout(() => {
      setLocalNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const commitHub = async (next: CommitteeHubConfig, toastMsg?: string) => {
    const stamped: CommitteeHubConfig = {
      ...next,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    await onSaveHub(stamped, toastMsg);
    if (toastMsg) notify(toastMsg);
  };

  const shareUrl = useMemo(() => {
    const cleanOrigin = (siteOrigin || 'https://meplan.biz.id').replace(/\/+$/, '');
    return `${cleanOrigin}/panitia/${hub.access.shareToken}`;
  }, [siteOrigin, hub.access.shareToken]);

  const activeSession = useMemo(() => {
    return (
      hub.rundowns.find((s) => s.id === activeSessionId) ||
      hub.rundowns[0] ||
      null
    );
  }, [hub.rundowns, activeSessionId]);

  const activeAsset = useMemo(() => {
    return (
      hub.venueAssets.find((a) => a.id === selectedAssetId) ||
      hub.venueAssets[0] ||
      null
    );
  }, [hub.venueAssets, selectedAssetId]);

  const activeScript = useMemo(() => {
    return (
      hub.scripts.find((s) => s.id === activeScriptId) ||
      hub.scripts[0] ||
      null
    );
  }, [hub.scripts, activeScriptId]);

  useEffect(() => {
    if (hub.access.pinCode) {
      setPinDraft(hub.access.pinCode);
    }
  }, [hub.access.pinCode]);

  useEffect(() => {
    if (activeSession) {
      setSessionMetaDraft({
        name: activeSession.name || '',
        dateLabel: activeSession.dateLabel || '',
        venueLabel: activeSession.venueLabel || '',
      });
    }
  }, [activeSession?.id, activeSession?.name, activeSession?.dateLabel, activeSession?.venueLabel]);

  useEffect(() => {
    if (activeScript) {
      setScriptDraftTitle(activeScript.title || '');
      setScriptDraftContent(activeScript.content || '');
      setScriptDirty(false);
    }
  }, [activeScript?.id, activeScript?.updatedAt]);

  const flushScriptDraft = async (overrideContent?: string, showToastMsg = false) => {
    if (!activeScript || !canEdit) return;
    const nextContent = overrideContent !== undefined ? overrideContent : scriptDraftContent;
    const nextTitle = scriptDraftTitle.trim() || activeScript.title;
    if (nextTitle === activeScript.title && nextContent === activeScript.content) {
      setScriptDirty(false);
      return;
    }
    setScriptDirty(false);
    await commitHub(
      {
        ...hub,
        scripts: hub.scripts.map((s) =>
          s.id === activeScript.id
            ? {
                ...s,
                title: nextTitle,
                content: nextContent,
                updatedBy: actorName,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      },
      showToastMsg ? 'Naskah MC disimpan ke cloud.' : undefined
    );
  };

  const summaryStats = useMemo(() => {
    const totalRundownItems = hub.rundowns.reduce(
      (sum, s) => sum + (s.items?.length || 0),
      0
    );
    const doneRundownItems = hub.rundowns.reduce(
      (sum, s) => sum + (s.items?.filter((i) => i.status === 'SELESAI').length || 0),
      0
    );
    const totalMembers = hub.divisions.reduce(
      (sum, d) => sum + (d.members?.length || 0),
      0
    );
    const finalScripts = hub.scripts.filter((s) => s.status === 'FINAL').length;
    const openComments = hub.comments.filter((c) => c.status !== 'RESOLVED').length;
    return {
      totalRundownItems,
      doneRundownItems,
      totalMembers,
      finalScripts,
      openComments,
    };
  }, [hub]);

  // --- Access / Share Handlers (Owner Admin Only) ---
  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(label);
    } catch {
      notify('Gagal menyalin otomatis. Silakan salin manual.');
    }
  };

  const handleSavePin = async () => {
    const cleanPin = normalizeCommitteePin(pinDraft);
    if (!isValidCommitteePin(cleanPin)) {
      notify('PIN harus 4–8 karakter (huruf atau angka tanpa spasi).');
      return;
    }
    setPinDraft(cleanPin);
    await commitHub(
      {
        ...hub,
        access: {
          ...hub.access,
          pinCode: cleanPin,
          updatedAt: new Date().toISOString(),
        },
      },
      `PIN Ruang Panitia diperbarui menjadi ${cleanPin}. Sesi lama otomatis keluar.`
    );
  };

  const handleRandomizePin = async () => {
    const nextPin = generateCommitteePin(6);
    setPinDraft(nextPin);
    await commitHub(
      {
        ...hub,
        access: {
          ...hub.access,
          pinCode: nextPin,
          updatedAt: new Date().toISOString(),
        },
      },
      `PIN baru dibuat: ${nextPin}`
    );
  };

  const handleRotateShareLink = async () => {
    const nextToken = generateCommitteeShareToken(21);
    await commitHub(
      {
        ...hub,
        access: {
          ...hub.access,
          shareToken: nextToken,
          updatedAt: new Date().toISOString(),
        },
      },
      'Link Ruang Panitia baru berhasil dibuat. Link lama tidak lagi berlaku.'
    );
  };

  const handleApplyTemplate = async (preset: CommitteeTemplatePresetId) => {
    const fresh = buildCommitteeTemplatePreset(preset, settingsForTemplate, hub.access);
    setShowTemplatePicker(false);
    setActiveSessionId(fresh.rundowns[0]?.id || '');
    setActiveScriptId(fresh.scripts[0]?.id || '');
    await commitHub(
      {
        ...fresh,
        venueAssets: hub.venueAssets, // preserve already uploaded floor plans!
      },
      'Template Ruang Panitia berhasil diterapkan (denah yang sudah diunggah tetap aman).'
    );
  };

  // --- Rundown Handlers ---
  const updateSession = async (
    sessionId: string,
    updater: (s: CommitteeRundownSession) => CommitteeRundownSession,
    toastMsg?: string
  ) => {
    await commitHub(
      {
        ...hub,
        rundowns: hub.rundowns.map((s) => (s.id === sessionId ? updater(s) : s)),
      },
      toastMsg
    );
  };

  const handleAddSession = async () => {
    const clean = newSessionName.trim();
    if (!clean) return;
    const newSes: CommitteeRundownSession = {
      id: makeCommitteeId('ses'),
      name: clean,
      dateLabel: activeSession?.dateLabel || '',
      venueLabel: '',
      items: [],
      equipmentChecklist: [],
    };
    setNewSessionName('');
    setShowAddSession(false);
    setActiveSessionId(newSes.id);
    await commitHub(
      {
        ...hub,
        rundowns: [...hub.rundowns, newSes],
      },
      `Sesi "${clean}" ditambahkan.`
    );
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (hub.rundowns.length <= 1) {
      notify('Minimal harus ada 1 sesi rundown.');
      return;
    }
    const nextList = hub.rundowns.filter((s) => s.id !== sessionId);
    setActiveSessionId(nextList[0]?.id || '');
    await commitHub({ ...hub, rundowns: nextList }, 'Sesi rundown dihapus.');
  };

  const handleAddRundownItem = async () => {
    if (!activeSession || !newItemDraft.title.trim()) return;
    const item: CommitteeRundownItem = {
      id: makeCommitteeId('rd'),
      startTime: newItemDraft.startTime || '08:00',
      endTime: newItemDraft.endTime || '08:30',
      title: newItemDraft.title.trim(),
      pic: newItemDraft.pic.trim() || 'Panitia',
      location: newItemDraft.location.trim(),
      notes: newItemDraft.notes.trim(),
      status: 'BELUM',
      updatedBy: actorName,
      updatedAt: new Date().toISOString(),
    };
    setNewItemDraft({
      startTime: item.endTime || '08:30',
      endTime: shiftTimeString(item.endTime || '08:30', 30),
      title: '',
      pic: '',
      location: activeSession.venueLabel || '',
      notes: '',
    });
    await updateSession(
      activeSession.id,
      (s) => ({ ...s, items: [...s.items, item] }),
      'Baris rundown ditambahkan.'
    );
  };

  const handleMoveRundownItem = async (idx: number, dir: -1 | 1) => {
    if (!activeSession) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activeSession.items.length) return;
    const nextItems = [...activeSession.items];
    const [moved] = nextItems.splice(idx, 1);
    nextItems.splice(targetIdx, 0, moved);
    await updateSession(activeSession.id, (s) => ({ ...s, items: nextItems }));
  };

  const handleShiftUnfinishedTimes = async (deltaMinutes: number) => {
    if (!activeSession) return;
    await updateSession(
      activeSession.id,
      (s) => ({
        ...s,
        items: s.items.map((item) =>
          item.status === 'SELESAI'
            ? item
            : {
                ...item,
                startTime: shiftTimeString(item.startTime, deltaMinutes),
                endTime: shiftTimeString(item.endTime, deltaMinutes),
                updatedBy: actorName,
                updatedAt: new Date().toISOString(),
              }
        ),
      }),
      `Jam kegiatan yang belum selesai digeser ${deltaMinutes > 0 ? `+${deltaMinutes}` : deltaMinutes} menit.`
    );
  };

  const handlePrintRundown = () => {
    if (!activeSession || typeof window === 'undefined') return;
    const rowsHtml = activeSession.items
      .map(
        (it, idx) => `
        <tr>
          <td style="padding:8px;border:1px solid #d6c7a9;text-align:center;">${idx + 1}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;white-space:nowrap;font-weight:700;">${escapeHtml(it.startTime)} – ${escapeHtml(it.endTime)}</td>
          <td style="padding:8px;border:1px solid #d6c7a9;">
            <div style="font-weight:700;">${escapeHtml(it.title)}</div>
            ${it.notes ? `<div style="font-size:11px;color:#57534e;margin-top:2px;">${escapeHtml(it.notes)}</div>` : ''}
          </td>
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
        <thead><tr style="background:#FAF6EE;">
          <th style="padding:8px;border:1px solid #d6c7a9;width:36px;">No</th>
          <th style="padding:8px;border:1px solid #d6c7a9;width:110px;">Waktu</th>
          <th style="padding:8px;border:1px solid #d6c7a9;text-align:left;">Kegiatan & Catatan</th>
          <th style="padding:8px;border:1px solid #d6c7a9;width:150px;text-align:left;">PIC</th>
          <th style="padding:8px;border:1px solid #d6c7a9;width:130px;text-align:left;">Lokasi</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${equipHtml ? `<h3 style="margin-top:20px;font-size:15px;">Checklist Perlengkapan Sesi</h3><ul style="font-size:13px;padding-left:18px;">${equipHtml}</ul>` : ''}
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  const handlePrintScript = () => {
    if (!activeScript || typeof window === 'undefined') return;
    const formattedBody = escapeHtml(activeScript.content)
      .replace(
        /(\[CUE[^\]]*\])/gi,
        '<span style="background:#fef3c7;border:1px solid #f59e0b;padding:2px 6px;border-radius:4px;font-weight:700;font-size:12px;">$1</span>'
      )
      .replace(/\n/g, '<br/>');
    const pronRows = (hub.pronunciations || [])
      .map(
        (p) => `<tr>
          <td style="padding:6px 8px;border:1px solid #d6c7a9;font-weight:600;">${escapeHtml(p.roleLabel)}</td>
          <td style="padding:6px 8px;border:1px solid #d6c7a9;">${escapeHtml(p.fullNameAndTitle)}</td>
          <td style="padding:6px 8px;border:1px solid #d6c7a9;color:#57534e;">${escapeHtml(p.pronunciationNote || '-')}</td>
        </tr>`
      )
      .join('');
    const win = window.open('', '_blank', 'width=840,height=740');
    if (!win) return;
    win.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(activeScript.title)}</title></head><body style="font-family:Georgia,serif;padding:32px;color:#1c1917;line-height:1.7;">
      <div style="border-bottom:2px solid #C5A059;padding-bottom:10px;margin-bottom:20px;font-family:system-ui,sans-serif;">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8B6914;font-weight:700;">MEPlan • Naskah MC (${escapeHtml(activeScript.status)})</div>
        <h1 style="margin:4px 0;font-size:22px;">${escapeHtml(activeScript.title)}</h1>
        <div style="font-size:13px;color:#57534e;">${escapeHtml(eventLabel)}${activeScript.sessionLabel ? ` • ${escapeHtml(activeScript.sessionLabel)}` : ''}</div>
      </div>
      <div style="font-size:15px;">${formattedBody}</div>
      ${
        pronRows
          ? `<div style="margin-top:28px;font-family:system-ui,sans-serif;">
              <h3 style="font-size:15px;margin-bottom:8px;">Daftar Cek Pelafalan Nama & Gelar</h3>
              <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead><tr style="background:#FAF6EE;">
                  <th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Peran</th>
                  <th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Nama Lengkap & Gelar</th>
                  <th style="padding:6px 8px;border:1px solid #d6c7a9;text-align:left;">Catatan Pelafalan</th>
                </tr></thead>
                <tbody>${pronRows}</tbody>
              </table>
            </div>`
          : ''
      }
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  // --- Venue Asset Upload & Interactive Pin Handlers ---
  const handleAssetFileSelected = async (file: File) => {
    if (!canUpload) {
      notify('Izin upload gambar belum diaktifkan.');
      return;
    }
    setIsUploadingAsset(true);
    try {
      const publicUrl = await onUploadImage(file);
      const newAsset: CommitteeVenueAsset = {
        id: makeCommitteeId('ast'),
        title: uploadTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        category: uploadCategory,
        imageUrl: publicUrl,
        description: uploadDesc.trim(),
        pins: [],
        zoneChecklist: [
          { id: makeCommitteeId('zn'), label: 'Jalur masuk tamu & signage jelas', checked: false },
          { id: makeCommitteeId('zn'), label: 'Posisi meja penerima tamu & sound siap', checked: false },
        ],
        uploadedBy: actorName,
        uploadedAt: new Date().toISOString(),
      };
      setUploadTitle('');
      setUploadDesc('');
      setSelectedAssetId(newAsset.id);
      await commitHub(
        {
          ...hub,
          venueAssets: [newAsset, ...hub.venueAssets],
        },
        `Gambar "${newAsset.title}" berhasil diunggah ke Ruang Panitia.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setIsUploadingAsset(false);
      if (assetFileInputRef.current) assetFileInputRef.current.value = '';
    }
  };

  const handleImageClickForPin = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinModeActive || !canEdit || !activeAsset) return;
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

  const handleConfirmAddPin = async () => {
    if (!activeAsset || !pendingPinCoord || !pendingPinLabel.trim()) return;
    const nextPin: VenueMapPin = {
      id: makeCommitteeId('pin'),
      xPercent: pendingPinCoord.x,
      yPercent: pendingPinCoord.y,
      label: pendingPinLabel.trim(),
      note: pendingPinNote.trim(),
      color: pinColorDraft,
    };
    setPendingPinCoord(null);
    setPendingPinLabel('');
    setPendingPinNote('');
    setPinModeActive(false);
    setSelectedPinId(nextPin.id);
    await commitHub(
      {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id === activeAsset.id
            ? { ...a, pins: [...(a.pins || []), nextPin] }
            : a
        ),
      },
      `Pin "${nextPin.label}" ditandai di denah.`
    );
  };

  const handleSubmitComment = async () => {
    const clean = commentMessage.trim();
    if (!clean) return;
    setCommentMessage('');
    if (onQuickAddComment) {
      await onQuickAddComment(commentTarget, clean);
      notify('Masukan / komentar terkirim.');
      return;
    }
    await commitHub(
      {
        ...hub,
        comments: [
          {
            id: makeCommitteeId('cmt'),
            targetType: commentTarget,
            author: actorName,
            message: clean,
            status: 'OPEN',
            createdAt: new Date().toISOString(),
          },
          ...(hub.comments || []),
        ],
      },
      'Masukan / komentar terkirim.'
    );
  };

  const handleAckAnnouncement = async (annId: string) => {
    if (onQuickAckAnnouncement) {
      await onQuickAckAnnouncement(annId);
      notify('Ditandai sudah dibaca.');
      return;
    }
    await commitHub({
      ...hub,
      announcements: hub.announcements.map((a) => {
        if (a.id !== annId) return a;
        const ack = a.ackBy || [];
        if (ack.some((n) => n.toLowerCase() === actorName.toLowerCase())) return a;
        return { ...a, ackBy: [...ack, actorName] };
      }),
    });
  };

  const filteredComments = useMemo(() => {
    if (commentFilter === 'ALL') return hub.comments;
    return hub.comments.filter((c) => c.targetType === commentFilter);
  }, [hub.comments, commentFilter]);

  return (
    <div className="space-y-4">
      {/* TOP BAR HEADER */}
      <div className="rounded-3xl bg-gradient-to-br from-[#FAF6EE] via-white to-[#F6EBD4]/60 border border-[#D4AF37]/40 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C5A059]/15 border border-[#C5A059]/40 text-[#8B6914] text-[10px] font-extrabold uppercase tracking-wider">
                <Users className="w-3 h-3" />
                Ruang Panitia
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  canEdit
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-stone-100 text-stone-600 border border-stone-200'
                }`}
              >
                {canEdit ? 'Mode Kolaborasi (Bisa Edit)' : 'Mode Baca & Komentar'}
              </span>
              {isSaving && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B6914]">
                  <Loader2 className="w-3 h-3 animate-spin" /> Menyimpan...
                </span>
              )}
              {!isSaving && hub.updatedAt && (
                <span className="text-[11px] text-stone-500">
                  Update: {formatShortTime(hub.updatedAt)}
                  {hub.updatedBy ? ` oleh ${hub.updatedBy}` : ''}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 font-serif text-xl sm:text-2xl font-bold text-[#1C1610] leading-tight">
              Koordinasi Panitia — {eventLabel}
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Susun rundown, pembagian seksi panitia, denah venue, dan draft bacaan MC bareng di satu tempat.
            </p>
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
                <span>Refresh</span>
              </button>
            )}
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => setShowTemplatePicker((v) => !v)}
                className="px-3 py-2 rounded-xl bg-white hover:bg-[#FAF6EE] border border-[#D4AF37]/45 text-[#8B6914] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ganti Template</span>
              </button>
            )}
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    buildCommitteeWaShareMessage({
                      eventLabel,
                      shareUrl,
                      pinCode: hub.access.pinCode,
                      allowPanitiaEdit: hub.access.allowPanitiaEdit,
                    }),
                    'Pesan WA berisi Link & PIN Panitia disalin!'
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Bagikan Link & PIN (WA)</span>
              </button>
            )}
          </div>
        </div>

        {/* TEMPLATE PICKER DRAWER (Owner Admin) */}
        {isOwnerAdmin && showTemplatePicker && (
          <div className="mt-4 pt-3.5 border-t border-[#D4AF37]/30">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-stone-800">
                Pilih kerangka awal Ruang Panitia (bisa diubah bebas kapan saja, denah yg sudah diupload tidak terhapus):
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
                  desc: '2 sesi rundown, perlengkapan gereja, 7 seksi, skrip MC & cek nama Pendeta/Romo.',
                },
                {
                  id: 'AKAD_RESEPSI' as CommitteeTemplatePresetId,
                  title: 'Akad Nikah + Resepsi',
                  desc: '2 sesi Akad/KUA & Resepsi, perlengkapan mahar, 7 seksi, skrip MC & Penghulu.',
                },
                {
                  id: 'ACARA_UMUM' as CommitteeTemplatePresetId,
                  title: 'Acara Umum / Wisuda / Ultah',
                  desc: '1 sesi fleksibel, 6 seksi inti, skrip MC & daftar tokoh.',
                },
                {
                  id: 'KOSONG' as CommitteeTemplatePresetId,
                  title: 'Mulai Kosong (Custom)',
                  desc: 'Susun sendiri semua sesi, seksi panitia, dan naskah dari nol.',
                },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleApplyTemplate(tpl.id)}
                  className="text-left p-3 rounded-2xl bg-white hover:bg-[#FAF6EE] border border-stone-200 hover:border-[#C5A059] transition-all cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-[#1C1610]">{tpl.title}</div>
                  <div className="text-[11px] text-stone-500 mt-1 leading-snug">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* LOCAL TOAST BANNER (shown in standalone /panitia portal; suppressed in Admin where global toast already shows) */}
        {!suppressInlineNotice && localNotice && (
          <div className="mt-3 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{localNotice}</span>
          </div>
        )}
      </div>

      {/* SUB-TAB NAVIGATION BAR */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[
          {
            id: 'overview' as CommitteeSubTab,
            label: 'Ringkasan & Akses',
            icon: ClipboardList,
            badge: hub.announcements.length > 0 ? String(hub.announcements.length) : undefined,
          },
          {
            id: 'rundown' as CommitteeSubTab,
            label: 'Rundown Acara',
            icon: Clock,
            badge: `${hub.rundowns.length} Sesi`,
          },
          {
            id: 'divisions' as CommitteeSubTab,
            label: 'Susunan Panitia',
            icon: Users,
            badge: `${hub.divisions.length} Seksi`,
          },
          {
            id: 'venue' as CommitteeSubTab,
            label: 'Denah & Foto',
            icon: ImageIcon,
            badge: String(hub.venueAssets.length),
          },
          {
            id: 'scripts' as CommitteeSubTab,
            label: 'Draft Bacaan & MC',
            icon: BookOpen,
            badge: String(hub.scripts.length),
          },
          {
            id: 'discussion' as CommitteeSubTab,
            label: 'Diskusi & Masukan',
            icon: MessageSquare,
            badge:
              summaryStats.openComments > 0
                ? `${summaryStats.openComments}`
                : undefined,
          },
        ].map((t) => {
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
      {/* TAB 1: RINGKASAN, AKSES LINK+PIN, BRIEFING & NOTULENSI RAPAT          */}
      {/* ===================================================================== */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Rundown Acara</div>
              <div className="mt-1 text-lg font-extrabold text-[#1C1610]">
                {summaryStats.totalRundownItems} Agenda
              </div>
              <div className="text-[11px] text-stone-500">
                {hub.rundowns.length} sesi • {summaryStats.doneRundownItems} selesai
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Tim Panitia</div>
              <div className="mt-1 text-lg font-extrabold text-[#1C1610]">
                {summaryStats.totalMembers} Orang
              </div>
              <div className="text-[11px] text-stone-500">
                di {hub.divisions.length} seksi kerja
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Denah & Foto Venue</div>
              <div className="mt-1 text-lg font-extrabold text-[#1C1610]">
                {hub.venueAssets.length} File
              </div>
              <div className="text-[11px] text-stone-500">
                {hub.venueAssets.reduce((s, a) => s + (a.pins?.length || 0), 0)} pin titik lokasi
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Naskah & Skrip MC</div>
              <div className="mt-1 text-lg font-extrabold text-[#1C1610]">
                {summaryStats.finalScripts}/{hub.scripts.length} Final
              </div>
              <div className="text-[11px] text-stone-500">
                {hub.pronunciations.length} daftar cek nama
              </div>
            </div>
          </div>

          {/* LINK & PIN ACCESS CONTROL CARD (Owner Admin only) */}
          {isOwnerAdmin && (
            <div className="rounded-3xl bg-white border border-[#D4AF37]/45 p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF3E3] border border-[#D4AF37]/45 flex items-center justify-center text-[#8B6914]">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1C1610]">
                      Akses Aman Panitia (Link Terenkripsi 21-Kar + PIN AES-256)
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Panitia tinggal tap link terenkripsi dari WA lalu ketik PIN singkat — tanpa perlu daftar akun. PIN dienkripsi AES-256-GCM di server; anggaran &amp; amplop tetap tersembunyi.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={hub.access.enabled}
                    onChange={(e) =>
                      void commitHub(
                        {
                          ...hub,
                          access: {
                            ...hub.access,
                            enabled: e.target.checked,
                            updatedAt: new Date().toISOString(),
                          },
                        },
                        e.target.checked
                          ? 'Link Ruang Panitia diaktifkan.'
                          : 'Link Ruang Panitia dimatikan sementara.'
                      )
                    }
                    className="w-4 h-4 accent-[#C5A059] rounded"
                  />
                  <span>{hub.access.enabled ? 'Akses Aktif' : 'Nonaktif'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Share Link Box */}
                <div className="lg:col-span-7 rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#8B6914]">
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5" /> Link Ruang Panitia
                    </span>
                    <span>Kode Ruang: {hub.access.shareToken}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-mono text-stone-800"
                    />
                    <button
                      type="button"
                      onClick={() => void copyText(shareUrl, 'Link Ruang Panitia disalin!')}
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
                            shareUrl,
                            pinCode: hub.access.pinCode,
                            allowPanitiaEdit: hub.access.allowPanitiaEdit,
                          }),
                          'Format pesan WA Grup Panitia disalin!'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Salin Pesan WA Grup
                    </button>
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Buka Halaman Panitia
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleRotateShareLink()}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-stone-200 hover:border-rose-300 text-stone-600 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Putar Link Baru
                    </button>
                  </div>
                </div>

                {/* PIN Control Box */}
                <div className="lg:col-span-5 rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#8B6914]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> PIN Panitia (4–8 karakter)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRandomizePin()}
                      className="underline hover:text-[#1C1610] cursor-pointer"
                    >
                      Acak PIN
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={pinDraft}
                      maxLength={8}
                      onChange={(e) => setPinDraft(e.target.value.replace(/[^0-9A-Za-z]/g, ''))}
                      placeholder="Contoh: 191226"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-stone-200 text-sm font-mono font-extrabold tracking-widest text-[#1C1610]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSavePin()}
                      className="px-3 py-2 rounded-xl bg-[#C5A059] hover:bg-[#B28B42] text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Simpan PIN
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5 pt-1 text-[11px] text-stone-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hub.access.allowPanitiaEdit}
                        onChange={(e) =>
                          void commitHub(
                            {
                              ...hub,
                              access: { ...hub.access, allowPanitiaEdit: e.target.checked },
                            },
                            e.target.checked
                              ? 'Panitia diizinkan ikut mengedit rundown, seksi & naskah.'
                              : 'Panitia disetel ke mode baca & komentar saja.'
                          )
                        }
                        className="accent-[#C5A059]"
                      />
                      <span>Izinkan panitia ikut edit rundown, seksi & naskah</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hub.access.allowPanitiaUpload}
                        onChange={(e) =>
                          void commitHub(
                            {
                              ...hub,
                              access: { ...hub.access, allowPanitiaUpload: e.target.checked },
                            },
                            e.target.checked
                              ? 'Panitia diizinkan mengunggah foto/denah gedung.'
                              : 'Upload foto oleh panitia dinonaktifkan.'
                          )
                        }
                        className="accent-[#C5A059]"
                      />
                      <span>Izinkan panitia kirim/upload foto & denah gedung</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TWO COLUMNS: PENGUMUMAN BRIEFING + NOTULENSI RAPAT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Papan Pengumuman & Briefing */}
            <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#C5A059]" />
                  Papan Pengumuman & Briefing
                </h3>
                <span className="text-[11px] text-stone-500">
                  Dresscode, jam kumpul, info penting
                </span>
              </div>

              {canEdit && (
                <div className="rounded-2xl bg-[#FAF6EE]/80 border border-stone-200 p-3 space-y-2">
                  <input
                    type="text"
                    value={newAnnTitle}
                    onChange={(e) => setNewAnnTitle(e.target.value)}
                    placeholder="Judul pengumuman (cth: Dresscode Panitia & Jam Kumpul)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newAnnBody}
                    onChange={(e) => setNewAnnBody(e.target.value)}
                    placeholder="Tulis info penting untuk seluruh panitia..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs resize-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAnnPinned}
                        onChange={(e) => setNewAnnPinned(e.target.checked)}
                        className="accent-[#C5A059]"
                      />
                      Sematkan di atas
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newAnnTitle.trim() && !newAnnBody.trim()) return;
                        const ann: CommitteeAnnouncement = {
                          id: makeCommitteeId('ann'),
                          title: newAnnTitle.trim() || 'Pengumuman Panitia',
                          body: newAnnBody.trim(),
                          pinned: newAnnPinned,
                          author: actorName,
                          createdAt: new Date().toISOString(),
                          ackBy: [actorName],
                        };
                        setNewAnnTitle('');
                        setNewAnnBody('');
                        void commitHub(
                          {
                            ...hub,
                            announcements: [ann, ...hub.announcements],
                          },
                          'Pengumuman ditambahkan.'
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Posting
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {hub.announcements.length === 0 ? (
                  <p className="text-xs text-stone-500 py-4 text-center">
                    Belum ada pengumuman. Tambahkan info jam kumpul atau dresscode di atas.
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
                              <div className="flex items-center gap-1.5 flex-wrap">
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
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  void commitHub({
                                    ...hub,
                                    announcements: hub.announcements.filter(
                                      (a) => a.id !== ann.id
                                    ),
                                  })
                                }
                                className="p-1 text-stone-400 hover:text-rose-600 shrink-0 cursor-pointer"
                                title="Hapus pengumuman"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-2.5 pt-2 border-t border-stone-200/70 flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] text-stone-500">
                              {ann.author} • {formatShortTime(ann.createdAt)} • Dibaca{' '}
                              <b>{ackList.length}</b> orang
                            </span>
                            <button
                              type="button"
                              disabled={alreadyAck}
                              onClick={() => void handleAckAnnouncement(ann.id)}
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
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#C5A059]" />
                  Notulensi Rapat & Tindak Lanjut
                </h3>
                <span className="text-[11px] text-stone-500">Action items persiapan</span>
              </div>

              {canEdit && (
                <div className="rounded-2xl bg-[#FAF6EE]/80 border border-stone-200 p-3 space-y-2">
                  <input
                    type="text"
                    value={newMtgDate}
                    onChange={(e) => setNewMtgDate(e.target.value)}
                    placeholder="Judul / Tanggal Rapat (cth: Rapat Koordinasi H-7)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newMtgSummary}
                    onChange={(e) => setNewMtgSummary(e.target.value)}
                    placeholder="Ringkasan keputusan rapat..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (!newMtgDate.trim() && !newMtgSummary.trim()) return;
                        const mtg: CommitteeMeetingNote = {
                          id: makeCommitteeId('mtg'),
                          dateLabel: newMtgDate.trim() || 'Notulensi Rapat',
                          summary: newMtgSummary.trim(),
                          actionItems: [],
                          updatedBy: actorName,
                          updatedAt: new Date().toISOString(),
                        };
                        setNewMtgDate('');
                        setNewMtgSummary('');
                        void commitHub(
                          { ...hub, meetingNotes: [mtg, ...hub.meetingNotes] },
                          'Notulensi rapat ditambahkan.'
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Notulen
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {hub.meetingNotes.length === 0 ? (
                  <p className="text-xs text-stone-500 py-4 text-center">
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
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                void commitHub({
                                  ...hub,
                                  meetingNotes: hub.meetingNotes.filter(
                                    (m) => m.id !== mtg.id
                                  ),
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
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-stone-200/80"
                            >
                              <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canEdit}
                                  checked={act.done}
                                  onChange={(e) =>
                                    void commitHub({
                                      ...hub,
                                      meetingNotes: hub.meetingNotes.map((m) =>
                                        m.id !== mtg.id
                                          ? m
                                          : {
                                              ...m,
                                              actionItems: m.actionItems.map((it) =>
                                                it.id === act.id
                                                  ? { ...it, done: e.target.checked }
                                                  : it
                                              ),
                                            }
                                      ),
                                    })
                                  }
                                  className="accent-emerald-600 shrink-0"
                                />
                                <span
                                  className={`text-xs truncate ${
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
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void commitHub({
                                        ...hub,
                                        meetingNotes: hub.meetingNotes.map((m) =>
                                          m.id !== mtg.id
                                            ? m
                                            : {
                                                ...m,
                                                actionItems: m.actionItems.filter(
                                                  (it) => it.id !== act.id
                                                ),
                                              }
                                        ),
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

                        {canEdit && (
                          <div className="flex flex-col sm:flex-row gap-1.5 pt-1">
                            <input
                              type="text"
                              value={draft.task}
                              onChange={(e) =>
                                setActionDraftByMtg((prev) => ({
                                  ...prev,
                                  [mtg.id]: { ...draft, task: e.target.value },
                                }))
                              }
                              placeholder="Tambah tindak lanjut..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                            />
                            <input
                              type="text"
                              value={draft.pic}
                              onChange={(e) =>
                                setActionDraftByMtg((prev) => ({
                                  ...prev,
                                  [mtg.id]: { ...draft, pic: e.target.value },
                                }))
                              }
                              placeholder="PIC"
                              className="w-full sm:w-28 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!draft.task.trim()) return;
                                setActionDraftByMtg((prev) => ({
                                  ...prev,
                                  [mtg.id]: { task: '', pic: '' },
                                }));
                                void commitHub({
                                  ...hub,
                                  meetingNotes: hub.meetingNotes.map((m) =>
                                    m.id !== mtg.id
                                      ? m
                                      : {
                                          ...m,
                                          actionItems: [
                                            ...(m.actionItems || []),
                                            {
                                              id: makeCommitteeId('act'),
                                              task: draft.task.trim(),
                                              pic: draft.pic.trim() || 'Panitia',
                                              done: false,
                                            },
                                          ],
                                        }
                                  ),
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#C5A059] text-white text-xs font-bold shrink-0 cursor-pointer"
                            >
                              + Tugas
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
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: RUNDOWN ACARA MULTI-SESI + MODE LIVE HARI-H + PERLENGKAPAN     */}
      {/* ===================================================================== */}
      {subTab === 'rundown' && (
        <div className="space-y-4">
          {/* Session Switcher & Live Controls */}
          <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {hub.rundowns.map((ses) => {
                  const active = activeSession?.id === ses.id;
                  return (
                    <button
                      key={ses.id}
                      type="button"
                      onClick={() => setActiveSessionId(ses.id)}
                      className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#C5A059] text-white shadow-xs'
                          : 'bg-[#FAF6EE] text-stone-700 hover:bg-[#F3E5C8]'
                      }`}
                    >
                      {ses.name}
                    </button>
                  );
                })}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setShowAddSession((v) => !v)}
                    className="shrink-0 px-3 py-2 rounded-xl border border-dashed border-[#C5A059] text-[#8B6914] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAF6EE] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Sesi
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => setIsLiveMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                    isLiveMode
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isLiveMode ? 'Mode Live: AKTIF' : 'Mode Live Hari-H'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintRundown}
                  className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak / PDF
                </button>
              </div>
            </div>

            {showAddSession && canEdit && (
              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-100">
                <input
                  type="text"
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  placeholder="Nama sesi baru (cth: Acara 3 — After Party / Ramah Tamah Keluarga)"
                  className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleAddSession()}
                  className="px-4 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                >
                  Buat Sesi
                </button>
              </div>
            )}

            {/* Mode Live Time-Shift Bar */}
            {isLiveMode && activeSession && canEdit && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-emerald-900">
                  <span className="font-extrabold">Kontrol Waktu Live Hari-H:</span> Kalau acara molor atau lebih cepat, geser otomatis semua agenda yang belum selesai:
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {[-10, -5, 5, 10, 15].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => void handleShiftUnfinishedTimes(delta)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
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

            {/* Session Metadata Editable */}
            {activeSession && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sessionMetaDraft.name}
                  onChange={(e) =>
                    setSessionMetaDraft((d) => ({ ...d, name: e.target.value }))
                  }
                  onBlur={() => {
                    const cleanName = sessionMetaDraft.name.trim() || activeSession.name;
                    if (cleanName !== activeSession.name) {
                      void updateSession(activeSession.id, (s) => ({
                        ...s,
                        name: cleanName,
                      }));
                    }
                  }}
                  placeholder="Nama Sesi"
                  className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-[#1C1610] disabled:opacity-75"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sessionMetaDraft.dateLabel}
                  onChange={(e) =>
                    setSessionMetaDraft((d) => ({ ...d, dateLabel: e.target.value }))
                  }
                  onBlur={() => {
                    if (sessionMetaDraft.dateLabel !== (activeSession.dateLabel || '')) {
                      void updateSession(activeSession.id, (s) => ({
                        ...s,
                        dateLabel: sessionMetaDraft.dateLabel,
                      }));
                    }
                  }}
                  placeholder="Tanggal (cth: Sabtu, 19 Des 2026)"
                  className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs disabled:opacity-75"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={sessionMetaDraft.venueLabel}
                    onChange={(e) =>
                      setSessionMetaDraft((d) => ({ ...d, venueLabel: e.target.value }))
                    }
                    onBlur={() => {
                      if (sessionMetaDraft.venueLabel !== (activeSession.venueLabel || '')) {
                        void updateSession(activeSession.id, (s) => ({
                          ...s,
                          venueLabel: sessionMetaDraft.venueLabel,
                        }));
                      }
                    }}
                    placeholder="Lokasi / Gedung"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs disabled:opacity-75"
                  />
                  {canEdit && hub.rundowns.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSession(activeSession.id)}
                      title="Hapus sesi ini"
                      className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Rundown Timeline List */}
          {activeSession && (
            <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
              <div className="space-y-2">
                {activeSession.items.length === 0 ? (
                  <p className="text-xs text-stone-500 text-center py-6">
                    Belum ada agenda di sesi ini. Tambahkan baris rundown di form bawah.
                  </p>
                ) : (
                  activeSession.items.map((item, idx) => {
                    const isEditing = editingItemId === item.id;
                    const dur = calcDurationLabel(item.startTime, item.endTime);
                    const statusColors: Record<CommitteeRundownStatus, string> = {
                      BELUM: 'bg-stone-100 text-stone-600 border-stone-200',
                      BERJALAN: 'bg-amber-100 text-amber-900 border-amber-300 ring-2 ring-amber-200',
                      SELESAI: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    };
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3 sm:p-3.5 transition-all ${
                          item.status === 'BERJALAN'
                            ? 'bg-amber-50/70 border-amber-400 shadow-xs'
                            : item.status === 'SELESAI'
                              ? 'bg-stone-50/60 border-stone-200/80 opacity-80'
                              : 'bg-white border-stone-200'
                        }`}
                      >
                        {isEditing && editingItemDraft && canEdit ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <input
                                type="time"
                                value={editingItemDraft.startTime}
                                onChange={(e) =>
                                  setEditingItemDraft((d) =>
                                    d ? { ...d, startTime: e.target.value } : d
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-mono"
                              />
                              <input
                                type="time"
                                value={editingItemDraft.endTime}
                                onChange={(e) =>
                                  setEditingItemDraft((d) =>
                                    d ? { ...d, endTime: e.target.value } : d
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-mono"
                              />
                              <input
                                type="text"
                                value={editingItemDraft.pic}
                                onChange={(e) =>
                                  setEditingItemDraft((d) =>
                                    d ? { ...d, pic: e.target.value } : d
                                  )
                                }
                                placeholder="PIC"
                                className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                              />
                              <input
                                type="text"
                                value={editingItemDraft.location || ''}
                                onChange={(e) =>
                                  setEditingItemDraft((d) =>
                                    d ? { ...d, location: e.target.value } : d
                                  )
                                }
                                placeholder="Lokasi"
                                className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                              />
                            </div>
                            <input
                              type="text"
                              value={editingItemDraft.title}
                              onChange={(e) =>
                                setEditingItemDraft((d) =>
                                  d ? { ...d, title: e.target.value } : d
                                )
                              }
                              placeholder="Nama Kegiatan"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-bold"
                            />
                            <input
                              type="text"
                              value={editingItemDraft.notes || ''}
                              onChange={(e) =>
                                setEditingItemDraft((d) =>
                                  d ? { ...d, notes: e.target.value } : d
                                )
                              }
                              placeholder="Catatan / cue musik / instruksi lapangan"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItemId(null);
                                  setEditingItemDraft(null);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const savedDraft = editingItemDraft;
                                  setEditingItemId(null);
                                  setEditingItemDraft(null);
                                  void updateSession(
                                    activeSession.id,
                                    (s) => ({
                                      ...s,
                                      items: s.items.map((it) =>
                                        it.id === item.id
                                          ? {
                                              ...savedDraft,
                                              updatedBy: actorName,
                                              updatedAt: new Date().toISOString(),
                                            }
                                          : it
                                      ),
                                    }),
                                    'Baris rundown diperbarui.'
                                  );
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                              >
                                Simpan Baris
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="shrink-0 text-center px-2.5 py-1.5 rounded-xl bg-[#FAF6EE] border border-[#D4AF37]/35 min-w-[82px]">
                                <div className="text-xs font-mono font-extrabold text-[#1C1610]">
                                  {item.startTime}
                                </div>
                                <div className="text-[10px] font-mono text-stone-500">
                                  s/d {item.endTime}
                                </div>
                                {dur && (
                                  <div className="text-[9px] font-bold text-[#8B6914] mt-0.5">
                                    {dur}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4
                                    className={`text-xs sm:text-sm font-extrabold ${
                                      item.status === 'SELESAI'
                                        ? 'line-through text-stone-500'
                                        : 'text-[#1C1610]'
                                    }`}
                                  >
                                    {item.title}
                                  </h4>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-stone-600">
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
                                  <p className="text-[11px] text-stone-600 mt-1 leading-snug">
                                    {item.notes}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Actions + Live Status */}
                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                              <select
                                disabled={!canEdit}
                                value={item.status}
                                onChange={(e) =>
                                  void updateSession(activeSession.id, (s) => ({
                                    ...s,
                                    items: s.items.map((it) =>
                                      it.id === item.id
                                        ? {
                                            ...it,
                                            status: e.target.value as CommitteeRundownStatus,
                                          }
                                        : it
                                    ),
                                  }))
                                }
                                className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${statusColors[item.status]}`}
                              >
                                <option value="BELUM">Belum</option>
                                <option value="BERJALAN">Sedang Jalan</option>
                                <option value="SELESAI">Selesai ✓</option>
                              </select>
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => void handleMoveRundownItem(idx, -1)}
                                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 disabled:opacity-30 cursor-pointer"
                                    title="Geser ke atas"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === activeSession.items.length - 1}
                                    onClick={() => void handleMoveRundownItem(idx, 1)}
                                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 disabled:opacity-30 cursor-pointer"
                                    title="Geser ke bawah"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItemId(item.id);
                                      setEditingItemDraft({ ...item });
                                    }}
                                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#FAF3E3] text-stone-600 hover:text-[#8B6914] cursor-pointer"
                                    title="Edit baris"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateSession(activeSession.id, (s) => ({
                                        ...s,
                                        items: s.items.filter((it) => it.id !== item.id),
                                      }))
                                    }
                                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-rose-50 text-stone-500 hover:text-rose-600 cursor-pointer"
                                    title="Hapus baris"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add New Rundown Row Form */}
              {canEdit && (
                <div className="pt-3 border-t border-stone-200 space-y-2">
                  <div className="text-xs font-extrabold text-[#1C1610]">
                    + Tambah Baris Rundown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <input
                      type="time"
                      value={newItemDraft.startTime}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, startTime: e.target.value }))
                      }
                      className="px-2.5 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                    />
                    <input
                      type="time"
                      value={newItemDraft.endTime}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, endTime: e.target.value }))
                      }
                      className="px-2.5 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={newItemDraft.title}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, title: e.target.value }))
                      }
                      placeholder="Nama kegiatan..."
                      className="col-span-2 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <input
                      type="text"
                      value={newItemDraft.pic}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, pic: e.target.value }))
                      }
                      placeholder="PIC (cth: MC / LO)"
                      className="px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <input
                      type="text"
                      value={newItemDraft.location}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, location: e.target.value }))
                      }
                      placeholder="Lokasi"
                      className="px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newItemDraft.notes}
                      onChange={(e) =>
                        setNewItemDraft((d) => ({ ...d, notes: e.target.value }))
                      }
                      placeholder="Catatan lapangan / cue musik (opsional)..."
                      className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddRundownItem()}
                      className="px-4 py-2 rounded-xl bg-[#1C1610] hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Agenda
                    </button>
                  </div>
                </div>
              )}

              {/* Equipment Checklist for this Session */}
              <div className="pt-4 border-t border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-[#1C1610] leading-snug min-w-0">
                    Checklist Perlengkapan — {activeSession.name}
                  </h4>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-stone-100 text-[11px] font-bold text-stone-600">
                    {activeSession.equipmentChecklist.filter((e) => e.checked).length}/
                    {activeSession.equipmentChecklist.length} siap
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {activeSession.equipmentChecklist.map((eq) => (
                    <div
                      key={eq.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF6EE]/70 border border-stone-200"
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={eq.checked}
                          onChange={(e) =>
                            void updateSession(activeSession.id, (s) => ({
                              ...s,
                              equipmentChecklist: s.equipmentChecklist.map((x) =>
                                x.id === eq.id ? { ...x, checked: e.target.checked } : x
                              ),
                            }))
                          }
                          className="accent-emerald-600 shrink-0"
                        />
                        <span
                          className={`text-xs truncate ${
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
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateSession(activeSession.id, (s) => ({
                                ...s,
                                equipmentChecklist: s.equipmentChecklist.filter(
                                  (x) => x.id !== eq.id
                                ),
                              }))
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
                {canEdit && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newEquipLabel}
                      onChange={(e) => setNewEquipLabel(e.target.value)}
                      placeholder="Tambah perlengkapan wajib (cth: Cincin, Hand Bouquet, Mic)..."
                      className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <input
                      type="text"
                      value={newEquipPic}
                      onChange={(e) => setNewEquipPic(e.target.value)}
                      placeholder="PIC"
                      className="w-full sm:w-32 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newEquipLabel.trim()) return;
                        const label = newEquipLabel.trim();
                        const pic = newEquipPic.trim();
                        setNewEquipLabel('');
                        setNewEquipPic('');
                        void updateSession(activeSession.id, (s) => ({
                          ...s,
                          equipmentChecklist: [
                            ...s.equipmentChecklist,
                            {
                              id: makeCommitteeId('eq'),
                              label,
                              pic: pic || 'Perlengkapan',
                              checked: false,
                            },
                          ],
                        }));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#C5A059] text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      + Perlengkapan
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SUSUNAN PANITIA, BAGAN OTOMATIS & KONTAK VENDOR HARI-H         */}
      {/* ===================================================================== */}
      {subTab === 'divisions' && (
        <div className="space-y-4">
          {/* Auto-Generated Mini Org Chart */}
          {hub.divisions.length > 0 && (
            <div className="rounded-3xl bg-gradient-to-b from-[#FAF6EE] to-white border border-[#D4AF37]/35 p-4 sm:p-5">
              <div className="text-center mb-3">
                <span className="inline-block px-3 py-1 rounded-full bg-[#1C1610] text-[#FAF6EE] text-[11px] font-extrabold tracking-wide">
                  Bagan Struktur Panitia — {eventLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {hub.divisions.map((div) => (
                  <div
                    key={`org-${div.id}`}
                    className="rounded-2xl bg-white border border-[#D4AF37]/30 p-2.5 text-center shadow-2xs"
                  >
                    <div className="text-[11px] font-extrabold text-[#8B6914] truncate">
                      {div.name}
                    </div>
                    <div className="text-[11px] text-stone-700 mt-1 font-semibold truncate">
                      {div.members.length > 0
                        ? div.members.map((m) => m.name).join(', ')
                        : 'Belum ada personel'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Division Form */}
          {canEdit && (
            <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-2">
              <div className="text-xs font-extrabold text-[#1C1610]">
                + Tambah Seksi / Divisi Panitia
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newDivName}
                  onChange={(e) => setNewDivName(e.target.value)}
                  placeholder="Nama seksi (cth: Seksi Transportasi / LO VIP)"
                  className="px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <input
                  type="text"
                  value={newDivJobdesk}
                  onChange={(e) => setNewDivJobdesk(e.target.value)}
                  placeholder="Rincian tugas / jobdesk seksi ini..."
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!newDivName.trim()) return;
                    const div: CommitteeDivision = {
                      id: makeCommitteeId('div'),
                      name: newDivName.trim(),
                      jobdesk: newDivJobdesk.trim(),
                      members: [],
                    };
                    setNewDivName('');
                    setNewDivJobdesk('');
                    void commitHub(
                      { ...hub, divisions: [...hub.divisions, div] },
                      `Seksi "${div.name}" ditambahkan.`
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Seksi
                </button>
              </div>
            </div>
          )}

          {/* Divisions Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {hub.divisions.map((div) => {
              const draft = memberDraftByDiv[div.id] || {
                name: '',
                roleTitle: '',
                phone: '',
              };
              return (
                <div
                  key={div.id}
                  className="rounded-3xl bg-white border border-stone-200 p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-[#1C1610]">
                          {div.name}
                        </h4>
                        {div.jobdesk && (
                          <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                            {div.jobdesk}
                          </p>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            void commitHub({
                              ...hub,
                              divisions: hub.divisions.filter((d) => d.id !== div.id),
                            })
                          }
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                          title="Hapus seksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Members list */}
                    <div className="space-y-1.5 pt-1">
                      {div.members.length === 0 ? (
                        <p className="text-[11px] italic text-stone-400">
                          Belum ada anggota di seksi ini.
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
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                  >
                                    WA
                                  </a>
                                )}
                                {m.phone && (
                                  <a
                                    href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}
                                    className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-600 hover:text-[#1C1610]"
                                    title="Telepon"
                                  >
                                    <Phone className="w-3 h-3" />
                                  </a>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void commitHub({
                                        ...hub,
                                        divisions: hub.divisions.map((d) =>
                                          d.id !== div.id
                                            ? d
                                            : {
                                                ...d,
                                                members: d.members.filter(
                                                  (x) => x.id !== m.id
                                                ),
                                              }
                                        ),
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

                  {/* Add Member Inline */}
                  {canEdit && (
                    <div className="pt-2 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setMemberDraftByDiv((p) => ({
                            ...p,
                            [div.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        placeholder="Nama anggota"
                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                      />
                      <input
                        type="text"
                        value={draft.roleTitle}
                        onChange={(e) =>
                          setMemberDraftByDiv((p) => ({
                            ...p,
                            [div.id]: { ...draft, roleTitle: e.target.value },
                          }))
                        }
                        placeholder="Peran (cth: Koord)"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                      />
                      <input
                        type="tel"
                        value={draft.phone}
                        onChange={(e) =>
                          setMemberDraftByDiv((p) => ({
                            ...p,
                            [div.id]: { ...draft, phone: e.target.value },
                          }))
                        }
                        placeholder="No WA (08...)"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!draft.name.trim()) return;
                          const member: CommitteeMember = {
                            id: makeCommitteeId('mem'),
                            name: draft.name.trim(),
                            roleTitle: draft.roleTitle.trim(),
                            phone: draft.phone.trim(),
                          };
                          setMemberDraftByDiv((p) => ({
                            ...p,
                            [div.id]: { name: '', roleTitle: '', phone: '' },
                          }));
                          void commitHub({
                            ...hub,
                            divisions: hub.divisions.map((d) =>
                              d.id !== div.id
                                ? d
                                : { ...d, members: [...d.members, member] }
                            ),
                          });
                        }}
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#C5A059] text-white text-xs font-bold cursor-pointer"
                      >
                        + Isi
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Non-Financial Vendor Contact Directory */}
          <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#1C1610]">
                  Direktori Kontak Vendor Hari-H
                </h3>
                <p className="text-[11px] text-stone-500">
                  Ditarik otomatis dari daftar vendor acara — nominal harga & pembayaran disembunyikan demi privasi pemilik acara.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 text-[11px] font-bold">
                {vendorContacts.length} Vendor
              </span>
            </div>
            {vendorContacts.length === 0 ? (
              <p className="text-xs text-stone-500 py-2">
                Belum ada kontak vendor tercatat di menu Anggaran/Vendor.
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
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0"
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
      {/* TAB 4: DENAH GEDUNG, BAGAN & FOTO VENUE + PIN ANOTASI INTERAKTIF      */}
      {/* ===================================================================== */}
      {subTab === 'venue' && (
        <div className="space-y-4">
          {/* Upload Bar */}
          {canUpload && (
            <div className="rounded-3xl bg-white border border-[#D4AF37]/40 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-sm font-extrabold text-[#1C1610] flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#C5A059]" />
                  Kirim / Upload Denah Gedung, Bagan Panitia, atau Foto Venue
                </h3>
                <span className="text-[11px] text-stone-500">
                  JPG / PNG / WEBP • Maks 8 MB
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Judul gambar (cth: Denah Gedung Resepsi Lt. 1)"
                  className="sm:col-span-4 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <select
                  value={uploadCategory}
                  onChange={(e) =>
                    setUploadCategory(e.target.value as CommitteeAssetCategory)
                  }
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white"
                >
                  {Object.entries(ASSET_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={uploadDesc}
                  onChange={(e) => setUploadDesc(e.target.value)}
                  placeholder="Keterangan singkat (opsional)"
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <div className="sm:col-span-2">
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
                    className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#A8833D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isUploadingAsset ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isUploadingAsset ? 'Mengunggah...' : 'Pilih Foto'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {hub.venueAssets.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-stone-300 p-8 text-center space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto text-stone-300" />
              <p className="text-sm font-bold text-stone-700">
                Belum ada denah gedung atau foto lokasi yang diunggah.
              </p>
              <p className="text-xs text-stone-500">
                Upload denah ruangan atau foto area altar/pelaminan, lalu tandai titik-titik penting pakai Pin Anotasi biar semua panitia paham posisi masing-masing.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Asset list sidebar */}
              <div className="lg:col-span-4 space-y-2">
                {hub.venueAssets.map((ast) => {
                  const active = activeAsset?.id === ast.id;
                  return (
                    <button
                      key={ast.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssetId(ast.id);
                        setPendingPinCoord(null);
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FAF6EE] border-[#C5A059] ring-1 ring-[#C5A059]'
                          : 'bg-white border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <img
                        src={ast.imageUrl}
                        alt={ast.title}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 bg-stone-100"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-extrabold uppercase text-[#8B6914]">
                          {ASSET_CATEGORY_LABELS[ast.category]}
                        </span>
                        <div className="text-xs font-extrabold text-[#1C1610] truncate">
                          {ast.title}
                        </div>
                        <div className="text-[10px] text-stone-500 mt-0.5">
                          {(ast.pins || []).length} pin • oleh {ast.uploadedBy || 'Panitia'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Asset Interactive Pin Board */}
              {activeAsset && (
                <div className="lg:col-span-8 rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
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
                      {canEdit && (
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
                          {pinModeActive ? 'Tap Gambar untuk Pin...' : 'Tambah Pin Lokasi'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLightboxAsset(activeAsset)}
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Zoom
                      </button>
                      <a
                        href={activeAsset.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh
                      </a>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = hub.venueAssets.filter(
                              (a) => a.id !== activeAsset.id
                            );
                            setSelectedAssetId(remaining[0]?.id || '');
                            void commitHub(
                              { ...hub, venueAssets: remaining },
                              'Gambar dihapus.'
                            );
                          }}
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Hapus gambar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive Image Canvas with Pins */}
                  <div
                    onClick={(e) => {
                      if (pinModeActive) {
                        handleImageClickForPin(e);
                      } else {
                        setSelectedPinId(null);
                      }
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
                      const isPinSelected = selectedPinId === pin.id;
                      return (
                        <button
                          key={pin.id}
                          type="button"
                          style={{
                            left: `${pin.xPercent}%`,
                            top: `${pin.yPercent}%`,
                          }}
                          title={`${pin.label}${pin.note ? ` — ${pin.note}` : ''}`}
                          className="absolute -translate-x-1/2 -translate-y-1/2 group z-10 cursor-pointer focus:outline-none"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPinId((prev) => (prev === pin.id ? null : pin.id));
                          }}
                        >
                          <div
                            className={`w-6 h-6 rounded-full ${col.bg} text-white text-[11px] font-extrabold flex items-center justify-center shadow-md ring-2 ${col.ring} ${
                              isPinSelected ? 'scale-115 ring-[#1C1610]' : ''
                            }`}
                          >
                            {pIdx + 1}
                          </div>
                          <div
                            className={`pointer-events-none transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 px-2.5 py-1 rounded-lg bg-stone-950/92 text-white text-[11px] font-bold whitespace-nowrap shadow-lg ${
                              isPinSelected
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <div>{pin.label}</div>
                            {pin.note && isPinSelected && (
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
                        style={{
                          left: `${pendingPinCoord.x}%`,
                          top: `${pendingPinCoord.y}%`,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#1C1610] text-white text-xs font-bold flex items-center justify-center animate-bounce ring-2 ring-white z-20"
                      >
                        +
                      </div>
                    )}
                  </div>

                  {/* Pending Pin Form */}
                  {pendingPinCoord && canEdit && (
                    <div className="rounded-2xl bg-[#FAF6EE] border border-[#C5A059]/60 p-3 space-y-2">
                      <div className="text-xs font-extrabold text-[#8B6914]">
                        Simpan Penanda di Titik Terpilih
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={pendingPinLabel}
                          onChange={(e) => setPendingPinLabel(e.target.value)}
                          placeholder="Label (cth: Meja Penerima Tamu)"
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                        />
                        <input
                          type="text"
                          value={pendingPinNote}
                          onChange={(e) => setPendingPinNote(e.target.value)}
                          placeholder="Catatan singkat (opsional)"
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          {(
                            Object.keys(PIN_COLOR_MAP) as Array<
                              NonNullable<VenueMapPin['color']>
                            >
                          ).map((cKey) => (
                            <button
                              key={cKey}
                              type="button"
                              onClick={() => setPinColorDraft(cKey)}
                              className={`w-6 h-6 rounded-full ${PIN_COLOR_MAP[cKey].bg} cursor-pointer ${
                                pinColorDraft === cKey
                                  ? 'ring-2 ring-offset-1 ring-[#1C1610]'
                                  : 'opacity-70'
                              }`}
                              title={PIN_COLOR_MAP[cKey].label}
                            />
                          ))}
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
                          onClick={() => void handleConfirmAddPin()}
                          className="px-3 py-1.5 rounded-lg bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                        >
                          Pasang Pin
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Pin Legend List */}
                  {(activeAsset.pins || []).length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold text-stone-700">
                        Legenda Titik Denah ({(activeAsset.pins || []).length}):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(activeAsset.pins || []).map((pin, pIdx) => {
                          const col = PIN_COLOR_MAP[pin.color || 'gold'];
                          return (
                            <div
                              key={pin.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200"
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
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void commitHub({
                                      ...hub,
                                      venueAssets: hub.venueAssets.map((a) =>
                                        a.id !== activeAsset.id
                                          ? a
                                          : {
                                              ...a,
                                              pins: (a.pins || []).filter(
                                                (x) => x.id !== pin.id
                                              ),
                                            }
                                      ),
                                    })
                                  }
                                  className="text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Zone Checklist */}
                  <div className="pt-2 border-t border-stone-100 space-y-2">
                    <div className="text-[11px] font-extrabold text-stone-700">
                      Checklist Kesiapan Zona Venue:
                    </div>
                    <div className="space-y-1.5">
                      {(activeAsset.zoneChecklist || []).map((zn) => (
                        <div
                          key={zn.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FAF6EE]/60 border border-stone-200/70"
                        >
                          <label className="flex items-center gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={zn.checked}
                              onChange={(e) =>
                                void commitHub({
                                  ...hub,
                                  venueAssets: hub.venueAssets.map((a) =>
                                    a.id !== activeAsset.id
                                      ? a
                                      : {
                                          ...a,
                                          zoneChecklist: (a.zoneChecklist || []).map((z) =>
                                            z.id === zn.id
                                              ? { ...z, checked: e.target.checked }
                                              : z
                                          ),
                                        }
                                  ),
                                })
                              }
                              className="accent-emerald-600"
                            />
                            <span
                              className={`text-xs truncate ${
                                zn.checked
                                  ? 'line-through text-stone-400'
                                  : 'text-stone-800'
                              }`}
                            >
                              {zn.label}
                            </span>
                          </label>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                void commitHub({
                                  ...hub,
                                  venueAssets: hub.venueAssets.map((a) =>
                                    a.id !== activeAsset.id
                                      ? a
                                      : {
                                          ...a,
                                          zoneChecklist: (a.zoneChecklist || []).filter(
                                            (z) => z.id !== zn.id
                                          ),
                                        }
                                  ),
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
                    {canEdit && (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newZoneLabel}
                          onChange={(e) => setNewZoneLabel(e.target.value)}
                          placeholder="Tambah item cek zona (cth: Listrik panggung & AC nyala)..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newZoneLabel.trim()) return;
                            const lbl = newZoneLabel.trim();
                            setNewZoneLabel('');
                            void commitHub({
                              ...hub,
                              venueAssets: hub.venueAssets.map((a) =>
                                a.id !== activeAsset.id
                                  ? a
                                  : {
                                      ...a,
                                      zoneChecklist: [
                                        ...(a.zoneChecklist || []),
                                        {
                                          id: makeCommitteeId('zn'),
                                          label: lbl,
                                          checked: false,
                                        },
                                      ],
                                    }
                              ),
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#C5A059] text-white text-xs font-bold cursor-pointer"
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
      {/* TAB 5: DRAFT BACAAN ACARA, SKRIP MC + CUE & CEK PELAFALAN NAMA        */}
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
                        if (scriptDirty) await flushScriptDraft();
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
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setShowAddScript((v) => !v)}
                    className="shrink-0 px-3 py-2 rounded-xl border border-dashed border-[#C5A059] text-[#8B6914] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Naskah Baru
                  </button>
                )}
              </div>

              {activeScript && (
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!scriptPreviewMode && scriptDirty) {
                          await flushScriptDraft();
                        }
                        setScriptPreviewMode((v) => !v);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] border border-[#D4AF37]/45 text-[#8B6914] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {scriptPreviewMode ? (
                        <>
                          <Edit3 className="w-3.5 h-3.5" /> Mode Edit
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Mode Baca MC
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePrintScript}
                    className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak / PDF
                  </button>
                </div>
              )}
            </div>

            {showAddScript && canEdit && (
              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-100">
                <input
                  type="text"
                  value={newScriptTitle}
                  onChange={(e) => setNewScriptTitle(e.target.value)}
                  placeholder="Judul naskah (cth: Teks Sambutan Keluarga / Teks Doa)"
                  className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <input
                  type="text"
                  value={newScriptSession}
                  onChange={(e) => setNewScriptSession(e.target.value)}
                  placeholder="Sesi (cth: Resepsi)"
                  className="w-full sm:w-40 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newScriptTitle.trim()) return;
                    const doc: CommitteeScriptDoc = {
                      id: makeCommitteeId('scr'),
                      title: newScriptTitle.trim(),
                      sessionLabel: newScriptSession.trim(),
                      status: 'DRAFT',
                      content: `[CUE: Siapkan mic & musik pengiring]\n\nTulis naskah bacaan di sini...`,
                      updatedBy: actorName,
                      updatedAt: new Date().toISOString(),
                    };
                    setNewScriptTitle('');
                    setNewScriptSession('');
                    setShowAddScript(false);
                    setActiveScriptId(doc.id);
                    setScriptPreviewMode(false);
                    void commitHub(
                      { ...hub, scripts: [...hub.scripts, doc] },
                      `Naskah "${doc.title}" dibuat.`
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                >
                  Buat Naskah
                </button>
              </div>
            )}

            {activeScript ? (
              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-100">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {scriptPreviewMode || !canEdit ? (
                      <h3 className="font-serif text-base sm:text-lg font-bold text-[#1C1610] leading-snug">
                        {scriptDraftTitle || activeScript.title}
                      </h3>
                    ) : (
                      <input
                        type="text"
                        value={scriptDraftTitle}
                        onChange={(e) => {
                          setScriptDraftTitle(e.target.value);
                          setScriptDirty(true);
                        }}
                        onBlur={() => void flushScriptDraft()}
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-extrabold text-[#1C1610]"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-semibold text-stone-500">Status:</span>
                    <select
                      disabled={!canEdit}
                      value={activeScript.status}
                      onChange={(e) =>
                        void commitHub(
                          {
                            ...hub,
                            scripts: hub.scripts.map((s) =>
                              s.id === activeScript.id
                                ? {
                                    ...s,
                                    status: e.target.value as CommitteeScriptStatus,
                                  }
                                : s
                            ),
                          },
                          `Status naskah diubah ke ${e.target.value}.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 text-xs font-bold bg-white cursor-pointer"
                    >
                      <option value="DRAFT">Draft</option>
                      <option value="REVIEW">Sedang Direview</option>
                      <option value="FINAL">Final (Siap Baca)</option>
                    </select>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const rem = hub.scripts.filter((s) => s.id !== activeScript.id);
                          setActiveScriptId(rem[0]?.id || '');
                          void commitHub({ ...hub, scripts: rem }, 'Naskah dihapus.');
                        }}
                        className="p-1.5 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Hapus naskah"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {scriptPreviewMode || !canEdit ? (
                  <div className="rounded-2xl bg-[#FAF6EE]/60 border border-[#D4AF37]/35 p-4 sm:p-6 space-y-2 text-sm sm:text-base font-serif">
                    {renderCueHighlightedLines(scriptDraftContent || activeScript.content)}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-stone-500">
                      <span>
                        Tips: gunakan <code className="px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">[CUE: ...]</code> agar otomatis ditandai emas di Mode Baca MC & PDF.
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextText = `${scriptDraftContent}\n[CUE: Musik / Lampu / LO — isi aba-aba di sini]\n`;
                            setScriptDraftContent(nextText);
                            setScriptDirty(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer"
                        >
                          + Sisipkan [CUE]
                        </button>
                        <button
                          type="button"
                          onClick={() => void flushScriptDraft(undefined, true)}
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
                      onBlur={() => void flushScriptDraft()}
                      className="w-full px-4 py-3 rounded-2xl border border-stone-200 focus:border-[#C5A059] focus:outline-none text-sm leading-relaxed font-sans"
                      placeholder="Tulis susunan narasi MC, sambutan, atau doa acara..."
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-stone-500 py-6 text-center">
                Belum ada naskah bacaan. Klik tombol &ldquo;Naskah Baru&rdquo; di atas.
              </p>
            )}
          </div>

          {/* Pronunciation & Important Titles Check Table */}
          <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#1C1610]">
                Tabel Cek Pelafalan Nama & Gelar Penting (Untuk MC)
              </h3>
              <p className="text-[11px] text-stone-500">
                Supaya MC tidak salah sebut nama Pendeta/Romo, Penghulu, Orang Tua, Saksi, atau tamu VIP.
              </p>
            </div>
            <div className="space-y-2">
              {hub.pronunciations.map((p) => {
                const isEditingPron = editingPronId === p.id && editingPronDraft;
                return isEditingPron && canEdit ? (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-2xl bg-[#FAF6EE] border border-[#C5A059]/60"
                  >
                    <input
                      type="text"
                      value={editingPronDraft.roleLabel}
                      onChange={(e) =>
                        setEditingPronDraft((d) =>
                          d ? { ...d, roleLabel: e.target.value } : d
                        )
                      }
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={editingPronDraft.fullNameAndTitle}
                      onChange={(e) =>
                        setEditingPronDraft((d) =>
                          d ? { ...d, fullNameAndTitle: e.target.value } : d
                        )
                      }
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                    />
                    <input
                      type="text"
                      value={editingPronDraft.pronunciationNote || ''}
                      onChange={(e) =>
                        setEditingPronDraft((d) =>
                          d ? { ...d, pronunciationNote: e.target.value } : d
                        )
                      }
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs"
                    />
                    <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPronId(null);
                          setEditingPronDraft(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-600 text-[11px] font-bold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const saved = editingPronDraft;
                          setEditingPronId(null);
                          setEditingPronDraft(null);
                          void commitHub(
                            {
                              ...hub,
                              pronunciations: hub.pronunciations.map((x) =>
                                x.id === p.id ? saved : x
                              ),
                            },
                            'Daftar nama & gelar diperbarui.'
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1C1610] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-2xl bg-[#FAF6EE]/60 border border-stone-200/80"
                  >
                    <div className="sm:col-span-3 text-xs font-extrabold text-[#8B6914]">
                      {p.roleLabel}
                    </div>
                    <div className="sm:col-span-4 text-xs font-bold text-[#1C1610]">
                      {p.fullNameAndTitle}
                    </div>
                    <div className="sm:col-span-4 text-xs text-stone-600">
                      {p.pronunciationNote || '-'}
                    </div>
                    {canEdit && (
                      <div className="sm:col-span-1 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPronId(p.id);
                            setEditingPronDraft({ ...p });
                          }}
                          className="p-1 text-stone-400 hover:text-[#8B6914] cursor-pointer"
                          title="Edit nama & gelar"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void commitHub({
                              ...hub,
                              pronunciations: hub.pronunciations.filter((x) => x.id !== p.id),
                            })
                          }
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  value={newPronRole}
                  onChange={(e) => setNewPronRole(e.target.value)}
                  placeholder="Peran (cth: Saksi / Pendeta)"
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <input
                  type="text"
                  value={newPronName}
                  onChange={(e) => setNewPronName(e.target.value)}
                  placeholder="Nama Lengkap & Gelar"
                  className="sm:col-span-4 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <input
                  type="text"
                  value={newPronNote}
                  onChange={(e) => setNewPronNote(e.target.value)}
                  placeholder="Catatan pelafalan / jabatan"
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPronRole.trim() || !newPronName.trim()) return;
                    const item: CommitteePronunciationItem = {
                      id: makeCommitteeId('pro'),
                      roleLabel: newPronRole.trim(),
                      fullNameAndTitle: newPronName.trim(),
                      pronunciationNote: newPronNote.trim(),
                    };
                    setNewPronRole('');
                    setNewPronName('');
                    setNewPronNote('');
                    void commitHub({
                      ...hub,
                      pronunciations: [...hub.pronunciations, item],
                    });
                  }}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold cursor-pointer"
                >
                  + Tambah
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: DISKUSI, USULAN & KOMENTAR PANITIA                             */}
      {/* ===================================================================== */}
      {subTab === 'discussion' && (
        <div className="rounded-3xl bg-white border border-stone-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#1C1610]">
                Diskusi, Revisi & Usulan Panitia
              </h3>
              <p className="text-[11px] text-stone-500">
                Catat masukan revisi jam, naskah MC, atau denah biar tidak tenggelam di grup WhatsApp.
              </p>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {(['ALL', 'RUNDOWN', 'SCRIPT', 'VENUE', 'DIVISION', 'GENERAL'] as const).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCommentFilter(f)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      commentFilter === f
                        ? 'bg-[#1C1610] text-white'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {f === 'ALL' ? 'Semua' : COMMENT_TARGET_LABELS[f]}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Comment composer — always open even in read-only mode */}
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#D4AF37]/35 p-3 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-[#8B6914]">Topik:</span>
              {(Object.keys(COMMENT_TARGET_LABELS) as CommitteeCommentTarget[]).map(
                (tgt) => (
                  <button
                    key={tgt}
                    type="button"
                    onClick={() => setCommentTarget(tgt)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      commentTarget === tgt
                        ? 'bg-[#C5A059] text-white'
                        : 'bg-white border border-stone-200 text-stone-600'
                    }`}
                  >
                    {COMMENT_TARGET_LABELS[tgt]}
                  </button>
                )
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={commentMessage}
                onChange={(e) => setCommentMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmitComment();
                  }
                }}
                placeholder={`Tulis masukan sebagai ${actorName}...`}
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleSubmitComment()}
                className="px-4 py-2 rounded-xl bg-[#1C1610] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Kirim
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {filteredComments.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6">
                Belum ada komentar atau usulan di kategori ini.
              </p>
            ) : (
              filteredComments.map((cmt) => {
                const resolved = cmt.status === 'RESOLVED';
                return (
                  <div
                    key={cmt.id}
                    className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                      resolved
                        ? 'bg-stone-50 border-stone-200 opacity-75'
                        : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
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
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void commitHub({
                              ...hub,
                              comments: hub.comments.map((x) =>
                                x.id === cmt.id
                                  ? { ...x, status: resolved ? 'OPEN' : 'RESOLVED' }
                                  : x
                              ),
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 text-stone-700 hover:text-emerald-700 text-[11px] font-bold cursor-pointer"
                        >
                          {resolved ? 'Buka Lagi' : 'Selesai ✓'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void commitHub({
                              ...hub,
                              comments: hub.comments.filter((x) => x.id !== cmt.id),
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

      {/* LIGHTBOX FOR VENUE ASSET */}
      {lightboxAsset && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxAsset(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-3xl overflow-hidden border border-[#D4AF37]/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-stone-950 flex items-center justify-center max-h-[78vh] overflow-hidden">
              <img
                src={lightboxAsset.imageUrl}
                alt={lightboxAsset.title}
                className="w-full max-h-[78vh] object-contain"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#1C1610]">
                  {lightboxAsset.title}
                </h4>
                {lightboxAsset.description && (
                  <p className="text-xs text-stone-500">{lightboxAsset.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxAsset(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 cursor-pointer"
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
