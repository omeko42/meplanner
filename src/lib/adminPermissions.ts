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
  settingsContent: true,
  settingsTheme: true,
  settingsSchedule: true,
  settingsDatabase: true,
  workspaceAdmin: true,
};

/**
 * Clean starting point when creating a custom team account:
 * Every menu starts locked (unchecked) until the client explicitly checks
 * which menus this person is allowed to open.
 */
export const EMPTY_CUSTOM_PERMISSIONS: AdminUserPermissions = {
  checklist: false,
  finance: false,
  guests: 'NONE',
  committee: false,
  committeeScopes: [],
  invitationSettings: false,
  settingsContent: false,
  settingsTheme: false,
  settingsSchedule: false,
  settingsDatabase: false,
  workspaceAdmin: false,
};

/**
 * Safe fallback for legacy PANITIA accounts created before per-menu checkboxes existed:
 * Checklist + Guests + Ruang Panitia, NO finance, NO settings, NO workspaceAdmin.
 */
export const DEFAULT_LEGACY_PANITIA_PERMISSIONS: AdminUserPermissions = {
  checklist: true,
  finance: false,
  guests: 'MANAGE',
  committee: true,
  committeeScopes: [...ALL_COMMITTEE_SCOPES],
  invitationSettings: false,
  settingsContent: false,
  settingsTheme: false,
  settingsSchedule: false,
  settingsDatabase: false,
  workspaceAdmin: false,
};

export function sanitizeAdminUserPermissions(
  raw?: Partial<AdminUserPermissions> | null
): AdminUserPermissions {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LEGACY_PANITIA_PERMISSIONS };
  }
  const guestVal: GuestAccessLevel =
    raw.guests === 'NONE' || raw.guests === 'CHECKIN_ONLY' || raw.guests === 'MANAGE'
      ? raw.guests
      : 'NONE';

  const committeeEnabled = Boolean(raw.committee);
  const validScopes = committeeEnabled
    ? Array.isArray(raw.committeeScopes)
      ? raw.committeeScopes.filter((s): s is CommitteePermissionScope =>
          ALL_COMMITTEE_SCOPES.includes(s as CommitteePermissionScope)
        )
      : [...ALL_COMMITTEE_SCOPES]
    : [];

  // Per-sub-menu Pengaturan flags: if any individual flag was sent, honor them explicitly;
  // otherwise inherit from legacy aggregate `invitationSettings`.
  const hasExplicitSubSettings =
    raw.settingsContent !== undefined ||
    raw.settingsTheme !== undefined ||
    raw.settingsSchedule !== undefined;
  const legacyInv = Boolean(raw.invitationSettings);
  const settingsContent = hasExplicitSubSettings
    ? Boolean(raw.settingsContent)
    : legacyInv;
  const settingsTheme = hasExplicitSubSettings
    ? Boolean(raw.settingsTheme)
    : legacyInv;
  const settingsSchedule = hasExplicitSubSettings
    ? Boolean(raw.settingsSchedule)
    : legacyInv;
  const settingsDatabase =
    raw.settingsDatabase !== undefined
      ? Boolean(raw.settingsDatabase)
      : Boolean(raw.workspaceAdmin);

  return {
    checklist: Boolean(raw.checklist),
    finance: Boolean(raw.finance),
    guests: guestVal,
    committee: committeeEnabled,
    committeeScopes: Array.from(new Set(validScopes)),
    invitationSettings: settingsContent || settingsTheme || settingsSchedule,
    settingsContent,
    settingsTheme,
    settingsSchedule,
    settingsDatabase,
    workspaceAdmin: Boolean(raw.workspaceAdmin),
  };
}

/**
 * Resolves effective per-menu permissions for any AdminUser.
 * Owner / Superadmin / Default Family accounts hold full access;
 * Custom team accounts strictly follow whichever menus the client checked.
 */
export function resolveUserPermissions(
  user?: Pick<AdminUser, 'role' | 'isDefaultUser' | 'permissions'> | null
): AdminUserPermissions {
  if (!user) {
    return { ...EMPTY_CUSTOM_PERMISSIONS };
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
 * True if user is allowed to manage custom team accounts & Ruang Panitia access passes
 * inside their active client workspace.
 */
export function canManageWorkspaceTeam(
  user?: Pick<AdminUser, 'role' | 'isDefaultUser' | 'permissions'> | null
): boolean {
  if (!user) return false;
  return resolveUserPermissions(user).workspaceAdmin;
}

/**
 * Builds concise Indonesian badges listing the exact menus checked for this account.
 */
export function formatPermissionBadges(
  perms: AdminUserPermissions
): Array<{ label: string; tone: 'gold' | 'emerald' | 'sky' | 'amber' | 'stone' }> {
  const out: Array<{ label: string; tone: 'gold' | 'emerald' | 'sky' | 'amber' | 'stone' }> = [];
  if (perms.workspaceAdmin) out.push({ label: 'Kelola Tim & Akses', tone: 'gold' });
  if (perms.finance) out.push({ label: 'Anggaran', tone: 'emerald' });
  if (perms.guests === 'MANAGE') out.push({ label: 'Tamu (Penuh)', tone: 'sky' });
  else if (perms.guests === 'CHECKIN_ONLY') out.push({ label: 'Tamu (QR Only)', tone: 'sky' });
  if (perms.checklist) out.push({ label: 'Checklist', tone: 'stone' });
  if (perms.committee) {
    const scLen = perms.committeeScopes?.length ?? 0;
    out.push({
      label:
        scLen === 0
          ? 'Ruang Panitia (Baca)'
          : scLen >= ALL_COMMITTEE_SCOPES.length
            ? 'Ruang Panitia (Penuh)'
            : `Ruang Panitia (${scLen} tab)`,
      tone: 'amber',
    });
  }
  if (perms.settingsContent && perms.settingsTheme && perms.settingsSchedule) {
    out.push({ label: 'Undangan, Tema & Jadwal', tone: 'amber' });
  } else {
    if (perms.settingsContent) out.push({ label: 'Konten Undangan', tone: 'amber' });
    if (perms.settingsTheme) out.push({ label: 'Tema & Musik', tone: 'amber' });
    if (perms.settingsSchedule) out.push({ label: 'Jadwal Acara', tone: 'amber' });
  }
  if (perms.settingsDatabase) out.push({ label: 'Database & Export', tone: 'stone' });
  if (out.length === 0) {
    out.push({ label: 'Ringkasan Saja (Belum Ada Menu)', tone: 'stone' });
  }
  return out;
}
