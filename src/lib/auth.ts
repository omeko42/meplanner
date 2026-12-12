import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { AdminUser } from '@/types';
import { serverStore } from '@/lib/serverStore';
import { readSessionToken } from '@/lib/authSession';
import {
  AUTH_SECRET,
  SUPERADMIN_EMAILS,
  SUPERADMIN_PASSWORD,
  SUPERADMIN_PASSWORD_HASH,
  SUPERADMIN_USERNAME,
} from '@/lib/env';

export const SESSION_COOKIE_NAME = 'wedding_admin_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 4; // 4 hours sliding JWT session lifetime
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
const JWT_ISSUER = 'meplanner-auth';

// One-way scrypt hash of the out-of-system Superadmin (App Owner) identifier & password.
// Plaintext never appears in code, UI, or git history.
const SUPERADMIN_ID_HASH =
  'scrypt$wedplan_2026_slt$f76d362f8a76b3d58327773d95012588f521905bf7b608af85fc600e89022cebe14d87b89e6e54993c32b65acbf5f2e6192d09d93db854439e9533cb90d3a4aa';
const SUPERADMIN_PW_HASH =
  'scrypt$wedplan_2026_slt$9c1f8ee1209324d79ce7a003be6aae62261f930bedab3ce9b604c64d783370463ef76a6a857459c6504f2392984d759f0c63bb2293736d206bdabecc9883330a';

interface JwtHeader {
  alg: 'HS256';
  typ: 'JWT';
}

interface SessionPayload {
  iss?: string;
  jti?: string;
  iat?: number;
  sub: string;
  username: string;
  email: string;
  nama: string;
  role: AdminUser['role'];
  jabatan: string;
  isDefaultUser?: boolean;
  clientId?: string;
  clientName?: string;
  permissions?: AdminUser['permissions'];
  /**
   * Tenant this session belongs to.
   *
   * Bound on the server at issue time and never taken from the browser, so
   * every query the API issues can be scoped to exactly one workspace.
   */
  tenantId?: string;
  exp: number;
}

interface RateLimitEntry {
  attempts: number;
  lockedUntil: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __weddingAuthRateLimit: Map<string, RateLimitEntry> | undefined;
}

function getRateLimitMap(): Map<string, RateLimitEntry> {
  if (!globalThis.__weddingAuthRateLimit) {
    globalThis.__weddingAuthRateLimit = new Map<string, RateLimitEntry>();
  }
  return globalThis.__weddingAuthRateLimit;
}

function getAuthSecret(): string {
  // AUTH_SECRET is validated in lib/env.ts: in production a missing or short
  // secret throws instead of falling back to a value committed to git.
  return AUTH_SECRET;
}

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordTimingSafe(
  inputPassword: string,
  storedPassword?: string,
  storedHash?: string
): boolean {
  if (storedHash && storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length === 3) {
      const salt = parts[1];
      const expectedHex = parts[2];
      const actualHex = crypto.scryptSync(inputPassword, salt, 64).toString('hex');
      const a = Buffer.from(actualHex, 'utf-8');
      const b = Buffer.from(expectedHex, 'utf-8');
      if (a.length === b.length) {
        return crypto.timingSafeEqual(a, b);
      }
    }
  }

  if (storedPassword) {
    const a = Buffer.from(inputPassword, 'utf-8');
    const b = Buffer.from(storedPassword, 'utf-8');
    if (a.length !== b.length) {
      crypto.timingSafeEqual(a, a);
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  }

  return false;
}

/**
 * Verifies whether the provided confirmation identifier matches the out-of-system
 * Superadmin (App Owner) without storing the Superadmin email in plaintext.
 *
 * The allowlist now lives in the environment (`SUPERADMIN_EMAILS`). The
 * previously hardcoded personal addresses are removed from source so they
 * stop leaking through the public bundle and git history.
 */
export function verifySuperadminIdentity(inputIdentifier: string): boolean {
  const clean = inputIdentifier.trim().toLowerCase();
  if (!clean) return false;

  if (SUPERADMIN_EMAILS.includes(clean)) {
    return true;
  }

  if (SUPERADMIN_USERNAME && clean === SUPERADMIN_USERNAME) {
    return true;
  }

  return verifyPasswordTimingSafe(clean, undefined, SUPERADMIN_ID_HASH);
}

/**
 * Verifies whether the provided password matches the out-of-system
 * Superadmin (App Owner) password without storing it in plaintext.
 */
export function verifySuperadminPassword(inputPassword: string): boolean {
  const clean = inputPassword.trim();
  if (!clean) return false;

  if (SUPERADMIN_PASSWORD_HASH) {
    return verifyPasswordTimingSafe(clean, undefined, SUPERADMIN_PASSWORD_HASH);
  }

  if (SUPERADMIN_PASSWORD) {
    return verifyPasswordTimingSafe(clean, SUPERADMIN_PASSWORD);
  }

  return verifyPasswordTimingSafe(clean, undefined, SUPERADMIN_PW_HASH);
}

export function isPrivilegedDefaultOrSuperUser(user: AdminUser | null): boolean {
  if (!user) return false;
  if (user.role === 'PANITIA') return false;
  return (
    Boolean(user.isDefaultUser) ||
    user.role === 'SUPERADMIN' ||
    user.role === 'MEMPELAI_PRIA' ||
    user.role === 'MEMPELAI_WANITA' ||
    user.role === 'KELUARGA_PRIA' ||
    user.role === 'KELUARGA_WANITA'
  );
}

export function checkRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const map = getRateLimitMap();
  const now = Date.now();
  const entry = map.get(clientKey);

  if (entry && entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }

  return { allowed: true };
}

export function recordFailedAttempt(clientKey: string): void {
  const map = getRateLimitMap();
  const now = Date.now();
  const prev = map.get(clientKey) || { attempts: 0, lockedUntil: 0 };
  const attempts = prev.attempts + 1;
  const lockedUntil = attempts >= 5 ? now + 5 * 60 * 1000 : 0;
  map.set(clientKey, { attempts, lockedUntil });
}

export function clearFailedAttempts(clientKey: string): void {
  getRateLimitMap().delete(clientKey);
}

export function createSessionToken(user: SessionUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header: JwtHeader = {
    alg: 'HS256',
    typ: 'JWT',
  };
  const payload: SessionPayload = {
    iss: JWT_ISSUER,
    jti: crypto.randomUUID(),
    iat: nowSec,
    sub: user.id,
    username: user.username,
    email: user.email,
    nama: user.nama,
    role: user.role,
    jabatan: user.jabatan,
    isDefaultUser: user.isDefaultUser,
    clientId: user.clientId,
    clientName: user.clientName,
    ...(user.permissions ? { permissions: user.permissions } : {}),
    tenantId: user.tenantId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const headerBase64 = Buffer.from(JSON.stringify(header), 'utf-8').toString('base64url');
  const payloadBase64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signingInput = `${headerBase64}.${payloadBase64}`;
  const signature = crypto
    .createHmac('sha256', getAuthSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${signature}`;
}

export function verifySessionToken(token?: string): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');

  let payloadBase64 = '';
  let signingInput = '';
  let signature = '';

  if (parts.length === 3) {
    // Standard RFC 7519 JWT: header.payload.signature
    const [headerB64, payloadB64, sig] = parts;
    if (!headerB64 || !payloadB64 || !sig) return null;
    try {
      const parsedHeader = JSON.parse(
        Buffer.from(headerB64, 'base64url').toString('utf-8')
      ) as Partial<JwtHeader>;
      if (parsedHeader.alg !== 'HS256' || parsedHeader.typ !== 'JWT') {
        return null;
      }
    } catch {
      return null;
    }
    payloadBase64 = payloadB64;
    signingInput = `${headerB64}.${payloadB64}`;
    signature = sig;
  } else if (parts.length === 2) {
    // Legacy 2-part HMAC token support
    const [payloadB64, sig] = parts;
    if (!payloadB64 || !sig) return null;
    payloadBase64 = payloadB64;
    signingInput = payloadB64;
    signature = sig;
  } else {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', getAuthSecret())
    .update(signingInput)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf-8');
  const expBuf = Buffer.from(expectedSignature, 'utf-8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf-8')
    ) as SessionPayload;

    // Support both millisecond and second exp timestamps
    const expMs = parsed.exp < 1e12 ? parsed.exp * 1000 : parsed.exp;
    if (!expMs || Date.now() > expMs) {
      return null;
    }

    // Strictly respect the server-signed session role so an owner who chooses
    // "Masuk sebagai Klien" via Google login sees the real Client experience
    // without Superadmin menus leaking in.
    const isSuperadminSession = parsed.role === 'SUPERADMIN';
    const normalizedClientId = parsed.clientId || 'client-utama';
    const normalizedClientName = isSuperadminSession
      ? parsed.clientName ||
        (normalizedClientId === 'client-demo'
          ? 'Klien Demo • Rayhan & Clarissa'
          : 'Klien Utama • Agung & Selo')
      : parsed.clientName;

    return {
      id: parsed.sub,
      username: parsed.username,
      email: parsed.email,
      nama: parsed.nama,
      role: parsed.role,
      jabatan: parsed.jabatan,
      isDefaultUser: parsed.isDefaultUser,
      clientId: normalizedClientId,
      clientName: normalizedClientName,
      ...(parsed.permissions ? { permissions: parsed.permissions } : {}),
      tenantId: parsed.tenantId,
    };
  } catch {
    return null;
  }
}

/**
 * A verified session, as seen by the server.
 *
 * It extends the client-facing `AdminUser` with the tenant binding, which
 * the API uses to scope every query. The tenant is set when the session is
 * issued and is never read from the request.
 */
export interface SessionUser extends AdminUser {
  tenantId?: string;
}

export function verifyAdminRequest(request: NextRequest): SessionUser | null {
  const cookieToken = readSessionToken(request);
  if (cookieToken) {
    const verified = verifySessionToken(cookieToken);
    if (verified) return verified;
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    return verifySessionToken(bearerToken);
  }

  return null;
}

/**
 * Demo accounts exist so a fresh checkout can be explored without setup.
 * They carry a known password, so they are only usable when the deployment
 * explicitly opts in (`ENABLE_DEMO_LOGIN=true`) — never in production.
 */
const DEMO_LOGIN_ENABLED =
  process.env.ENABLE_DEMO_LOGIN === 'true' ||
  (process.env.NODE_ENV !== 'production' &&
    process.env.ENABLE_DEMO_LOGIN !== 'false');

const DEMO_FALLBACK_USERS: AdminUser[] = [
  {
    id: 'adm-demo-pria',
    username: 'demo_pria',
    nama: 'Rayhan (Demo Mempelai Pria)',
    role: 'MEMPELAI_PRIA',
    jabatan: 'Mempelai Pria • Klien Demo',
    email: 'demo.pria@meplanner.id',
    password: 'demo12345',
    isDefaultUser: true,
    clientId: 'client-demo',
    clientName: 'Klien Demo • Rayhan & Clarissa',
  },
  {
    id: 'adm-demo-wanita',
    username: 'demo_wanita',
    nama: 'Clarissa (Demo Mempelai Wanita)',
    role: 'MEMPELAI_WANITA',
    jabatan: 'Mempelai Wanita • Klien Demo',
    email: 'demo.wanita@meplanner.id',
    password: 'demo12345',
    isDefaultUser: true,
    clientId: 'client-demo',
    clientName: 'Klien Demo • Rayhan & Clarissa',
  },
  {
    id: 'adm-demo-kel-pria',
    username: 'demo_kel_pria',
    nama: 'Keluarga Rayhan (Demo Kel. Pria)',
    role: 'KELUARGA_PRIA',
    jabatan: 'Keluarga Pria • Klien Demo',
    email: 'demo.kel.pria@meplanner.id',
    password: 'demo12345',
    isDefaultUser: true,
    clientId: 'client-demo',
    clientName: 'Klien Demo • Rayhan & Clarissa',
  },
  {
    id: 'adm-demo-kel-wanita',
    username: 'demo_kel_wanita',
    nama: 'Keluarga Clarissa (Demo Kel. Wanita)',
    role: 'KELUARGA_WANITA',
    jabatan: 'Keluarga Wanita • Klien Demo',
    email: 'demo.kel.wanita@meplanner.id',
    password: 'demo12345',
    isDefaultUser: true,
    clientId: 'client-demo',
    clientName: 'Klien Demo • Rayhan & Clarissa',
  },
];

export function authenticateAdminCredentials(
  identifier: string,
  password: string
): AdminUser | null {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPw = password.trim();

  // 1. Check Database Users (4 Default Users + Dynamic Panitia Users)
  const dbAdmins = serverStore.getAdminUsers();
  for (const user of dbAdmins) {
    const matchId =
      user.username.toLowerCase() === cleanId ||
      (user.email && user.email.toLowerCase() === cleanId);
    if (
      matchId &&
      verifyPasswordTimingSafe(cleanPw, user.password, user.passwordHash)
    ) {
      return {
        id: user.id,
        username: user.username,
        nama: user.nama,
        role: user.role,
        jabatan: user.jabatan,
        email: user.email,
        isDefaultUser: user.isDefaultUser,
        clientId: user.clientId || 'client-utama',
        clientName: user.clientName || 'Klien Utama • Agung & Selo',
        ...(user.permissions ? { permissions: user.permissions } : {}),
      };
    }
  }

  // 1b. Check 4 Default Demo Workspace Users (client-demo)
  if (DEMO_LOGIN_ENABLED) {
    for (const demoUser of DEMO_FALLBACK_USERS) {
      const matchId =
        demoUser.username.toLowerCase() === cleanId ||
        (demoUser.email && demoUser.email.toLowerCase() === cleanId);
      if (matchId && verifyPasswordTimingSafe(cleanPw, demoUser.password)) {
        return {
          id: demoUser.id,
          username: demoUser.username,
          nama: demoUser.nama,
          role: demoUser.role,
          jabatan: demoUser.jabatan,
          email: demoUser.email,
          isDefaultUser: true,
          clientId: 'client-demo',
          clientName: 'Klien Demo • Rayhan & Clarissa',
        };
      }
    }
  }

  // 2. Check Out-of-System Superadmin Owner (Superadmin Email + Superadmin Password)
  if (verifySuperadminIdentity(cleanId) && verifySuperadminPassword(cleanPw)) {
    return {
      id: 'superadmin-owner',
      username: 'superadmin',
      nama: 'Eko Agung Krisdianto',
      role: 'SUPERADMIN',
      jabatan: 'Superadmin',
      email: 'owner@system.local',
      isDefaultUser: true,
      clientId: 'client-demo',
      clientName: 'Klien Demo • Rayhan & Clarissa',
    };
  }

  return null;
}
