import type {
  CommitteeActivityEntry,
  CommitteeAnnouncement,
  CommitteeCommentTarget,
  CommitteeDivision,
  CommitteeHubConfig,
  CommitteeMeetingNote,
  CommitteeMember,
  CommitteePermissionScope,
  CommitteePronunciationItem,
  CommitteeRundownItem,
  CommitteeRundownSession,
  CommitteeRundownStatus,
  CommitteeScriptDoc,
  CommitteeVenueAsset,
  VenueMapPin,
} from '@/types';
import {
  COMMITTEE_SCOPE_LABELS,
  makeCommitteeId,
  shiftTimeString,
} from '@/lib/committeeHub';

export type CommitteeAtomicOp =
  // Rundown & Equipment (scope: 'rundown')
  | { type: 'UPSERT_SESSION'; session: Partial<CommitteeRundownSession> & { name: string } }
  | { type: 'DELETE_SESSION'; sessionId: string }
  | { type: 'UPSERT_RUNDOWN_ITEM'; sessionId: string; item: Partial<CommitteeRundownItem> & { title: string } }
  | { type: 'DELETE_RUNDOWN_ITEM'; sessionId: string; itemId: string }
  | { type: 'REORDER_RUNDOWN_ITEM'; sessionId: string; itemId: string; direction: -1 | 1 }
  | { type: 'SET_RUNDOWN_STATUS'; sessionId: string; itemId: string; status: CommitteeRundownStatus }
  | { type: 'ADVANCE_LIVE_RUNDOWN'; sessionId: string; currentItemId: string }
  | { type: 'SHIFT_RUNDOWN_TIMES'; sessionId: string; deltaMinutes: number }
  | { type: 'ADD_EQUIPMENT'; sessionId: string; label: string; pic?: string }
  | { type: 'TOGGLE_EQUIPMENT'; sessionId: string; equipId: string; checked: boolean }
  | { type: 'DELETE_EQUIPMENT'; sessionId: string; equipId: string }
  // Divisions & Members (scope: 'divisions')
  | { type: 'UPSERT_DIVISION'; division: Partial<CommitteeDivision> & { name: string } }
  | { type: 'DELETE_DIVISION'; divisionId: string }
  | { type: 'ADD_MEMBER'; divisionId: string; member: Omit<CommitteeMember, 'id'> & { id?: string } }
  | { type: 'DELETE_MEMBER'; divisionId: string; memberId: string }
  // Venue Maps, Photos & Pins (scope: 'venue')
  | { type: 'ADD_ASSET'; asset: Omit<CommitteeVenueAsset, 'id'> & { id?: string } }
  | { type: 'DELETE_ASSET'; assetId: string }
  | { type: 'ADD_PIN'; assetId: string; pin: Omit<VenueMapPin, 'id'> & { id?: string } }
  | { type: 'DELETE_PIN'; assetId: string; pinId: string }
  | { type: 'ADD_ZONE'; assetId: string; label: string }
  | { type: 'TOGGLE_ZONE'; assetId: string; zoneId: string; checked: boolean }
  | { type: 'DELETE_ZONE'; assetId: string; zoneId: string }
  // Scripts & Pronunciations (scope: 'scripts')
  | { type: 'UPSERT_SCRIPT'; script: Partial<CommitteeScriptDoc> & { title: string } }
  | { type: 'DELETE_SCRIPT'; scriptId: string }
  | { type: 'UPSERT_PRONUNCIATION'; item: Partial<CommitteePronunciationItem> & { roleLabel: string; fullNameAndTitle: string } }
  | { type: 'DELETE_PRONUNCIATION'; itemId: string }
  // Briefing & Meeting Notes (scope: 'briefing')
  | { type: 'ADD_ANNOUNCEMENT'; title: string; body: string; pinned?: boolean }
  | { type: 'DELETE_ANNOUNCEMENT'; announcementId: string }
  | { type: 'ADD_MEETING_NOTE'; dateLabel: string; summary: string }
  | { type: 'DELETE_MEETING_NOTE'; noteId: string }
  | { type: 'ADD_ACTION_ITEM'; noteId: string; task: string; pic?: string }
  | { type: 'TOGGLE_ACTION_ITEM'; noteId: string; actionId: string; done: boolean }
  | { type: 'DELETE_ACTION_ITEM'; noteId: string; actionId: string }
  // Always allowed for any authenticated crew (even Read-Only passes)
  | { type: 'ACK_ANNOUNCEMENT'; announcementId: string }
  | { type: 'ADD_COMMENT'; targetType: CommitteeCommentTarget; message: string; targetId?: string }
  // Comment moderation (allowed for any editor or Admin)
  | { type: 'TOGGLE_COMMENT_STATUS'; commentId: string }
  | { type: 'DELETE_COMMENT'; commentId: string };

export function getRequiredScopeForOp(
  op: CommitteeAtomicOp
): CommitteePermissionScope | 'always' | 'any_edit' {
  switch (op.type) {
    case 'UPSERT_SESSION':
    case 'DELETE_SESSION':
    case 'UPSERT_RUNDOWN_ITEM':
    case 'DELETE_RUNDOWN_ITEM':
    case 'REORDER_RUNDOWN_ITEM':
    case 'SET_RUNDOWN_STATUS':
    case 'ADVANCE_LIVE_RUNDOWN':
    case 'SHIFT_RUNDOWN_TIMES':
    case 'ADD_EQUIPMENT':
    case 'TOGGLE_EQUIPMENT':
    case 'DELETE_EQUIPMENT':
      return 'rundown';
    case 'UPSERT_DIVISION':
    case 'DELETE_DIVISION':
    case 'ADD_MEMBER':
    case 'DELETE_MEMBER':
      return 'divisions';
    case 'ADD_ASSET':
    case 'DELETE_ASSET':
    case 'ADD_PIN':
    case 'DELETE_PIN':
    case 'ADD_ZONE':
    case 'TOGGLE_ZONE':
    case 'DELETE_ZONE':
      return 'venue';
    case 'UPSERT_SCRIPT':
    case 'DELETE_SCRIPT':
    case 'UPSERT_PRONUNCIATION':
    case 'DELETE_PRONUNCIATION':
      return 'scripts';
    case 'ADD_ANNOUNCEMENT':
    case 'DELETE_ANNOUNCEMENT':
    case 'ADD_MEETING_NOTE':
    case 'DELETE_MEETING_NOTE':
    case 'ADD_ACTION_ITEM':
    case 'TOGGLE_ACTION_ITEM':
    case 'DELETE_ACTION_ITEM':
      return 'briefing';
    case 'ACK_ANNOUNCEMENT':
    case 'ADD_COMMENT':
      return 'always';
    case 'TOGGLE_COMMENT_STATUS':
    case 'DELETE_COMMENT':
      return 'any_edit';
  }
}

export interface AtomicOpContext {
  actorName: string;
  roleBadge?: string;
  isAdmin: boolean;
  allowedScopes: CommitteePermissionScope[];
  canUpload: boolean;
}

export type AtomicOpResult =
  | { ok: true; hub: CommitteeHubConfig; summary: string }
  | { ok: false; status: number; code: string; error: string };

function withActivity(
  hub: CommitteeHubConfig,
  ctx: AtomicOpContext,
  module: CommitteeActivityEntry['module'],
  summary: string
): CommitteeHubConfig {
  const nowIso = new Date().toISOString();
  const entry: CommitteeActivityEntry = {
    id: makeCommitteeId('log'),
    actor: ctx.actorName,
    roleBadge: ctx.roleBadge,
    module,
    summary,
    createdAt: nowIso,
  };
  return {
    ...hub,
    revision: (typeof hub.revision === 'number' ? hub.revision : 1) + 1,
    updatedAt: nowIso,
    updatedBy: ctx.actorName,
    activityLog: [entry, ...(hub.activityLog || [])].slice(0, 40),
  };
}

/**
 * Pure, atomic per-entity reducer applied server-side on top of the latest
 * reconciled Supabase state (and optimistically on the client).
 * Guarantees multi-crew edits across different modules/items NEVER overwrite each other.
 */
export function applyAtomicCommitteeOp(
  hub: CommitteeHubConfig,
  op: CommitteeAtomicOp,
  ctx: AtomicOpContext
): AtomicOpResult {
  const reqScope = getRequiredScopeForOp(op);
  if (!ctx.isAdmin) {
    if (reqScope === 'any_edit' && ctx.allowedScopes.length === 0) {
      return {
        ok: false,
        status: 403,
        code: 'SCOPE_FORBIDDEN',
        error: 'Pass tim ini berada di mode Baca & Komentar saja.',
      };
    }
    if (
      reqScope !== 'always' &&
      reqScope !== 'any_edit' &&
      !ctx.allowedScopes.includes(reqScope)
    ) {
      const allowedNames =
        ctx.allowedScopes.length > 0
          ? ctx.allowedScopes.map((s) => COMMITTEE_SCOPE_LABELS[s]).join(', ')
          : 'Baca & Komentar saja';
      return {
        ok: false,
        status: 403,
        code: 'SCOPE_FORBIDDEN',
        error: `Pass tim ini tidak memiliki izin edit di modul ${COMMITTEE_SCOPE_LABELS[reqScope]}. Wewenang aktif: ${allowedNames}.`,
      };
    }
    if (op.type === 'ADD_ASSET' && !ctx.canUpload) {
      return {
        ok: false,
        status: 403,
        code: 'UPLOAD_FORBIDDEN',
        error: 'Pass tim ini tidak memiliki izin mengunggah denah/foto.',
      };
    }
  }

  const nowIso = new Date().toISOString();

  switch (op.type) {
    case 'UPSERT_SESSION': {
      const cleanName = op.session.name.trim().slice(0, 100);
      if (!cleanName) {
        return { ok: false, status: 400, code: 'INVALID_NAME', error: 'Nama sesi wajib diisi.' };
      }
      const existing = op.session.id
        ? hub.rundowns.find((s) => s.id === op.session.id)
        : undefined;
      if (existing) {
        const next: CommitteeHubConfig = {
          ...hub,
          rundowns: hub.rundowns.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  name: cleanName,
                  dateLabel: op.session.dateLabel ?? s.dateLabel,
                  venueLabel: op.session.venueLabel ?? s.venueLabel,
                }
              : s
          ),
        };
        const msg = `Memperbarui info sesi "${cleanName}"`;
        return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
      }
      const created: CommitteeRundownSession = {
        id: op.session.id || makeCommitteeId('ses'),
        name: cleanName,
        dateLabel: op.session.dateLabel?.trim() || '',
        venueLabel: op.session.venueLabel?.trim() || '',
        items: [],
        equipmentChecklist: [],
      };
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: [...hub.rundowns, created],
      };
      const msg = `Menambahkan sesi baru "${cleanName}"`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'DELETE_SESSION': {
      if (hub.rundowns.length <= 1) {
        return { ok: false, status: 400, code: 'MIN_SESSION', error: 'Minimal harus ada 1 sesi rundown.' };
      }
      const target = hub.rundowns.find((s) => s.id === op.sessionId);
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.filter((s) => s.id !== op.sessionId),
      };
      const msg = `Menghapus sesi "${target?.name || 'Rundown'}"`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'UPSERT_RUNDOWN_ITEM': {
      const cleanTitle = op.item.title.trim().slice(0, 160);
      if (!cleanTitle) {
        return { ok: false, status: 400, code: 'INVALID_TITLE', error: 'Nama kegiatan wajib diisi.' };
      }
      let isUpdate = false;
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          const idx = op.item.id ? s.items.findIndex((i) => i.id === op.item.id) : -1;
          if (idx >= 0) {
            isUpdate = true;
            const updatedItems = [...s.items];
            updatedItems[idx] = {
              ...updatedItems[idx],
              startTime: op.item.startTime ?? updatedItems[idx].startTime,
              endTime: op.item.endTime ?? updatedItems[idx].endTime,
              title: cleanTitle,
              pic: (op.item.pic ?? updatedItems[idx].pic).trim() || 'Panitia',
              location: (op.item.location ?? updatedItems[idx].location ?? '').trim(),
              notes: (op.item.notes ?? updatedItems[idx].notes ?? '').trim(),
              status: op.item.status ?? updatedItems[idx].status,
              updatedBy: ctx.actorName,
              updatedAt: nowIso,
            };
            return { ...s, items: updatedItems };
          }
          const created: CommitteeRundownItem = {
            id: op.item.id || makeCommitteeId('rd'),
            startTime: op.item.startTime || '08:00',
            endTime: op.item.endTime || '08:30',
            title: cleanTitle,
            pic: (op.item.pic || 'Panitia').trim(),
            location: (op.item.location || '').trim(),
            notes: (op.item.notes || '').trim(),
            status: op.item.status || 'BELUM',
            updatedBy: ctx.actorName,
            updatedAt: nowIso,
          };
          return { ...s, items: [...s.items, created] };
        }),
      };
      const msg = isUpdate
        ? `Mengubah agenda "${cleanTitle}"`
        : `Menambahkan agenda "${cleanTitle}"`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'DELETE_RUNDOWN_ITEM': {
      let deletedTitle = 'agenda';
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          const found = s.items.find((i) => i.id === op.itemId);
          if (found) deletedTitle = found.title;
          return { ...s, items: s.items.filter((i) => i.id !== op.itemId) };
        }),
      };
      const msg = `Menghapus agenda "${deletedTitle}"`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'REORDER_RUNDOWN_ITEM': {
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          const idx = s.items.findIndex((i) => i.id === op.itemId);
          const targetIdx = idx + op.direction;
          if (idx < 0 || targetIdx < 0 || targetIdx >= s.items.length) return s;
          const arr = [...s.items];
          const [moved] = arr.splice(idx, 1);
          arr.splice(targetIdx, 0, moved);
          return { ...s, items: arr };
        }),
      };
      const msg = 'Mengubah urutan agenda rundown';
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'SET_RUNDOWN_STATUS': {
      let itemTitle = 'agenda';
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          return {
            ...s,
            items: s.items.map((it) => {
              if (it.id === op.itemId) {
                itemTitle = it.title;
                return { ...it, status: op.status, updatedBy: ctx.actorName, updatedAt: nowIso };
              }
              // When marking an item BERJALAN, automatically mark any previous BERJALAN as SELESAI? Keep clean: leave others untouched unless ADVANCE_LIVE_RUNDOWN
              return it;
            }),
          };
        }),
      };
      const statusLabel =
        op.status === 'BERJALAN'
          ? 'Sedang Jalan'
          : op.status === 'SELESAI'
            ? 'Selesai'
            : 'Belum';
      const msg = `Status "${itemTitle}" → ${statusLabel}`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'ADVANCE_LIVE_RUNDOWN': {
      let nextTitle = '';
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          const idx = s.items.findIndex((i) => i.id === op.currentItemId);
          if (idx < 0) return s;
          const nextIdx = s.items.findIndex(
            (i, iPos) => iPos > idx && i.status !== 'SELESAI'
          );
          return {
            ...s,
            items: s.items.map((it, iPos) => {
              if (iPos === idx) {
                return { ...it, status: 'SELESAI', updatedBy: ctx.actorName, updatedAt: nowIso };
              }
              if (iPos === nextIdx) {
                nextTitle = it.title;
                return { ...it, status: 'BERJALAN', updatedBy: ctx.actorName, updatedAt: nowIso };
              }
              return it;
            }),
          };
        }),
      };
      const msg = nextTitle
        ? `Lanjut Live → "${nextTitle}"`
        : 'Menyelesaikan agenda terakhir di sesi ini';
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'SHIFT_RUNDOWN_TIMES': {
      const delta = Math.max(-180, Math.min(180, Math.round(op.deltaMinutes)));
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) => {
          if (s.id !== op.sessionId) return s;
          return {
            ...s,
            items: s.items.map((it) =>
              it.status === 'SELESAI'
                ? it
                : {
                    ...it,
                    startTime: shiftTimeString(it.startTime, delta),
                    endTime: shiftTimeString(it.endTime, delta),
                    updatedBy: ctx.actorName,
                    updatedAt: nowIso,
                  }
            ),
          };
        }),
      };
      const msg = `Menggeser jadwal belum selesai ${delta > 0 ? `+${delta}` : delta} menit`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'ADD_EQUIPMENT': {
      const cleanLabel = op.label.trim().slice(0, 140);
      if (!cleanLabel) return { ok: false, status: 400, code: 'EMPTY', error: 'Nama perlengkapan wajib diisi.' };
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) =>
          s.id !== op.sessionId
            ? s
            : {
                ...s,
                equipmentChecklist: [
                  ...(s.equipmentChecklist || []),
                  {
                    id: makeCommitteeId('eq'),
                    label: cleanLabel,
                    pic: (op.pic || 'Perlengkapan').trim().slice(0, 60),
                    checked: false,
                  },
                ],
              }
        ),
      };
      const msg = `Menambah perlengkapan "${cleanLabel}"`;
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'TOGGLE_EQUIPMENT': {
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) =>
          s.id !== op.sessionId
            ? s
            : {
                ...s,
                equipmentChecklist: (s.equipmentChecklist || []).map((eq) =>
                  eq.id === op.equipId ? { ...eq, checked: op.checked } : eq
                ),
              }
        ),
      };
      const msg = op.checked ? 'Menandai perlengkapan siap ✓' : 'Membuka kembali cek perlengkapan';
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'DELETE_EQUIPMENT': {
      const next: CommitteeHubConfig = {
        ...hub,
        rundowns: hub.rundowns.map((s) =>
          s.id !== op.sessionId
            ? s
            : {
                ...s,
                equipmentChecklist: (s.equipmentChecklist || []).filter(
                  (eq) => eq.id !== op.equipId
                ),
              }
        ),
      };
      const msg = 'Menghapus item perlengkapan';
      return { ok: true, hub: withActivity(next, ctx, 'rundown', msg), summary: msg };
    }

    case 'UPSERT_DIVISION': {
      const cleanName = op.division.name.trim().slice(0, 100);
      if (!cleanName) return { ok: false, status: 400, code: 'EMPTY', error: 'Nama seksi wajib diisi.' };
      const existing = op.division.id
        ? hub.divisions.find((d) => d.id === op.division.id)
        : undefined;
      const next: CommitteeHubConfig = existing
        ? {
            ...hub,
            divisions: hub.divisions.map((d) =>
              d.id === existing.id
                ? {
                    ...d,
                    name: cleanName,
                    jobdesk: (op.division.jobdesk ?? d.jobdesk).trim().slice(0, 400),
                  }
                : d
            ),
          }
        : {
            ...hub,
            divisions: [
              ...hub.divisions,
              {
                id: op.division.id || makeCommitteeId('div'),
                name: cleanName,
                jobdesk: (op.division.jobdesk || '').trim().slice(0, 400),
                members: [],
              },
            ],
          };
      const msg = existing ? `Mengubah seksi "${cleanName}"` : `Menambah seksi "${cleanName}"`;
      return { ok: true, hub: withActivity(next, ctx, 'divisions', msg), summary: msg };
    }

    case 'DELETE_DIVISION': {
      const next: CommitteeHubConfig = {
        ...hub,
        divisions: hub.divisions.filter((d) => d.id !== op.divisionId),
      };
      const msg = 'Menghapus seksi panitia';
      return { ok: true, hub: withActivity(next, ctx, 'divisions', msg), summary: msg };
    }

    case 'ADD_MEMBER': {
      const cleanName = op.member.name.trim().slice(0, 80);
      if (!cleanName) return { ok: false, status: 400, code: 'EMPTY', error: 'Nama anggota wajib diisi.' };
      const newMem: CommitteeMember = {
        id: op.member.id || makeCommitteeId('mem'),
        name: cleanName,
        roleTitle: (op.member.roleTitle || '').trim().slice(0, 60),
        phone: (op.member.phone || '').trim().slice(0, 30),
        notes: (op.member.notes || '').trim().slice(0, 160),
      };
      const next: CommitteeHubConfig = {
        ...hub,
        divisions: hub.divisions.map((d) =>
          d.id !== op.divisionId ? d : { ...d, members: [...d.members, newMem] }
        ),
      };
      const msg = `Menambahkan personel "${cleanName}"`;
      return { ok: true, hub: withActivity(next, ctx, 'divisions', msg), summary: msg };
    }

    case 'DELETE_MEMBER': {
      const next: CommitteeHubConfig = {
        ...hub,
        divisions: hub.divisions.map((d) =>
          d.id !== op.divisionId
            ? d
            : { ...d, members: d.members.filter((m) => m.id !== op.memberId) }
        ),
      };
      const msg = 'Menghapus personel dari seksi';
      return { ok: true, hub: withActivity(next, ctx, 'divisions', msg), summary: msg };
    }

    case 'ADD_ASSET': {
      if (!op.asset.imageUrl) {
        return { ok: false, status: 400, code: 'EMPTY', error: 'URL gambar wajib ada.' };
      }
      const created: CommitteeVenueAsset = {
        id: op.asset.id || makeCommitteeId('ast'),
        title: (op.asset.title || 'Denah / Foto Venue').trim().slice(0, 120),
        category: op.asset.category || 'DENAH',
        imageUrl: op.asset.imageUrl,
        description: (op.asset.description || '').trim().slice(0, 300),
        pins: op.asset.pins || [],
        zoneChecklist: op.asset.zoneChecklist || [
          { id: makeCommitteeId('zn'), label: 'Jalur masuk tamu & signage jelas', checked: false },
          { id: makeCommitteeId('zn'), label: 'Meja QR Check-In & sound siap', checked: false },
        ],
        uploadedBy: ctx.actorName,
        uploadedAt: nowIso,
      };
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: [created, ...hub.venueAssets],
      };
      const msg = `Mengunggah "${created.title}"`;
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'DELETE_ASSET': {
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.filter((a) => a.id !== op.assetId),
      };
      const msg = 'Menghapus foto/denah venue';
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'ADD_PIN': {
      const cleanLabel = op.pin.label.trim().slice(0, 80);
      if (!cleanLabel) return { ok: false, status: 400, code: 'EMPTY', error: 'Label pin wajib diisi.' };
      const createdPin: VenueMapPin = {
        id: op.pin.id || makeCommitteeId('pin'),
        xPercent: Math.max(1, Math.min(99, op.pin.xPercent)),
        yPercent: Math.max(1, Math.min(99, op.pin.yPercent)),
        label: cleanLabel,
        note: (op.pin.note || '').trim().slice(0, 180),
        color: op.pin.color || 'gold',
      };
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id !== op.assetId ? a : { ...a, pins: [...(a.pins || []), createdPin] }
        ),
      };
      const msg = `Menandai titik "${cleanLabel}" di denah`;
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'DELETE_PIN': {
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id !== op.assetId
            ? a
            : { ...a, pins: (a.pins || []).filter((p) => p.id !== op.pinId) }
        ),
      };
      const msg = 'Menghapus pin dari denah';
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'ADD_ZONE': {
      const clean = op.label.trim().slice(0, 140);
      if (!clean) return { ok: false, status: 400, code: 'EMPTY', error: 'Isi cek zona wajib diisi.' };
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id !== op.assetId
            ? a
            : {
                ...a,
                zoneChecklist: [
                  ...(a.zoneChecklist || []),
                  { id: makeCommitteeId('zn'), label: clean, checked: false },
                ],
              }
        ),
      };
      const msg = `Menambah cek zona "${clean}"`;
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'TOGGLE_ZONE': {
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id !== op.assetId
            ? a
            : {
                ...a,
                zoneChecklist: (a.zoneChecklist || []).map((z) =>
                  z.id === op.zoneId ? { ...z, checked: op.checked } : z
                ),
              }
        ),
      };
      const msg = op.checked ? 'Menandai zona venue siap ✓' : 'Membuka kembali cek zona';
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'DELETE_ZONE': {
      const next: CommitteeHubConfig = {
        ...hub,
        venueAssets: hub.venueAssets.map((a) =>
          a.id !== op.assetId
            ? a
            : {
                ...a,
                zoneChecklist: (a.zoneChecklist || []).filter((z) => z.id !== op.zoneId),
              }
        ),
      };
      const msg = 'Menghapus item cek zona';
      return { ok: true, hub: withActivity(next, ctx, 'venue', msg), summary: msg };
    }

    case 'UPSERT_SCRIPT': {
      const cleanTitle = op.script.title.trim().slice(0, 140);
      if (!cleanTitle) return { ok: false, status: 400, code: 'EMPTY', error: 'Judul naskah wajib diisi.' };
      const existing = op.script.id
        ? hub.scripts.find((s) => s.id === op.script.id)
        : undefined;
      const next: CommitteeHubConfig = existing
        ? {
            ...hub,
            scripts: hub.scripts.map((s) =>
              s.id === existing.id
                ? {
                    ...s,
                    title: cleanTitle,
                    sessionLabel: op.script.sessionLabel ?? s.sessionLabel,
                    status: op.script.status ?? s.status,
                    content: op.script.content ?? s.content,
                    updatedBy: ctx.actorName,
                    updatedAt: nowIso,
                  }
                : s
            ),
          }
        : {
            ...hub,
            scripts: [
              ...hub.scripts,
              {
                id: op.script.id || makeCommitteeId('scr'),
                title: cleanTitle,
                sessionLabel: (op.script.sessionLabel || '').trim(),
                status: op.script.status || 'DRAFT',
                content:
                  op.script.content ??
                  '[CUE: Siapkan mic & musik pengiring]\n\nTulis naskah bacaan di sini...',
                updatedBy: ctx.actorName,
                updatedAt: nowIso,
              },
            ],
          };
      const msg = existing
        ? `Menyimpan naskah "${cleanTitle}" (${op.script.status || existing.status})`
        : `Membuat naskah baru "${cleanTitle}"`;
      return { ok: true, hub: withActivity(next, ctx, 'scripts', msg), summary: msg };
    }

    case 'DELETE_SCRIPT': {
      const next: CommitteeHubConfig = {
        ...hub,
        scripts: hub.scripts.filter((s) => s.id !== op.scriptId),
      };
      const msg = 'Menghapus dokumen naskah MC';
      return { ok: true, hub: withActivity(next, ctx, 'scripts', msg), summary: msg };
    }

    case 'UPSERT_PRONUNCIATION': {
      const cleanRole = op.item.roleLabel.trim().slice(0, 80);
      const cleanFull = op.item.fullNameAndTitle.trim().slice(0, 160);
      if (!cleanRole || !cleanFull) {
        return { ok: false, status: 400, code: 'EMPTY', error: 'Peran & nama lengkap wajib diisi.' };
      }
      const existing = op.item.id
        ? hub.pronunciations.find((p) => p.id === op.item.id)
        : undefined;
      const next: CommitteeHubConfig = existing
        ? {
            ...hub,
            pronunciations: hub.pronunciations.map((p) =>
              p.id === existing.id
                ? {
                    ...p,
                    roleLabel: cleanRole,
                    fullNameAndTitle: cleanFull,
                    pronunciationNote: (op.item.pronunciationNote ?? '').trim().slice(0, 200),
                  }
                : p
            ),
          }
        : {
            ...hub,
            pronunciations: [
              ...hub.pronunciations,
              {
                id: op.item.id || makeCommitteeId('pro'),
                roleLabel: cleanRole,
                fullNameAndTitle: cleanFull,
                pronunciationNote: (op.item.pronunciationNote || '').trim().slice(0, 200),
              },
            ],
          };
      const msg = `Memperbarui cek nama "${cleanRole}"`;
      return { ok: true, hub: withActivity(next, ctx, 'scripts', msg), summary: msg };
    }

    case 'DELETE_PRONUNCIATION': {
      const next: CommitteeHubConfig = {
        ...hub,
        pronunciations: hub.pronunciations.filter((p) => p.id !== op.itemId),
      };
      const msg = 'Menghapus baris cek pelafalan nama';
      return { ok: true, hub: withActivity(next, ctx, 'scripts', msg), summary: msg };
    }

    case 'ADD_ANNOUNCEMENT': {
      const cleanTitle = op.title.trim().slice(0, 120) || 'Info Panitia';
      const cleanBody = op.body.trim().slice(0, 800);
      if (!cleanBody && !op.title.trim()) {
        return { ok: false, status: 400, code: 'EMPTY', error: 'Isi pengumuman tidak boleh kosong.' };
      }
      const ann: CommitteeAnnouncement = {
        id: makeCommitteeId('ann'),
        title: cleanTitle,
        body: cleanBody,
        pinned: op.pinned !== false,
        author: ctx.actorName,
        createdAt: nowIso,
        ackBy: [ctx.actorName],
      };
      const next: CommitteeHubConfig = {
        ...hub,
        announcements: [ann, ...hub.announcements].slice(0, 50),
      };
      const msg = `Memposting briefing "${cleanTitle}"`;
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'DELETE_ANNOUNCEMENT': {
      const next: CommitteeHubConfig = {
        ...hub,
        announcements: hub.announcements.filter((a) => a.id !== op.announcementId),
      };
      const msg = 'Menghapus pengumuman briefing';
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'ACK_ANNOUNCEMENT': {
      const next: CommitteeHubConfig = {
        ...hub,
        announcements: hub.announcements.map((a) => {
          if (a.id !== op.announcementId) return a;
          const prev = Array.isArray(a.ackBy) ? a.ackBy : [];
          if (prev.some((n) => n.toLowerCase() === ctx.actorName.toLowerCase())) {
            return a;
          }
          return { ...a, ackBy: [...prev, ctx.actorName].slice(0, 120) };
        }),
      };
      return {
        ok: true,
        hub: {
          ...next,
          revision: (typeof next.revision === 'number' ? next.revision : 1) + 1,
          updatedAt: nowIso,
        },
        summary: 'Menandai pengumuman sudah dibaca',
      };
    }

    case 'ADD_MEETING_NOTE': {
      const cleanDate = op.dateLabel.trim().slice(0, 100) || 'Notulensi Rapat';
      const cleanSum = op.summary.trim().slice(0, 800);
      if (!cleanSum && !op.dateLabel.trim()) {
        return { ok: false, status: 400, code: 'EMPTY', error: 'Ringkasan rapat wajib diisi.' };
      }
      const note: CommitteeMeetingNote = {
        id: makeCommitteeId('mtg'),
        dateLabel: cleanDate,
        summary: cleanSum,
        actionItems: [],
        updatedBy: ctx.actorName,
        updatedAt: nowIso,
      };
      const next: CommitteeHubConfig = {
        ...hub,
        meetingNotes: [note, ...hub.meetingNotes].slice(0, 30),
      };
      const msg = `Menambahkan notulen "${cleanDate}"`;
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'DELETE_MEETING_NOTE': {
      const next: CommitteeHubConfig = {
        ...hub,
        meetingNotes: hub.meetingNotes.filter((m) => m.id !== op.noteId),
      };
      const msg = 'Menghapus catatan rapat';
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'ADD_ACTION_ITEM': {
      const cleanTask = op.task.trim().slice(0, 180);
      if (!cleanTask) return { ok: false, status: 400, code: 'EMPTY', error: 'Isi tindak lanjut wajib diisi.' };
      const next: CommitteeHubConfig = {
        ...hub,
        meetingNotes: hub.meetingNotes.map((m) =>
          m.id !== op.noteId
            ? m
            : {
                ...m,
                actionItems: [
                  ...(m.actionItems || []),
                  {
                    id: makeCommitteeId('act'),
                    task: cleanTask,
                    pic: (op.pic || 'Panitia').trim().slice(0, 60),
                    done: false,
                  },
                ],
              }
        ),
      };
      const msg = `Menambah tindak lanjut "${cleanTask}"`;
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'TOGGLE_ACTION_ITEM': {
      const next: CommitteeHubConfig = {
        ...hub,
        meetingNotes: hub.meetingNotes.map((m) =>
          m.id !== op.noteId
            ? m
            : {
                ...m,
                actionItems: (m.actionItems || []).map((a) =>
                  a.id === op.actionId ? { ...a, done: op.done } : a
                ),
              }
        ),
      };
      const msg = op.done ? 'Menyelesaikan tindak lanjut rapat ✓' : 'Membuka kembali tindak lanjut';
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'DELETE_ACTION_ITEM': {
      const next: CommitteeHubConfig = {
        ...hub,
        meetingNotes: hub.meetingNotes.map((m) =>
          m.id !== op.noteId
            ? m
            : {
                ...m,
                actionItems: (m.actionItems || []).filter((a) => a.id !== op.actionId),
              }
        ),
      };
      const msg = 'Menghapus item tindak lanjut';
      return { ok: true, hub: withActivity(next, ctx, 'briefing', msg), summary: msg };
    }

    case 'ADD_COMMENT': {
      const cleanMsg = op.message.trim().slice(0, 600);
      if (!cleanMsg) {
        return { ok: false, status: 400, code: 'EMPTY_COMMENT', error: 'Isi masukan tidak boleh kosong.' };
      }
      const next: CommitteeHubConfig = {
        ...hub,
        comments: [
          {
            id: makeCommitteeId('cmt'),
            targetType: op.targetType || 'GENERAL',
            targetId: op.targetId,
            author: ctx.actorName,
            message: cleanMsg,
            status: 'OPEN' as const,
            createdAt: nowIso,
          },
          ...(hub.comments || []),
        ].slice(0, 200),
      };
      const msg = `Kirim masukan di ${op.targetType}`;
      return { ok: true, hub: withActivity(next, ctx, 'discussion', msg), summary: msg };
    }

    case 'TOGGLE_COMMENT_STATUS': {
      const next: CommitteeHubConfig = {
        ...hub,
        comments: hub.comments.map((c) =>
          c.id !== op.commentId
            ? c
            : { ...c, status: c.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED' }
        ),
      };
      const msg = 'Memperbarui status komentar panitia';
      return { ok: true, hub: withActivity(next, ctx, 'discussion', msg), summary: msg };
    }

    case 'DELETE_COMMENT': {
      const next: CommitteeHubConfig = {
        ...hub,
        comments: hub.comments.filter((c) => c.id !== op.commentId),
      };
      const msg = 'Menghapus komentar';
      return { ok: true, hub: withActivity(next, ctx, 'discussion', msg), summary: msg };
    }
  }
}
