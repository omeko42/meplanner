import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { AUTH_SECRET, isProduction } from '@/lib/env';
import {
  ALL_COMMITTEE_SCOPES,
  buildCoupleOrEventLabel,
  ensureCommitteeHubConfig,
  ensureTeamJoinConfig,
  isValidCommitteeToken,
  normalizeCommitteePin,
} from '@/lib/committeeHub';
import { decryptCommitteePin } from '@/lib/committeeCrypto';
import type {
  BudgetVendorItem,
  CommitteeHubConfig,
  CommitteePermissionScope,
  WeddingDatabaseSchema,
  WeddingScheduleEvent,
  WeddingSettings,
} from '@/types';

export const COMMITTEE_SESSION_COOKIE = 'mep_committee_session';
export const ACTIVE_COMMITTEE_SESSION_COOKIE = isProduction
  ? `__Host-${COMMITTEE_SESSION_COOKIE}`
  : COMMITTEE_SESSION_COOKIE;
export const COMMITTEE_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days (immediately invalidated if PIN/pass rotates)

export interface CommitteeSessionPayload {
  iss: 'meplan-committee';
  clientId: string;
  passId: string; // 'master' or CommitteeAccessPass.id
  passLabel: string;
  shareToken: string;
  actorName: string;
  pinDigest: string;
  exp: number;
}

export interface CommitteeVendorContact {
  id: string;
  category: string;
  itemName: string;
  vendorName: string;
  vendorContact: string;
}

export interface CommitteePresenceItem {
  actorName: string;
  passLabel: string;
  activeTab: string;
  editingTargetKey?: string; // e.g. 'script:<id>' or 'rundown:<id>'
  lastSeenAt: number;
}

export interface ResolvedCommitteeWorkspace {
  clientId: string;
  eventLabel: string;
  settings: WeddingSettings;
  hub: CommitteeHubConfig;
  vendorContacts: CommitteeVendorContact[];
  schedules: WeddingScheduleEvent[];
  // Matched pass details (either Master Pass or a specific Crew/EO Access Pass)
  passId: string;
  passLabel: string;
  passDivisionHint?: string;
  isMasterPass: boolean;
  passEnabled: boolean;
  requirePin: boolean;
  eventDateLabel: string;
  eventVenue: string;
  teamJoinInviteToken?: string;
  matchedShareToken: string;
  matchedEncryptedPin: string;
  allowedScopes: CommitteePermissionScope[];
  canUpload: boolean;
}

function getSecret(): string {
  return AUTH_SECRET;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes a short keyed digest of the PIN so rotating/changing the PIN
 * immediately invalidates all previously issued committee session cookies.
 */
export function computePinDigest(pinCode: string): string {
  const plainPin = decryptCommitteePin(pinCode);
  return crypto
    .createHmac('sha256', getSecret())
    .update(`pin:${normalizeCommitteePin(plainPin)}`)
    .digest('hex')
    .slice(0, 24);
}

export function createCommitteeSessionToken(params: {
  clientId: string;
  passId: string;
  passLabel: string;
  shareToken: string;
  actorName: string;
  pinCode: string;
}): string {
  const payload: CommitteeSessionPayload = {
    iss: 'meplan-committee',
    clientId: params.clientId,
    passId: params.passId || 'master',
    passLabel: params.passLabel.trim().slice(0, 60) || 'Panitia',
    shareToken: params.shareToken,
    actorName: params.actorName.trim().slice(0, 60) || 'Panitia',
    pinDigest: computePinDigest(params.pinCode),
    exp: Date.now() + COMMITTEE_SESSION_TTL_SECONDS * 1000,
  };
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    'utf-8'
  ).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString(
    'base64url'
  );
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${sig}`;
}

export function verifyCommitteeSessionToken(
  token?: string
): CommitteeSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sig] = parts;
  if (!headerB64 || !payloadB64 || !sig) return null;

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(signingInput)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf-8')
    ) as Partial<CommitteeSessionPayload>;
    if (
      parsed.iss !== 'meplan-committee' ||
      !parsed.clientId ||
      !parsed.shareToken ||
      !parsed.pinDigest ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      iss: 'meplan-committee',
      clientId: String(parsed.clientId),
      passId: String(parsed.passId || 'master'),
      passLabel: String(parsed.passLabel || 'Panitia').slice(0, 60),
      shareToken: String(parsed.shareToken),
      actorName: String(parsed.actorName || 'Panitia').slice(0, 60),
      pinDigest: String(parsed.pinDigest),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function setCommitteeSessionCookie(
  response: NextResponse,
  token: string
): NextResponse {
  response.cookies.set(ACTIVE_COMMITTEE_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: COMMITTEE_SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearCommitteeSessionCookie(
  response: NextResponse
): NextResponse {
  for (const name of [
    ACTIVE_COMMITTEE_SESSION_COOKIE,
    COMMITTEE_SESSION_COOKIE,
  ]) {
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
  return response;
}

export function readCommitteeSession(
  req: NextRequest
): CommitteeSessionPayload | null {
  const raw =
    req.cookies.get(ACTIVE_COMMITTEE_SESSION_COOKIE)?.value ||
    req.cookies.get(COMMITTEE_SESSION_COOKIE)?.value;
  return verifyCommitteeSessionToken(raw);
}

/**
 * Strips ALL financial data (budget, prices, DP, payments, notes) from budget items,
 * returning strictly the vendor directory contacts needed for Day-of-Event coordination.
 */
export function sanitizeCommitteeVendorContacts(
  budgetItems?: BudgetVendorItem[]
): CommitteeVendorContact[] {
  if (!Array.isArray(budgetItems)) return [];
  return budgetItems
    .filter((b) => b && (b.vendorName?.trim() || b.vendorContact?.trim()))
    .map((b) => ({
      id: b.id,
      category: b.category || 'Vendor',
      itemName: b.itemName || '',
      vendorName: (b.vendorName || b.itemName || '').trim(),
      vendorContact: (b.vendorContact || '').trim(),
    }));
}

/**
 * Strips ALL PIN codes & other crew pass tokens before sending CommitteeHubConfig
 * to a PIN-only panitia browser.
 */
export function sanitizeHubForPanitia(
  hub: CommitteeHubConfig
): CommitteeHubConfig {
  return {
    ...hub,
    access: {
      ...hub.access,
      pinCode: '',
    },
    accessPasses: [],
  };
}

/**
 * Resolves the workspace AND specific pass (Master Pass OR any Scoped EO/Crew Pass)
 * owning a given 21-char Base62 committee shareToken across primary & multi-client workspaces.
 */
export function findWorkspaceByCommitteeToken(
  state: WeddingDatabaseSchema,
  rawToken: string
): ResolvedCommitteeWorkspace | null {
  const cleanToken = String(rawToken || '').trim();
  if (!isValidCommitteeToken(cleanToken)) return null;

  const candidates: Array<{
    clientId: string;
    settings: WeddingSettings;
    budgetItems: BudgetVendorItem[];
  }> = [
    {
      clientId: 'client-utama',
      settings: state.settings,
      budgetItems: state.budgetItems || [],
    },
  ];

  if (state.settings.clientWorkspaces) {
    for (const [cid, ws] of Object.entries(state.settings.clientWorkspaces)) {
      if (!ws || cid === 'client-utama') continue;
      candidates.push({
        clientId: cid,
        settings: { ...state.settings, ...(ws.settings || {}) },
        budgetItems: ws.budgetItems || [],
      });
    }
  }

  for (const cand of candidates) {
    const rawHub = cand.settings.committeeHub;
    if (!rawHub?.access) continue;
    const hub = ensureCommitteeHubConfig(rawHub, cand.settings);
    const joinCfg = cand.settings.teamJoinConfig
      ? ensureTeamJoinConfig(cand.settings.teamJoinConfig)
      : null;
    const eventDateLabel =
      cand.settings.scheduleEvents?.[0]?.dateLabel ||
      cand.settings.event2DateLabel ||
      cand.settings.event1DateLabel ||
      '';
    const eventVenue =
      cand.settings.scheduleEvents?.[0]?.venue ||
      cand.settings.event2Venue ||
      cand.settings.event1Venue ||
      '';
    const teamJoinInviteToken =
      joinCfg && joinCfg.enabled ? joinCfg.inviteToken : undefined;

    // 1. Check Master Pass token
    const masterToken = hub.access.shareToken.trim();
    if (
      masterToken.length === cleanToken.length &&
      timingSafeStringEqual(masterToken, cleanToken)
    ) {
      return {
        clientId: cand.clientId,
        eventLabel: buildCoupleOrEventLabel(cand.settings),
        settings: cand.settings,
        hub,
        vendorContacts: sanitizeCommitteeVendorContacts(cand.budgetItems),
        schedules: Array.isArray(cand.settings.scheduleEvents)
          ? cand.settings.scheduleEvents
          : [],
        passId: 'master',
        passLabel: 'Koordinator Utama (Master)',
        isMasterPass: true,
        passEnabled: hub.access.enabled !== false,
        requirePin: hub.access.requirePin !== false,
        eventDateLabel,
        eventVenue,
        teamJoinInviteToken,
        matchedShareToken: masterToken,
        matchedEncryptedPin: hub.access.pinCode,
        allowedScopes: hub.access.allowPanitiaEdit ? [...ALL_COMMITTEE_SCOPES] : [],
        canUpload: hub.access.allowPanitiaUpload !== false,
      };
    }

    // 2. Check Scoped Team / EO Crew Passes
    for (const pass of hub.accessPasses || []) {
      const pToken = (pass.shareToken || '').trim();
      if (
        pToken.length === cleanToken.length &&
        timingSafeStringEqual(pToken, cleanToken)
      ) {
        return {
          clientId: cand.clientId,
          eventLabel: buildCoupleOrEventLabel(cand.settings),
          settings: cand.settings,
          hub,
          vendorContacts: sanitizeCommitteeVendorContacts(cand.budgetItems),
          schedules: Array.isArray(cand.settings.scheduleEvents)
            ? cand.settings.scheduleEvents
            : [],
          passId: pass.id,
          passLabel: pass.label || 'Tim Panitia',
          passDivisionHint: pass.divisionHint,
          isMasterPass: false,
          passEnabled: hub.access.enabled !== false && pass.enabled !== false,
          requirePin: pass.requirePin !== false,
          eventDateLabel,
          eventVenue,
          teamJoinInviteToken,
          matchedShareToken: pToken,
          matchedEncryptedPin: pass.pinCode,
          allowedScopes: Array.isArray(pass.scopes) ? pass.scopes : [],
          canUpload: Boolean(pass.allowUpload),
        };
      }
    }
  }

  return null;
}

/**
 * Resolves the workspace owning a 21-char Global Team Join inviteToken
 * for `/panitia/daftar/[token]`. Never leaks sensitive guest/budget data.
 */
export function findWorkspaceByTeamJoinToken(
  state: WeddingDatabaseSchema,
  rawToken: string
): {
  clientId: string;
  clientName: string;
  eventLabel: string;
  eventDateLabel: string;
  eventVenue: string;
  enabled: boolean;
  welcomeNote: string;
  inviteToken: string;
} | null {
  const cleanToken = String(rawToken || '').trim();
  if (!isValidCommitteeToken(cleanToken)) return null;

  const candidates: Array<{
    clientId: string;
    clientName: string;
    settings: WeddingSettings;
  }> = [
    {
      clientId: 'client-utama',
      clientName: `Klien Utama • ${buildCoupleOrEventLabel(state.settings)}`,
      settings: state.settings,
    },
  ];

  if (state.settings.clientWorkspaces) {
    for (const [cid, ws] of Object.entries(state.settings.clientWorkspaces)) {
      if (!ws || cid === 'client-utama') continue;
      const mergedSettings = { ...state.settings, ...(ws.settings || {}) };
      candidates.push({
        clientId: cid,
        clientName: `Klien • ${buildCoupleOrEventLabel(mergedSettings)}`,
        settings: mergedSettings,
      });
    }
  }

  for (const cand of candidates) {
    const rawJoin = cand.settings.teamJoinConfig;
    if (!rawJoin?.inviteToken) continue;
    const tok = String(rawJoin.inviteToken).trim();
    if (tok.length === cleanToken.length && timingSafeStringEqual(tok, cleanToken)) {
      const eventDateLabel =
        cand.settings.scheduleEvents?.[0]?.dateLabel ||
        cand.settings.event2DateLabel ||
        cand.settings.event1DateLabel ||
        '';
      const eventVenue =
        cand.settings.scheduleEvents?.[0]?.venue ||
        cand.settings.event2Venue ||
        cand.settings.event1Venue ||
        '';
      return {
        clientId: cand.clientId,
        clientName: cand.clientName,
        eventLabel: buildCoupleOrEventLabel(cand.settings),
        eventDateLabel,
        eventVenue,
        enabled: rawJoin.enabled !== false,
        welcomeNote: String(rawJoin.welcomeNote || '').trim(),
        inviteToken: tok,
      };
    }
  }

  return null;
}

/**
 * Verifies that a committee session cookie still matches the live pass token,
 * live encrypted PIN digest, and active enabled flag.
 */
export function isCommitteeSessionValidForWorkspace(
  session: CommitteeSessionPayload | null,
  ws: ResolvedCommitteeWorkspace
): boolean {
  if (!session || !ws.passEnabled) return false;
  if (session.clientId !== ws.clientId) return false;
  if (session.passId !== ws.passId) return false;
  if (!timingSafeStringEqual(session.shareToken, ws.matchedShareToken)) {
    return false;
  }
  const liveDigest = computePinDigest(ws.matchedEncryptedPin);
  return timingSafeStringEqual(session.pinDigest, liveDigest);
}

/* -------------------------------------------------------------------------- */
/* Active Multi-Crew Presence & Soft-Lock Heartbeat (45s TTL in-memory)       */
/* -------------------------------------------------------------------------- */

const PRESENCE_TTL_MS = 45_000;

declare global {
  // eslint-disable-next-line no-var
  var __mepCommitteePresence: Map<string, Map<string, CommitteePresenceItem>> | undefined;
}

function getPresenceStore(): Map<string, Map<string, CommitteePresenceItem>> {
  if (!globalThis.__mepCommitteePresence) {
    globalThis.__mepCommitteePresence = new Map();
  }
  return globalThis.__mepCommitteePresence;
}

export function touchCommitteePresence(
  clientId: string,
  entry: Omit<CommitteePresenceItem, 'lastSeenAt'>
): CommitteePresenceItem[] {
  const store = getPresenceStore();
  let wsMap = store.get(clientId);
  if (!wsMap) {
    wsMap = new Map();
    store.set(clientId, wsMap);
  }
  const key = `${entry.actorName.toLowerCase()}::${entry.passLabel.toLowerCase()}`;
  const now = Date.now();
  wsMap.set(key, {
    actorName: entry.actorName.slice(0, 60),
    passLabel: entry.passLabel.slice(0, 60),
    activeTab: entry.activeTab.slice(0, 32),
    editingTargetKey: entry.editingTargetKey?.slice(0, 96) || undefined,
    lastSeenAt: now,
  });
  return getCommitteePresence(clientId);
}

export function getCommitteePresence(clientId: string): CommitteePresenceItem[] {
  const wsMap = getPresenceStore().get(clientId);
  if (!wsMap) return [];
  const now = Date.now();
  const active: CommitteePresenceItem[] = [];
  wsMap.forEach((item, key) => {
    if (now - item.lastSeenAt > PRESENCE_TTL_MS) {
      wsMap.delete(key);
    } else {
      active.push(item);
    }
  });
  return active.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}
