import crypto from 'crypto';
import { AUTH_SECRET, assertServerOnly } from '@/lib/env';
import { normalizeCommitteePin } from '@/lib/committeeHub';
import type {
  ClientWorkspaceData,
  CommitteeHubConfig,
  WeddingDatabaseSchema,
  WeddingSettings,
} from '@/types';

const ENC_PREFIX = 'enc:v1:';
const IV_LENGTH = 12; // 96-bit GCM nonce

function derivePinKey(): Buffer {
  assertServerOnly('committeeCrypto');
  return crypto
    .createHash('sha256')
    .update(`meplan-committee-pin-aes256gcm-v1::${AUTH_SECRET}`)
    .digest();
}

export function isEncryptedCommitteePin(value?: string | null): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

/**
 * Encrypts a committee PIN using authenticated AES-256-GCM.
 * Idempotent: already-encrypted `enc:v1:...` strings are returned unchanged.
 */
export function encryptCommitteePin(rawPin?: string | null): string {
  const trimmed = String(rawPin || '').trim();
  if (!trimmed) return '';
  if (isEncryptedCommitteePin(trimmed)) return trimmed;

  const normalized = normalizeCommitteePin(trimmed);
  if (!normalized) return '';

  const key = derivePinKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(normalized, 'utf-8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64url')}.${authTag.toString(
    'base64url'
  )}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts an `enc:v1:...` AES-256-GCM committee PIN back to its normalized value.
 * Gracefully handles legacy plaintext values during zero-downtime migration.
 */
export function decryptCommitteePin(storedPin?: string | null): string {
  const trimmed = String(storedPin || '').trim();
  if (!trimmed) return '';
  if (!isEncryptedCommitteePin(trimmed)) {
    return normalizeCommitteePin(trimmed);
  }

  const body = trimmed.slice(ENC_PREFIX.length);
  const parts = body.split('.');
  if (parts.length !== 3) return '';

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');
    const key = derivePinKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf-8');
    return normalizeCommitteePin(decrypted);
  } catch {
    return '';
  }
}

function transformHubPin(
  hub: CommitteeHubConfig | undefined,
  mode: 'ENCRYPT' | 'DECRYPT' | 'STRIP',
  fallbackExistingHub?: CommitteeHubConfig
): CommitteeHubConfig | undefined {
  if (!hub || !hub.access) return hub;
  const currentPin = hub.access.pinCode;
  const fallbackMasterPin = fallbackExistingHub?.access?.pinCode;

  let nextPin = currentPin || '';
  if (mode === 'STRIP') {
    nextPin = '';
  } else if (mode === 'ENCRYPT') {
    const effective = (currentPin || '').trim() || (fallbackMasterPin || '').trim();
    nextPin = effective ? encryptCommitteePin(effective) : '';
  } else if (mode === 'DECRYPT') {
    nextPin = currentPin ? decryptCommitteePin(currentPin) : '';
  }

  const existingPassMap = new Map(
    (fallbackExistingHub?.accessPasses || []).map((p) => [p.id, p.pinCode])
  );
  const nextPasses = Array.isArray(hub.accessPasses)
    ? hub.accessPasses.map((p) => {
        const curPassPin = p.pinCode || '';
        const fbPassPin = existingPassMap.get(p.id) || '';
        let outPassPin = curPassPin;
        if (mode === 'STRIP') {
          outPassPin = '';
        } else if (mode === 'ENCRYPT') {
          const eff = curPassPin.trim() || fbPassPin.trim();
          outPassPin = eff ? encryptCommitteePin(eff) : '';
        } else if (mode === 'DECRYPT') {
          outPassPin = curPassPin ? decryptCommitteePin(curPassPin) : '';
        }
        return {
          ...p,
          pinCode: outPassPin,
        };
      })
    : undefined;

  return {
    ...hub,
    access: {
      ...hub.access,
      pinCode: nextPin,
    },
    ...(nextPasses !== undefined ? { accessPasses: nextPasses } : {}),
  };
}

function transformSettingsCommitteePins(
  settings: WeddingSettings,
  mode: 'ENCRYPT' | 'DECRYPT' | 'STRIP',
  existingSettings?: Partial<WeddingSettings>
): WeddingSettings {
  const nextSettings: WeddingSettings = { ...settings };

  if (nextSettings.committeeHub) {
    nextSettings.committeeHub = transformHubPin(
      nextSettings.committeeHub,
      mode,
      existingSettings?.committeeHub
    );
  }

  if (nextSettings.clientWorkspaces && typeof nextSettings.clientWorkspaces === 'object') {
    const nextWsMap: Record<string, ClientWorkspaceData> = {};
    for (const [cid, ws] of Object.entries(nextSettings.clientWorkspaces)) {
      if (!ws) continue;
      if (ws.settings?.committeeHub) {
        nextWsMap[cid] = {
          ...ws,
          settings: {
            ...ws.settings,
            committeeHub: transformHubPin(
              ws.settings.committeeHub,
              mode,
              existingSettings?.clientWorkspaces?.[cid]?.settings?.committeeHub
            ),
          },
        };
      } else {
        nextWsMap[cid] = ws;
      }
    }
    nextSettings.clientWorkspaces = nextWsMap;
  }

  return nextSettings;
}

/**
 * Encrypts all Ruang Panitia PINs across primary & multi-client workspaces
 * before persisting to Supabase or disk. Preserves existing encrypted PINs
 * if an incoming payload has an empty PIN (e.g. from a PANITIA role sync).
 */
export function encryptCommitteePinsInDatabase(
  state: WeddingDatabaseSchema,
  existingState?: Partial<WeddingDatabaseSchema>
): WeddingDatabaseSchema {
  if (!state?.settings) return state;
  return {
    ...state,
    settings: transformSettingsCommitteePins(
      state.settings,
      'ENCRYPT',
      existingState?.settings
    ),
  };
}

/**
 * Prepares committee PINs for an authenticated Admin HTTP response:
 *  - Owner / Mempelai / Keluarga / Superadmin -> decrypted PIN (for Copy WA & PIN box)
 *  - PANITIA role -> stripped to '' so PANITIA logins cannot read or alter the PIN
 */
export function projectCommitteePinsForAdminResponse(
  state: WeddingDatabaseSchema,
  isPanitiaRole: boolean
): WeddingDatabaseSchema {
  if (!state?.settings) return state;
  return {
    ...state,
    settings: transformSettingsCommitteePins(
      state.settings,
      isPanitiaRole ? 'STRIP' : 'DECRYPT'
    ),
  };
}
