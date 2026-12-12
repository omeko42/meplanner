import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { AUTH_SECRET, isProduction } from '@/lib/env';
import {
  buildCoupleOrEventLabel,
  ensureCommitteeHubConfig,
  isValidCommitteeToken,
  normalizeCommitteePin,
} from '@/lib/committeeHub';
import { decryptCommitteePin } from '@/lib/committeeCrypto';
import type {
  BudgetVendorItem,
  CommitteeHubConfig,
  WeddingDatabaseSchema,
  WeddingScheduleEvent,
  WeddingSettings,
} from '@/types';

export const COMMITTEE_SESSION_COOKIE = 'mep_committee_session';
export const ACTIVE_COMMITTEE_SESSION_COOKIE = isProduction
  ? `__Host-${COMMITTEE_SESSION_COOKIE}`
  : COMMITTEE_SESSION_COOKIE;
export const COMMITTEE_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export interface CommitteeSessionPayload {
  iss: 'meplan-committee';
  clientId: string;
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

export interface ResolvedCommitteeWorkspace {
  clientId: string;
  eventLabel: string;
  settings: WeddingSettings;
  hub: CommitteeHubConfig;
  vendorContacts: CommitteeVendorContact[];
  schedules: WeddingScheduleEvent[];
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
  shareToken: string;
  actorName: string;
  pinCode: string;
}): string {
  const payload: CommitteeSessionPayload = {
    iss: 'meplan-committee',
    clientId: params.clientId,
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
 * Strips the raw PIN code before sending CommitteeHubConfig to a PIN-only panitia browser.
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
  };
}

/**
 * Resolves the workspace owning a given committee shareToken across primary & multi-client workspaces.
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
    if (!rawHub?.access?.shareToken) continue;
    const targetToken = rawHub.access.shareToken.trim();
    if (
      targetToken.length === cleanToken.length &&
      timingSafeStringEqual(targetToken, cleanToken)
    ) {
      const hub = ensureCommitteeHubConfig(rawHub, cand.settings);
      return {
        clientId: cand.clientId,
        eventLabel: buildCoupleOrEventLabel(cand.settings),
        settings: cand.settings,
        hub,
        vendorContacts: sanitizeCommitteeVendorContacts(cand.budgetItems),
        schedules: Array.isArray(cand.settings.scheduleEvents)
          ? cand.settings.scheduleEvents
          : [],
      };
    }
  }

  return null;
}

/**
 * Verifies that a committee session cookie still matches the live workspace token,
 * live PIN digest, and active enabled flag.
 */
export function isCommitteeSessionValidForWorkspace(
  session: CommitteeSessionPayload | null,
  ws: ResolvedCommitteeWorkspace
): boolean {
  if (!session || !ws.hub.access.enabled) return false;
  if (session.clientId !== ws.clientId) return false;
  if (!timingSafeStringEqual(session.shareToken, ws.hub.access.shareToken)) {
    return false;
  }
  const liveDigest = computePinDigest(ws.hub.access.pinCode);
  return timingSafeStringEqual(session.pinDigest, liveDigest);
}
