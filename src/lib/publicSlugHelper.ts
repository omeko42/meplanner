import type { WeddingGuest, WeddingSettings } from '@/types';

const RESERVED_PUBLIC_SLUGS = new Set([
  'login',
  'reset-password',
  'privacy',
  'terms',
  'admin',
  'auth',
  'google-oauth-popup',
  'manifest',
  'manifest.webmanifest',
  'api',
  'media',
  'sfx',
  'wa',
  'icon',
  'apple-icon',
  'favicon',
  'demo',
  'catalog',
  'katalog',
  'pricing',
  'paket',
]);

export function normalizePublicSlug(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  if (cleaned.length < 3) return '';
  if (RESERVED_PUBLIC_SLUGS.has(cleaned)) return '';
  return cleaned;
}

export function resolveWorkspacePublicSlug(
  clientId: string,
  settings?: Partial<WeddingSettings> | null
): string {
  const explicit = normalizePublicSlug(settings?.publicSlug);
  if (explicit) return explicit;

  const isSingleHost =
    settings?.showSecondProfile === false ||
    !settings?.brideNickname?.trim() ||
    settings.brideNickname.trim() === '-';

  if (isSingleHost) {
    const candidate = normalizePublicSlug(
      settings?.groomNickname || settings?.siteTitle || clientId
    );
    if (candidate) return candidate;
  } else {
    const groom = (settings?.groomNickname || '').trim();
    const bride = (settings?.brideNickname || '').trim();
    const combined = normalizePublicSlug(
      groom && bride ? `${groom}-${bride}` : settings?.siteTitle || clientId
    );
    if (combined) return combined;
  }

  return normalizePublicSlug(clientId) || 'undangan-acara';
}

export function matchWorkspaceByPublicSlug<
  T extends { clientId: string; settings: Partial<WeddingSettings> }
>(
  rawSegment: string,
  workspaces: T[]
): { workspace: T; slug: string } | null {
  const target = normalizePublicSlug(rawSegment);
  if (!target) return null;

  // 1. Explicit custom publicSlug configured in settings wins first
  for (const ws of workspaces) {
    const explicit = normalizePublicSlug(ws.settings?.publicSlug);
    if (explicit && explicit === target) {
      return { workspace: ws, slug: explicit };
    }
  }

  // 2. Derived default slug (e.g. "agung-selo" for Agung & Selo)
  for (const ws of workspaces) {
    const derived = resolveWorkspacePublicSlug(ws.clientId, ws.settings);
    if (derived && derived === target) {
      return { workspace: ws, slug: derived };
    }
  }

  return null;
}

export function isGlobalVirtualGuest(
  guest?: { id?: string | null; invitationCode?: string | null } | null
): boolean {
  if (!guest) return false;
  return Boolean(
    (guest.id && guest.id.startsWith('__global__')) ||
      (guest.invitationCode && guest.invitationCode.toUpperCase() === 'GLOBAL')
  );
}

/**
 * Creates a clean virtual GROUP guest object for a workspace's global/status share link
 * (e.g. https://meplan.biz.id/agung-selo). Never stored in `state.guests` so catering
 * headcount & guest list metrics stay 100% accurate, while RSVP & Digital Gift forms
 * stay unlocked like an Undangan Grup so every visitor enters their own personal name.
 */
export function buildGlobalVirtualGuest(
  clientId: string,
  customGreeting?: string | null
): WeddingGuest {
  const nowIso = new Date().toISOString();
  return {
    id: `__global__${clientId}`,
    invitationCode: 'GLOBAL',
    invitationToken: '',
    guestName: (customGreeting || '').trim(),
    invitationScope: 'GROUP',
    guestType: 'Teman/Sahabat',
    side: 'Bersama',
    institution: 'di Tempat',
    invitationFormat: 'Online',
    priority: 'P3 - Reguler',
    cardQty: 0,
    pax: 1,
    confirmedPax: 0,
    phone: '',
    address: '',
    deliveryStatus: 'Sudah Diterima',
    rsvpStatus: 'Belum Konfirmasi',
    attendanceStatus: 'Belum Dicek',
    notes: 'Tautan Undangan Global (Status WA / Media Sosial)',
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedBy: 'System',
  };
}
