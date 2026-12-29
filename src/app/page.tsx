'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  Suspense,
} from 'react';
import { useSearchParams, usePathname } from 'next/navigation';
import { isGroupGuest } from '@/lib/groupGuestHelper';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  X,
  KeyRound,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Mail,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { PublicInvitationView } from '@/components/PublicInvitationView';
import { WeddingRingsIcon } from '@/components/WeddingRingsIcon';
import { BrandLoader } from '@/components/ui/BrandLoader';

const AdminDashboardView = dynamic(
  () =>
    import('@/components/AdminDashboardView').then(
      (mod) => mod.AdminDashboardView
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <BrandLoader size="lg" label="Memuat Dasbor Planner..." />
      </div>
    ),
  }
);

const CommercialLandingView = dynamic(
  () =>
    import('@/components/CommercialLandingView').then(
      (mod) => mod.CommercialLandingView
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <BrandLoader size="lg" label="Memuat Halaman MEPlan..." />
      </div>
    ),
  }
);
import TurnstileWidget from '@/components/TurnstileWidget';
import { TURNSTILE_PUBLIC_SITE_KEY } from '@/lib/turnstileClient';
import {
  ReactGoogleLoginButton,
  type GoogleLoginResponse,
} from '@/components/ReactGoogleLoginButton';
import {
  GooglePostAuthFlow,
  type GooglePostAuthSession,
} from '@/components/GooglePostAuthFlow';
import {
  WeddingDatabaseSchema,
  WeddingTask,
  WeddingGuest,
  BudgetVendorItem,
  WeddingSettings,
  AdminUser,
  RsvpStatus,
  GuestWish,
  ClientGroupItem,
  ClientWorkspaceData,
  InvitationInteractionType,
  CommercialPaymentTransaction,
  EventCategoryType,
  InvitationThemePresetId,
} from '@/types';
import {
  INITIAL_SETTINGS,
  INITIAL_TASKS,
  INITIAL_GUESTS,
  INITIAL_WISHES,
  INITIAL_BUDGET_ITEMS,
  INITIAL_ADMIN_USERS,
} from '@/data/seedData';
import {
  getInitialClientState,
  loadClientStateFromIndexedDB,
  saveClientState,
  getStoredAdminUser,
  saveStoredAdminUser,
  getStoredViewMode,
  saveStoredViewMode,
  analyzeWishModeration,
  appendInvitationAnalyticsEvent,
  weddingMusicPlayer,
} from '@/lib/clientSync';
import {
  loadStateFromSupabase,
  checkCloudStateUpdatedAt,
  saveStateToSupabase,
  appendAuditLog,
  upsertCommercialPaymentToSupabase,
  markInitialCloudHydrationComplete,
  registerExplicitCloudDeletion,
  registerLocalItemTouch,
  mergeGuestsMultiDevice,
  getCloudSyncStatus,
} from '@/lib/supabaseCloud';
import {
  SHOWCASE_DUMMY_CLIENT_METAS,
  ShowcasePackageTier,
  getShowcaseDummyClientState,
  isShowcaseDummyClientId,
  resolveShowcaseDummyClientId,
} from '@/data/showcaseDummyClients';
import {
  computeGuestInvitationHash,
  resolveGuestByHashTokenAcrossWorkspaces,
} from '@/lib/guestTokenHash';

function mergeGuestCheckInStatus(
  remoteGuests: WeddingGuest[],
  localGuests: WeddingGuest[]
): WeddingGuest[] {
  const safeRemote = Array.isArray(remoteGuests) ? [...remoteGuests] : [];
  const safeLocal = Array.isArray(localGuests) ? localGuests : [];
  for (const lg of safeLocal) {
    if (lg.attendanceStatus !== 'Hadir di Lokasi') continue;
    const idx = safeRemote.findIndex(
      (rg) =>
        rg.id === lg.id ||
        (rg.invitationCode &&
          lg.invitationCode &&
          rg.invitationCode.toLowerCase() === lg.invitationCode.toLowerCase()) ||
        rg.guestName.trim().toLowerCase() === lg.guestName.trim().toLowerCase()
    );
    if (idx >= 0) {
      if (safeRemote[idx].attendanceStatus !== 'Hadir di Lokasi') {
        safeRemote[idx] = {
          ...safeRemote[idx],
          rsvpStatus: 'Hadir',
          attendanceStatus: 'Hadir di Lokasi',
          confirmedPax:
            lg.confirmedPax ||
            safeRemote[idx].confirmedPax ||
            safeRemote[idx].pax ||
            2,
          updatedAt: lg.updatedAt || safeRemote[idx].updatedAt,
          updatedBy: lg.updatedBy || 'QR Scan Check-In',
        };
      }
    } else if (lg.id.startsWith('guest_qr_')) {
      safeRemote.push(lg);
    }
  }
  return safeRemote;
}

function mergePreservingLocalMedia(
  serverState: WeddingDatabaseSchema,
  localState: WeddingDatabaseSchema
): WeddingDatabaseSchema {
  const localOriginalPhotos = localState.settings?.originalPhotos;
  const mergedRootGuests = mergeGuestCheckInStatus(
    Array.isArray(serverState.guests) ? serverState.guests : [],
    Array.isArray(localState.guests) ? localState.guests : []
  );

  const remoteWorkspaces = { ...(serverState.settings?.clientWorkspaces || {}) };
  const localWorkspaces = localState.settings?.clientWorkspaces || {};
  for (const [wsId, localWs] of Object.entries(localWorkspaces)) {
    if (!localWs) continue;
    const remoteWs = remoteWorkspaces[wsId];
    if (remoteWs) {
      remoteWorkspaces[wsId] = {
        ...remoteWs,
        guests: mergeGuestCheckInStatus(
          remoteWs.guests || [],
          localWs.guests || []
        ),
      };
    } else {
      remoteWorkspaces[wsId] = localWs;
    }
  }

  return {
    ...serverState,
    guests: mergedRootGuests,
    wishes: Array.isArray(serverState.wishes) ? serverState.wishes : [],
    tasks: Array.isArray(serverState.tasks) ? serverState.tasks : [],
    budgetItems: Array.isArray(serverState.budgetItems)
      ? serverState.budgetItems
      : [],
    settings: {
      ...serverState.settings,
      clientWorkspaces: remoteWorkspaces,
      ...(localOriginalPhotos
        ? {
            originalPhotos: {
              ...localOriginalPhotos,
              ...(serverState.settings?.originalPhotos || {}),
            },
          }
        : {}),
    },
  };
}

function stripLargeAudioForServerPayload(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload;
  try {
    const rawJson = JSON.stringify(payload);
    // Vercel serverless body limit is 4.5MB; if under 3.6MB, send as-is
    if (rawJson.length < 3_600_000) return payload;

    const clone = JSON.parse(rawJson) as Record<string, unknown>;
    if (Array.isArray(clone.musicPlaylist)) {
      clone.musicPlaylist = (clone.musicPlaylist as Array<Record<string, unknown>>).map(
        (m) =>
          typeof m.url === 'string' && m.url.startsWith('data:audio/')
            ? { ...m, url: 'synth:canon-in-d' }
            : m
      );
    }
    if (clone.settings && typeof clone.settings === 'object') {
      const s = clone.settings as Record<string, unknown>;
      if (Array.isArray(s.musicPlaylist)) {
        s.musicPlaylist = (s.musicPlaylist as Array<Record<string, unknown>>).map((m) =>
          typeof m.url === 'string' && m.url.startsWith('data:audio/')
            ? { ...m, url: 'synth:canon-in-d' }
            : m
        );
      }
    }
    return clone;
  } catch {
    return payload;
  }
}

function isSuperadminUser(u?: AdminUser | null): boolean {
  if (!u) return false;
  // Strictly respect the authenticated session role so choosing "Klien / Mempelai"
  // during Google login renders a true client dashboard without Superadmin menus.
  return u.role === 'SUPERADMIN';
}

function buildEffectiveClientGroups(state: WeddingDatabaseSchema): ClientGroupItem[] {
  const demoGroup: ClientGroupItem = {
    id: 'client-demo',
    clientCode: 'DEMO',
    clientName: 'Klien Demo • Rayhan & Clarissa',
    coupleLabel: 'Rayhan & Clarissa',
    packageTier: 'ROYAL_VIP',
    status: 'ACTIVE',
    eventDate: '2027-06-19',
    notes: 'Ruang Kerja Demo Bawaan Superadmin',
    createdAt: '2026-10-18T00:00:00.000Z',
  };
  const baseGroup: ClientGroupItem = {
    id: 'client-utama',
    clientCode: 'UTAMA',
    clientName: `Client Utama • ${state.settings.groomNickname || 'Agung'} & ${
      state.settings.brideNickname || 'Selo'
    }`,
    coupleLabel: `${state.settings.groomNickname || 'Agung'} & ${
      state.settings.brideNickname || 'Selo'
    }`,
    packageTier: 'ROYAL_VIP',
    status: 'ACTIVE',
    eventDate: '2026-12-19',
    notes: 'Grup Klien Utama (Mempelai & Keluarga Inti)',
    createdAt: '2026-10-18T00:00:00.000Z',
  };
  const configured = Array.isArray(state.settings.clientGroups)
    ? state.settings.clientGroups
    : [];
  const map = new Map<string, ClientGroupItem>();
  map.set(demoGroup.id, demoGroup);
  map.set(baseGroup.id, baseGroup);
  for (const g of configured) {
    if (g && g.id) {
      map.set(
        g.id,
        g.id === 'client-demo'
          ? {
              ...demoGroup,
              ...g,
              clientName: demoGroup.clientName,
              coupleLabel: demoGroup.coupleLabel,
            }
          : g.id === 'client-utama'
            ? {
                ...baseGroup,
                ...g,
                clientName: baseGroup.clientName,
                coupleLabel: baseGroup.coupleLabel,
              }
            : g
      );
    }
  }
  for (const u of state.adminUsers || []) {
    const cid = u.clientId || 'client-utama';
    if (!map.has(cid)) {
      map.set(cid, {
        id: cid,
        clientCode: cid.replace(/^client-/i, '').toUpperCase(),
        clientName: u.clientName || `Client ${cid}`,
        coupleLabel: u.clientName || cid,
        packageTier: 'EXCLUSIVE',
        status: 'ACTIVE',
        createdAt: '2026-10-18T00:00:00.000Z',
      });
    }
  }
  return Array.from(map.values());
}

function resolveClientIdFromParam(
  rawParam: string,
  groups: ClientGroupItem[]
): string {
  const clean = rawParam.trim().toLowerCase();
  if (clean === 'demo' || clean === 'client-demo') {
    return 'client-demo';
  }
  const dummyResolved = resolveShowcaseDummyClientId(rawParam);
  if (dummyResolved) return dummyResolved;

  if (
    !clean ||
    clean === 'utama' ||
    clean === 'client-utama' ||
    clean === 'agung_selo' ||
    clean === 'eko_selo'
  ) {
    return 'client-utama';
  }
  const exactMatch = groups.find(
    (g) =>
      g.id.toLowerCase() === clean ||
      g.clientCode.toLowerCase() === clean ||
      g.id.toLowerCase() === `client-${clean}`
  );
  if (exactMatch) return exactMatch.id;
  return clean.startsWith('client-') ? clean : `client-${clean}`;
}

function getOrCreateWorkspaceForClient(
  rootState: WeddingDatabaseSchema,
  clientId: string,
  groups: ClientGroupItem[]
): ClientWorkspaceData {
  const existing = rootState.settings.clientWorkspaces?.[clientId];
  if (existing) {
    return existing;
  }
  if (clientId === 'client-demo') {
    const demoState = getShowcaseDummyClientState('client-demo-wedding', 'ROYAL VIP');
    return {
      clientId: 'client-demo',
      settings: {
        ...demoState.settings,
        activeClientId: 'client-demo',
      },
      tasks: demoState.tasks,
      guests: demoState.guests,
      wishes: demoState.wishes,
      budgetItems: demoState.budgetItems,
      updatedAt: demoState.lastSyncedAt || new Date().toISOString(),
    };
  }
  const grp = groups.find((g) => g.id === clientId);
  const coupleLabel = grp?.coupleLabel || clientId.replace(/^client-/i, '');
  const parts = coupleLabel.split('&').map((p) => p.trim());
  const groomPart = parts[0] || 'Mempelai Pria';
  const bridePart = parts[1] || 'Mempelai Wanita';
  const rawCode = (grp?.clientCode || clientId.replace(/^client-/i, '')).toLowerCase();

  const baseSettings: WeddingSettings = {
    ...INITIAL_SETTINGS,
    siteTitle: 'MEPlanner — My Event Planner',
    activeClientId: clientId,
    groomFullName: groomPart,
    groomNickname: groomPart.split(' ')[0] || groomPart,
    groomRankAndTitle: 'Mempelai Pria',
    groomUnit: '',
    groomParents: `Keluarga Besar ${groomPart}`,
    groomOrigin: '',
    brideFullName: bridePart,
    brideNickname: bridePart.split(' ')[0] || bridePart,
    brideTitle: 'Mempelai Wanita',
    brideParents: `Keluarga Besar ${bridePart}`,
    brideOrigin: '',
    event1Title: 'Acara Inti / Pemberkatan',
    event1Subtitle: 'Rangkaian Acara Utama',
    event1DateLabel: grp?.eventDate || 'Tanggal Belum Diatur',
    event1TimeLabel: '09.00 WIB - Selesai',
    event1Venue: 'Lokasi Acara Belum Diatur',
    event1Address: '',
    event2Title: 'Resepsi / Ramah Tamah',
    event2Subtitle: 'Silakan lengkapi detail jadwal di menu Pengaturan',
    event2DateLabel: grp?.eventDate || 'Tanggal Belum Diatur',
    event2TimeLabel: '11.00 WIB - Selesai',
    event2Venue: 'Lokasi Resepsi Belum Diatur',
    event2Address: '',
    event3Title: '',
    event3Subtitle: '',
    event3DateLabel: '',
    event3TimeLabel: '',
    event3Venue: '',
    event3Address: '',
    showEvent3: false,
    scheduleEvents: [
      {
        id: `ev_${rawCode}_1`,
        badge: 'Acara Utama',
        title: 'Acara Inti / Resepsi',
        venue: 'Lokasi Acara Belum Diatur',
        address: '',
        mapsUrl: '',
        datetime: grp?.eventDate ? `${grp.eventDate}T10:00:00+07:00` : '',
        subtitle: 'Silakan lengkapi detail acara di menu Pengaturan',
        dateLabel: grp?.eventDate || 'Tanggal Belum Diatur',
        dresscode: '',
        timeLabel: '10.00 WIB - Selesai',
        enableCountdown: true,
        showOnInvitation: true,
      },
    ],
    loveStory: [],
    subtitle: `${groomPart} & ${bridePart}${
      grp?.eventDate ? ` • ${grp.eventDate}` : ''
    }`,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };

  return {
    clientId,
    settings: baseSettings,
    tasks: INITIAL_TASKS.map((t, idx) => ({
      ...t,
      id: `tsk_${rawCode}_${idx + 1}`,
      done: false,
      status: 'BELUM',
      doneAt: '',
    })),
    guests: [],
    wishes: [],
    budgetItems: [],
    updatedAt: new Date().toISOString(),
  };
}

function projectStateForClient(
  rootState: WeddingDatabaseSchema,
  clientId: string,
  groups: ClientGroupItem[]
): WeddingDatabaseSchema {
  if (!clientId || clientId === 'client-utama') {
    return {
      ...rootState,
      settings: {
        ...rootState.settings,
        activeClientId: 'client-utama',
      },
    };
  }
  const ws = getOrCreateWorkspaceForClient(rootState, clientId, groups);
  return {
    ...rootState,
    settings: {
      ...ws.settings,
      activeClientId: clientId,
      clientGroups: rootState.settings.clientGroups,
      clientWorkspaces: rootState.settings.clientWorkspaces,
      storageQuotaLimitMb: rootState.settings.storageQuotaLimitMb,
      developerCreditUrl:
        ws.settings.developerCreditUrl || rootState.settings.developerCreditUrl,
      contactWhatsappNumber:
        ws.settings.contactWhatsappNumber ||
        rootState.settings.contactWhatsappNumber,
      commercialPaymentChannels:
        rootState.settings.commercialPaymentChannels ||
        ws.settings.commercialPaymentChannels,
      commercialPayments:
        rootState.settings.commercialPayments ||
        ws.settings.commercialPayments,
      commercialGatewayConfig:
        rootState.settings.commercialGatewayConfig ||
        ws.settings.commercialGatewayConfig,
    },
    tasks: ws.tasks || [],
    guests: ws.guests || [],
    wishes: ws.wishes || [],
    budgetItems: ws.budgetItems || [],
  };
}

const SUPERADMIN_ACTIVE_WORKSPACE_KEY = 'meplanner_superadmin_active_workspace_v1';

function getStoredSuperadminWorkspace(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(SUPERADMIN_ACTIVE_WORKSPACE_KEY)?.trim();
    if (!val || val === 'client-gmail-agungkrisdiant') return null;
    return val;
  } catch {
    return null;
  }
}

function saveStoredSuperadminWorkspace(clientId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized =
      !clientId || clientId === 'client-gmail-agungkrisdiant'
        ? 'client-utama'
        : clientId.trim();
    window.localStorage.setItem(SUPERADMIN_ACTIVE_WORKSPACE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
}

function WeddingAppContent() {
  const searchParams = useSearchParams();
  const pathname = usePathname() || '/';
  const pathHashSegment = useMemo(() => {
    const seg = pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '';
    if (!seg || seg === 'api' || seg === '_next' || seg.includes('.')) return '';
    return decodeURIComponent(seg);
  }, [pathname]);
  const urlClientParam = searchParams.get('client') || '';
  const rawUrlGuestTo = searchParams.get('to') || '';
  const rawUrlGuestCode =
    pathHashSegment ||
    searchParams.get('u') ||
    searchParams.get('code') ||
    searchParams.get('token') ||
    '';
  const urlMode = searchParams.get('mode') || '';
  const urlCheckinParam = searchParams.get('checkin') || '';
  const hasInitialGuestOrClientUrl = Boolean(
    rawUrlGuestCode || urlClientParam || rawUrlGuestTo || urlCheckinParam
  );

  const [isUrlGuestSessionCleared, setIsUrlGuestSessionCleared] =
    useState(false);
  const urlGuestTo = isUrlGuestSessionCleared ? '' : rawUrlGuestTo;
  const urlGuestCode = isUrlGuestSessionCleared ? '' : rawUrlGuestCode;

  const [state, setState] = useState<WeddingDatabaseSchema>(() =>
    getInitialClientState()
  );
  // Never trust unverified localStorage on initial render; wait for server HttpOnly JWT verification (/api/auth)
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [viewMode, setViewMode] = useState<'PUBLIC' | 'ADMIN'>('PUBLIC');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginLang, setLoginLang] = useState<'ID' | 'EN'>('ID');
  const [authModalMode, setAuthModalMode] = useState<
    'SIGN_IN' | 'ACCESS_CODE' | 'REGISTER' | 'GOOGLE_CHOOSER'
  >('SIGN_IN');
  const [showCustomGoogleInput, setShowCustomGoogleInput] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [registerPasswordInput, setRegisterPasswordInput] = useState('');
  const [registerConsentAccepted, setRegisterConsentAccepted] = useState(false);
  const [isGmailExpanded, setIsGmailExpanded] = useState(false);
  const [gmailAddressInput, setGmailAddressInput] = useState('');
  const [gmailEventTitleInput, setGmailEventTitleInput] = useState('');
  const [gmailEventTypeInput, setGmailEventTypeInput] =
    useState<EventCategoryType>('WEDDING');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<
    string | null
  >(null);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [loginErrorMsg, setLoginErrorMsg] = useState('');
  const [googlePostAuthSession, setGooglePostAuthSession] =
    useState<GooglePostAuthSession | null>(null);
  const [isQuickDemoOpen, setIsQuickDemoOpen] = useState(false);
  const [loginWelcomeToast, setLoginWelcomeToast] = useState<string | null>(
    null
  );
  const [previewOverrideGuest, setPreviewOverrideGuest] = useState<WeddingGuest | null>(
    null
  );
  const [demoPackageTier, setDemoPackageTier] =
    useState<ShowcasePackageTier>('ROYAL VIP');
  const [isDemoBarCollapsed, setIsDemoBarCollapsed] = useState<boolean>(false);
  const [demoSelectedThemeId, setDemoSelectedThemeId] = useState<
    string | undefined
  >(undefined);
  const [demoManagerClientId, setDemoManagerClientId] = useState<string | null>(
    null
  );
  const [demoCustomOverrides, setDemoCustomOverrides] = useState<
    Record<string, Partial<WeddingDatabaseSchema>>
  >({});
  const isCloudHydratedRef = useRef(false);
  const cloudHydrationInFlightRef = useRef<Promise<boolean> | null>(null);
  const [isCloudHydrated, setIsCloudHydrated] = useState(false);
  const [cloudHydrationError, setCloudHydrationError] = useState<string | null>(
    null
  );
  const [isHydratingCloudAdmin, setIsHydratingCloudAdmin] = useState(false);
  const [isCheckingInitialAuth, setIsCheckingInitialAuth] = useState<boolean>(
    () =>
      urlMode === 'admin' ||
      (!hasInitialGuestOrClientUrl && getStoredViewMode() === 'ADMIN')
  );

  const clientGroups = useMemo(() => buildEffectiveClientGroups(state), [state]);

  const allWorkspacesForHashLookup = useMemo(() => {
    const list: Array<{
      clientId: string;
      clientLabel: string;
      guests: WeddingGuest[];
      settings?: WeddingSettings;
    }> = [
      {
        clientId: 'client-utama',
        clientLabel: `${state.settings.groomNickname} & ${state.settings.brideNickname}`,
        guests: state.guests || [],
        settings: state.settings,
      },
    ];
    if (state.settings.clientWorkspaces) {
      Object.entries(state.settings.clientWorkspaces).forEach(([cid, ws]) => {
        if (!ws || cid === 'client-utama') return;
        const grp = clientGroups.find((g) => g.id === cid);
        list.push({
          clientId: cid,
          clientLabel: grp?.coupleLabel || ws.settings?.groomNickname || cid,
          guests: ws.guests || [],
          settings: ws.settings,
        });
      });
    }
    SHOWCASE_DUMMY_CLIENT_METAS.forEach((meta) => {
      const dummyState = getShowcaseDummyClientState(meta.id, demoPackageTier);
      list.push({
        clientId: meta.id,
        clientLabel: `${meta.coupleLabel} (${meta.badgeId})`,
        guests: dummyState.guests,
        settings: dummyState.settings,
      });
    });
    return list;
  }, [state.guests, state.settings, clientGroups, demoPackageTier]);

  // Active workspace in Admin Dashboard (locked to user's clientId for non-utama clients)
  const [selectedAdminWorkspaceId, setSelectedAdminWorkspaceId] =
    useState<string>(() => {
      const storedUser = getStoredAdminUser();
      if (isSuperadminUser(storedUser)) {
        const rememberedWs = getStoredSuperadminWorkspace();
        if (rememberedWs) return rememberedWs;
        return storedUser?.clientId &&
          storedUser.clientId !== 'client-gmail-agungkrisdiant'
          ? storedUser.clientId
          : 'client-utama';
      }
      return storedUser?.clientId || 'client-utama';
    });

  const activeWorkspaceClientId = useMemo(() => {
    if (!isSuperadminUser(adminUser)) {
      return adminUser?.clientId || 'client-utama';
    }
    return selectedAdminWorkspaceId === 'client-gmail-agungkrisdiant'
      ? 'client-utama'
      : selectedAdminWorkspaceId || 'client-utama';
  }, [adminUser, selectedAdminWorkspaceId]);

  const resolveExactKeyAcrossWorkspaces = useCallback(
    (rawKey: string) => {
      const k = rawKey.trim();
      if (!k) return null;
      const hashMatch = resolveGuestByHashTokenAcrossWorkspaces(
        k,
        allWorkspacesForHashLookup
      );
      if (hashMatch && hashMatch.hashToken === k) {
        return hashMatch;
      }
      const kUpper = k.toUpperCase();
      for (const ws of allWorkspacesForHashLookup) {
        for (const g of ws.guests || []) {
          const explicitToken = g.invitationToken?.trim();
          const invCode = g.invitationCode?.trim();
          if (
            (explicitToken && explicitToken === k) ||
            (invCode && invCode.toUpperCase() === kUpper)
          ) {
            return {
              clientId: ws.clientId,
              clientLabel: ws.clientLabel,
              guest: g,
              hashToken: computeGuestInvitationHash(ws.clientId, g),
            };
          }
        }
      }
      return hashMatch;
    },
    [allWorkspacesForHashLookup]
  );

  // Public view routing: null = show Commercial Landing Page (/); string = show PublicInvitationView for that clientId
  const [publicSelectedClientId, setPublicSelectedClientId] = useState<
    string | null
  >(() => {
    if (urlGuestCode) {
      const resolvedKey = resolveGuestByHashTokenAcrossWorkspaces(
        urlGuestCode,
        allWorkspacesForHashLookup
      );
      if (resolvedKey) {
        return resolvedKey.clientId;
      }
    }
    if (urlClientParam || urlGuestTo) {
      return urlClientParam
        ? resolveClientIdFromParam(urlClientParam, [])
        : 'client-utama';
    }
    return null;
  });

  const [manualGuestLookup, setManualGuestLookup] = useState<{
    to?: string;
    code?: string;
  }>(() => {
    if (urlGuestCode) {
      const resolvedKey = resolveGuestByHashTokenAcrossWorkspaces(
        urlGuestCode,
        allWorkspacesForHashLookup
      );
      if (resolvedKey) {
        return {
          to: resolvedKey.guest.guestName,
          code: resolvedKey.hashToken,
        };
      }
    }
    return {};
  });

  // Server-resolved public sanitized invitation (works even when unauthenticated
  // because /api/supabase-sync is admin-only!)
  const [resolvedPublicInvite, setResolvedPublicInvite] = useState<{
    clientId: string;
    hashToken: string;
    isGlobalLink?: boolean;
    guest: WeddingGuest;
    settings: WeddingSettings;
    wishes: GuestWish[];
  } | null>(null);
  const [isLoadingPublicInvite, setIsLoadingPublicInvite] = useState<boolean>(
    Boolean(urlGuestCode)
  );

  useEffect(() => {
    const targetHash = (manualGuestLookup.code || urlGuestCode || '').trim();
    if (!targetHash) {
      setIsLoadingPublicInvite(false);
      return;
    }

    // If we already resolved this exact hash from the server, keep it
    if (resolvedPublicInvite && resolvedPublicInvite.hashToken === targetHash) {
      setIsLoadingPublicInvite(false);
      return;
    }

    const localMatch = resolveExactKeyAcrossWorkspaces(targetHash);
    if (localMatch && adminUser) {
      setPublicSelectedClientId(localMatch.clientId);
      setManualGuestLookup({
        to: localMatch.guest.guestName,
        code: localMatch.hashToken,
      });
      setIsLoadingPublicInvite(false);
      return;
    }

    let cancelled = false;
    setIsLoadingPublicInvite(true);
    fetch(`/api/invitation/public?hash=${encodeURIComponent(targetHash)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setIsLoadingPublicInvite(false);
          return;
        }
        const data = await res.json().catch(() => null);
        if (cancelled || !data?.success || !data?.guest || !data?.settings) {
          setIsLoadingPublicInvite(false);
          return;
        }
        setResolvedPublicInvite({
          clientId: data.clientId || 'client-utama',
          hashToken: data.hashToken || targetHash,
          isGlobalLink: Boolean(data.isGlobalLink),
          guest: data.guest as WeddingGuest,
          settings: data.settings as WeddingSettings,
          wishes: Array.isArray(data.wishes) ? (data.wishes as GuestWish[]) : [],
        });
        setPublicSelectedClientId(data.clientId || 'client-utama');
        setManualGuestLookup({
          to: data.guest.guestName,
          code: data.hashToken || targetHash,
        });
        setIsLoadingPublicInvite(false);
      })
      .catch(() => {
        if (!cancelled) setIsLoadingPublicInvite(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    urlGuestCode,
    urlGuestTo,
    manualGuestLookup.code,
    adminUser,
    resolvedPublicInvite,
    resolveExactKeyAcrossWorkspaces,
  ]);

  useEffect(() => {
    if (urlGuestCode) {
      const resolvedKey = resolveExactKeyAcrossWorkspaces(urlGuestCode);
      if (resolvedKey) {
        setPublicSelectedClientId(resolvedKey.clientId);
        setManualGuestLookup({
          to: resolvedKey.guest.guestName,
          code: resolvedKey.hashToken,
        });
        return;
      }
    }
    if (urlClientParam || urlGuestTo) {
      const resolved = urlClientParam
        ? resolveClientIdFromParam(urlClientParam, clientGroups)
        : 'client-utama';
      setPublicSelectedClientId(resolved);
    }
  }, [
    urlClientParam,
    urlGuestTo,
    urlGuestCode,
    urlCheckinParam,
    clientGroups,
    resolveExactKeyAcrossWorkspaces,
  ]);

  const changeViewMode = useCallback((mode: 'PUBLIC' | 'ADMIN') => {
    setViewMode(mode);
    saveStoredViewMode(mode);
  }, []);

  useEffect(() => {
    if (viewMode === 'ADMIN' || publicSelectedClientId === null) {
      weddingMusicPlayer.stop();
    }
    if (viewMode === 'ADMIN') {
      setIsUrlGuestSessionCleared(true);
      setPreviewOverrideGuest(null);
      setManualGuestLookup({});
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
    }
  }, [viewMode, publicSelectedClientId]);

  // Keep browser favicon synced with custom brandLogoUrl (or crisp MEPlanner app icon)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const customLogo = (state.settings.brandLogoUrl || '').trim();
    const targetHref = customLogo || '/icon-192x192.png';
    const links = document.querySelectorAll<HTMLLinkElement>(
      "link[rel='icon'], link[rel='shortcut icon'], link[rel='apple-touch-icon']"
    );
    if (links.length === 0) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = targetHref;
      document.head.appendChild(link);
      return;
    }
    links.forEach((link) => {
      if (customLogo) {
        link.href = customLogo;
        link.removeAttribute('type');
      } else if (link.rel === 'apple-touch-icon') {
        link.href = '/icon-192x192.png';
        link.type = 'image/png';
      } else if (link.getAttribute('type') === 'image/svg+xml') {
        link.href = '/icon.svg';
      } else {
        link.href = '/favicon.ico';
      }
    });
  }, [state.settings.brandLogoUrl]);

  const hydrateFromCloud = useCallback(async (force = false): Promise<boolean> => {
    if (isCloudHydratedRef.current && !force) return true;
    if (cloudHydrationInFlightRef.current) {
      return cloudHydrationInFlightRef.current;
    }

    const task = (async () => {
      setIsHydratingCloudAdmin(true);
      setCloudHydrationError(null);
      try {
        const lsState = getInitialClientState();
        const idbState = await loadClientStateFromIndexedDB();
        const lsTime = new Date(lsState.lastSyncedAt || 0).getTime() || 0;
        const idbTime = new Date(idbState?.lastSyncedAt || 0).getTime() || 0;
        const bestLocal = idbState && idbTime >= lsTime ? idbState : lsState;

        let cloudResult = await loadStateFromSupabase();
        // Auto-retry transient network blips (e.g. mobile 5G handoff) before failing
        for (
          let attempt = 1;
          attempt <= 2 && !cloudResult.state && !cloudResult.tableExists && !cloudResult.unauthorized;
          attempt += 1
        ) {
          await new Promise((r) => setTimeout(r, attempt * 800));
          cloudResult = await loadStateFromSupabase();
        }

        if (cloudResult.unauthorized) {
          isCloudHydratedRef.current = false;
          setIsCloudHydrated(false);
          setCloudHydrationError(null);
          setAdminUser(null);
          saveStoredAdminUser(null);
          saveStoredViewMode('PUBLIC');
          setViewMode('PUBLIC');
          setAuthModalMode('SIGN_IN');
          setLoginErrorMsg(
            'Sesi login Anda tidak aktif atau telah berakhir. Silakan masuk kembali.'
          );
          setIsLoginModalOpen(true);
          return false;
        }

        const cloudState = cloudResult.state;

        if (cloudState) {
          const merged = mergePreservingLocalMedia(cloudState, bestLocal);
          markInitialCloudHydrationComplete(merged);
          isCloudHydratedRef.current = true;
          setIsCloudHydrated(true);
          setCloudHydrationError(null);
          setState(merged);
          saveClientState(merged, false);
          if (merged.guests.length > (cloudState.guests?.length || 0)) {
            void saveStateToSupabase(merged);
          }
          return true;
        }

        if (cloudResult.tableExists) {
          markInitialCloudHydrationComplete(null);
          isCloudHydratedRef.current = true;
          setIsCloudHydrated(true);
          setCloudHydrationError(null);
          setState(bestLocal);
          saveClientState(bestLocal, false);
          const isEmptySeed =
            bestLocal.guests.length === 0 &&
            bestLocal.settings.groomParents === INITIAL_SETTINGS.groomParents;
          if (!isEmptySeed) {
            void saveStateToSupabase(bestLocal);
          }
          return true;
        }

        setCloudHydrationError(
          'Gagal memuat data acara terbaru dari server. Periksa koneksi internet Anda lalu tekan Muat Ulang.'
        );
        return false;
      } finally {
        setIsHydratingCloudAdmin(false);
        cloudHydrationInFlightRef.current = null;
      }
    })();

    cloudHydrationInFlightRef.current = task;
    return task;
  }, []);

  // Verify server-side HttpOnly JWT Admin Session & reconcile IndexedDB + Supabase Cloud + Server state on mount
  useEffect(() => {
    let isMounted = true;

    (async () => {
      // 1. Load local cache for instant initial render before Supabase responds
      const lsState = getInitialClientState();
      const idbState = await loadClientStateFromIndexedDB();

      const lsTime = new Date(lsState.lastSyncedAt || 0).getTime() || 0;
      const idbTime = new Date(idbState?.lastSyncedAt || 0).getTime() || 0;
      const bestLocal = idbState && idbTime >= lsTime ? idbState : lsState;

      if (isMounted && bestLocal) {
        setState(bestLocal);
      }
    })();

    fetch('/api/auth', { cache: 'no-store', credentials: 'include' })
      .then(async (res) => {
        if (!isMounted) return;
        if (!res.ok) {
          setAdminUser(null);
          saveStoredAdminUser(null);
          saveStoredViewMode('PUBLIC');
          setViewMode('PUBLIC');
          if (urlMode === 'admin') {
            setIsLoginModalOpen(true);
          }
          return;
        }
        const authData = await res.json();
        if (authData.authenticated && authData.user) {
          const isSuper = isSuperadminUser(authData.user);
          const rememberedSuperWs = isSuper ? getStoredSuperadminWorkspace() : null;
          const resolvedDefaultWs = isSuper
            ? rememberedSuperWs ||
              (authData.user.clientId &&
              authData.user.clientId !== 'client-gmail-agungkrisdiant'
                ? authData.user.clientId
                : 'client-utama')
            : authData.user.clientId || 'client-utama';
          if (isSuper) {
            saveStoredSuperadminWorkspace(resolvedDefaultWs);
          }
          const normalizedUser: AdminUser = isSuper
            ? {
                ...authData.user,
                nama: 'Eko Agung Krisdianto',
                jabatan: 'Superadmin',
                role: 'SUPERADMIN',
                clientId: resolvedDefaultWs,
                clientName:
                  resolvedDefaultWs === 'client-demo'
                    ? 'Klien Demo • Rayhan & Clarissa'
                    : resolvedDefaultWs === 'client-utama'
                      ? 'Klien Utama • Agung & Selo'
                      : authData.user.clientName,
              }
            : authData.user;
          setAdminUser(normalizedUser);
          saveStoredAdminUser(normalizedUser);
          setSelectedAdminWorkspaceId(resolvedDefaultWs);
          if (
            urlMode === 'admin' ||
            (!hasInitialGuestOrClientUrl && getStoredViewMode() === 'ADMIN')
          ) {
            changeViewMode('ADMIN');
          }
          // Immediately hydrate real event state from Supabase Cloud once session is confirmed
          void hydrateFromCloud(false);
        } else {
          setAdminUser(null);
          saveStoredAdminUser(null);
          saveStoredViewMode('PUBLIC');
          setViewMode('PUBLIC');
          if (urlMode === 'admin') {
            setIsLoginModalOpen(true);
          }
        }
      })
      .catch(() => {
        setAdminUser(null);
        saveStoredAdminUser(null);
        saveStoredViewMode('PUBLIC');
        setViewMode('PUBLIC');
        if (urlMode === 'admin') {
          setIsLoginModalOpen(true);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsCheckingInitialAuth(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [urlMode, changeViewMode, hydrateFromCloud]);

  // Safety net: whenever adminUser transitions to authenticated and cloud state
  // hasn't hydrated yet (e.g. post-login from modal), fetch Supabase Cloud right away.
  useEffect(() => {
    if (adminUser && !isCloudHydratedRef.current) {
      void hydrateFromCloud(false);
    }
  }, [adminUser, hydrateFromCloud]);

  const isReconcilingRef = useRef(false);
  const lastReconcileCheckMsRef = useRef(0);

  useEffect(() => {
    const handleReconnectOrVisible = async () => {
      if (!isCloudHydratedRef.current) return;
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      const nowMs = Date.now();
      if (nowMs - lastReconcileCheckMsRef.current < 15000) {
        return;
      }
      lastReconcileCheckMsRef.current = nowMs;

      const currentStatus = getCloudSyncStatus().status;
      if (currentStatus === 'OFFLINE') {
        void saveStateToSupabase(state);
        return;
      }

      if (currentStatus === 'SYNCED' && !isReconcilingRef.current) {
        isReconcilingRef.current = true;
        try {
          // 1. Lightweight 45-byte check: only download JSON if `updated_at` on Supabase is newer
          const remoteUpdatedAt = await checkCloudStateUpdatedAt();
          const localSyncMs = new Date(state.lastSyncedAt || 0).getTime() || 0;
          const remoteSyncMs = remoteUpdatedAt
            ? new Date(remoteUpdatedAt).getTime() || 0
            : 0;
          if (!remoteUpdatedAt || remoteSyncMs <= localSyncMs + 500) {
            return;
          }

          // 2. Full fetch ONLY when another device actually saved newer data
          const cloudRes = await loadStateFromSupabase();
          if (cloudRes.state) {
            const remote = cloudRes.state;
            setState((prev) => {
              const merged = mergePreservingLocalMedia(remote, prev);
              const prevCheckedInCount = prev.guests.filter(
                (g) => g.attendanceStatus === 'Hadir di Lokasi'
              ).length;
              const mergedCheckedInCount = merged.guests.filter(
                (g) => g.attendanceStatus === 'Hadir di Lokasi'
              ).length;
              const hasChanged =
                merged.guests.length !== prev.guests.length ||
                mergedCheckedInCount !== prevCheckedInCount ||
                merged.wishes.length !== prev.wishes.length ||
                merged.tasks.length !== prev.tasks.length ||
                merged.budgetItems.length !== prev.budgetItems.length ||
                merged.lastSyncedAt !== prev.lastSyncedAt ||
                merged.settings.updatedAt !== prev.settings.updatedAt;

              if (!hasChanged) {
                return prev;
              }

              markInitialCloudHydrationComplete(merged);
              saveClientState(merged, false);
              if (
                merged.guests.length > (remote.guests?.length || 0) ||
                merged.wishes.length > (remote.wishes?.length || 0)
              ) {
                void saveStateToSupabase(merged);
              }
              return merged;
            });
          }
        } catch {
          // Ignore background reconcile network errors
        } finally {
          isReconcilingRef.current = false;
        }
      }
    };

    const intervalId = setInterval(() => {
      void handleReconnectOrVisible();
    }, 10000);

    window.addEventListener('online', handleReconnectOrVisible);
    window.addEventListener('focus', handleReconnectOrVisible);
    document.addEventListener('visibilitychange', handleReconnectOrVisible);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('online', handleReconnectOrVisible);
      window.removeEventListener('focus', handleReconnectOrVisible);
      document.removeEventListener(
        'visibilitychange',
        handleReconnectOrVisible
      );
    };
  }, [state]);

  const mutateServer = useCallback(
    async (action: string, payload: unknown): Promise<WeddingDatabaseSchema | null> => {
      try {
        const safePayload = stripLargeAudioForServerPayload(payload);
        const res = await fetch('/api/wedding', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload: safePayload }),
        });

        if (
          res.status === 401 &&
          action !== 'SUBMIT_RSVP' &&
          action !== 'PUBLIC_CHECKIN_QR'
        ) {
          return null;
        }

        const json = await res.json();
        if (json.success && json.data) {
          return json.data;
        }
      } catch {
        // Offline fallback: state is already saved in Supabase & IndexedDB
      }
      return null;
    },
    []
  );

  // Helper to apply state updates to the active client workspace (either 'client-utama' or secondary workspace)
  const updateClientScopedState = useCallback(
    (
      targetClientId: string,
      updater: (scoped: WeddingDatabaseSchema) => WeddingDatabaseSchema
    ) => {
      setState((prevRoot) => {
        const groups = buildEffectiveClientGroups(prevRoot);
        if (!targetClientId || targetClientId === 'client-utama') {
          const updatedRoot = updater(prevRoot);
          return saveClientState(updatedRoot, true);
        }

        const projected = projectStateForClient(
          prevRoot,
          targetClientId,
          groups
        );
        const updatedProjected = updater(projected);

        const nextWorkspace: ClientWorkspaceData = {
          clientId: targetClientId,
          settings: {
            ...updatedProjected.settings,
            activeClientId: targetClientId,
          },
          tasks: updatedProjected.tasks,
          guests: updatedProjected.guests,
          wishes: updatedProjected.wishes,
          budgetItems: updatedProjected.budgetItems,
          updatedAt: new Date().toISOString(),
        };
        // Avoid nested recursive clientWorkspaces inside a secondary workspace's settings
        delete nextWorkspace.settings.clientWorkspaces;

        const nextRoot: WeddingDatabaseSchema = {
          ...prevRoot,
          adminUsers: updatedProjected.adminUsers || prevRoot.adminUsers,
          settings: {
            ...prevRoot.settings,
            clientGroups:
              updatedProjected.settings.clientGroups ||
              prevRoot.settings.clientGroups,
            developerCreditUrl:
              updatedProjected.settings.developerCreditUrl ??
              prevRoot.settings.developerCreditUrl,
            contactWhatsappNumber:
              updatedProjected.settings.contactWhatsappNumber ??
              prevRoot.settings.contactWhatsappNumber,
            commercialPaymentChannels:
              updatedProjected.settings.commercialPaymentChannels ||
              prevRoot.settings.commercialPaymentChannels,
            commercialPayments:
              updatedProjected.settings.commercialPayments ||
              prevRoot.settings.commercialPayments,
            commercialGatewayConfig:
              updatedProjected.settings.commercialGatewayConfig ||
              prevRoot.settings.commercialGatewayConfig,
            clientWorkspaces: {
              ...(prevRoot.settings.clientWorkspaces || {}),
              ...(updatedProjected.settings.clientWorkspaces || {}),
              [targetClientId]: nextWorkspace,
            },
            updatedAt: new Date().toISOString(),
          },
        };
        return saveClientState(nextRoot, true);
      });
    },
    []
  );

  const updateDemoClientState = useCallback(
    (
      dummyClientId: string,
      updater: (current: WeddingDatabaseSchema) => WeddingDatabaseSchema
    ) => {
      const resolvedId =
        resolveShowcaseDummyClientId(dummyClientId) || dummyClientId;
      setDemoCustomOverrides((prev) => {
        const baseDummy = getShowcaseDummyClientState(
          resolvedId,
          demoPackageTier,
          demoSelectedThemeId
        );
        const existingOverride = prev[resolvedId];
        const currentMerged: WeddingDatabaseSchema = existingOverride
          ? {
              ...baseDummy,
              ...existingOverride,
              settings: {
                ...baseDummy.settings,
                ...(existingOverride.settings || {}),
              },
            }
          : baseDummy;
        const nextMerged = updater(currentMerged);
        return {
          ...prev,
          [resolvedId]: {
            settings: nextMerged.settings,
            tasks: nextMerged.tasks,
            guests: nextMerged.guests,
            wishes: nextMerged.wishes,
            budgetItems: nextMerged.budgetItems,
          },
        };
      });
    },
    [demoPackageTier, demoSelectedThemeId]
  );

  const handleOpenDemoManager = useCallback(
    (
      dummyClientId: string,
      tier?: ShowcasePackageTier,
      catalogThemeId?: string
    ) => {
      weddingMusicPlayer.stop();
      const resolvedDummyId =
        resolveShowcaseDummyClientId(dummyClientId) || dummyClientId;
      if (tier) setDemoPackageTier(tier);
      if (catalogThemeId !== undefined) {
        setDemoSelectedThemeId(catalogThemeId);
      } else if (!SHOWCASE_DUMMY_CLIENT_METAS.some((m) => m.id === dummyClientId || m.slug === dummyClientId)) {
        setDemoSelectedThemeId(dummyClientId);
      }
      setIsUrlGuestSessionCleared(true);
      setPreviewOverrideGuest(null);
      setManualGuestLookup({});
      setDemoManagerClientId(resolvedDummyId);
      setPublicSelectedClientId(resolvedDummyId);
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
      }
    },
    []
  );

  const handleSwitchWorkspaceClient = useCallback(
    (nextClientId: string) => {
      const normalizedWs =
        !nextClientId || nextClientId === 'client-gmail-agungkrisdiant'
          ? 'client-utama'
          : nextClientId.trim();
      setSelectedAdminWorkspaceId(normalizedWs);
      saveStoredSuperadminWorkspace(normalizedWs);
      setAdminUser((prevUser) => {
        if (!prevUser) return prevUser;
        const grp = clientGroups.find((g) => g.id === normalizedWs);
        const resolvedClientName =
          normalizedWs === 'client-demo'
            ? 'Klien Demo • Rayhan & Clarissa'
            : normalizedWs === 'client-utama'
              ? 'Klien Utama • Agung & Selo'
              : grp?.clientName || prevUser.clientName;
        const updatedUser: AdminUser = {
          ...prevUser,
          clientId: normalizedWs,
          clientName: resolvedClientName,
        };
        saveStoredAdminUser(updatedUser);
        void fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'SYNC_SESSION', user: updatedUser }),
        }).catch(() => {});
        return updatedUser;
      });
    },
    [clientGroups]
  );

  // Periodic server JWT session verification while in ADMIN mode (throttled to save Vercel Function CPU)
  useEffect(() => {
    if (viewMode !== 'ADMIN' || demoManagerClientId) return;
    let isMounted = true;
    let lastCheckedAt = Date.now();

    const verifyActiveJwtSession = async () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastCheckedAt < 300_000) return; // Max once every 5 minutes on focus
      lastCheckedAt = now;
      try {
        const res = await fetch('/api/auth', {
          cache: 'no-store',
          credentials: 'include',
        });
        if (!isMounted) return;
        if (!res.ok) {
          setAdminUser(null);
          saveStoredAdminUser(null);
          changeViewMode('PUBLIC');
          setAuthModalMode('SIGN_IN');
          setLoginErrorMsg(
            loginLang === 'EN'
              ? 'Your JWT session has expired. Please sign in again to access Planner.'
              : 'Sesi keamanan JWT Anda telah berakhir. Silakan masuk kembali untuk mengakses Planner.'
          );
          setIsLoginModalOpen(true);
          return;
        }
        const data = await res.json();
        if (!data.authenticated || !data.user) {
          setAdminUser(null);
          saveStoredAdminUser(null);
          changeViewMode('PUBLIC');
          setAuthModalMode('SIGN_IN');
          setLoginErrorMsg(
            loginLang === 'EN'
              ? 'Your JWT session has expired. Please sign in again to access Planner.'
              : 'Sesi keamanan JWT Anda telah berakhir. Silakan masuk kembali untuk mengakses Planner.'
          );
          setIsLoginModalOpen(true);
        }
      } catch {
        // Keep current session on temporary network blip
      }
    };

    const intervalId = window.setInterval(verifyActiveJwtSession, 600_000);
    const handleFocus = () => {
      void verifyActiveJwtSession();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [viewMode, demoManagerClientId, changeViewMode, loginLang]);

  const handleOpenAdminPortal = async () => {
    weddingMusicPlayer.stop();
    // Always verify live HttpOnly JWT cookie with server before opening Planner
    try {
      const res = await fetch('/api/auth', {
        cache: 'no-store',
        credentials: 'include',
      });
      const authData = res.ok ? await res.json() : { authenticated: false };
      if (authData.authenticated && authData.user) {
        const verifiedUser = authData.user as AdminUser;
        if (!adminUser) {
          setAdminUser(verifiedUser);
          saveStoredAdminUser(verifiedUser);
        }
        if (
          publicSelectedClientId &&
          !isShowcaseDummyClientId(publicSelectedClientId) &&
          isSuperadminUser(verifiedUser)
        ) {
          handleSwitchWorkspaceClient(publicSelectedClientId);
        }
        setDemoManagerClientId(null);
        setIsUrlGuestSessionCleared(true);
        setPreviewOverrideGuest(null);
        setManualGuestLookup({});
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/');
        }
        changeViewMode('ADMIN');
        return;
      }
      setAdminUser(null);
      saveStoredAdminUser(null);
    } catch {
      // If offline / network blip while already authenticated in memory, allow returning to Planner
      if (adminUser) {
        setDemoManagerClientId(null);
        setIsUrlGuestSessionCleared(true);
        setPreviewOverrideGuest(null);
        setManualGuestLookup({});
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/');
        }
        changeViewMode('ADMIN');
        return;
      }
    }

    setAuthModalMode('SIGN_IN');
    setShowCustomGoogleInput(false);
    setLoginErrorMsg('');
    setIsLoginModalOpen(true);
  };

  useEffect(() => {
    if (isLoginModalOpen) {
      setAuthModalMode('SIGN_IN');
      setShowCustomGoogleInput(false);
      setLoginErrorMsg('');
      setGooglePostAuthSession(null);
      setRegisterConsentAccepted(false);
    }
  }, [isLoginModalOpen]);

  useEffect(() => {
    if (!loginWelcomeToast) return;
    const t = window.setTimeout(() => setLoginWelcomeToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [loginWelcomeToast]);

  const handleLoginSuccess = (user: AdminUser, welcomeToastText?: string) => {
    const activePublicRealClient =
      publicSelectedClientId && !isShowcaseDummyClientId(publicSelectedClientId)
        ? publicSelectedClientId
        : null;
    const rememberedSuperWs = getStoredSuperadminWorkspace();
    const resolvedWs = isSuperadminUser(user)
      ? activePublicRealClient ||
        rememberedSuperWs ||
        (user.clientId && user.clientId !== 'client-gmail-agungkrisdiant'
          ? user.clientId
          : 'client-utama')
      : user.clientId || 'client-utama';
    if (isSuperadminUser(user)) {
      saveStoredSuperadminWorkspace(resolvedWs);
    }
    const matchedGrp = clientGroups.find((g) => g.id === resolvedWs);
    const normalizedUser: AdminUser = isSuperadminUser(user)
      ? {
          ...user,
          nama: 'Eko Agung Krisdianto',
          jabatan: 'Superadmin',
          role: 'SUPERADMIN',
          clientId: resolvedWs,
          clientName:
            resolvedWs === 'client-demo'
              ? 'Klien Demo • Rayhan & Clarissa'
              : resolvedWs === 'client-utama'
                ? 'Klien Utama • Agung & Selo'
                : matchedGrp?.clientName || user.clientName,
        }
      : user;
    setAdminUser(normalizedUser);
    saveStoredAdminUser(normalizedUser);
    // Block AdminDashboardView render with BrandLoader until live Supabase data finishes hydrating
    setIsHydratingCloudAdmin(true);
    setCloudHydrationError(null);
    void fetch('/api/auth', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'SYNC_SESSION', user: normalizedUser }),
    })
      .catch(() => {})
      .finally(() => {
        void hydrateFromCloud(true);
      });
    // Also kick off cloud hydration immediately using the verified session cookie
    void hydrateFromCloud(true);
    setSelectedAdminWorkspaceId(resolvedWs);
    setIsUrlGuestSessionCleared(true);
    setPreviewOverrideGuest(null);
    setManualGuestLookup({});
    setDemoManagerClientId(null);
    setIsLoginModalOpen(false);
    setLoginErrorMsg('');
    if (welcomeToastText) {
      setLoginWelcomeToast(welcomeToastText);
    } else {
      setLoginWelcomeToast(
        loginLang === 'EN'
          ? `Welcome back, ${user.nama}! Your Planner workspace is active.`
          : `Selamat datang kembali, ${user.nama}! Ruang kerja Planner Anda aktif.`
      );
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
    changeViewMode('ADMIN');
    appendAuditLog({
      actor: user.username,
      module: 'KEAMANAN',
      action: 'SIMPAN',
      status: 'SUCCESS',
      summary: `Login sesi Admin berhasil (${user.nama})`,
    });
  };

  const handleQuickCreateWithGoogle = useCallback(
    async (payload: {
      email: string;
      displayName?: string;
      eventTitle?: string;
      eventType?: EventCategoryType;
      packageId:
        | 'GRATIS'
        | 'PREMIUM'
        | 'BUSINESS'
        | 'ENTERPRISE'
        | 'MITRA_SILVER'
        | 'MITRA_GOLD';
      catalogThemeId?: string;
      catalogThemeName?: string;
      themePreset?: InvitationThemePresetId;
      themeLayoutArchetype?:
        | 'EDITORIAL_CLASSIC'
        | 'POLAROID_MAGAZINE'
        | 'BOTANICAL_AIRY'
        | 'NUSANTARA_HERITAGE'
        | 'MODERN_BENTO'
        | 'CINEMA_3D';
      coverImageUrl?: string;
      heroImageUrl?: string;
      isOAuthVerified?: boolean;
      accessToken?: string;
      verifiedAdminUser?: unknown;
    }) => {
      weddingMusicPlayer.stop();
      const rawEmail = payload.email.trim().toLowerCase();
      const email = rawEmail.includes('@') ? rawEmail : `${rawEmail}@gmail.com`;
      const localPart = email.split('@')[0] || 'planner';

      // Never allow entering real Admin mode without a server-verified HttpOnly session cookie.
      // Previously, falling through without a session created a local-only workspace seeded
      // with demo data whose edits silently failed 401 when saving to Supabase.
      let verifiedUser: AdminUser | null =
        payload.verifiedAdminUser &&
        typeof payload.verifiedAdminUser === 'object'
          ? (payload.verifiedAdminUser as AdminUser)
          : null;

      if (!verifiedUser && payload.accessToken) {
        try {
          const authRes = await fetch('/api/auth', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'GOOGLE_OAUTH_LOGIN',
              accessToken: payload.accessToken,
              allowAutoRegister: true,
              displayName: payload.eventTitle?.trim() || payload.displayName?.trim() || undefined,
              eventType: payload.eventType || 'WEDDING',
            }),
          });
          const authJson = await authRes.json().catch(() => ({}));
          if (authRes.ok && authJson?.success && authJson?.user) {
            verifiedUser = authJson.user as AdminUser;
          } else {
            setIsLoginModalOpen(true);
            setAuthModalMode('SIGN_IN');
            setLoginIdentifier(email);
            setLoginErrorMsg(
              authJson?.error ||
                (loginLang === 'EN'
                  ? 'Google sign-in could not be verified by the server. Please try again.'
                  : 'Verifikasi akun Google ke server gagal. Silakan coba lagi.')
            );
            return;
          }
        } catch {
          setIsLoginModalOpen(true);
          setAuthModalMode('SIGN_IN');
          setLoginErrorMsg(
            loginLang === 'EN'
              ? 'Unable to reach authentication server. Please try again.'
              : 'Gagal menghubungi server autentikasi. Silakan coba lagi.'
          );
          return;
        }
      }

      if (!verifiedUser) {
        // No verified OAuth session yet: open the Register modal prefilled so the user
        // completes real Google OAuth or email verification before entering Planner.
        setGmailAddressInput(email);
        if (payload.eventTitle) {
          setGmailEventTitleInput(payload.eventTitle);
        }
        if (payload.eventType) {
          setGmailEventTypeInput(payload.eventType);
        }
        setAuthModalMode('REGISTER');
        setLoginErrorMsg(
          loginLang === 'EN'
            ? 'Please verify your Google account or register via email verification so your workspace is safely saved to the server.'
            : 'Silakan lanjutkan melalui tombol Daftar dengan Google atau verifikasi email agar data acara Anda tersimpan aman di server.'
        );
        setIsLoginModalOpen(true);
        return;
      }

      // If this Google account is already linked to Superadmin or client-utama (e.g. primary wedding),
      // log directly into their existing workspace without touching/overwriting its settings!
      if (
        isSuperadminUser(verifiedUser) ||
        verifiedUser.clientId === 'client-utama'
      ) {
        handleLoginSuccess(
          verifiedUser,
          loginLang === 'EN'
            ? `Welcome back, ${verifiedUser.nama}! Verified via Google.`
            : `Selamat datang kembali, ${verifiedUser.nama}! Terverifikasi via Google.`
        );
        return;
      }

      const clientId = verifiedUser.clientId || `client-gmail-${email.replace(/[^a-z0-9]/g, '').slice(0, 14) || 'planner'}`;
      const cleanSlug = clientId.replace(/^client-gmail-/i, '').slice(0, 14) || 'planner';
      const mappedTier: 'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP' = 'STARTER';
      const groupTier: ClientGroupItem['packageTier'] = 'STARTER';
      const storageQuotaMb = 50;
      const effectiveEventType: EventCategoryType = payload.eventType || 'WEDDING';

      const formattedDisplayName =
        payload.displayName?.trim() ||
        verifiedUser.nama ||
        localPart
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .trim() ||
        'Planner Host';

      const cleanEventTitle = payload.eventTitle?.trim() || '';
      const effectiveCoupleLabel =
        cleanEventTitle ||
        (effectiveEventType === 'WEDDING'
          ? `${formattedDisplayName} & Pasangan`
          : formattedDisplayName);

      let groomName = formattedDisplayName;
      let brideName = 'Pasangan';
      let showSecond = effectiveEventType === 'WEDDING';
      if (cleanEventTitle) {
        if (cleanEventTitle.includes('&')) {
          const parts = cleanEventTitle.split('&').map((p) => p.trim());
          groomName = parts[0] || formattedDisplayName;
          brideName = parts[1] || 'Pasangan';
          showSecond = true;
        } else {
          groomName = cleanEventTitle;
          showSecond = false;
        }
      }

      // Hydrate latest cloud state first so we don't overwrite an already-existing workspace for this user
      await hydrateFromCloud(true);

      const nowIso = new Date().toISOString();
      const customizedSettings: WeddingSettings & Record<string, unknown> = {
        ...INITIAL_SETTINGS,
        siteTitle: 'MEPlanner — My Event Planner',
        activeClientId: clientId,
        eventType: effectiveEventType,
        storageQuotaLimitMb: storageQuotaMb,
        subscriptionPackageId: 'GRATIS',
        ownerGoogleEmail: email,
        groomFullName: groomName,
        groomNickname: groomName.split(' ')[0] || groomName,
        groomRankAndTitle: 'Mempelai Pria',
        groomUnit: '',
        groomParents: `Keluarga Besar ${groomName}`,
        groomOrigin: '',
        brideFullName: brideName,
        brideNickname: brideName.split(' ')[0] || brideName,
        brideTitle: 'Mempelai Wanita',
        brideParents: `Keluarga Besar ${brideName}`,
        brideOrigin: '',
        showSecondProfile: showSecond,
        event1Title: 'Acara Inti / Pemberkatan',
        event1Subtitle: 'Rangkaian Acara Utama',
        event1DateLabel: 'Tanggal Belum Diatur',
        event1TimeLabel: '09.00 WIB - Selesai',
        event1Venue: 'Lokasi Acara Belum Diatur',
        event1Address: '',
        event2Title: 'Resepsi / Ramah Tamah',
        event2Subtitle: 'Silakan lengkapi detail jadwal di menu Pengaturan',
        event2DateLabel: 'Tanggal Belum Diatur',
        event2TimeLabel: '11.00 WIB - Selesai',
        event2Venue: 'Lokasi Resepsi Belum Diatur',
        event2Address: '',
        event3Title: '',
        event3Subtitle: '',
        event3DateLabel: '',
        event3TimeLabel: '',
        event3Venue: '',
        event3Address: '',
        showEvent3: false,
        scheduleEvents: [
          {
            id: `ev_${cleanSlug}_1`,
            badge: 'Acara Utama',
            title: 'Acara Inti / Resepsi',
            venue: 'Lokasi Acara Belum Diatur',
            address: '',
            mapsUrl: '',
            datetime: '',
            subtitle: 'Silakan lengkapi detail acara di menu Pengaturan',
            dateLabel: 'Tanggal Belum Diatur',
            dresscode: '',
            timeLabel: '10.00 WIB - Selesai',
            enableCountdown: true,
            showOnInvitation: true,
          },
        ],
        loveStory: [],
        subtitle: effectiveCoupleLabel,
        selectedCatalogThemeId: payload.catalogThemeId || demoSelectedThemeId,
        selectedCatalogThemeName: payload.catalogThemeName,
        ...(payload.themePreset ? { themePreset: payload.themePreset } : {}),
        ...(payload.themeLayoutArchetype
          ? {
              themeLayoutArchetype: payload.themeLayoutArchetype,
              layoutArchetype: payload.themeLayoutArchetype,
              showFloralOrnaments:
                payload.themeLayoutArchetype === 'BOTANICAL_AIRY',
            }
          : {}),
        ...(payload.coverImageUrl
          ? {
              coverBgUrl: payload.coverImageUrl,
              coverSlides: [
                {
                  id: 'g-cov-1',
                  imageUrl: payload.coverImageUrl,
                  title: payload.catalogThemeName || 'Cover',
                },
              ],
            }
          : {}),
        ...(payload.heroImageUrl
          ? {
              heroPrewedUrl: payload.heroImageUrl,
              heroSlides: [
                {
                  id: 'g-her-1',
                  imageUrl: payload.heroImageUrl,
                  title: payload.catalogThemeName || 'Hero',
                },
              ],
            }
          : {}),
        updatedAt: nowIso,
        updatedBy: email,
      };
      delete customizedSettings.clientWorkspaces;

      const newGroup: ClientGroupItem = {
        id: clientId,
        clientCode: cleanSlug.toUpperCase().slice(0, 12),
        clientName: `Client • ${effectiveCoupleLabel}`,
        coupleLabel: effectiveCoupleLabel,
        packageTier: groupTier,
        status: 'ACTIVE',
        eventType: effectiveEventType,
        notes: `Google Workspace (${email}) • Paket GRATIS • Quota ${storageQuotaMb}MB`,
        createdAt: nowIso,
      };

      const nextWorkspace: ClientWorkspaceData = {
        clientId,
        settings: customizedSettings,
        tasks: [],
        guests: [],
        wishes: [],
        budgetItems: [],
        updatedAt: nowIso,
      };

      let savedRootState: WeddingDatabaseSchema | null = null;
      setState((prevRoot) => {
        const existingGroups = Array.isArray(prevRoot.settings.clientGroups)
          ? [...prevRoot.settings.clientGroups]
          : [];
        const existingGroupIdx = existingGroups.findIndex(
          (g) => g.id === clientId
        );
        if (existingGroupIdx < 0) {
          existingGroups.push(newGroup);
        }

        const existingWorkspace = prevRoot.settings.clientWorkspaces?.[clientId];
        if (existingWorkspace) {
          return prevRoot;
        }

        const nextRoot: WeddingDatabaseSchema = {
          ...prevRoot,
          settings: {
            ...prevRoot.settings,
            clientGroups: existingGroups,
            clientWorkspaces: {
              ...(prevRoot.settings.clientWorkspaces || {}),
              [clientId]: nextWorkspace,
            },
            updatedAt: nowIso,
          },
          lastSyncedAt: nowIso,
        };
        const saved = saveClientState(nextRoot, true);
        savedRootState = saved;
        return saved;
      });

      if (savedRootState) {
        void saveStateToSupabase(savedRootState);
      }

      handleLoginSuccess(
        verifiedUser,
        loginLang === 'EN'
          ? `Workspace "${effectiveCoupleLabel}" is ready! Welcome to Planner.`
          : `Ruang kerja "${effectiveCoupleLabel}" siap digunakan! Selamat datang di Planner.`
      );
    },
    [
      demoSelectedThemeId,
      loginLang,
      hydrateFromCloud,
    ]
  );

  const handleGmailLoginSubmit = async (
    e?: React.FormEvent,
    overrideEmail?: string
  ) => {
    if (e) e.preventDefault();
    setLoginErrorMsg('');
    const raw = (overrideEmail ?? gmailAddressInput).trim().toLowerCase();
    if (!raw) {
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Please enter your @gmail.com address to continue.'
          : 'Silakan masukkan alamat @gmail.com Anda terlebih dahulu.'
      );
      return;
    }

    const normalizedEmail = raw.includes('@') ? raw : `${raw}@gmail.com`;
    const localPart = normalizedEmail.split('@')[0] || 'planner';

    const isOwnerAccount =
      normalizedEmail === 'agungkrisdianto98@gmail.com' ||
      normalizedEmail === 'e98.bisnis@gmail.com' ||
      normalizedEmail === 'omeko42@gmail.com' ||
      raw === 'agungkrisdianto98' ||
      raw === 'omeko42' ||
      localPart === 'agungkrisdianto98' ||
      localPart === 'omeko42' ||
      localPart === 'e98.bisnis';

    const matchedCoSuperadmin = (state.adminUsers || []).find(
      (u) =>
        u.role === 'SUPERADMIN' &&
        ((u.email && u.email.trim().toLowerCase() === normalizedEmail) ||
          u.username.trim().toLowerCase() === raw ||
          u.username.trim().toLowerCase() === localPart)
    );

    if (isOwnerAccount || matchedCoSuperadmin) {
      setGmailAddressInput('');
      setGmailEventTitleInput('');
      setIsGmailExpanded(false);
      setAuthModalMode('SIGN_IN');
      setLoginIdentifier(normalizedEmail);
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Superadmin / Developer account detected. Please enter your password to verify access.'
          : 'Akun Superadmin / Developer terdeteksi. Silakan masukkan kata sandi Anda untuk verifikasi akses.'
      );
      return;
    }

    // Self-service signup now requires a verified email address. The server
    // sends a verification link and withholds the session until the link is
    // opened, so no account can be claimed by typing someone else's address.
    const titleToUse = gmailEventTitleInput.trim();
    setIsSubmittingLogin(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REGISTER_WORKSPACE',
          email: normalizedEmail,
          displayName: titleToUse || undefined,
          eventType: gmailEventTypeInput,
          packageId: 'GRATIS',
          catalogThemeId: demoSelectedThemeId,
          turnstileToken,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success) {
        setGmailAddressInput('');
        setGmailEventTitleInput('');
        setIsGmailExpanded(false);
        setPendingVerificationEmail(normalizedEmail);
        setTurnstileToken('');
        setTurnstileResetKey((k) => k + 1);
        return;
      }

      if (json.code === 'ACCOUNT_EXISTS') {
        // The account is already there: send them to the sign-in form
        // instead of pretending a fresh registration happened.
        setAuthModalMode('SIGN_IN');
        setLoginIdentifier(normalizedEmail);
        setLoginErrorMsg(
          loginLang === 'EN'
            ? 'This email is already registered. Please sign in.'
            : 'Email ini sudah terdaftar. Silakan masuk dengan kata sandi Anda.'
        );
        return;
      }

      if (json.code === 'CAPTCHA_FAILED') {
        setTurnstileResetKey((k) => k + 1);
        setLoginErrorMsg(
          loginLang === 'EN'
            ? 'Please complete the security check and try again.'
            : 'Silakan selesaikan verifikasi keamanan lalu coba lagi.'
        );
        return;
      }

      setLoginErrorMsg(
        json.error ||
          (loginLang === 'EN'
            ? 'Registration failed. Please try again.'
            : 'Pendaftaran gagal. Silakan coba lagi.')
      );
    } catch {
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Network error. Please try again.'
          : 'Terjadi kesalahan jaringan. Silakan coba lagi.'
      );
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handlePlannerCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErrorMsg('');
    const cleanId = loginIdentifier.trim();
    if (!cleanId || !loginPassword) {
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Please enter both email/username and password.'
          : 'Mohon isi email/username dan kata sandi Anda.'
      );
      return;
    }

    const lowerId = cleanId.toLowerCase();
    const isProtectedSuperadmin =
      lowerId === 'agungkrisdianto98@gmail.com' ||
      lowerId === 'e98.bisnis@gmail.com' ||
      lowerId === 'omeko42@gmail.com' ||
      lowerId === 'agungkrisdianto98' ||
      lowerId === 'omeko42' ||
      lowerId === 'superadmin' ||
      (state.adminUsers || []).some(
        (u) =>
          u.role === 'SUPERADMIN' &&
          (u.username.toLowerCase() === lowerId ||
            (u.email && u.email.toLowerCase() === lowerId))
      );

    setIsSubmittingLogin(true);
    try {
      if (TURNSTILE_PUBLIC_SITE_KEY && !turnstileToken) {
        setLoginErrorMsg(
          loginLang === 'EN'
            ? 'Please complete the Cloudflare Turnstile security check first.'
            : 'Mohon selesaikan verifikasi keamanan Cloudflare Turnstile terlebih dahulu.'
        );
        return;
      }
      const res = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'LOGIN',
          identifier: cleanId,
          password: loginPassword,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success && json.user) {
        setLoginIdentifier('');
        setLoginPassword('');
        setTurnstileToken('');
        setTurnstileResetKey((k) => k + 1);
        handleLoginSuccess(json.user as AdminUser);
        return;
      }
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);

      setLoginErrorMsg(
        json.error ||
          (loginLang === 'EN'
            ? 'Invalid email/username or password.'
            : 'Email/username atau kata sandi belum sesuai.')
      );
    } catch {
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Unable to reach authentication server. Please check your connection or use Google Sign-In.'
          : 'Gagal menghubungi server otentikasi. Periksa koneksi Anda atau gunakan Masuk dengan Google.'
      );
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handleAccessCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErrorMsg('');
    const code = accessCodeInput.trim();
    if (!code) {
      setLoginErrorMsg(
        loginLang === 'ID'
          ? 'Silakan masukkan kode akses undangan atau workspace.'
          : 'Please enter an invitation or workspace access code.'
      );
      return;
    }

    const lower = code.toLowerCase();
    if (
      lower === 'omeko42' ||
      lower === 'e98.bisnis@gmail.com' ||
      lower === 'agungkrisdianto98@gmail.com'
    ) {
      setAccessCodeInput('');
      setAuthModalMode('SIGN_IN');
      setLoginIdentifier(lower);
      setLoginErrorMsg(
        loginLang === 'ID'
          ? 'Akun Pemilik Sistem terdeteksi. Silakan masukkan kata sandi Anda untuk verifikasi.'
          : 'System Owner account detected. Please enter your password to verify.'
      );
      return;
    }

    const keyMatch = resolveExactKeyAcrossWorkspaces(code);
    if (keyMatch) {
      setAccessCodeInput('');
      setIsLoginModalOpen(false);
      handleSelectClientInvitationFromLanding(
        keyMatch.clientId,
        keyMatch.guest.guestName,
        keyMatch.hashToken
      );
      return;
    }

    const dummyMeta = SHOWCASE_DUMMY_CLIENT_METAS.find(
      (m) =>
        m.id.toLowerCase() === lower ||
        m.slug.toLowerCase() === lower
    );
    if (dummyMeta) {
      setAccessCodeInput('');
      setIsLoginModalOpen(false);
      handleOpenDemoManager(
        dummyMeta.id,
        demoPackageTier,
        demoSelectedThemeId
      );
      return;
    }

    const matchedGroup = clientGroups.find(
      (g) =>
        g.id.toLowerCase() === lower ||
        g.clientCode.toLowerCase() === lower
    );
    if (matchedGroup) {
      setAccessCodeInput('');
      setAuthModalMode('SIGN_IN');
      setLoginIdentifier(matchedGroup.clientCode.toLowerCase());
      setLoginErrorMsg(
        loginLang === 'ID'
          ? `Workspace "${matchedGroup.coupleLabel || matchedGroup.clientName}" ditemukan. Silakan masukkan kata sandi akun Anda untuk masuk ke Planner.`
          : `Workspace "${matchedGroup.coupleLabel || matchedGroup.clientName}" found. Please enter your account password to sign in to Planner.`
      );
      return;
    }

    setLoginErrorMsg(
      loginLang === 'ID'
        ? 'Kode akses tidak ditemukan. Pastikan kode akses 21 karakter atau kode workspace sesuai.'
        : 'Access code not found. Please check your 21-character invitation key or workspace code.'
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErrorMsg('');
    const rawEmail = gmailAddressInput.trim().toLowerCase();
    const rawTitle = gmailEventTitleInput.trim();
    if (!rawEmail) {
      setLoginErrorMsg(
        loginLang === 'ID'
          ? 'Mohon isi alamat Email Anda.'
          : 'Please enter your Email address.'
      );
      return;
    }
    if (!registerConsentAccepted) {
      setLoginErrorMsg(
        loginLang === 'ID'
          ? 'Mohon centang persetujuan Kebijakan Privasi & pemrosesan data (UU PDP) terlebih dahulu.'
          : 'Please agree to the Privacy Policy and Terms of Service first.'
      );
      return;
    }
    if (TURNSTILE_PUBLIC_SITE_KEY && !turnstileToken) {
      setLoginErrorMsg(
        loginLang === 'ID'
          ? 'Mohon selesaikan verifikasi keamanan Cloudflare Turnstile terlebih dahulu.'
          : 'Please complete the Cloudflare Turnstile security check first.'
      );
      return;
    }
    const normalizedEmail = rawEmail.includes('@')
      ? rawEmail
      : `${rawEmail}@gmail.com`;
    setIsSubmittingLogin(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REGISTER_WORKSPACE',
          email: normalizedEmail,
          displayName: rawTitle || undefined,
          eventType: gmailEventTypeInput,
          packageId: 'GRATIS',
          catalogThemeId: demoSelectedThemeId,
          turnstileToken: turnstileToken || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setGmailAddressInput('');
        setGmailEventTitleInput('');
        setRegisterPasswordInput('');
        setPendingVerificationEmail(normalizedEmail);
        setTurnstileToken('');
        setTurnstileResetKey((k) => k + 1);
        return;
      }
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
      if (json.code === 'ACCOUNT_EXISTS') {
        setAuthModalMode('SIGN_IN');
        setLoginIdentifier(normalizedEmail);
        setLoginErrorMsg(
          loginLang === 'EN'
            ? 'This email is already registered. Please sign in.'
            : 'Email ini sudah terdaftar. Silakan masuk dengan kata sandi Anda.'
        );
        return;
      }
      setLoginErrorMsg(
        json.error ||
          (loginLang === 'EN'
            ? 'Registration failed. Please try again.'
            : 'Pendaftaran gagal. Silakan coba lagi.')
      );
    } catch {
      setLoginErrorMsg(
        loginLang === 'EN'
          ? 'Network error. Please try again.'
          : 'Terjadi kesalahan jaringan. Silakan coba lagi.'
      );
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handleSyncStateAndUser = (
    nextState?: WeddingDatabaseSchema,
    nextUser?: AdminUser
  ) => {
    if (nextState) {
      setState((prev) => {
        const merged: WeddingDatabaseSchema = {
          ...prev,
          adminUsers:
            Array.isArray(nextState.adminUsers) && nextState.adminUsers.length > 0
              ? nextState.adminUsers
              : prev.adminUsers,
          settings: nextState.settings
            ? {
                ...prev.settings,
                clientGroups:
                  nextState.settings.clientGroups || prev.settings.clientGroups,
                clientWorkspaces:
                  nextState.settings.clientWorkspaces ||
                  prev.settings.clientWorkspaces,
                ...(nextState.settings.teamJoinConfig !== undefined
                  ? { teamJoinConfig: nextState.settings.teamJoinConfig }
                  : {}),
                ...(nextState.settings.pendingTeamRequests !== undefined
                  ? { pendingTeamRequests: nextState.settings.pendingTeamRequests }
                  : {}),
              }
            : prev.settings,
        };
        return saveClientState(merged, true);
      });
    }
    if (nextUser) {
      setAdminUser(nextUser);
      saveStoredAdminUser(nextUser);
    }
  };

  const handleLogoutAdmin = async () => {
    weddingMusicPlayer.stop();
    const actorName = adminUser?.username || 'admin';
    try {
      await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'LOGOUT' }),
      });
    } catch {
      // Proceed with local cleanup
    }
    isCloudHydratedRef.current = false;
    setIsCloudHydrated(false);
    setCloudHydrationError(null);
    appendAuditLog({
      actor: actorName,
      module: 'KEAMANAN',
      action: 'SIMPAN',
      status: 'SUCCESS',
      summary: `Logout dari sesi Admin (${actorName})`,
    });
    setAdminUser(null);
    saveStoredAdminUser(null);
    setIsUrlGuestSessionCleared(true);
    setPreviewOverrideGuest(null);
    setManualGuestLookup({});
    setPublicSelectedClientId(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
    changeViewMode('PUBLIC');
  };

  const handleSwitchToPublicPreview = (guest?: WeddingGuest) => {
    setIsUrlGuestSessionCleared(true);
    setManualGuestLookup({});
    if (guest) {
      setPreviewOverrideGuest(guest);
      if (typeof window !== 'undefined') {
        const hashToken =
          guest.invitationToken ||
          computeGuestInvitationHash(activeWorkspaceClientId, guest);
        window.history.pushState({}, '', `/${encodeURIComponent(hashToken)}`);
      }
    } else {
      setPreviewOverrideGuest(null);
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/');
      }
    }
    setDemoManagerClientId(null);
    setPublicSelectedClientId(activeWorkspaceClientId);
    changeViewMode('PUBLIC');
  };

  const handleOpenLandingPage = () => {
    weddingMusicPlayer.stop();
    setIsUrlGuestSessionCleared(true);
    setPreviewOverrideGuest(null);
    setManualGuestLookup({});
    setDemoManagerClientId(null);
    setPublicSelectedClientId(null);
    changeViewMode('PUBLIC');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
  };

  const handleSelectClientInvitationFromLanding = (
    clientId: string,
    guestTo?: string,
    guestCode?: string
  ) => {
    setPreviewOverrideGuest(null);
    setDemoManagerClientId(null);
    setManualGuestLookup({ to: guestTo, code: guestCode });
    setPublicSelectedClientId(clientId);
    changeViewMode('PUBLIC');
    if (typeof window !== 'undefined') {
      if (guestCode) {
        window.history.pushState({}, '', `/${encodeURIComponent(guestCode)}`);
      } else {
        const dummyMeta = SHOWCASE_DUMMY_CLIENT_METAS.find(
          (m) => m.id === clientId || m.slug === clientId
        );
        const grp = clientGroups.find((g) => g.id === clientId);
        const slug = dummyMeta
          ? dummyMeta.slug
          : clientId === 'client-utama'
            ? 'agung_selo'
            : (grp?.clientCode || clientId.replace(/^client-/i, '')).toLowerCase();
        const params = new URLSearchParams();
        params.set('client', slug);
        if (guestTo) params.set('to', guestTo);
        window.history.pushState({}, '', `/?${params.toString()}`);
      }
    }
  };

  // Projected state for the active Admin Workspace
  const activeAdminState = useMemo(
    () => projectStateForClient(state, activeWorkspaceClientId, clientGroups),
    [state, activeWorkspaceClientId, clientGroups]
  );

  // Projected state for the active Public Invitation
  const activePublicClientId = publicSelectedClientId || 'client-utama';
  const activePublicState = useMemo(() => {
    if (
      !adminUser &&
      resolvedPublicInvite &&
      resolvedPublicInvite.clientId === activePublicClientId
    ) {
      return {
        ...state,
        settings: resolvedPublicInvite.settings,
        guests: [resolvedPublicInvite.guest],
        wishes: resolvedPublicInvite.wishes,
      };
    }
    if (
      adminUser &&
      resolvedPublicInvite?.isGlobalLink &&
      resolvedPublicInvite.clientId === activePublicClientId
    ) {
      const projected = projectStateForClient(state, activePublicClientId, clientGroups);
      return {
        ...projected,
        guests: [resolvedPublicInvite.guest, ...projected.guests],
      };
    }
    if (isShowcaseDummyClientId(activePublicClientId)) {
      const baseDummy = getShowcaseDummyClientState(
        activePublicClientId,
        demoPackageTier,
        demoSelectedThemeId
      );
      const override = demoCustomOverrides[activePublicClientId];
      if (!override) return baseDummy;
      return {
        ...baseDummy,
        ...override,
        settings: { ...baseDummy.settings, ...(override.settings || {}) },
      };
    }
    return projectStateForClient(state, activePublicClientId, clientGroups);
  }, [
    adminUser,
    resolvedPublicInvite,
    state,
    activePublicClientId,
    clientGroups,
    demoPackageTier,
    demoSelectedThemeId,
    demoCustomOverrides,
  ]);

  // Optimistic Local-First + Direct Supabase Cloud CRUD Handlers (Workspace-Scoped)
  const handleUpsertTask = async (task: Partial<WeddingTask> & { title: string }) => {
    const targetId = task.id || `tsk_${Date.now().toString(36)}`;
    registerLocalItemTouch(targetId);
    const isEdit = Boolean(
      task.id && activeAdminState.tasks.some((t) => t.id === task.id)
    );
    updateClientScopedState(activeWorkspaceClientId, (prev) => {
      const exists = task.id && prev.tasks.some((t) => t.id === task.id);
      const nextTasks = exists
        ? prev.tasks.map((t) =>
            t.id === task.id
              ? ({
                  ...t,
                  ...task,
                  done:
                    typeof task.done === 'boolean'
                      ? task.done
                      : task.status === 'SELESAI',
                  status: task.status || (task.done ? 'SELESAI' : t.status),
                } as WeddingTask)
              : t
          )
        : [
            ...prev.tasks,
            {
              id: targetId,
              category: task.category || 'Acara',
              timelinePhase: task.timelinePhase || 'H-60 s/d H-30',
              title: task.title,
              due: task.due || '2026-11-01',
              priority: task.priority || 'Sedang',
              owner: task.owner || 'Bersama',
              status: task.status || 'BELUM',
              notes: task.notes || '',
              done: Boolean(task.done),
              doneAt: task.doneAt || '',
              createdAt: new Date().toISOString().slice(0, 10),
              updatedAt: new Date().toISOString().slice(0, 10),
              updatedBy: adminUser?.username || 'admin',
            } as WeddingTask,
          ];
      return { ...prev, tasks: nextTasks };
    });
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'CHECKLIST',
      action: isEdit ? 'EDIT' : 'TAMBAH',
      status: 'SUCCESS',
      summary: `${isEdit ? 'Memperbarui' : 'Menambahkan'} tugas checklist: "${task.title}"`,
      detail: `Kategori: ${task.category || 'Acara'} • Status: ${task.status || 'BELUM'}`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('UPSERT_TASK', { ...task, id: targetId });
    }
  };

  const handleDeleteTask = async (id: string) => {
    registerExplicitCloudDeletion('tasks', id);
    const target = activeAdminState.tasks.find((t) => t.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
      settings: {
        ...prev.settings,
        deletedIdsRegistry: {
          ...(prev.settings.deletedIdsRegistry || {}),
          tasks: Array.from(
            new Set([...(prev.settings.deletedIdsRegistry?.tasks || []), id])
          ),
        },
        updatedAt: new Date().toISOString(),
      },
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'CHECKLIST',
      action: 'HAPUS',
      status: 'SUCCESS',
      summary: `Menghapus tugas checklist: "${target?.title || id}"`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('DELETE_TASK', { id });
    }
  };

  const handleUpsertGuest = async (
    guest: Partial<WeddingGuest> & { guestName: string }
  ) => {
    const targetId = guest.id || `gst_${Date.now().toString(36)}`;
    registerLocalItemTouch(targetId);
    const existingGuest = guest.id
      ? activeAdminState.guests.find((g) => g.id === guest.id)
      : undefined;
    const isEdit = Boolean(existingGuest);
    const maxCodeNum = activeAdminState.guests.reduce((max, g) => {
      const m = /INV-(\d+)/i.exec(g.invitationCode || '');
      const num = m ? parseInt(m[1], 10) : 0;
      return num > max ? num : max;
    }, activeAdminState.guests.length);
    const resolvedInvitationCode =
      guest.invitationCode ||
      existingGuest?.invitationCode ||
      `INV-${String(maxCodeNum + 1).padStart(4, '0')}`;
    const resolvedInvitationToken =
      guest.invitationToken ||
      existingGuest?.invitationToken ||
      computeGuestInvitationHash(activeWorkspaceClientId, {
        id: targetId,
        invitationCode: resolvedInvitationCode,
        guestName: existingGuest?.guestName || guest.guestName,
      });

    const nowIso = new Date().toISOString();
    updateClientScopedState(activeWorkspaceClientId, (prev) => {
      const exists = guest.id && prev.guests.some((g) => g.id === guest.id);
      const nextGuests = exists
        ? prev.guests.map((g) =>
            g.id === guest.id
              ? ({
                  ...g,
                  ...guest,
                  invitationCode: g.invitationCode || resolvedInvitationCode,
                  invitationToken: g.invitationToken || resolvedInvitationToken,
                  updatedAt: nowIso,
                } as WeddingGuest)
              : g
          )
        : [
            ...prev.guests,
            {
              id: targetId,
              invitationCode: resolvedInvitationCode,
              invitationToken: resolvedInvitationToken,
              guestName: guest.guestName,
              guestType: guest.guestType || 'Keluarga',
              side: guest.side || 'Mempelai Pria',
              institution: guest.institution || '',
              invitationFormat: guest.invitationFormat || 'Cetak Tebal',
              priority: guest.priority || 'P2 - Utama',
              cardQty: Number(guest.cardQty) || 1,
              pax: Number(guest.pax) || 1,
              phone: guest.phone || '',
              address: guest.address || '',
              deliveryStatus: guest.deliveryStatus || 'Belum Disiapkan',
              rsvpStatus: guest.rsvpStatus || 'Belum Konfirmasi',
              attendanceStatus: guest.attendanceStatus || 'Belum Dicek',
              notes: guest.notes || '',
              createdAt: nowIso.slice(0, 10),
              updatedAt: nowIso,
              updatedBy: adminUser?.username || 'admin',
            } as WeddingGuest,
          ];
      const updatedGuestObj = exists
        ? nextGuests.find((g) => g.id === guest.id)
        : undefined;
      const nextWishes = updatedGuestObj
        ? prev.wishes.map((w) => {
            const isSameGuest =
              (w.guestId && w.guestId === updatedGuestObj.id) ||
              (w.invitationCode &&
                updatedGuestObj.invitationCode &&
                w.invitationCode.toLowerCase() ===
                  updatedGuestObj.invitationCode.toLowerCase());
            if (!isSameGuest) return w;
            const syncedRsvp = updatedGuestObj.rsvpStatus || w.rsvpStatus;
            return {
              ...w,
              guestName: updatedGuestObj.guestName,
              rsvpStatus: syncedRsvp,
              pax:
                syncedRsvp === 'Hadir'
                  ? Number(updatedGuestObj.confirmedPax || updatedGuestObj.pax) || 1
                  : 0,
            };
          })
        : prev.wishes;
      return { ...prev, guests: nextGuests, wishes: nextWishes };
    });
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'TAMU',
      action: isEdit ? 'EDIT' : 'TAMBAH',
      status: 'SUCCESS',
      summary: `${isEdit ? 'Memperbarui' : 'Menambahkan'} data tamu: "${guest.guestName}"`,
      detail: `Format: ${guest.invitationFormat || 'Cetak Tebal'} • RSVP: ${guest.rsvpStatus || 'Belum Konfirmasi'}`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('UPSERT_GUEST', {
        ...guest,
        id: targetId,
        invitationCode: resolvedInvitationCode,
        invitationToken: resolvedInvitationToken,
        updatedAt: nowIso,
      });
    }
  };

  const handleDeleteGuest = async (id: string) => {
    registerExplicitCloudDeletion('guests', id);
    const target = activeAdminState.guests.find((g) => g.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      guests: prev.guests.filter((g) => g.id !== id),
      settings: {
        ...prev.settings,
        deletedIdsRegistry: {
          ...(prev.settings.deletedIdsRegistry || {}),
          guests: Array.from(
            new Set([...(prev.settings.deletedIdsRegistry?.guests || []), id])
          ),
        },
        updatedAt: new Date().toISOString(),
      },
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'TAMU',
      action: 'HAPUS',
      status: 'SUCCESS',
      summary: `Menghapus tamu undangan: "${target?.guestName || id}"`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('DELETE_GUEST', { id });
    }
  };

  const handleSubmitPublicRsvp = async (payload: {
    guestName: string;
    invitationCode?: string;
    institution?: string;
    relation?: string;
    phone?: string;
    rsvpStatus: RsvpStatus;
    pax: number;
    sessionChoice?: WeddingGuest['sessionChoice'];
    message?: string;
    originalUrlGuestParam?: string;
    originalUrlCodeParam?: string;
    matchedGuestRecordName?: string;
    userAgent?: string;
    devicePlatform?: string;
    turnstileToken?: string;
  }) => {
    const cleanName = payload.guestName.trim() || 'Tamu Kehormatan';
    const submittedPax = Math.max(0, Number(payload.pax) || 0);
    const nowIso = new Date().toISOString();
    const nowDate = nowIso.slice(0, 10);

    const modAnalysis = analyzeWishModeration(
      {
        guestName: cleanName,
        message: payload.message || '',
        institution: payload.institution || '',
        originalUrlGuestParam: payload.originalUrlGuestParam,
        matchedGuestRecordName: payload.matchedGuestRecordName,
      },
      activePublicState.settings.moderationBlockedKeywords
    );

    const applyRsvpUpdate = (
      prev: WeddingDatabaseSchema
    ): WeddingDatabaseSchema => {
      const nextGuests = [...prev.guests];
      let tokenIdx = -1;
      if (payload.invitationCode) {
        const cleanCode = payload.invitationCode.trim().toLowerCase();
        tokenIdx = nextGuests.findIndex(
          (g) =>
            g.invitationCode.toLowerCase() === cleanCode ||
            computeGuestInvitationHash(activePublicClientId, g).toLowerCase() ===
              cleanCode
        );
      }
      if (tokenIdx < 0 && payload.originalUrlCodeParam) {
        const cleanParamCode = payload.originalUrlCodeParam
          .trim()
          .toLowerCase();
        tokenIdx = nextGuests.findIndex(
          (g) =>
            g.invitationCode.toLowerCase() === cleanParamCode ||
            computeGuestInvitationHash(activePublicClientId, g).toLowerCase() ===
              cleanParamCode
        );
      }
      const tokenGuest = tokenIdx >= 0 ? nextGuests[tokenIdx] : undefined;
      const isGroupSubmission = Boolean(
        tokenGuest &&
          isGroupGuest(tokenGuest) &&
          tokenGuest.guestName.trim().toLowerCase() !== cleanName.toLowerCase()
      );
      if (isGroupSubmission && tokenGuest) {
        nextGuests[tokenIdx] = {
          ...tokenGuest,
          deliveryStatus: 'Sudah Diterima',
          updatedAt: nowDate,
        };
      }

      let targetIdx = isGroupSubmission
        ? nextGuests.findIndex(
            (g) => g.guestName.toLowerCase() === cleanName.toLowerCase()
          )
        : tokenIdx;
      if (targetIdx < 0 && !isGroupSubmission) {
        targetIdx = nextGuests.findIndex(
          (g) => g.guestName.toLowerCase() === cleanName.toLowerCase()
        );
      }
      if (targetIdx < 0 && !isGroupSubmission && payload.matchedGuestRecordName) {
        targetIdx = nextGuests.findIndex(
          (g) =>
            g.guestName.toLowerCase() ===
            payload.matchedGuestRecordName!.trim().toLowerCase()
        );
      }

      let targetGuest: WeddingGuest;
      if (targetIdx >= 0) {
        const existing = nextGuests[targetIdx];
        targetGuest = {
          ...existing,
          rsvpStatus: payload.rsvpStatus,
          confirmedPax: payload.rsvpStatus === 'Hadir' ? submittedPax : 0,
          pax: submittedPax > 0 ? submittedPax : existing.pax,
          phone: payload.phone || existing.phone,
          institution: payload.institution || existing.institution,
          sessionChoice: payload.sessionChoice || existing.sessionChoice,
          wishes: payload.message || existing.wishes,
          updatedAt: nowDate,
          updatedBy: 'Public RSVP Online',
        };
        nextGuests[targetIdx] = targetGuest;
      } else {
        targetGuest = {
          id: `guest_rsvp_${Date.now().toString(36)}`,
          invitationCode:
            payload.invitationCode ||
            `INV-${String(nextGuests.length + 1).padStart(4, '0')}`,
          guestName: cleanName,
          guestType: 'Teman/Sahabat',
          side: 'Bersama',
          institution:
            payload.institution || payload.relation || 'Tamu Undangan Digital',
          invitationFormat: 'Online',
          priority: 'P2 - Utama',
          cardQty: 0,
          pax: submittedPax || 2,
          confirmedPax: payload.rsvpStatus === 'Hadir' ? submittedPax : 0,
          phone: payload.phone || '',
          address: '',
          deliveryStatus: 'Sudah Diterima',
          rsvpStatus: payload.rsvpStatus,
          attendanceStatus: 'Belum Dicek',
          notes: 'Konfirmasi mandiri melalui halaman Undangan Digital',
          wishes: payload.message || '',
          sessionChoice: payload.sessionChoice || 'Pemberkatan & Resepsi',
          createdAt: nowDate,
          updatedAt: nowDate,
          updatedBy: 'Public RSVP Online',
        };
        nextGuests.push(targetGuest);
      }

      const rawMessage = (payload.message || '').trim();
      const nextWishes =
        rawMessage.length > 0
          ? [
              {
                id: `wish_${Date.now().toString(36)}`,
                guestId: targetGuest.id,
                invitationCode: targetGuest.invitationCode,
                guestName: cleanName,
                institution: (() => {
                  const v = (payload.institution || '').trim();
                  if (v && v !== '-' && v.toLowerCase() !== 'di tempat') return v;
                  const gInst = (targetGuest.institution || '').trim();
                  if (gInst && gInst !== '-' && gInst.toLowerCase() !== 'di tempat') return gInst;
                  return '';
                })(),
                relation: payload.relation || targetGuest.guestType || 'Tamu Kehormatan',
                phone: payload.phone || targetGuest.phone || '',
                rsvpStatus: payload.rsvpStatus,
                pax: payload.rsvpStatus === 'Hadir' ? submittedPax : 0,
                message: rawMessage,
                createdAt: nowIso,
                isPinned: false,
                moderationStatus: modAnalysis.isNegative ? 'FLAGGED' : 'APPROVED',
                flaggedReason: modAnalysis.flaggedReason || undefined,
                originalUrlGuestParam: payload.originalUrlGuestParam,
                originalUrlCodeParam: payload.originalUrlCodeParam,
                matchedGuestRecordName:
                  payload.matchedGuestRecordName ||
                  (targetIdx >= 0 ? targetGuest.guestName : undefined),
                userAgent: payload.userAgent,
                devicePlatform: payload.devicePlatform,
                clientId: activePublicClientId,
              } as GuestWish,
              ...prev.wishes,
            ]
          : prev.wishes;

      return {
        ...prev,
        guests: nextGuests,
        wishes: nextWishes,
      };
    };

    if (isShowcaseDummyClientId(activePublicClientId)) {
      updateDemoClientState(activePublicClientId, applyRsvpUpdate);
      return;
    }

    const rsvpRes = await fetch('/api/wedding', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SUBMIT_RSVP',
        payload: {
          ...payload,
          clientId: activePublicClientId,
          invitationToken: payload.originalUrlCodeParam || undefined,
        },
      }),
    });
    const rsvpJson = (await rsvpRes.json().catch(() => null)) as
      | { success?: boolean; error?: string; cloudSaved?: boolean }
      | null;
    if (!rsvpRes.ok || !rsvpJson?.success) {
      throw new Error(
        rsvpJson?.error ||
          'Gagal menyimpan konfirmasi RSVP ke server. Silakan coba lagi.'
      );
    }

    updateClientScopedState(activePublicClientId, applyRsvpUpdate);

    appendAuditLog({
      actor: cleanName,
      module: 'DOA_RSVP',
      action: 'TAMBAH',
      status: modAnalysis.isNegative || modAnalysis.isSpoofedIdentity ? 'WARNING' : 'SUCCESS',
      summary: modAnalysis.isNegative
        ? `🚨 KOMENTAR NEGATIF TERDETEKSI dari "${cleanName}" (${modAnalysis.flaggedReason})`
        : `Konfirmasi RSVP & Doa masuk dari "${cleanName}" (${payload.rsvpStatus})`,
      detail: `Link Asli: ${payload.originalUrlGuestParam || '-'} (${
        payload.originalUrlCodeParam || '-'
      }) • WA: ${payload.phone || '-'} • Device: ${
        payload.devicePlatform || '-'
      } • Pesan: ${(payload.message || '').slice(0, 120)}`,
    });
  };

  const handlePublicGuestCheckIn = async (payload: {
    guestId?: string;
    invitationCode?: string;
    hashToken?: string;
    guestName?: string;
    pax?: number;
  }): Promise<WeddingGuest> => {
    const cleanName = (payload.guestName || '').trim() || 'Tamu Kehormatan';
    const cleanCode = (payload.invitationCode || '').trim().toLowerCase();
    const cleanHash = (payload.hashToken || '').trim().toLowerCase();
    const nowDate = new Date().toISOString().slice(0, 10);

    let resolvedGuest: WeddingGuest | null = null;

    const applyCheckInUpdate = (
      prev: WeddingDatabaseSchema
    ): WeddingDatabaseSchema => {
      const nextGuests = [...prev.guests];
      let targetIdx = -1;

      if (payload.guestId) {
        targetIdx = nextGuests.findIndex((g) => g.id === payload.guestId);
      }
      if (targetIdx < 0 && cleanHash) {
        targetIdx = nextGuests.findIndex(
          (g) =>
            (g.invitationToken || '').trim().toLowerCase() === cleanHash ||
            computeGuestInvitationHash(activePublicClientId, g).toLowerCase() ===
              cleanHash ||
            g.invitationCode.trim().toLowerCase() === cleanHash
        );
      }
      if (targetIdx < 0 && cleanCode) {
        targetIdx = nextGuests.findIndex(
          (g) =>
            g.invitationCode.trim().toLowerCase() === cleanCode ||
            computeGuestInvitationHash(activePublicClientId, g).toLowerCase() ===
              cleanCode
        );
      }
      if (targetIdx < 0 && cleanName) {
        targetIdx = nextGuests.findIndex(
          (g) => g.guestName.trim().toLowerCase() === cleanName.toLowerCase()
        );
      }

      if (targetIdx >= 0) {
        const existing = nextGuests[targetIdx];
        const nextPax =
          Number(payload.pax) || existing.confirmedPax || existing.pax || 2;
        const updated: WeddingGuest = {
          ...existing,
          rsvpStatus: 'Hadir',
          attendanceStatus: 'Hadir di Lokasi',
          confirmedPax: nextPax,
          updatedAt: nowDate,
          updatedBy: 'QR Scan Check-In',
        };
        nextGuests[targetIdx] = updated;
        resolvedGuest = updated;
      } else {
        const created: WeddingGuest = {
          id: `guest_qr_${Date.now().toString(36)}`,
          invitationCode:
            payload.invitationCode ||
            `INV-${String(nextGuests.length + 1).padStart(4, '0')}`,
          guestName: cleanName,
          guestType: 'Teman/Sahabat',
          side: 'Bersama',
          institution: 'Tamu Check-In QR',
          invitationFormat: 'Online',
          priority: 'P2 - Utama',
          cardQty: 0,
          pax: Number(payload.pax) || 2,
          confirmedPax: Number(payload.pax) || 2,
          phone: '',
          address: '',
          deliveryStatus: 'Sudah Diterima',
          rsvpStatus: 'Hadir',
          attendanceStatus: 'Hadir di Lokasi',
          notes: 'Check-In otomatis melalui Scan QR Code Lokasi',
          createdAt: nowDate,
          updatedAt: nowDate,
          updatedBy: 'QR Scan Check-In',
        };
        nextGuests.push(created);
        resolvedGuest = created;
      }

      return {
        ...prev,
        guests: nextGuests,
      };
    };

    markInitialCloudHydrationComplete();

    if (isShowcaseDummyClientId(activePublicClientId)) {
      updateDemoClientState(activePublicClientId, applyCheckInUpdate);
    } else {
      updateClientScopedState(activePublicClientId, applyCheckInUpdate);
    }

    const finalGuest: WeddingGuest = resolvedGuest || {
      id: `guest_qr_${Date.now().toString(36)}`,
      invitationCode: payload.invitationCode || 'INV-QR',
      guestName: cleanName,
      guestType: 'Teman/Sahabat',
      side: 'Bersama',
      institution: 'Tamu Check-In QR',
      invitationFormat: 'Online',
      priority: 'P2 - Utama',
      cardQty: 0,
      pax: Number(payload.pax) || 2,
      confirmedPax: Number(payload.pax) || 2,
      phone: '',
      address: '',
      deliveryStatus: 'Sudah Diterima',
      rsvpStatus: 'Hadir',
      attendanceStatus: 'Hadir di Lokasi',
      notes: 'Check-In otomatis melalui Scan QR Code Lokasi',
      createdAt: nowDate,
      updatedAt: nowDate,
      updatedBy: 'QR Scan Check-In',
    };

    registerLocalItemTouch(finalGuest.id);

    appendAuditLog({
      actor: finalGuest.guestName,
      module: 'TAMU',
      action: 'EDIT',
      status: 'SUCCESS',
      summary: `✓ CHECK-IN QR: "${finalGuest.guestName}" (${finalGuest.invitationCode}) tercatat Hadir di Lokasi`,
      detail: `Kuota: ${finalGuest.confirmedPax || finalGuest.pax || 2} Pax • Prioritas: ${finalGuest.priority}`,
    });

    if (activePublicClientId === 'client-utama') {
      await mutateServer('PUBLIC_CHECKIN_QR', finalGuest);
    }

    return finalGuest;
  };

  const handleTogglePinWish = async (id: string) => {
    const target = activeAdminState.wishes.find((w) => w.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      wishes: prev.wishes.map((w) =>
        w.id === id ? { ...w, isPinned: !w.isPinned } : w
      ),
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'DOA_RSVP',
      action: 'EDIT',
      status: 'SUCCESS',
      summary: `${target?.isPinned ? 'Melepas sematan' : 'Menyematkan'} ucapan doa dari "${target?.guestName || id}"`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('TOGGLE_PIN_WISH', { id });
    }
  };

  const handleReplyWish = async (id: string, replyFromCouple: string) => {
    const target = activeAdminState.wishes.find((w) => w.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      wishes: prev.wishes.map((w) =>
        w.id === id ? { ...w, replyFromCouple } : w
      ),
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'DOA_RSVP',
      action: 'EDIT',
      status: 'SUCCESS',
      summary: `Membalas ucapan doa dari "${target?.guestName || id}"`,
      detail: replyFromCouple.slice(0, 140),
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('REPLY_WISH', { id, replyFromCouple });
    }
  };

  const handleModerateWish = async (
    id: string,
    moderationStatus: 'APPROVED' | 'FLAGGED' | 'HIDDEN',
    flaggedReason?: string
  ) => {
    const target = activeAdminState.wishes.find((w) => w.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      wishes: prev.wishes.map((w) =>
        w.id === id
          ? {
              ...w,
              moderationStatus,
              ...(flaggedReason !== undefined ? { flaggedReason } : {}),
            }
          : w
      ),
    }));
    appendAuditLog({
      actor: adminUser?.username || 'superadmin',
      module: 'MODERASI_KOMENTAR',
      action: 'EDIT',
      status: moderationStatus === 'APPROVED' ? 'SUCCESS' : 'WARNING',
      summary: `Moderasi komentar "${target?.guestName || id}" diubah menjadi ${moderationStatus}`,
      detail: `Isi: ${(target?.message || '').slice(0, 100)}`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('MODERATE_WISH', {
        id,
        moderationStatus,
        flaggedReason,
      });
    }
  };

  const handleDeleteWish = async (id: string) => {
    registerExplicitCloudDeletion('wishes', id);
    const syntheticGuestId = id.startsWith('rsvp_guest_')
      ? id.replace(/^rsvp_guest_/, '')
      : undefined;
    const target = activeAdminState.wishes.find((w) => w.id === id);

    updateClientScopedState(activeWorkspaceClientId, (prev) => {
      const remainingWishes = prev.wishes.filter((w) => w.id !== id);
      const removedWalkInGuestIds: string[] = [];

      const nextGuests = prev.guests
        .map((g) => {
          const isMatched =
            (syntheticGuestId && g.id === syntheticGuestId) ||
            (target &&
              ((target.guestId && g.id === target.guestId) ||
                (target.invitationCode &&
                  g.invitationCode &&
                  g.invitationCode.toLowerCase() ===
                    target.invitationCode.toLowerCase()) ||
                g.guestName.trim().toLowerCase() ===
                  target.guestName.trim().toLowerCase()));

          if (!isMatched) return g;

          const stillHasOtherWish = remainingWishes.some(
            (w) =>
              (w.guestId && w.guestId === g.id) ||
              (w.invitationCode &&
                g.invitationCode &&
                w.invitationCode.toLowerCase() ===
                  g.invitationCode.toLowerCase()) ||
              w.guestName.trim().toLowerCase() ===
                g.guestName.trim().toLowerCase()
          );
          if (stillHasOtherWish) return g;

          if (g.id.startsWith('guest_rsvp_')) {
            removedWalkInGuestIds.push(g.id);
            registerExplicitCloudDeletion('guests', g.id);
            return null;
          }

          return {
            ...g,
            rsvpStatus: 'Belum Konfirmasi' as const,
            attendanceStatus: 'Belum Dicek' as const,
            wishes: '',
          };
        })
        .filter((g): g is WeddingGuest => g !== null);

      return {
        ...prev,
        guests: nextGuests,
        wishes: remainingWishes,
        settings: {
          ...prev.settings,
          deletedIdsRegistry: {
            ...(prev.settings.deletedIdsRegistry || {}),
            wishes: Array.from(
              new Set([...(prev.settings.deletedIdsRegistry?.wishes || []), id])
            ),
            guests: Array.from(
              new Set([
                ...(prev.settings.deletedIdsRegistry?.guests || []),
                ...removedWalkInGuestIds,
              ])
            ),
          },
          updatedAt: new Date().toISOString(),
        },
      };
    });
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'DOA_RSVP',
      action: 'HAPUS',
      status: 'SUCCESS',
      summary: `Menghapus ucapan doa / reset RSVP dari "${target?.guestName || id}"`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('DELETE_WISH', { id });
    }
  };

  const handleUpsertBudget = async (
    item: Partial<BudgetVendorItem> & { itemName: string }
  ) => {
    const targetId = item.id || `bgt_${Date.now().toString(36)}`;
    registerLocalItemTouch(targetId);
    const isEdit = Boolean(
      item.id && activeAdminState.budgetItems.some((b) => b.id === item.id)
    );
    updateClientScopedState(activeWorkspaceClientId, (prev) => {
      const exists = item.id && prev.budgetItems.some((b) => b.id === item.id);
      const nextBudget = exists
        ? prev.budgetItems.map((b) =>
            b.id === item.id ? ({ ...b, ...item } as BudgetVendorItem) : b
          )
        : [
            ...prev.budgetItems,
            {
              id: targetId,
              category: item.category || 'Administrasi & Lainnya',
              itemName: item.itemName,
              vendorName: item.vendorName || '',
              vendorContact: item.vendorContact || '',
              pic: item.pic || 'Bersama',
              estimatedCost: Number(item.estimatedCost) || 0,
              actualCost: Number(item.actualCost) || 0,
              paidAmount: Number(item.paidAmount) || 0,
              paymentStatus: item.paymentStatus || 'BELUM_DP',
              dueDate: item.dueDate || '2026-12-01',
              notes: item.notes || '',
              updatedAt: new Date().toISOString().slice(0, 10),
            } as BudgetVendorItem,
          ];
      return { ...prev, budgetItems: nextBudget };
    });
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'MONETER',
      action: isEdit ? 'EDIT' : 'TAMBAH',
      status: 'SUCCESS',
      summary: `${isEdit ? 'Memperbarui' : 'Menambahkan'} pos anggaran/vendor: "${item.itemName}"`,
      detail: `Kategori: ${item.category || '-'} • Status: ${item.paymentStatus || 'BELUM_DP'}`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('UPSERT_BUDGET', { ...item, id: targetId });
    }
  };

  const handleDeleteBudget = async (id: string) => {
    registerExplicitCloudDeletion('budgets', id);
    const target = activeAdminState.budgetItems.find((b) => b.id === id);
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      budgetItems: prev.budgetItems.filter((b) => b.id !== id),
      settings: {
        ...prev.settings,
        deletedIdsRegistry: {
          ...(prev.settings.deletedIdsRegistry || {}),
          budgets: Array.from(
            new Set([...(prev.settings.deletedIdsRegistry?.budgets || []), id])
          ),
        },
        updatedAt: new Date().toISOString(),
      },
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'MONETER',
      action: 'HAPUS',
      status: 'SUCCESS',
      summary: `Menghapus pos anggaran/vendor: "${target?.itemName || id}"`,
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('DELETE_BUDGET', { id });
    }
  };

  const handleUpdateSettings = useCallback(
    async (partial: Partial<WeddingSettings>, silentAutoSave?: boolean) => {
      updateClientScopedState(activeWorkspaceClientId, (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...partial,
          updatedAt: new Date().toISOString(),
        },
      }));
      if (!silentAutoSave) {
        const changedKeys = Object.keys(partial).filter(
          (k) => k !== 'updatedAt' && k !== 'updatedBy'
        );
        appendAuditLog({
          actor: partial.updatedBy || adminUser?.username || 'admin',
          module: 'MEMPELAI',
          action: 'SIMPAN',
          status: 'SUCCESS',
          summary: 'Menyimpan perubahan pengaturan & konten undangan ke Supabase',
          detail: `Field: ${changedKeys.slice(0, 8).join(', ')}`,
        });
      }
      if (activeWorkspaceClientId === 'client-utama') {
        await mutateServer('UPDATE_SETTINGS', partial);
      }
    },
    [mutateServer, adminUser, activeWorkspaceClientId, updateClientScopedState]
  );

  const handleSyncGoogleSheets = async (): Promise<string> => {
    try {
      const res = await fetch('/api/sync-sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetId: activeAdminState.settings.googleSheetId }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const saved = saveClientState(json.data, true);
        setState(saved);
        return json.message || 'Sinkronisasi berhasil!';
      }
      return json.error || 'Gagal melakukan sinkronisasi.';
    } catch {
      return 'Menggunakan database Supabase Cloud aktif.';
    }
  };

  const handleImportBackup = async (payload: Partial<WeddingDatabaseSchema>) => {
    updateClientScopedState(activeWorkspaceClientId, (prev) => ({
      ...prev,
      ...(payload.settings
        ? { settings: { ...prev.settings, ...payload.settings } }
        : {}),
      ...(Array.isArray(payload.tasks) ? { tasks: payload.tasks } : {}),
      ...(Array.isArray(payload.guests) ? { guests: payload.guests } : {}),
      ...(Array.isArray(payload.wishes) ? { wishes: payload.wishes } : {}),
      ...(Array.isArray(payload.budgetItems)
        ? { budgetItems: payload.budgetItems }
        : {}),
    }));
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'DATABASE',
      action: 'SIMPAN',
      status: 'SUCCESS',
      summary: 'Memulihkan (Import) data dari file Backup JSON ke Supabase',
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('IMPORT_BACKUP', payload);
    }
  };

  const handleResetDefault = async () => {
    const resetState: WeddingDatabaseSchema = {
      settings: { ...INITIAL_SETTINGS, updatedAt: new Date().toISOString() },
      tasks: [...INITIAL_TASKS],
      guests: [...INITIAL_GUESTS],
      wishes: [...INITIAL_WISHES],
      budgetItems: [...INITIAL_BUDGET_ITEMS],
      adminUsers: state.adminUsers?.length ? state.adminUsers : [...INITIAL_ADMIN_USERS],
      lastSyncedAt: new Date().toISOString(),
    };
    updateClientScopedState(activeWorkspaceClientId, () => resetState);
    if (activeWorkspaceClientId === 'client-utama') {
      void saveStateToSupabase(resetState, { forceOverwrite: true });
    }
    appendAuditLog({
      actor: adminUser?.username || 'admin',
      module: 'DATABASE',
      action: 'HAPUS',
      status: 'WARNING',
      summary: 'Mereset seluruh database kembali ke pengaturan awal kosong',
    });
    if (activeWorkspaceClientId === 'client-utama') {
      await mutateServer('RESET_DEFAULT', {});
    }
  };

  const handleTrackPublicAnalytics = useCallback(
    (payload: {
      type: InvitationInteractionType;
      guestName?: string;
      invitationCode?: string;
      detail?: string;
      deviceInfo?: string;
    }) => {
      if (isShowcaseDummyClientId(activePublicClientId)) {
        updateDemoClientState(activePublicClientId, (prev) => {
          const nextAnalytics = appendInvitationAnalyticsEvent(
            prev.settings,
            payload,
            prev.guests,
            prev.wishes
          );
          return {
            ...prev,
            settings: {
              ...prev.settings,
              invitationAnalytics: nextAnalytics,
            },
          };
        });
        return;
      }
      if (!isCloudHydratedRef.current) return;
      // Only sync to Supabase Cloud on intentional RSVP/share actions; passive page views stay local to save Egress
      const shouldSyncToCloud =
        payload.type === 'SUBMIT_RSVP' ||
        payload.type === 'SHARE_WA' ||
        payload.type === 'COPY_LINK';

      setState((prevRoot) => {
        if (!activePublicClientId || activePublicClientId === 'client-utama') {
          const nextAnalytics = appendInvitationAnalyticsEvent(
            prevRoot.settings,
            payload,
            prevRoot.guests,
            prevRoot.wishes
          );
          const updatedRoot: WeddingDatabaseSchema = {
            ...prevRoot,
            settings: {
              ...prevRoot.settings,
              invitationAnalytics: nextAnalytics,
            },
          };
          return saveClientState(updatedRoot, shouldSyncToCloud);
        }
        return prevRoot;
      });
    },
    [
      activePublicClientId,
      updateClientScopedState,
      updateDemoClientState,
      mutateServer,
    ]
  );

  const handleUpsertCommercialPayment = useCallback(
    async (
      incomingTx: CommercialPaymentTransaction
    ): Promise<{
      ok: boolean;
      transaction: CommercialPaymentTransaction;
      timedOut?: boolean;
      error?: string;
    }> => {
      const nowIso = new Date().toISOString();
      let mergedTx: CommercialPaymentTransaction = {
        ...incomingTx,
        updatedAt: nowIso,
      };
      let capturedNextState: WeddingDatabaseSchema | null = null;

      setState((prev) => {
        const currentList = Array.isArray(prev.settings.commercialPayments)
          ? prev.settings.commercialPayments
          : [];
        const existingIdx = currentList.findIndex(
          (item) =>
            item.idempotencyKey === incomingTx.idempotencyKey ||
            item.id === incomingTx.id
        );

        let nextList: CommercialPaymentTransaction[];
        if (existingIdx >= 0) {
          const existing = currentList[existingIdx];
          mergedTx = {
            ...existing,
            ...incomingTx,
            id: existing.id,
            orderId: existing.orderId,
            idempotencyKey: existing.idempotencyKey,
            createdAt: existing.createdAt,
            retryCount:
              incomingTx.retryCount > existing.retryCount
                ? incomingTx.retryCount
                : existing.retryCount,
            updatedAt: nowIso,
          };
          nextList = currentList.map((item, idx) =>
            idx === existingIdx ? mergedTx : item
          );
        } else {
          mergedTx = {
            ...incomingTx,
            createdAt: incomingTx.createdAt || nowIso,
            updatedAt: nowIso,
          };
          nextList = [mergedTx, ...currentList];
        }

        let nextClientGroups = Array.isArray(prev.settings.clientGroups)
          ? [...prev.settings.clientGroups]
          : [];
        let nextClientWorkspaces = {
          ...(prev.settings.clientWorkspaces || {}),
        };
        let nextAdminUsers = Array.isArray(prev.adminUsers)
          ? [...prev.adminUsers]
          : [];

        if (
          (mergedTx.status === 'PAID_VERIFIED' ||
            mergedTx.status === 'PENDING_VERIFICATION') &&
          prev.settings.commercialGatewayConfig?.autoProvisionClientOnPaid !==
            false &&
          mergedTx.buyerCoupleName?.trim()
        ) {
          const existingGroup = nextClientGroups.find(
            (g) =>
              g.notes?.includes(mergedTx.idempotencyKey) ||
              (mergedTx.provisionedClientId &&
                g.id === mergedTx.provisionedClientId)
          );
          if (existingGroup) {
            mergedTx = {
              ...mergedTx,
              provisionedClientId: existingGroup.id,
              provisionedClientCode:
                mergedTx.provisionedClientCode || existingGroup.clientCode,
              provisionedInitialPassword:
                mergedTx.provisionedInitialPassword ||
                `${existingGroup.clientCode.toLowerCase()}12345`,
            };
            nextList = nextList.map((item) =>
              item.idempotencyKey === mergedTx.idempotencyKey ||
              item.id === mergedTx.id
                ? mergedTx
                : item
            );
          } else if (mergedTx.status === 'PAID_VERIFIED') {
            const cleanCouple = mergedTx.buyerCoupleName.trim();
            const rawCode =
              cleanCouple
                .replace(/[^a-zA-Z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .toUpperCase()
                .slice(0, 18) ||
              `VIP_${Date.now().toString(36).slice(-4).toUpperCase()}`;
            const lowerCode = rawCode.toLowerCase();
            const initialPassword = `${lowerCode}12345`;
            const newGroup: ClientGroupItem = {
              id: `client-${Date.now().toString(36)}`,
              clientCode: rawCode,
              clientName: `Klien • ${cleanCouple}`,
              coupleLabel: cleanCouple,
              packageTier:
                mergedTx.packageTier === 'ROYAL VIP'
                  ? 'ROYAL_VIP'
                  : mergedTx.packageTier,
              status: 'ACTIVE',
              notes: `Auto-provisioned dari Order ${mergedTx.orderId} (${mergedTx.idempotencyKey})`,
              createdAt: nowIso,
            };
            nextClientGroups = [...nextClientGroups, newGroup];

            const effectiveEventType: EventCategoryType =
              mergedTx.eventType || 'WEDDING';
            const dummyIdForEvent =
              effectiveEventType === 'BIRTHDAY'
                ? 'client-demo-birthday'
                : effectiveEventType === 'GRADUATION'
                  ? 'client-demo-graduation'
                  : effectiveEventType === 'MEETING'
                    ? 'client-demo-meeting'
                    : effectiveEventType === 'GALA_DINNER'
                      ? 'client-demo-gala'
                      : 'client-demo-wedding';
            const mappedTier: ShowcasePackageTier =
              mergedTx.packageTier === 'STARTER'
                ? 'STARTER'
                : mergedTx.packageTier === 'EXCLUSIVE'
                  ? 'EXCLUSIVE'
                  : 'ROYAL VIP';
            const baseTemplate = getShowcaseDummyClientState(
              dummyIdForEvent,
              mappedTier,
              mergedTx.selectedThemeId
            );
            const parts = cleanCouple.split('&').map((p) => p.trim());
            const groomPart = parts[0] || cleanCouple;
            const bridePart = parts[1] || 'Partner';

            nextClientWorkspaces[newGroup.id] = {
              clientId: newGroup.id,
              settings: {
                ...baseTemplate.settings,
                activeClientId: newGroup.id,
                eventType: effectiveEventType,
                groomFullName: groomPart,
                groomNickname: groomPart.split(' ')[0] || groomPart,
                brideFullName: bridePart,
                brideNickname: bridePart.split(' ')[0] || bridePart,
                subtitle: `${cleanCouple} • ${
                  mergedTx.selectedThemeName || baseTemplate.settings.subtitle
                }`,
                updatedAt: nowIso,
                updatedBy: 'auto-provision',
              },
              tasks: baseTemplate.tasks.map((t, idx) => ({
                ...t,
                id: `tsk_${lowerCode}_${idx + 1}`,
                done: false,
                status: 'BELUM',
                doneAt: '',
              })),
              guests: [],
              wishes: [],
              budgetItems: [],
              updatedAt: nowIso,
            };

            const defaultFourUsers: AdminUser[] = [
              {
                id: `adm-${lowerCode}-pria`,
                username: `${lowerCode}_pria`,
                nama: `${groomPart} (Mempelai Pria)`,
                role: 'MEMPELAI_PRIA',
                jabatan: `Mempelai Pria • ${cleanCouple}`,
                email: `${lowerCode}.pria@meplanner.id`,
                password: initialPassword,
                isDefaultUser: true,
                clientId: newGroup.id,
                clientName: newGroup.clientName,
              },
              {
                id: `adm-${lowerCode}-wanita`,
                username: `${lowerCode}_wanita`,
                nama: `${bridePart} (Mempelai Wanita)`,
                role: 'MEMPELAI_WANITA',
                jabatan: `Mempelai Wanita • ${cleanCouple}`,
                email: `${lowerCode}.wanita@meplanner.id`,
                password: initialPassword,
                isDefaultUser: true,
                clientId: newGroup.id,
                clientName: newGroup.clientName,
              },
              {
                id: `adm-${lowerCode}-kel-pria`,
                username: `${lowerCode}_kel_pria`,
                nama: `Keluarga ${groomPart} (Pria)`,
                role: 'KELUARGA_PRIA',
                jabatan: `Keluarga Pria • ${cleanCouple}`,
                email: `${lowerCode}.kel.pria@meplanner.id`,
                password: initialPassword,
                isDefaultUser: true,
                clientId: newGroup.id,
                clientName: newGroup.clientName,
              },
              {
                id: `adm-${lowerCode}-kel-wanita`,
                username: `${lowerCode}_kel_wanita`,
                nama: `Keluarga ${bridePart} (Wanita)`,
                role: 'KELUARGA_WANITA',
                jabatan: `Keluarga Wanita • ${cleanCouple}`,
                email: `${lowerCode}.kel.wanita@meplanner.id`,
                password: initialPassword,
                isDefaultUser: true,
                clientId: newGroup.id,
                clientName: newGroup.clientName,
              },
            ];
            for (const u of defaultFourUsers) {
              if (
                !nextAdminUsers.some(
                  (ex) => ex.username.toLowerCase() === u.username.toLowerCase()
                )
              ) {
                nextAdminUsers.push(u);
              }
            }

            void fetch('/api/auth', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'CREATE_CLIENT_GROUP_USERS',
                clientId: newGroup.id,
                clientCode: rawCode,
                clientName: newGroup.clientName,
                coupleLabel: cleanCouple,
                initialPassword,
              }),
            }).catch(() => {});

            mergedTx = {
              ...mergedTx,
              provisionedClientId: newGroup.id,
              provisionedClientCode: rawCode,
              provisionedInitialPassword: initialPassword,
            };
            nextList = nextList.map((item) =>
              item.idempotencyKey === mergedTx.idempotencyKey ||
              item.id === mergedTx.id
                ? mergedTx
                : item
            );
          }
        }

        const nextState: WeddingDatabaseSchema = {
          ...prev,
          adminUsers: nextAdminUsers,
          settings: {
            ...prev.settings,
            commercialPayments: nextList,
            clientGroups: nextClientGroups,
            clientWorkspaces: nextClientWorkspaces,
            updatedAt: nowIso,
          },
          lastSyncedAt: nowIso,
        };
        const saved = saveClientState(nextState, true);
        capturedNextState = saved;
        return saved;
      });

      try {
        const [paymentRes] = await Promise.all([
          upsertCommercialPaymentToSupabase(mergedTx, 10000),
          capturedNextState
            ? saveStateToSupabase(capturedNextState)
            : Promise.resolve(true),
          mutateServer('UPDATE_SETTINGS', {
            commercialPayments: capturedNextState
              ? (capturedNextState as WeddingDatabaseSchema).settings
                  .commercialPayments
              : [mergedTx],
            ...(capturedNextState
              ? {
                  clientGroups: (capturedNextState as WeddingDatabaseSchema)
                    .settings.clientGroups,
                  clientWorkspaces: (capturedNextState as WeddingDatabaseSchema)
                    .settings.clientWorkspaces,
                }
              : {}),
          }),
        ]);

        if (paymentRes.timedOut) {
          const timeoutReason =
            paymentRes.error ||
            'Koneksi database timeout — silakan klik Coba Lagi (Idempotency Key menjaga agar tidak terjadi tagihan ganda).';
          const timeoutTx: CommercialPaymentTransaction = {
            ...mergedTx,
            status: 'FAILED_TIMEOUT',
            lastErrorOrTimeoutReason: timeoutReason,
            updatedAt: new Date().toISOString(),
          };
          setState((prev) => {
            const list = Array.isArray(prev.settings.commercialPayments)
              ? prev.settings.commercialPayments
              : [];
            const nextList = list.map((item) =>
              item.idempotencyKey === timeoutTx.idempotencyKey ||
              item.id === timeoutTx.id
                ? timeoutTx
                : item
            );
            return saveClientState(
              {
                ...prev,
                settings: {
                  ...prev.settings,
                  commercialPayments: nextList,
                },
              },
              true
            );
          });
          appendAuditLog({
            actor: mergedTx.buyerEmail || 'checkout-public',
            module: 'MONETER',
            action: 'ERROR',
            status: 'WARNING',
            summary: `Timeout pembayaran paket ${mergedTx.packageTier} (${mergedTx.orderId}) — Idempotency Key diamankan`,
            detail: `Idempotency: ${mergedTx.idempotencyKey} • Retry: ${mergedTx.retryCount} • Channel: ${mergedTx.channelProviderName}`,
          });
          return {
            ok: false,
            transaction: timeoutTx,
            timedOut: true,
            error: timeoutReason,
          };
        }
      } catch (err) {
        const timeoutReason =
          err instanceof Error
            ? err.message
            : 'Gagal terhubung ke server pembayaran (Idempotency Key tetap aman).';
        const timeoutTx: CommercialPaymentTransaction = {
          ...mergedTx,
          status: 'FAILED_TIMEOUT',
          lastErrorOrTimeoutReason: timeoutReason,
          updatedAt: new Date().toISOString(),
        };
        setState((prev) => {
          const list = Array.isArray(prev.settings.commercialPayments)
            ? prev.settings.commercialPayments
            : [];
          const nextList = list.map((item) =>
            item.idempotencyKey === timeoutTx.idempotencyKey ||
            item.id === timeoutTx.id
              ? timeoutTx
              : item
          );
          return saveClientState(
            {
              ...prev,
              settings: {
                ...prev.settings,
                commercialPayments: nextList,
              },
            },
            true
          );
        });
        return {
          ok: false,
          transaction: timeoutTx,
          timedOut: true,
          error: timeoutReason,
        };
      }

      appendAuditLog({
        actor: mergedTx.buyerEmail || adminUser?.username || 'checkout-public',
        module: 'MONETER',
        action: 'SIMPAN',
        status: 'SUCCESS',
        summary: `Transaksi paket ${mergedTx.packageTier} (${mergedTx.orderId}) — Status: ${mergedTx.status}`,
        detail: `Pembeli: ${mergedTx.buyerCoupleName} (${mergedTx.buyerEmail}) • Nominal: ${mergedTx.amountDisplay} • Metode: ${mergedTx.channelProviderName} • Ref: ${mergedTx.paymentReference || '-'} • Idempotency: ${mergedTx.idempotencyKey}`,
      });

      return { ok: true, transaction: mergedTx };
    },
    [mutateServer, adminUser]
  );

  const effectiveGuestName =
    previewOverrideGuest?.guestName || manualGuestLookup.to || urlGuestTo;
  const effectiveGuestCode =
    previewOverrideGuest?.invitationToken ||
    previewOverrideGuest?.invitationCode ||
    manualGuestLookup.code ||
    urlGuestCode;

  const isDemoManagerActive = Boolean(
    demoManagerClientId && isShowcaseDummyClientId(demoManagerClientId)
  );
  const activeDummyClientIdForSandbox = isDemoManagerActive
    ? demoManagerClientId!
    : publicSelectedClientId && isShowcaseDummyClientId(publicSelectedClientId)
      ? publicSelectedClientId
      : null;

  const activeDemoAdminState = useMemo<WeddingDatabaseSchema | null>(() => {
    if (!demoManagerClientId || !isShowcaseDummyClientId(demoManagerClientId)) {
      return null;
    }
    const baseDummy = getShowcaseDummyClientState(
      demoManagerClientId,
      demoPackageTier,
      demoSelectedThemeId
    );
    const override = demoCustomOverrides[demoManagerClientId];
    if (!override) return baseDummy;
    return {
      ...baseDummy,
      ...override,
      settings: { ...baseDummy.settings, ...(override.settings || {}) },
    };
  }, [
    demoManagerClientId,
    demoPackageTier,
    demoSelectedThemeId,
    demoCustomOverrides,
  ]);

  const activeDemoAdminUser = useMemo<AdminUser | null>(() => {
    if (!demoManagerClientId || !isShowcaseDummyClientId(demoManagerClientId)) {
      return null;
    }
    const meta =
      SHOWCASE_DUMMY_CLIENT_METAS.find((m) => m.id === demoManagerClientId) ||
      SHOWCASE_DUMMY_CLIENT_METAS[0];
    return {
      id: `demo_mgr_${meta.slug}`,
      username: `demo_${meta.slug}`,
      passwordHash: 'demo',
      nama: `Demo Manager • ${meta.coupleLabel}`,
      role: 'MEMPELAI_PRIA',
      jabatan: `${meta.badgeId} (${demoPackageTier})`,
      email: `${meta.slug}@meplan.biz.id`,
      clientId: meta.id,
      clientName: `${meta.coupleLabel} (${meta.badgeId})`,
    };
  }, [demoManagerClientId, demoPackageTier]);

  const demoSandboxBar = activeDummyClientIdForSandbox ? (
    <div className="fixed bottom-[76px] sm:bottom-4 right-3 sm:right-4 z-[45] flex flex-wrap items-center justify-end gap-1 rounded-2xl bg-stone-900/95 px-2 py-1.5 text-[#FAF3E3] border border-[#D4AF37]/60 shadow-[0_14px_34px_rgba(12,10,9,0.55)] backdrop-blur-md max-w-[calc(100vw-1.5rem)]">
      {isDemoBarCollapsed ? (
        <button
          type="button"
          onClick={() => setIsDemoBarCollapsed(false)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 text-[#F6E27A] border border-[#D4AF37]/50 text-[10px] sm:text-[11px] font-extrabold transition-all cursor-pointer"
          title="Buka kontrol Mode Demo"
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>Demo: {demoPackageTier}</span>
          <ChevronUp className="w-3 h-3 shrink-0" />
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={handleOpenLandingPage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 text-[#FAF3E3] border border-stone-700 text-[10px] sm:text-[11px] font-extrabold transition-all whitespace-nowrap cursor-pointer"
            title="Kembali ke MEPlan"
          >
            <span>&larr; Katalog</span>
          </button>

          <div className="inline-flex items-center rounded-xl bg-stone-950/90 p-0.5 border border-stone-800">
            <button
              type="button"
              onClick={() => {
                setDemoManagerClientId(null);
                setPublicSelectedClientId(activeDummyClientIdForSandbox);
              }}
              title="Lihat tampilan Undangan Dummy"
              className={`px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                !isDemoManagerActive
                  ? 'bg-[#D4AF37] text-stone-950 shadow-sm'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              Undangan
            </button>
            <button
              type="button"
              onClick={() =>
                handleOpenDemoManager(
                  activeDummyClientIdForSandbox,
                  demoPackageTier,
                  demoSelectedThemeId
                )
              }
              title="Buka Demo Planner untuk Dummy Client ini"
              className={`px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                isDemoManagerActive
                  ? 'bg-[#D4AF37] text-stone-950 shadow-sm'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              Demo
            </button>
          </div>

          <div className="inline-flex items-center rounded-xl bg-stone-950/90 p-0.5 border border-stone-800 overflow-x-auto max-w-[68vw] sm:max-w-none">
            {(
              [
                { id: 'GRATIS', label: 'Gratis' },
                { id: 'PERSONAL', label: 'Personal' },
                { id: 'BUSINESS', label: 'Business' },
                { id: 'ENTERPRISE', label: 'Enterprise' },
              ] as Array<{ id: ShowcasePackageTier; label: string }>
            ).map((tierOpt) => {
              const isSelected =
                demoPackageTier === tierOpt.id ||
                (demoPackageTier === 'STARTER' && tierOpt.id === 'GRATIS') ||
                (demoPackageTier === 'PREMIUM' && tierOpt.id === 'PERSONAL') ||
                (demoPackageTier === 'EXCLUSIVE' && tierOpt.id === 'BUSINESS') ||
                ((demoPackageTier === 'ROYAL VIP' ||
                  demoPackageTier === 'MITRA_SILVER' ||
                  demoPackageTier === 'MITRA_GOLD') &&
                  tierOpt.id === 'ENTERPRISE');
              return (
                <button
                  key={tierOpt.id}
                  type="button"
                  onClick={() => {
                    setDemoPackageTier(tierOpt.id);
                    if (activeDummyClientIdForSandbox) {
                      setDemoCustomOverrides((prev) => {
                        const current = prev[activeDummyClientIdForSandbox];
                        if (!current?.settings) return prev;
                        const cleanedSettings = {
                          ...current.settings,
                          subscriptionPackageId: tierOpt.id,
                        } as WeddingSettings;
                        delete (cleanedSettings as unknown as Record<string, unknown>)
                          .wevPackageId;
                        return {
                          ...prev,
                          [activeDummyClientIdForSandbox]: {
                            ...current,
                            settings: cleanedSettings,
                          },
                        };
                      });
                    }
                  }}
                  className={`px-1.5 sm:px-2 py-1 rounded-lg text-[9px] sm:text-[10px] font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/25 text-[#F6E27A] border border-[#D4AF37]/60'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                  title={`Simulasikan Paket ${tierOpt.label}`}
                >
                  {tierOpt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeDummyClientIdForSandbox) {
                setDemoCustomOverrides((prev) => {
                  const next = { ...prev };
                  delete next[activeDummyClientIdForSandbox];
                  return next;
                });
              }
            }}
            className="px-2 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white border border-stone-700 text-[9px] sm:text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer"
            title="Reset semua perubahan di sesi Demo ini"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={() => setIsDemoBarCollapsed(true)}
            aria-label="Perkecil panel Demo"
            title="Perkecil panel Demo"
            className="p-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  ) : null;

  return (
    <>
      {isDemoManagerActive && activeDemoAdminState && activeDemoAdminUser ? (
        <div className="relative pb-16">
          {demoSandboxBar}
          <AdminDashboardView
            state={activeDemoAdminState}
            adminUser={activeDemoAdminUser}
            onSwitchToPublicPreview={(guest) => {
              setIsUrlGuestSessionCleared(true);
              setManualGuestLookup({});
              if (guest) {
                setPreviewOverrideGuest(guest);
                if (typeof window !== 'undefined' && demoManagerClientId) {
                  const hashToken =
                    guest.invitationToken ||
                    computeGuestInvitationHash(demoManagerClientId, guest);
                  window.history.pushState(
                    {},
                    '',
                    `/${encodeURIComponent(hashToken)}`
                  );
                }
              } else {
                setPreviewOverrideGuest(null);
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/');
                }
              }
              setDemoManagerClientId(null);
              setPublicSelectedClientId(demoManagerClientId);
            }}
            onLogoutAdmin={handleOpenLandingPage}
            onUpsertTask={async (task) => {
              const targetId = task.id || `demo_tsk_${Date.now().toString(36)}`;
              updateDemoClientState(demoManagerClientId!, (prev) => {
                const exists =
                  task.id && prev.tasks.some((t) => t.id === task.id);
                const nextTasks = exists
                  ? prev.tasks.map((t) =>
                      t.id === task.id
                        ? ({
                            ...t,
                            ...task,
                            done:
                              typeof task.done === 'boolean'
                                ? task.done
                                : task.status === 'SELESAI',
                            status:
                              task.status || (task.done ? 'SELESAI' : t.status),
                          } as WeddingTask)
                        : t
                    )
                  : [
                      ...prev.tasks,
                      {
                        id: targetId,
                        category: task.category || 'Acara',
                        timelinePhase: task.timelinePhase || 'H-1 Bulan',
                        title: task.title,
                        due: task.due || '2026-11-01',
                        priority: task.priority || 'Sedang',
                        owner: task.owner || 'Bersama',
                        status: task.status || 'BELUM',
                        notes: task.notes || '',
                        done: Boolean(task.done),
                        doneAt: task.doneAt || '',
                        createdAt: new Date().toISOString().slice(0, 10),
                        updatedAt: new Date().toISOString().slice(0, 10),
                        updatedBy: 'demo_manager',
                      } as WeddingTask,
                    ];
                return { ...prev, tasks: nextTasks };
              });
            }}
            onDeleteTask={async (id) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== id),
              }));
            }}
            onUpsertGuest={async (guest) => {
              const targetId =
                guest.id || `demo_gst_${Date.now().toString(36)}`;
              updateDemoClientState(demoManagerClientId!, (prev) => {
                const exists =
                  guest.id && prev.guests.some((g) => g.id === guest.id);
                const nextGuests = exists
                  ? prev.guests.map((g) =>
                      g.id === guest.id
                        ? ({ ...g, ...guest } as WeddingGuest)
                        : g
                    )
                  : [
                      ...prev.guests,
                      {
                        id: targetId,
                        invitationCode:
                          guest.invitationCode ||
                          `INV-${String(prev.guests.length + 1).padStart(4, '0')}`,
                        guestName: guest.guestName,
                        guestType: guest.guestType || 'Keluarga',
                        side: guest.side || 'Pria',
                        institution: guest.institution || '',
                        invitationFormat: guest.invitationFormat || 'Online',
                        priority: guest.priority || 'P2 - Utama',
                        cardQty: Number(guest.cardQty) || 1,
                        pax: Number(guest.pax) || 2,
                        phone: guest.phone || '',
                        address: guest.address || '',
                        deliveryStatus:
                          guest.deliveryStatus || 'Belum Dikirim',
                        rsvpStatus: guest.rsvpStatus || 'Belum Konfirmasi',
                        attendanceStatus:
                          guest.attendanceStatus || 'Belum Hadir',
                        notes: guest.notes || '',
                        createdAt: new Date().toISOString().slice(0, 10),
                        updatedAt: new Date().toISOString().slice(0, 10),
                        updatedBy: 'demo_manager',
                      } as WeddingGuest,
                    ];
                const updatedGuestObj = exists
        ? nextGuests.find((g) => g.id === guest.id)
        : undefined;
      const nextWishes = updatedGuestObj
        ? prev.wishes.map((w) => {
            const isSameGuest =
              (w.guestId && w.guestId === updatedGuestObj.id) ||
              (w.invitationCode &&
                updatedGuestObj.invitationCode &&
                w.invitationCode.toLowerCase() ===
                  updatedGuestObj.invitationCode.toLowerCase());
            if (!isSameGuest) return w;
            const syncedRsvp = updatedGuestObj.rsvpStatus || w.rsvpStatus;
            return {
              ...w,
              guestName: updatedGuestObj.guestName,
              rsvpStatus: syncedRsvp,
              pax:
                syncedRsvp === 'Hadir'
                  ? Number(updatedGuestObj.confirmedPax || updatedGuestObj.pax) || 1
                  : 0,
            };
          })
        : prev.wishes;
      return { ...prev, guests: nextGuests, wishes: nextWishes };
              });
            }}
            onDeleteGuest={async (id) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                guests: prev.guests.filter((g) => g.id !== id),
              }));
            }}
            onTogglePinWish={async (id) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                wishes: prev.wishes.map((w) =>
                  w.id === id ? { ...w, isPinned: !w.isPinned } : w
                ),
              }));
            }}
            onReplyWish={async (id, replyFromCouple) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                wishes: prev.wishes.map((w) =>
                  w.id === id ? { ...w, replyFromCouple } : w
                ),
              }));
            }}
            onModerateWish={async (id, moderationStatus, flaggedReason) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                wishes: prev.wishes.map((w) =>
                  w.id === id
                    ? {
                        ...w,
                        moderationStatus,
                        ...(flaggedReason !== undefined
                          ? { flaggedReason }
                          : {}),
                      }
                    : w
                ),
              }));
            }}
            onDeleteWish={async (id) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                wishes: prev.wishes.filter((w) => w.id !== id),
              }));
            }}
            onUpsertBudget={async (item) => {
              const targetId =
                item.id || `demo_bgt_${Date.now().toString(36)}`;
              updateDemoClientState(demoManagerClientId!, (prev) => {
                const exists =
                  item.id && prev.budgetItems.some((b) => b.id === item.id);
                const nextBudget = exists
                  ? prev.budgetItems.map((b) =>
                      b.id === item.id
                        ? ({ ...b, ...item } as BudgetVendorItem)
                        : b
                    )
                  : [
                      ...prev.budgetItems,
                      {
                        id: targetId,
                        category: item.category || 'Administrasi & Lainnya',
                        itemName: item.itemName,
                        vendorName: item.vendorName || '',
                        vendorContact: item.vendorContact || '',
                        pic: item.pic || 'Bersama',
                        estimatedCost: Number(item.estimatedCost) || 0,
                        actualCost: Number(item.actualCost) || 0,
                        paidAmount: Number(item.paidAmount) || 0,
                        paymentStatus: item.paymentStatus || 'BELUM_DP',
                        dueDate: item.dueDate || '2026-12-01',
                        notes: item.notes || '',
                        updatedAt: new Date().toISOString().slice(0, 10),
                      } as BudgetVendorItem,
                    ];
                return { ...prev, budgetItems: nextBudget };
              });
            }}
            onDeleteBudget={async (id) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                budgetItems: prev.budgetItems.filter((b) => b.id !== id),
              }));
            }}
            onUpdateSettings={(partial) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  ...partial,
                  updatedAt: new Date().toISOString(),
                },
              }));
            }}
            onSyncGoogleSheets={async () =>
              'Mode Demo Sandbox: Perubahan tersimpan instan di memori sesi ini.'
            }
            onImportBackup={async (payload) => {
              updateDemoClientState(demoManagerClientId!, (prev) => ({
                ...prev,
                ...(payload.settings
                  ? { settings: { ...prev.settings, ...payload.settings } }
                  : {}),
                ...(Array.isArray(payload.tasks)
                  ? { tasks: payload.tasks }
                  : {}),
                ...(Array.isArray(payload.guests)
                  ? { guests: payload.guests }
                  : {}),
                ...(Array.isArray(payload.wishes)
                  ? { wishes: payload.wishes }
                  : {}),
                ...(Array.isArray(payload.budgetItems)
                  ? { budgetItems: payload.budgetItems }
                  : {}),
              }));
            }}
            onResetDefault={async () => {
              setDemoCustomOverrides((prev) => {
                const next = { ...prev };
                delete next[demoManagerClientId!];
                return next;
              });
            }}
            activeWorkspaceClientId={demoManagerClientId!}
            onSwitchWorkspaceClient={(cid) => {
              if (isShowcaseDummyClientId(cid)) {
                handleOpenDemoManager(cid, demoPackageTier, demoSelectedThemeId);
              }
            }}
            onOpenLandingPage={handleOpenLandingPage}
          />
        </div>
      ) : isCheckingInitialAuth ||
        (viewMode === 'ADMIN' &&
          adminUser &&
          (!isCloudHydrated || isHydratingCloudAdmin)) ? (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-4">
          {cloudHydrationError && !isHydratingCloudAdmin ? (
            <div className="max-w-sm w-full text-center space-y-4">
              <BrandLoader size="md" />
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-stone-900">
                  Gagal Memuat Data Acara
                </p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {cloudHydrationError}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void hydrateFromCloud(true)}
                  className="px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Muat Ulang Data
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogoutAdmin()}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Keluar
                </button>
              </div>
            </div>
          ) : (
            <BrandLoader size="lg" />
          )}
        </div>
      ) : viewMode === 'ADMIN' && adminUser ? (
        <AdminDashboardView
          state={activeAdminState}
          adminUser={adminUser}
          onSwitchToPublicPreview={handleSwitchToPublicPreview}
          onLogoutAdmin={handleLogoutAdmin}
          onUpsertTask={handleUpsertTask}
          onDeleteTask={handleDeleteTask}
          onUpsertGuest={handleUpsertGuest}
          onDeleteGuest={handleDeleteGuest}
          onTogglePinWish={handleTogglePinWish}
          onReplyWish={handleReplyWish}
          onModerateWish={handleModerateWish}
          onDeleteWish={handleDeleteWish}
          onUpsertBudget={handleUpsertBudget}
          onDeleteBudget={handleDeleteBudget}
          onUpdateSettings={handleUpdateSettings}
          onSyncGoogleSheets={handleSyncGoogleSheets}
          onImportBackup={handleImportBackup}
          onResetDefault={handleResetDefault}
          onSyncStateAndUser={handleSyncStateAndUser}
          activeWorkspaceClientId={activeWorkspaceClientId}
          onSwitchWorkspaceClient={handleSwitchWorkspaceClient}
          onOpenLandingPage={handleOpenLandingPage}
        />
      ) : isLoadingPublicInvite && !resolvedPublicInvite ? (
        <div className="min-h-[100dvh] bg-[#FAF8F5] flex flex-col items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-[2.25rem] bg-white/95 border border-[#D4AF37]/35 shadow-[0_24px_65px_rgba(160,130,85,0.14)] p-7 sm:p-9 space-y-6 text-center">
            <div className="h-3 w-36 mx-auto rounded-full bg-[#EFE5D1] animate-pulse" />
            <div className="py-2">
              <BrandLoader size="md" label="Menyiapkan undangan spesial..." />
            </div>
            <div className="space-y-2.5">
              <div className="h-7 w-52 mx-auto rounded-xl bg-[#EFE5D1] animate-pulse" />
              <div className="h-3.5 w-64 mx-auto rounded-full bg-[#F5EFE3] animate-pulse" />
            </div>
            <div className="grid grid-cols-4 gap-2.5 max-w-[260px] mx-auto pt-1">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-14 rounded-2xl bg-[#F5EFE3] border border-[#E7DCC8] animate-pulse"
                />
              ))}
            </div>
            <div className="h-16 w-56 mx-auto rounded-2xl bg-[#FAF6EE] border border-[#E7DCC8] animate-pulse" />
            <div className="h-12 w-48 mx-auto rounded-full bg-gradient-to-r from-[#E6D4AE] via-[#DFC793] to-[#E6D4AE] animate-pulse" />
          </div>
        </div>
      ) : publicSelectedClientId === null ? (
        <CommercialLandingView
          primarySettings={state.settings}
          primaryGuests={state.guests}
          clientGroups={clientGroups}
          clientWorkspaces={state.settings.clientWorkspaces}
          isAdminLoggedIn={Boolean(adminUser)}
          adminUserName={adminUser?.nama}
          onOpenAdminPortal={handleOpenAdminPortal}
          onOpenDemoManager={handleOpenDemoManager}
          onQuickCreateWithGoogle={handleQuickCreateWithGoogle}
          onSelectClientInvitation={handleSelectClientInvitationFromLanding}
          onUpsertCommercialPayment={handleUpsertCommercialPayment}
        />
      ) : (
        <div className="relative">
          {demoSandboxBar ? (
            demoSandboxBar
          ) : (
            !urlGuestTo &&
            !urlGuestCode && (
              <button
                type="button"
                onClick={handleOpenLandingPage}
                className="hidden md:inline-flex fixed bottom-5 left-5 z-30 items-center gap-1.5 px-3.5 py-2 rounded-full bg-stone-950/90 hover:bg-stone-900 text-[#FAF3E3] border border-[#D4AF37]/40 text-[11px] font-semibold shadow-lg backdrop-blur-md transition-all cursor-pointer"
                title="Kembali ke Katalog"
              >
                <span>&larr; Katalog</span>
              </button>
            )
          )}
          <PublicInvitationView
            clientId={activePublicClientId}
            settings={activePublicState.settings}
            guests={activePublicState.guests}
            wishes={activePublicState.wishes}
            guestParamName={effectiveGuestName}
            guestParamCode={effectiveGuestCode}
            autoCheckInParam={urlCheckinParam}
            isAdminLoggedIn={Boolean(adminUser)}
            onOpenAdminPortal={handleOpenAdminPortal}
            onOpenLandingPage={handleOpenLandingPage}
            onTrackAnalytics={handleTrackPublicAnalytics}
            onSubmitRsvp={handleSubmitPublicRsvp}
            onCheckInGuest={handlePublicGuestCheckIn}
          />
        </div>
      )}

      {loginWelcomeToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white/95 border border-[#D4AF37]/60 text-stone-800 shadow-[0_14px_38px_rgba(140,115,75,0.22)] backdrop-blur-md text-xs sm:text-sm font-bold max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="truncate">{loginWelcomeToast}</span>
          <button
            type="button"
            onClick={() => setLoginWelcomeToast(null)}
            className="p-0.5 rounded-full text-stone-400 hover:text-stone-700"
            aria-label="Close notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isLoginModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsLoginModalOpen(false);
            }
          }}
        >
          <div className="max-w-[420px] w-full my-auto">
            {/* Top Brand Bar */}
            <div className="flex items-center justify-between mb-4 px-1">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/95 shadow-sm flex items-center justify-center shrink-0">
                  <WeddingRingsIcon className="w-6 h-6" />
                </div>
                <div className="leading-tight">
                  <p className="text-base font-extrabold text-white tracking-tight">
                    MEPlan
                  </p>
                  <p className="text-[11px] text-stone-200 font-medium">
                    My Event Planner &bull; Undangan &amp; Manajemen Acara
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-lg bg-white/15 p-0.5 border border-white/20 backdrop-blur-xs"
                  role="group"
                  aria-label="Language switcher"
                >
                  <button
                    type="button"
                    onClick={() => setLoginLang('ID')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      loginLang === 'ID'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginLang('EN')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      loginLang === 'EN'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label={loginLang === 'EN' ? 'Close' : 'Tutup'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Unified Premium Apple-Linear Frosted Glass Auth Card */}
            <div className="max-w-[420px] w-full rounded-3xl luxe-glass-modal animate-luxe-modal p-6 sm:p-8 text-stone-800">
              {googlePostAuthSession ? (
                <GooglePostAuthFlow
                  session={googlePostAuthSession}
                  lang={loginLang}
                  onAuthenticated={(user, msg) => {
                    setGooglePostAuthSession(null);
                    handleLoginSuccess(user, msg);
                  }}
                  onOpenInvitation={(target) => {
                    setGooglePostAuthSession(null);
                    setIsLoginModalOpen(false);
                    if (target.accessCode) {
                      const matched = resolveExactKeyAcrossWorkspaces(target.accessCode);
                      if (matched) {
                        setPublicSelectedClientId(matched.clientId);
                        setManualGuestLookup({
                          to: matched.guest.guestName,
                          code: matched.hashToken,
                        });
                        changeViewMode('PUBLIC');
                        return;
                      }
                      if (typeof window !== 'undefined') {
                        window.location.href = `/${encodeURIComponent(target.accessCode)}`;
                      }
                      return;
                    }
                    if (target.clientId) {
                      setPublicSelectedClientId(target.clientId);
                      setManualGuestLookup({});
                      changeViewMode('PUBLIC');
                    }
                  }}
                  onCancel={() => {
                    setGooglePostAuthSession(null);
                    setLoginErrorMsg('');
                  }}
                />
              ) : (
              <>
              {authModalMode !== 'GOOGLE_CHOOSER' && (
                <div
                  className="grid grid-cols-3 gap-1 p-1 mb-6 rounded-2xl bg-stone-900/[0.06] border border-stone-900/[0.07] shadow-inner"
                  role="tablist"
                  aria-label="Authentication mode"
                >
                  {(
                    [
                      {
                        mode: 'SIGN_IN' as const,
                        labelId: 'Masuk',
                        labelEn: 'Sign In',
                      },
                      {
                        mode: 'ACCESS_CODE' as const,
                        labelId: 'Kode Akses',
                        labelEn: 'Access Key',
                      },
                      {
                        mode: 'REGISTER' as const,
                        labelId: 'Daftar',
                        labelEn: 'Sign Up',
                      },
                    ] as const
                  ).map((tab) => {
                    const isActive = authModalMode === tab.mode;
                    return (
                      <button
                        key={tab.mode}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => {
                          setLoginErrorMsg('');
                          setAuthModalMode(tab.mode);
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-extrabold tracking-tight transition-all cursor-pointer ${
                          isActive
                            ? 'bg-white text-stone-900 shadow-[0_2px_10px_rgba(40,30,15,0.10)] border border-[#D4AF37]/40'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {loginLang === 'ID' ? tab.labelId : tab.labelEn}
                      </button>
                    );
                  })}
                </div>
              )}

              {loginErrorMsg && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50/95 border border-rose-200/90 text-rose-800 flex items-start gap-2 text-xs font-medium animate-luxe-modal">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{loginErrorMsg}</span>
                </div>
              )}

              {authModalMode === 'SIGN_IN' && (
                <>
                  <div className="text-center mb-5">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#8B6914]">
                      {loginLang === 'ID' ? 'Ruang Kerja Eksklusif' : 'Exclusive Workspace'}
                    </p>
                    <h3 className="text-2xl font-extrabold text-stone-900 tracking-tight mt-0.5">
                      ME<span className="text-[#8B6914]">Plan</span>
                    </h3>
                  </div>

                  <form
                    onSubmit={handlePlannerCredentialsSubmit}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-bold text-stone-800 mb-1.5">
                        {loginLang === 'ID' ? 'Email atau Username' : 'Email or Username'}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder={
                            loginLang === 'ID'
                              ? 'Masukkan email atau username Anda'
                              : 'Enter your email or username'
                          }
                          className="w-full h-11 pl-10 pr-4 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-stone-800">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              window.location.href = '/reset-password';
                            }
                          }}
                          className="text-xs font-semibold text-[#8B6914] hover:underline cursor-pointer"
                        >
                          {loginLang === 'ID'
                            ? 'Lupa Password?'
                            : 'Forgot Password?'}
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full h-11 pl-10 pr-11 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((p) => !p)}
                          className="w-8 h-8 rounded-lg text-stone-400 hover:text-stone-700 flex items-center justify-center absolute right-1.5 inset-y-0 my-auto transition-colors cursor-pointer"
                          aria-label={
                            showLoginPassword
                              ? 'Sembunyikan kata sandi'
                              : 'Tampilkan kata sandi'
                          }
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {TURNSTILE_PUBLIC_SITE_KEY && (
                      <div className="pt-0.5">
                        <TurnstileWidget
                          siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                          action="login"
                          onToken={setTurnstileToken}
                          onError={() => setTurnstileToken('')}
                          resetKey={turnstileResetKey}
                          theme="light"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmittingLogin}
                      className="w-full h-11 rounded-xl bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 hover:from-stone-800 hover:to-stone-950 text-white font-bold text-sm transition-all shadow-md cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                    >
                      {isSubmittingLogin ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            {loginLang === 'ID'
                              ? 'Memverifikasi Sesi...'
                              : 'Verifying Session...'}
                          </span>
                        </>
                      ) : loginLang === 'ID' ? (
                        'Masuk ke Workspace'
                      ) : (
                        'Sign In to Workspace'
                      )}
                    </button>
                  </form>

                  <div className="flex items-center gap-3 py-3.5">
                    <div className="h-px flex-1 bg-stone-200/80" />
                    <span className="text-[11px] font-bold text-stone-400 uppercase tracking-widest">
                      {loginLang === 'ID' ? 'ATAU' : 'OR'}
                    </span>
                    <div className="h-px flex-1 bg-stone-200/80" />
                  </div>

                  <div className="space-y-2.5">
                    <ReactGoogleLoginButton
                      lang={loginLang}
                      buttonText={
                        loginLang === 'ID'
                          ? 'Masuk dengan Google'
                          : 'Sign in with Google'
                      }
                      onSuccess={(response: GoogleLoginResponse) => {
                        setLoginErrorMsg('');
                        if (response.verifiedAdminUser) {
                          handleLoginSuccess(
                            response.verifiedAdminUser as AdminUser,
                            loginLang === 'EN'
                              ? `Signed in with Google as ${response.profileObj.name}.`
                              : `Berhasil masuk dengan Google sebagai ${response.profileObj.name}.`
                          );
                          return;
                        }
                        if (response.accessToken) {
                          setGooglePostAuthSession({
                            mode: 'ENTRY_HUB',
                            accessToken: response.accessToken,
                            email: response.profileObj.email,
                            name: response.profileObj.name,
                            picture: response.profileObj.imageUrl,
                            accounts: response.roleSelectionAccounts || [],
                            invitations: response.invitationOptions || [],
                          });
                          return;
                        }
                        setLoginErrorMsg(
                          response.serverError ||
                            (loginLang === 'EN'
                              ? 'Google sign-in could not be verified. Please try again.'
                              : 'Verifikasi Google gagal. Silakan coba lagi.')
                        );
                      }}
                      onFailure={(err) => {
                        if (err.error === 'popup_blocked_by_browser') {
                          setShowCustomGoogleInput(true);
                          setAuthModalMode('GOOGLE_CHOOSER');
                        }
                      }}
                    />
                  </div>
                </>
              )}

              {authModalMode === 'GOOGLE_CHOOSER' && (
                <div>
                  <div className="flex flex-col items-center text-center mb-5">
                    <svg
                      viewBox="0 0 24 24"
                      className="w-7 h-7 mb-2.5"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <h3 className="text-xl font-bold text-stone-900">
                      {loginLang === 'ID'
                        ? 'Masuk dengan Google'
                        : 'Sign in with Google'}
                    </h3>
                    <p className="text-xs text-stone-500 mt-1">
                      {loginLang === 'ID'
                        ? 'Gunakan akun Google Anda untuk melanjutkan ke '
                        : 'Use your Google account to continue to '}
                      <span className="font-bold text-[#8B6914]">MEPlan</span>
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => handleGmailLoginSubmit(e)}
                    className="space-y-3.5"
                  >
                    <div>
                      <label className="block text-xs font-bold text-stone-800 mb-1.5">
                        {loginLang === 'ID'
                          ? 'Alamat Email Google (@gmail.com)'
                          : 'Google Email Address (@gmail.com)'}
                      </label>
                      <input
                        type="email"
                        autoFocus
                        value={gmailAddressInput}
                        onChange={(e) => setGmailAddressInput(e.target.value)}
                        placeholder={
                          loginLang === 'ID'
                            ? 'nama.anda@gmail.com'
                            : 'your.name@gmail.com'
                        }
                        className="w-full h-11 px-4 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-800 mb-1.5">
                        {loginLang === 'ID'
                          ? 'Nama Pasangan / Acara (Opsional untuk Akun Baru)'
                          : 'Couple / Event Name (Optional for New Workspace)'}
                      </label>
                      <input
                        type="text"
                        value={gmailEventTitleInput}
                        onChange={(e) =>
                          setGmailEventTitleInput(e.target.value)
                        }
                        placeholder={
                          loginLang === 'ID'
                            ? 'Contoh: Andi & Rina'
                            : 'Example: Andi & Rina'
                        }
                        className="w-full h-11 px-4 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingLogin}
                      className="w-full h-11 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white font-bold text-sm transition-all cursor-pointer"
                    >
                      {isSubmittingLogin
                        ? loginLang === 'ID'
                          ? 'Mengirim...'
                          : 'Sending...'
                        : loginLang === 'ID'
                          ? 'Lanjutkan'
                          : 'Continue'}
                    </button>

                    {pendingVerificationEmail && (
                      <div
                        role="status"
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-900"
                      >
                        {loginLang === 'EN' ? (
                          <>
                            <strong>Verification sent.</strong> We emailed a
                            verification link to{' '}
                            <strong>{pendingVerificationEmail}</strong>. Open
                            it to activate your workspace.
                          </>
                        ) : (
                          <>
                            <strong>Verifikasi telah dikirim.</strong> Kami
                            telah mengirim tautan verifikasi ke{' '}
                            <strong>{pendingVerificationEmail}</strong>. Buka
                            tautan tersebut untuk mengaktifkan workspace Anda.
                          </>
                        )}
                      </div>
                    )}

                    <TurnstileWidget
                      siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                      action="register"
                      onToken={setTurnstileToken}
                      onError={() => setTurnstileToken('')}
                      resetKey={turnstileResetKey}
                      theme="light"
                    />
                  </form>

                  <button
                    type="button"
                    onClick={() => {
                      setLoginErrorMsg('');
                      setAuthModalMode('SIGN_IN');
                    }}
                    className="mt-5 w-full text-center text-xs font-semibold text-stone-500 hover:text-stone-900 cursor-pointer"
                  >
                    {loginLang === 'ID'
                      ? '← Kembali ke halaman Sign In'
                      : '← Back to Sign In'}
                  </button>
                </div>
              )}

              {authModalMode === 'ACCESS_CODE' && (
                <div>
                  <div className="text-center mb-5">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FAF3E3] to-[#F3E5C8] border border-[#D4AF37]/45 flex items-center justify-center mx-auto mb-2.5 shadow-xs">
                      <KeyRound className="w-5 h-5 text-[#8B6914]" />
                    </div>
                    <h3 className="text-xl font-extrabold text-stone-900 tracking-tight">
                      {loginLang === 'ID'
                        ? 'Verifikasi Kode Akses'
                        : 'Verify Access Key'}
                    </h3>
                    <p className="text-xs text-stone-500 mt-1">
                      {loginLang === 'ID'
                        ? 'Masukkan kode undangan atau tempel tautan yang Anda terima'
                        : 'Enter your invitation code or paste the link you received'}
                    </p>
                  </div>

                  <form onSubmit={handleAccessCodeSubmit} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-stone-800">
                          {loginLang === 'ID'
                            ? 'Kode Undangan'
                            : 'Invitation Code'}
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const clip = await navigator.clipboard.readText();
                              if (!clip) return;
                              const clean = clip
                                .trim()
                                .replace(
                                  /^https?:\/\/[^/]+\/(?:wa\/)?([^/?#\s]+).*$/i,
                                  '$1'
                                );
                              setAccessCodeInput(clean);
                            } catch {
                              // Clipboard permission denied
                            }
                          }}
                          className="text-[11px] font-bold text-[#8B6914] hover:text-[#B68D40] inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF3E3] border border-[#D4AF37]/35 cursor-pointer"
                        >
                          <span>
                            {loginLang === 'ID' ? 'Tempel Otomatis' : 'Auto-Paste'}
                          </span>
                        </button>
                      </div>
                      <input
                        type="text"
                        autoFocus
                        value={accessCodeInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const extracted = raw.includes('http')
                            ? raw
                                .trim()
                                .replace(
                                  /^https?:\/\/[^/]+\/(?:wa\/)?([^/?#\s]+).*$/i,
                                  '$1'
                                )
                            : raw;
                          setAccessCodeInput(extracted);
                        }}
                        placeholder={
                          loginLang === 'ID'
                            ? 'Contoh: apDRD44vYBA77QLHiv6E8'
                            : 'Example: apDRD44vYBA77QLHiv6E8'
                        }
                        className="w-full h-12 px-4 rounded-xl luxe-otp-input outline-none text-sm font-mono font-bold text-center text-stone-900 transition-all"
                        required
                      />
                      {accessCodeInput.trim().length > 0 && (
                        <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            {accessCodeInput.trim().length === 21
                              ? loginLang === 'ID'
                                ? 'Hash Undangan 21-Karakter Valid Terdeteksi'
                                : 'Valid 21-Char Invitation Hash Detected'
                              : loginLang === 'ID'
                                ? `Kode Akses (${accessCodeInput.trim().length} karakter) siap diverifikasi`
                                : `Access code (${accessCodeInput.trim().length} chars) ready`}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="w-full h-11 rounded-xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#B68D40] hover:opacity-95 text-stone-950 font-extrabold text-sm transition-all shadow-md cursor-pointer"
                    >
                      {loginLang === 'ID'
                        ? 'Buka dengan Kode Akses'
                        : 'Unlock with Access Key'}
                    </button>
                  </form>
                </div>
              )}

              {authModalMode === 'REGISTER' && (
                <div>
                  <div className="text-center mb-4">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#8B6914]">
                      {loginLang === 'ID' ? 'Mulai Gratis' : 'Start for Free'}
                    </p>
                    <h3 className="text-xl font-extrabold text-stone-900 tracking-tight mt-0.5">
                      {loginLang === 'ID'
                        ? 'Buat Workspace Acara Baru'
                        : 'Create New Event Workspace'}
                    </h3>
                  </div>

                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1">
                          {loginLang === 'ID'
                            ? 'Nama Pasangan / Acara'
                            : 'Couple / Event Name'}
                        </label>
                        <input
                          type="text"
                          value={gmailEventTitleInput}
                          onChange={(e) =>
                            setGmailEventTitleInput(e.target.value)
                          }
                          placeholder={
                            loginLang === 'ID'
                              ? 'Andi & Rina'
                              : 'Andi & Rina'
                          }
                          className="w-full h-10 px-3.5 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1">
                          {loginLang === 'ID'
                            ? 'Kategori Acara'
                            : 'Event Category'}
                        </label>
                        <select
                          value={gmailEventTypeInput}
                          onChange={(e) =>
                            setGmailEventTypeInput(
                              e.target.value as EventCategoryType
                            )
                          }
                          className="w-full h-10 px-3 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                        >
                          <option value="WEDDING">
                            {loginLang === 'ID' ? 'Pernikahan' : 'Wedding'}
                          </option>
                          <option value="BIRTHDAY">
                            {loginLang === 'ID' ? 'Ulang Tahun' : 'Birthday'}
                          </option>
                          <option value="GRADUATION">
                            {loginLang === 'ID' ? 'Wisuda' : 'Graduation'}
                          </option>
                          <option value="MEETING">
                            {loginLang === 'ID' ? 'Rapat Resmi' : 'Corporate Meeting'}
                          </option>
                          <option value="GALA_DINNER">Gala Dinner</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-800 mb-1">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          autoComplete="email"
                          value={gmailAddressInput}
                          onChange={(e) => setGmailAddressInput(e.target.value)}
                          placeholder="nama@gmail.com"
                          className="w-full h-11 pl-10 pr-4 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-800 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={registerPasswordInput}
                          onChange={(e) =>
                            setRegisterPasswordInput(e.target.value)
                          }
                          placeholder={
                            loginLang === 'ID'
                              ? 'Minimal 6 karakter'
                              : 'Minimum 6 characters'
                          }
                          className="w-full h-11 pl-10 pr-11 rounded-xl luxe-glass-input outline-none text-sm text-stone-900"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((p) => !p)}
                          className="w-8 h-8 rounded-lg text-stone-400 hover:text-stone-700 flex items-center justify-center absolute right-1.5 inset-y-0 my-auto transition-colors cursor-pointer"
                          aria-label={
                            showLoginPassword
                              ? 'Sembunyikan kata sandi'
                              : 'Tampilkan kata sandi'
                          }
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {registerPasswordInput.length > 0 && (
                        <div className="mt-2 space-y-1">
                          <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((lvl) => {
                              const pw = registerPasswordInput;
                              const score =
                                (pw.length >= 6 ? 1 : 0) +
                                (pw.length >= 10 ? 1 : 0) +
                                (/[A-Z0-9]/.test(pw) ? 1 : 0) +
                                (/[^A-Za-z0-9]/.test(pw) ? 1 : 0);
                              const active = lvl <= Math.max(1, score);
                              const barColor =
                                score <= 1
                                  ? 'bg-rose-500'
                                  : score === 2
                                    ? 'bg-amber-500'
                                    : score === 3
                                      ? 'bg-emerald-500'
                                      : 'bg-emerald-600';
                              return (
                                <div
                                  key={lvl}
                                  className={`h-1 rounded-full transition-colors ${
                                    active ? barColor : 'bg-stone-200'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <p className="text-[10px] font-semibold text-stone-500 text-right">
                            {registerPasswordInput.length < 6
                              ? loginLang === 'ID'
                                ? 'Terlalu pendek (min. 6 karakter)'
                                : 'Too short (min. 6 chars)'
                              : registerPasswordInput.length >= 10
                                ? loginLang === 'ID'
                                  ? '✓ Kekuatan Password: Sangat Kuat'
                                  : '✓ Password Strength: Very Strong'
                                : loginLang === 'ID'
                                  ? '✓ Kekuatan Password: Aman'
                                  : '✓ Password Strength: Good'}
                          </p>
                        </div>
                      )}
                    </div>

                    {TURNSTILE_PUBLIC_SITE_KEY && (
                      <div className="pt-0.5">
                        <TurnstileWidget
                          siteKey={TURNSTILE_PUBLIC_SITE_KEY}
                          action="register"
                          onToken={setTurnstileToken}
                          onError={() => setTurnstileToken('')}
                          resetKey={turnstileResetKey}
                          theme="light"
                        />
                      </div>
                    )}

                    {pendingVerificationEmail && (
                      <div
                        role="status"
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-900"
                      >
                        {loginLang === 'EN' ? (
                          <>
                            <strong>Verification sent.</strong> Check{' '}
                            <strong>{pendingVerificationEmail}</strong> to activate your workspace.
                          </>
                        ) : (
                          <>
                            <strong>Link verifikasi terkirim!</strong> Cek email{' '}
                            <strong>{pendingVerificationEmail}</strong> untuk mengaktifkan workspace Anda.
                          </>
                        )}
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#FAF8F5] border border-stone-200/90 text-[11px] text-stone-600 leading-relaxed cursor-pointer">
                      <input
                        type="checkbox"
                        checked={registerConsentAccepted}
                        onChange={(e) =>
                          setRegisterConsentAccepted(e.target.checked)
                        }
                        required
                        className="mt-0.5 w-4 h-4 accent-[#8B6914] rounded shrink-0 cursor-pointer"
                      />
                      <span>
                        {loginLang === 'EN' ? (
                          <>
                            I agree to the{' '}
                            <a
                              href="/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Privacy Policy
                            </a>{' '}
                            and{' '}
                            <a
                              href="/terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Terms of Service
                            </a>{' '}
                            for event data processing (Indonesia PDP Law).
                          </>
                        ) : (
                          <>
                            Saya menyetujui{' '}
                            <a
                              href="/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Kebijakan Privasi
                            </a>{' '}
                            dan{' '}
                            <a
                              href="/terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B6914] underline hover:text-stone-900"
                            >
                              Syarat &amp; Ketentuan
                            </a>{' '}
                            MEPlan terkait pemrosesan data acara (UU PDP &amp; PP No. 33/2026).
                          </>
                        )}
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSubmittingLogin}
                      className="w-full h-11 rounded-xl bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 hover:from-stone-800 hover:to-stone-950 text-white font-bold text-sm transition-all shadow-md cursor-pointer disabled:opacity-60"
                    >
                      {isSubmittingLogin
                        ? loginLang === 'ID'
                          ? 'Mengirim Verifikasi...'
                          : 'Sending Verification...'
                        : loginLang === 'ID'
                          ? 'Daftar Gratis & Kirim Verifikasi'
                          : 'Create Free Account & Verify'}
                    </button>
                  </form>

                  <div className="mt-3">
                    <ReactGoogleLoginButton
                      lang={loginLang}
                      allowAutoRegister={false}
                      displayName={gmailEventTitleInput.trim() || undefined}
                      eventType={gmailEventTypeInput}
                      buttonText={
                        loginLang === 'ID'
                          ? 'Daftar Instan dengan Google'
                          : 'Instant Sign up with Google'
                      }
                      onSuccess={(response: GoogleLoginResponse) => {
                        setLoginErrorMsg('');
                        if (response.verifiedAdminUser) {
                          handleLoginSuccess(
                            response.verifiedAdminUser as AdminUser,
                            loginLang === 'EN'
                              ? `Signed in with Google as ${response.profileObj.name}.`
                              : `Berhasil masuk dengan Google sebagai ${response.profileObj.name}.`
                          );
                          return;
                        }
                        if (response.accessToken) {
                          setGooglePostAuthSession({
                            mode: 'ENTRY_HUB',
                            accessToken: response.accessToken,
                            email: response.profileObj.email,
                            name: gmailEventTitleInput.trim() || response.profileObj.name,
                            picture: response.profileObj.imageUrl,
                            accounts: response.roleSelectionAccounts || [],
                            invitations: response.invitationOptions || [],
                          });
                          return;
                        }
                        setLoginErrorMsg(
                          response.serverError ||
                            (loginLang === 'EN'
                              ? 'Google registration could not be verified. Please try again.'
                              : 'Pendaftaran dengan Google gagal diverifikasi. Silakan coba lagi.')
                        );
                      }}
                      onFailure={(err) => {
                        if (err.error === 'popup_blocked_by_browser') {
                          setShowCustomGoogleInput(true);
                          setAuthModalMode('GOOGLE_CHOOSER');
                        }
                      }}
                    />
                  </div>
                </div>
              )}
              </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-4">
          <BrandLoader size="lg" />
        </div>
      }
    >
      <WeddingAppContent />
    </Suspense>
  );
}
