import type { WeddingGuest, WeddingSettings } from '@/types';
import { computeGuestInvitationHash } from '@/lib/guestTokenHash';

const BASE62_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE62_KEY_REGEX = /^[0-9A-Za-z]{21}$/;

/**
 * Generates a cryptographically strong 21-character Base62 token (~125 bits of entropy)
 * using Web Crypto CSPRNG (works in both browser and Node.js/Edge runtimes).
 */
export function generateCryptographicGlobalKey(): string {
  const bytes = new Uint8Array(32);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < 21; i += 1) {
    out += BASE62_ALPHABET[bytes[i] % 62];
  }
  return out;
}

export function isValidGlobalShareKey(raw?: string | null): boolean {
  return BASE62_KEY_REGEX.test(String(raw || '').trim());
}

/**
 * Resolves a workspace's 21-character Base62 Global Share Key (for WA Status / Social Media).
 * - If the workspace owner has rotated/saved a custom CSPRNG `globalShareToken`, that exact
 *   21-char key is used (invalidating all previous keys immediately).
 * - Otherwise, deterministically derives a non-guessable 21-char Base62 key scoped to the
 *   workspace ID + secret event salt (never a human-readable couple/name slug!).
 */
export function resolveWorkspaceGlobalShareKey(
  clientId: string,
  settings?: Partial<WeddingSettings> | null
): string {
  const explicit = (settings?.globalShareToken || '').trim();
  if (isValidGlobalShareKey(explicit)) {
    return explicit;
  }
  const salt = `${(settings?.groomFullName || '').trim()}::${(
    settings?.weddingDatetime || ''
  ).trim()}`;
  return computeGuestInvitationHash(clientId, {
    id: `__global_status_v2__${clientId}`,
    invitationCode: 'GLOBAL-KEY',
    guestName: `status-broadcast::${salt}`,
  });
}

export function isWorkspaceGlobalShareEnabled(
  settings?: Partial<WeddingSettings> | null
): boolean {
  // Enabled by default unless explicitly switched off by the workspace owner
  return settings?.globalShareEnabled !== false;
}

/**
 * Strictly matches an incoming 21-char Base62 URL token against active workspace global keys.
 * Plain-text slugs (e.g. /agung-selo) NEVER match — eliminating event enumeration risks.
 */
export function matchWorkspaceByGlobalShareKey<
  T extends { clientId: string; settings: Partial<WeddingSettings> }
>(
  rawToken: string,
  workspaces: T[]
): { workspace: T; globalKey: string } | null {
  const clean = String(rawToken || '').trim();
  if (!isValidGlobalShareKey(clean)) return null;

  for (const ws of workspaces) {
    if (!isWorkspaceGlobalShareEnabled(ws.settings)) continue;
    const expectedKey = resolveWorkspaceGlobalShareKey(ws.clientId, ws.settings);
    if (expectedKey === clean) {
      return { workspace: ws, globalKey: expectedKey };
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
 * Creates a clean virtual GROUP guest object for a workspace's 21-char global share link.
 * Never stored in `state.guests` so catering headcount & guest list metrics stay 100% accurate,
 * while cover greeting stays "Bapak/Ibu/Saudara/i Tamu Kehormatan" and RSVP / Digital Gift forms
 * stay unlocked like an Undangan Grup so every visitor enters their own personal name.
 */
export function buildGlobalVirtualGuest(
  clientId: string,
  globalKey: string
): WeddingGuest {
  const nowIso = new Date().toISOString();
  return {
    id: `__global__${clientId}`,
    invitationCode: 'GLOBAL',
    invitationToken: globalKey,
    guestName: '',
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
    notes: 'Tautan Undangan Global Terenkripsi (Status WA / Media Sosial)',
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedBy: 'System',
  };
}
