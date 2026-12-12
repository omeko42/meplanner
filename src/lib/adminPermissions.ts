import type {
  AdminUser,
  AdminUserPermissions,
  CommitteePermissionScope,
  GuestAccessLevel,
} from '@/types';
import { ALL_COMMITTEE_SCOPES } from '@/lib/committeeHub';

export const FULL_OWNER_PERMISSIONS: AdminUserPermissions = {
  checklist: true,
  finance: true,
  guests: 'MANAGE',
  committee: true,
  committeeScopes: [...ALL_COMMITTEE_SCOPES],
  invitationSettings: true,
  workspaceAdmin: true,
};

/**
 * Safe default for legacy PANITIA accounts created before granular permissions existed:
 * Checklist + Guests + Ruang Panitia, NO finance, NO invitationSettings, NO workspaceAdmin.
 */
export const DEFAULT_LEGACY_PANITIA_PERMISSIONS: AdminUserPermissions = {
  checklist: true,
  finance: false,
  guests: 'MANAGE',
  committee: true,
  committeeScopes: [...ALL_COMMITTEE_SCOPES],
  invitationSettings: false,
  workspaceAdmin: false,
};

export interface TeamRolePreset {
  id: string;
  label: string;
  defaultUsername: string;
  defaultName: string;
  defaultJabatan: string;
  summary: string;
  permissions: AdminUserPermissions;
}

export const TEAM_ROLE_PRESETS: TeamRolePreset[] = [
  {
    id: 'workspace_it_admin',
    label: 'IT / Admin Klien',
    defaultUsername: 'admin_it',
    defaultName: 'Admin IT Klien',
    defaultJabatan: 'Admin Ruang Kerja Klien (IT / EO)',
    summary:
      'Kendali penuh khusus di ruang kerja klien ini (konten, tamu, rundown, kelola tim) — tidak bisa sentuh klien lain atau Superadmin.',
    permissions: {
      checklist: true,
      finance: false,
      guests: 'MANAGE',
      committee: true,
      committeeScopes: [...ALL_COMMITTEE_SCOPES],
      invitationSettings: true,
      workspaceAdmin: true,
    },
  },
  {
    id: 'bendahara',
    label: 'Bendahara / Keuangan',
    defaultUsername: 'bendahara',
    defaultName: 'Panitia Keuangan',
    defaultJabatan: 'Bendahara & Rekap Anggaran',
    summary: 'Boleh buka & merekap seluruh Anggaran, Vendor, dan Amplop Digital.',
    permissions: {
      checklist: true,
      finance: true,
      guests: 'NONE',
      committee: true,
      committeeScopes: ['briefing'],
      invitationSettings: false,
      workspaceAdmin: false,
    },
  },
  {
    id: 'tim_tamu',
    label: 'Tim Daftar Tamu & WA',
    defaultUsername: 'tim_tamu',
    defaultName: 'Koordinator Daftar Tamu',
    defaultJabatan: 'Manajemen Tamu, Undangan WA & RSVP',
    summary: 'Kelola penuh daftar tamu, kuota pax, kirim undangan WA & scan QR (tanpa lihat keuangan).',
    permissions: {
      checklist: true,
      finance: false,
      guests: 'MANAGE',
      committee: true,
      committeeScopes: ['rundown', 'divisions'],
      invitationSettings: false,
      workspaceAdmin: false,
    },
  },
  {
    id: 'penerima_tamu_qr',
    label: 'Penerima Tamu (QR Only)',
    defaultUsername: 'checkin_qr',
    defaultName: 'Meja Penerima Tamu',
    defaultJabatan: 'Scanner QR Check-In Hari-H',
    summary: 'Hanya lihat daftar tamu & tandai Check-In QR hadir di lokasi — tidak bisa tambah/hapus tamu.',
    permissions: {
      checklist: false,
      finance: false,
      guests: 'CHECKIN_ONLY',
      committee: true,
      committeeScopes: [],
      invitationSettings: false,
      workspaceAdmin: false,
    },
  },
  {
    id: 'acara_wo',
    label: 'Koordinator Acara / WO',
    defaultUsername: 'tim_wo',
    defaultName: 'Koordinator Acara / WO',
    defaultJabatan: 'Stage Manager & Rundown',
    summary: 'Kelola Ruang Panitia (Rundown, Tim, Denah, Skrip MC) & Checklist (tanpa keuangan).',
    permissions: {
      checklist: true,
      finance: false,
      guests: 'CHECKIN_ONLY',
      committee: true,
      committeeScopes: [...ALL_COMMITTEE_SCOPES],
      invitationSettings: false,
      workspaceAdmin: false,
    },
  },
  {
    id: 'editor_undangan',
    label: 'Editor Konten Undangan',
    defaultUsername: 'editor_konten',
    defaultName: 'Editor Tema & Foto',
    defaultJabatan: 'Pengelola Konten & Galeri Undangan',
    summary: 'Boleh atur tema, foto galeri, musik & jadwal undangan (tanpa lihat keuangan atau daftar tamu).',
    permissions: {
      checklist: false,
      finance: false,
      guests: 'NONE',
      committee: true,
      committeeScopes: ['venue', 'scripts'],
      invitationSettings: true,
      workspaceAdmin: false,
    },
  },
];

export function sanitizeAdminUserPermissions(
  raw?: Partial<AdminUserPermissions> | null
): AdminUserPermissions {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LEGACY_PANITIA_PERMISSIONS };
  }
  const guestVal: GuestAccessLevel =
    raw.guests === 'NONE' || raw.guests === 'CHECKIN_ONLY' || raw.guests === 'MANAGE'
      ? raw.guests
      : 'MANAGE';
  const validScopes = Array.isArray(raw.committeeScopes)
    ? raw.committeeScopes.filter((s): s is CommitteePermissionScope =>
        ALL_COMMITTEE_SCOPES.includes(s as CommitteePermissionScope)
      )
    : raw.committee !== false
      ? [...ALL_COMMITTEE_SCOPES]
      : [];

  return {
    checklist: Boolean(raw.checklist),
    finance: Boolean(raw.finance),
    guests: guestVal,
    committee: raw.committee !== false,
    committeeScopes: Array.from(new Set(validScopes)),
    invitationSettings: Boolean(raw.invitationSettings),
    workspaceAdmin: Boolean(raw.workspaceAdmin),
  };
}

/**
 * Resolves effective permissions for any AdminUser (Owner, Superadmin, Mempelai, Keluarga, or delegated Panitia/IT).
 */
export function resolveUserPermissions(
  user?: Pick<AdminUser, 'role' | 'isDefaultUser' | 'permissions'> | null
): AdminUserPermissions {
  if (!user) {
    return {
      checklist: false,
      finance: false,
      guests: 'NONE',
      committee: false,
      committeeScopes: [],
      invitationSettings: false,
      workspaceAdmin: false,
    };
  }
  const isOwnerRole =
    user.role === 'SUPERADMIN' ||
    Boolean(user.isDefaultUser) ||
    user.role === 'MEMPELAI_PRIA' ||
    user.role === 'MEMPELAI_WANITA' ||
    user.role === 'KELUARGA_PRIA' ||
    user.role === 'KELUARGA_WANITA';

  if (isOwnerRole) {
    return {
      ...FULL_OWNER_PERMISSIONS,
      committeeScopes: [...ALL_COMMITTEE_SCOPES],
    };
  }

  if (user.permissions && typeof user.permissions === 'object') {
    return sanitizeAdminUserPermissions(user.permissions);
  }

  return {
    ...DEFAULT_LEGACY_PANITIA_PERMISSIONS,
    committeeScopes: [...ALL_COMMITTEE_SCOPES],
  };
}

/**
 * True if user can manage team accounts & Ruang Panitia access passes for their active client workspace.
 */
export function canManageWorkspaceTeam(
  user?: Pick<AdminUser, 'role' | 'isDefaultUser' | 'permissions'> | null
): boolean {
  if (!user) return false;
  return resolveUserPermissions(user).workspaceAdmin;
}

/**
 * Builds concise Indonesian badges describing an account's granted permissions.
 */
export function formatPermissionBadges(
  perms: AdminUserPermissions
): Array<{ label: string; tone: 'gold' | 'emerald' | 'sky' | 'amber' | 'stone' }> {
  const out: Array<{ label: string; tone: 'gold' | 'emerald' | 'sky' | 'amber' | 'stone' }> = [];
  if (perms.workspaceAdmin) out.push({ label: 'Admin Klien / IT', tone: 'gold' });
  if (perms.finance) out.push({ label: 'Keuangan & Anggaran', tone: 'emerald' });
  if (perms.guests === 'MANAGE') out.push({ label: 'Tamu (Penuh)', tone: 'sky' });
  else if (perms.guests === 'CHECKIN_ONLY') out.push({ label: 'Tamu (Check-In QR)', tone: 'sky' });
  if (perms.invitationSettings) out.push({ label: 'Konten Undangan', tone: 'amber' });
  if (perms.checklist) out.push({ label: 'Checklist', tone: 'stone' });
  if (perms.committee) {
    const scLen = perms.committeeScopes?.length ?? 0;
    out.push({
      label:
        scLen === 0
          ? 'Ruang Panitia (Baca)'
          : scLen >= ALL_COMMITTEE_SCOPES.length
            ? 'Ruang Panitia (Penuh)'
            : `Ruang Panitia (${scLen} modul)`,
      tone: 'amber',
    });
  }
  return out;
}
