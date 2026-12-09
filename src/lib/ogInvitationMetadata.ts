import type { Metadata } from 'next';
import { WeddingDatabaseSchema, WeddingGuest, WeddingSettings } from '@/types';
import { INITIAL_GUESTS, INITIAL_SETTINGS } from '@/data/seedData';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabaseCloud';
import {
  computeGuestInvitationHash,
  computeLegacyGuestInvitationHash,
  resolveGuestByHashTokenAcrossWorkspaces,
} from '@/lib/guestTokenHash';
import {
  SHOWCASE_DUMMY_CLIENT_METAS,
  getShowcaseDummyClientState,
} from '@/data/showcaseDummyClients';
import { matchWorkspaceByGlobalShareKey } from '@/lib/globalInvitationKey';

export const SITE_BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://meplan.biz.id'
).replace(/\/+$/, '');
export const MEPLANNER_BRAND_OG_IMAGE_URL = `${SITE_BASE_URL}/og-meplanner-logo-m-light.jpg`;
export const FALLBACK_HERO_BANNER_URL = `${SUPABASE_URL}/storage/v1/object/public/wedding/utama/og-undangan-agung-selo.jpg`;

export function ensureWhatsAppCompatibleJpegUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
    return FALLBACK_HERO_BANNER_URL;
  }
  if (
    trimmed.includes('hero_slide_hero_slide_1792846417331_1_h6da_5_43TUZpYY1qKbBk.webp') ||
    trimmed.includes('cover_slide_cover_2_3_FlWCY4lLxJp77h.webp') ||
    trimmed.includes('/utama/hero.webp') ||
    trimmed.includes('/utama/cover.webp') ||
    trimmed.includes('/media/utama/') ||
    trimmed === `${SITE_BASE_URL}/og-agung-selo.jpg` ||
    trimmed === `${SITE_BASE_URL}/og-undangan-agung-selo.jpg`
  ) {
    return FALLBACK_HERO_BANNER_URL;
  }
  // WhatsApp Link Preview crawler does NOT render .webp images or files > 300KB.
  // Convert any .webp or external image URL into a 1200x630 <100KB JPEG automatically.
  if (/\.webp(\?|$)/i.test(trimmed) || !/\.(jpe?g)(\?|$)/i.test(trimmed)) {
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=1200&h=630&fit=cover&a=attention&output=jpg&q=80`;
  }
  return trimmed;
}

export function resolveHeroImageFromSettings(
  settings?: Partial<WeddingSettings>
): string {
  if (!settings) return FALLBACK_HERO_BANNER_URL;
  const heroSlideUrl = Array.isArray(settings.heroSlides)
    ? settings.heroSlides[0]?.imageUrl
    : '';
  const coverSlideUrl = Array.isArray(settings.coverSlides)
    ? settings.coverSlides[0]?.imageUrl
    : '';
  const candidate =
    heroSlideUrl ||
    settings.heroPrewedUrl ||
    coverSlideUrl ||
    settings.coverBgUrl ||
    settings.groomPhotoUrl ||
    FALLBACK_HERO_BANNER_URL;
  return ensureWhatsAppCompatibleJpegUrl(candidate);
}

interface LightweightCloudProjection {
  guests?: WeddingGuest[];
  groomFullName?: string;
  brideFullName?: string;
  groomNickname?: string;
  brideNickname?: string;
  eventType?: WeddingSettings['eventType'];
  coverBadgeText?: string;
  subtitle?: string;
  event2DateLabel?: string;
  event2Venue?: string;
  event3Venue?: string;
  event3Address?: string;
  heroPrewedUrl?: string;
  coverBgUrl?: string;
  waTemplateRegular?: string;
  waTemplateVip?: string;
  waTemplates?: WeddingSettings['waTemplates'];
  scheduleEvents?: WeddingSettings['scheduleEvents'];
  weddingDatetime?: string;
  globalShareToken?: string;
  globalShareEnabled?: string | boolean;
  clientWorkspaces?: WeddingDatabaseSchema['settings']['clientWorkspaces'];
}

function getSupabaseEdgeKey(): string {
  const serviceKey =
    typeof process !== 'undefined' && process.env?.SUPABASE_SERVICE_ROLE_KEY
      ? process.env.SUPABASE_SERVICE_ROLE_KEY.trim()
      : '';
  return serviceKey || SUPABASE_ANON_KEY;
}

async function fetchLightweightCloudStateForOg(
  options?: { bypassCache?: boolean }
): Promise<Partial<WeddingDatabaseSchema> | null> {
  try {
    const queryCols = [
      'guests:data->guests',
      'groomFullName:data->settings->>groomFullName',
      'brideFullName:data->settings->>brideFullName',
      'groomNickname:data->settings->>groomNickname',
      'brideNickname:data->settings->>brideNickname',
      'eventType:data->settings->>eventType',
      'coverBadgeText:data->settings->>coverBadgeText',
      'subtitle:data->settings->>subtitle',
      'event2DateLabel:data->settings->>event2DateLabel',
      'event2Venue:data->settings->>event2Venue',
      'event3Venue:data->settings->>event3Venue',
      'event3Address:data->settings->>event3Address',
      'heroPrewedUrl:data->settings->>heroPrewedUrl',
      'coverBgUrl:data->settings->>coverBgUrl',
      'waTemplateRegular:data->settings->>waTemplateRegular',
      'waTemplateVip:data->settings->>waTemplateVip',
      'waTemplates:data->settings->waTemplates',
      'scheduleEvents:data->settings->scheduleEvents',
      'weddingDatetime:data->settings->>weddingDatetime',
      'globalShareToken:data->settings->>globalShareToken',
      'globalShareEnabled:data->settings->globalShareEnabled',
      'clientWorkspaces:data->settings->clientWorkspaces',
    ].join(',');

    const supabaseKey = getSupabaseEdgeKey();
    const fetchPromise = fetch(
      `${SUPABASE_URL}/rest/v1/wedding_state?id=eq.main&select=${encodeURIComponent(queryCols)}`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        ...(options?.bypassCache ? { cache: 'no-store' as const } : { next: { revalidate: 30 } }),
      }
    ).then(async (res) => {
      if (!res.ok) return null;
      const rows = (await res.json()) as LightweightCloudProjection[];
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return null;
      return {
        guests: Array.isArray(row.guests) ? row.guests : undefined,
        settings: {
          ...INITIAL_SETTINGS,
          ...(row.groomFullName ? { groomFullName: row.groomFullName } : {}),
          ...(row.brideFullName ? { brideFullName: row.brideFullName } : {}),
          ...(row.groomNickname ? { groomNickname: row.groomNickname } : {}),
          ...(row.brideNickname ? { brideNickname: row.brideNickname } : {}),
          ...(row.eventType ? { eventType: row.eventType } : {}),
          ...(row.coverBadgeText ? { coverBadgeText: row.coverBadgeText } : {}),
          ...(row.subtitle ? { subtitle: row.subtitle } : {}),
          ...(row.event2DateLabel ? { event2DateLabel: row.event2DateLabel } : {}),
          ...(row.event2Venue ? { event2Venue: row.event2Venue } : {}),
          ...(row.event3Venue ? { event3Venue: row.event3Venue } : {}),
          ...(row.event3Address ? { event3Address: row.event3Address } : {}),
          ...(row.heroPrewedUrl ? { heroPrewedUrl: row.heroPrewedUrl } : {}),
          ...(row.coverBgUrl ? { coverBgUrl: row.coverBgUrl } : {}),
          ...(row.waTemplateRegular ? { waTemplateRegular: row.waTemplateRegular } : {}),
          ...(row.waTemplateVip ? { waTemplateVip: row.waTemplateVip } : {}),
          ...(Array.isArray(row.waTemplates) ? { waTemplates: row.waTemplates } : {}),
          ...(Array.isArray(row.scheduleEvents) ? { scheduleEvents: row.scheduleEvents } : {}),
          ...(row.weddingDatetime ? { weddingDatetime: row.weddingDatetime } : {}),
          ...(row.globalShareToken ? { globalShareToken: row.globalShareToken } : {}),
          ...(row.globalShareEnabled === false || row.globalShareEnabled === 'false'
            ? { globalShareEnabled: false }
            : {}),
          ...(row.clientWorkspaces ? { clientWorkspaces: row.clientWorkspaces } : {}),
        },
      } as Partial<WeddingDatabaseSchema>;
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 2500);
    });

    return await Promise.race([fetchPromise, timeoutPromise]);
  } catch {
    return null;
  }
}

export interface ResolvedOgCardPayload {
  title: string;
  description: string;
  siteName: string;
  canonicalUrl: string;
  imageUrl: string;
  imageAlt: string;
  matchedGuestName?: string;
}

function buildLocalSeedWorkspaces(): Array<{
  clientId: string;
  clientLabel: string;
  guests: WeddingGuest[];
  settings: WeddingSettings;
}> {
  const workspaces: Array<{
    clientId: string;
    clientLabel: string;
    guests: WeddingGuest[];
    settings: WeddingSettings;
  }> = [
    {
      clientId: 'client-utama',
      clientLabel: `${INITIAL_SETTINGS.groomNickname || 'Agung'} & ${
        INITIAL_SETTINGS.brideNickname || 'Selo'
      }`,
      guests: INITIAL_GUESTS,
      settings: INITIAL_SETTINGS,
    },
  ];

  for (const meta of SHOWCASE_DUMMY_CLIENT_METAS) {
    const dummyState = getShowcaseDummyClientState(meta.id, 'ROYAL VIP');
    workspaces.push({
      clientId: meta.id,
      clientLabel: meta.coupleLabel,
      guests: dummyState.guests,
      settings: dummyState.settings,
    });
  }

  return workspaces;
}

function formatOgCardFromWorkspace(
  activeSettings: WeddingSettings,
  cleanHash: string,
  guestName?: string
): ResolvedOgCardPayload {
  const heroImageUrl = resolveHeroImageFromSettings(activeSettings);

  const isSingleHost =
    activeSettings.showSecondProfile === false ||
    !activeSettings.brideNickname ||
    activeSettings.brideNickname.trim() === '-';
  const hostShortTitle = isSingleHost
    ? activeSettings.groomNickname || activeSettings.groomFullName || 'Acara'
    : `${activeSettings.groomNickname || 'Agung'} & ${
        activeSettings.brideNickname || 'Selo'
      }`;

  const categoryBadge =
    activeSettings.coverBadgeText?.trim() ||
    (activeSettings.eventType === 'BIRTHDAY'
      ? 'Undangan Ulang Tahun'
      : activeSettings.eventType === 'GRADUATION'
        ? 'Undangan Syukuran Wisuda'
        : activeSettings.eventType === 'MEETING'
          ? 'Undangan Rapat Resmi'
          : activeSettings.eventType === 'GALA_DINNER'
            ? 'Undangan Gala Dinner'
            : 'Undangan Pernikahan');

  const scheduleList = Array.isArray(activeSettings.scheduleEvents)
    ? activeSettings.scheduleEvents
    : [];
  const mainEvent =
    scheduleList.find((e) => e.isMainEvent) ||
    scheduleList.find((e) =>
      /pemberkatan|akad|utama/i.test(`${e.title} ${e.badge}`)
    ) ||
    scheduleList[1] ||
    scheduleList[0];

  const mainDate =
    mainEvent?.dateLabel ||
    activeSettings.event2DateLabel ||
    'Sabtu, 19 Desember 2026';
  const mainVenue =
    mainEvent?.venue ||
    activeSettings.event2Venue ||
    activeSettings.groomOrigin ||
    'Semarang';

  const guestGreeting = guestName ? ` — Kepada Yth. ${guestName}` : '';

  const ogTitle = `${categoryBadge} ${hostShortTitle}${guestGreeting}`;
  const ogDescription = `${mainDate} • ${mainVenue}. ${
    activeSettings.subtitle ||
    'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir.'
  }`;

  const canonicalUrl = cleanHash
    ? `${SITE_BASE_URL}/${encodeURIComponent(cleanHash)}`
    : SITE_BASE_URL;

  return {
    title: ogTitle,
    description: ogDescription,
    siteName: `${categoryBadge} ${hostShortTitle}`,
    canonicalUrl,
    imageUrl: heroImageUrl,
    imageAlt: `${categoryBadge} ${hostShortTitle}`,
    matchedGuestName: guestName,
  };
}

function buildOfficialBrandOgPayload(canonicalUrl = SITE_BASE_URL): ResolvedOgCardPayload {
  return {
    title: 'MEPlanner — My Event Planner & Digital Invitation Suite',
    description:
      'Platform Persiapan Acara, Manajemen Tamu VIP & Undangan Digital Eksklusif (Pernikahan, Ulang Tahun, Wisuda, Rapat & Gala Dinner).',
    siteName: 'MEPlanner — My Event Planner',
    canonicalUrl,
    imageUrl: MEPLANNER_BRAND_OG_IMAGE_URL,
    imageAlt: 'MEPlanner — My Event Planner & Digital Invitation Suite',
  };
}

export async function resolveInvitationOgPayload(
  rawHashOrToken?: string,
  explicitGuestName?: string
): Promise<ResolvedOgCardPayload> {
  const cleanHash = (rawHashOrToken || '').trim();
  const cleanExplicitGuest = (explicitGuestName || '').trim();

  // 1. Root URL without guest token -> resolve MEPlanner Official Brand Card in 0ms
  if (!cleanHash && !cleanExplicitGuest) {
    return buildOfficialBrandOgPayload(SITE_BASE_URL);
  }

  // 2. Fast-path: check local INITIAL_GUESTS & SHOWCASE_DUMMY_CLIENT_METAS synchronously in 0ms!
  const localWorkspaces = buildLocalSeedWorkspaces();
  if (cleanHash) {
    const localMatch = resolveGuestByHashTokenAcrossWorkspaces(
      cleanHash,
      localWorkspaces
    );
    if (localMatch) {
      const targetWs =
        localWorkspaces.find((w) => w.clientId === localMatch.clientId) ||
        localWorkspaces[0];
      return formatOgCardFromWorkspace(
        targetWs.settings,
        cleanHash,
        localMatch.guest.guestName || cleanExplicitGuest
      );
    }
  }

  // 3. Only if not matched in local seed data, query lightweight projection from Supabase (< 650ms max)
  const cloudData = await fetchLightweightCloudStateForOg();
  const rootSettings: WeddingSettings = {
    ...INITIAL_SETTINGS,
    ...(cloudData?.settings || {}),
  };
  const rootGuests: WeddingGuest[] =
    Array.isArray(cloudData?.guests) && cloudData.guests.length > 0
      ? cloudData.guests
      : INITIAL_GUESTS;

  const cloudWorkspaces: Array<{
    clientId: string;
    clientLabel: string;
    guests: WeddingGuest[];
    settings: WeddingSettings;
  }> = [
    {
      clientId: 'client-utama',
      clientLabel: `${rootSettings.groomNickname || 'Agung'} & ${
        rootSettings.brideNickname || 'Selo'
      }`,
      guests: rootGuests,
      settings: rootSettings,
    },
  ];

  if (rootSettings.clientWorkspaces) {
    for (const [cid, ws] of Object.entries(rootSettings.clientWorkspaces)) {
      if (!ws || cid === 'client-utama') continue;
      cloudWorkspaces.push({
        clientId: cid,
        clientLabel: ws.settings?.groomNickname || cid,
        guests: ws.guests || [],
        settings: ws.settings || rootSettings,
      });
    }
  }

  const cloudMatch = cleanHash
    ? resolveGuestByHashTokenAcrossWorkspaces(cleanHash, cloudWorkspaces)
    : null;

  if (cloudMatch) {
    const activeWs =
      cloudWorkspaces.find((w) => w.clientId === cloudMatch.clientId) ||
      cloudWorkspaces[0];
    return formatOgCardFromWorkspace(
      activeWs.settings,
      cleanHash,
      cloudMatch.guest.guestName || cleanExplicitGuest || undefined
    );
  }

  // Strict 21-char Base62 Global Share Key match (zero plain-text slug enumeration; ignores spoofed ?to=!)
  if (cleanHash) {
    const globalHit = matchWorkspaceByGlobalShareKey(cleanHash, cloudWorkspaces);
    if (globalHit) {
      return formatOgCardFromWorkspace(
        globalHit.workspace.settings,
        globalHit.globalKey,
        undefined
      );
    }
  }

  // Unrecognized/non-matching token or raw ?to= without valid 21-char key -> return MEPlan Official Brand Card (never expose personal wedding)
  return buildOfficialBrandOgPayload(
    cleanHash
      ? `${SITE_BASE_URL}/${encodeURIComponent(cleanHash)}`
      : SITE_BASE_URL
  );
}

export function getAllStaticInvitationHashes(): Array<{ hash: string }> {
  const seen = new Set<string>();
  const result: Array<{ hash: string }> = [];
  const workspaces = buildLocalSeedWorkspaces();

  for (const ws of workspaces) {
    for (const guest of ws.guests) {
      const v2 = computeGuestInvitationHash(ws.clientId, guest);
      const v1 = computeLegacyGuestInvitationHash(ws.clientId, guest);
      for (const token of [v2, v1]) {
        if (token && !seen.has(token)) {
          seen.add(token);
          result.push({ hash: token });
        }
      }
    }
  }
  return result;
}

export async function buildInvitationOpenGraphMetadata(
  rawHashOrToken?: string,
  explicitGuestName?: string
): Promise<Metadata> {
  const payload = await resolveInvitationOgPayload(
    rawHashOrToken,
    explicitGuestName
  );

  return {
    metadataBase: new URL(SITE_BASE_URL),
    title: payload.title,
    description: payload.description,
    icons: {
      icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
      apple: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    },
    openGraph: {
      title: payload.title,
      description: payload.description,
      url: payload.canonicalUrl,
      siteName: payload.siteName,
      locale: 'id_ID',
      type: 'website',
      images: [
        {
          url: payload.imageUrl,
          secureUrl: payload.imageUrl,
          type: 'image/jpeg',
          width: 1200,
          height: 630,
          alt: payload.imageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: payload.title,
      description: payload.description,
      images: [payload.imageUrl],
    },
  };
}

const DEFAULT_EDGE_WA_TEMPLATE_REGULAR = [
  'Kepada Yth.:',
  '*{nama_tamu}*',
  '{instansi}',
  'di Tempat',
  '',
  'Dengan penuh rasa syukur ke hadirat Tuhan Yang Maha Esa, tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i untuk hadir dan memberikan doa restu pada acara pernikahan kami:',
  '',
  '✨ *{mempelai_pria}* & *{mempelai_wanita}* ✨',
  '',
  '{jadwal_acara}',
  '❖ *Tempat:* {lokasi_utama}',
  '',
  'Silakan buka Undangan Digital lengkap beserta lokasi peta & konfirmasi kehadiran (RSVP) melalui tautan berikut:',
  '',
  '{link_undangan}',
  '',
  '❖ *Kode Akses Undangan:* `{kode_undangan}`',
  '',
  'Kehadiran dan doa restu Bapak/Ibu/Saudara/i merupakan sukacita yang tak ternilai bagi kami.',
  '',
  'Salam kasih,',
  '*{panggilan_pria} & {panggilan_wanita}*',
].join('\n');

const DEFAULT_EDGE_WA_TEMPLATE_VIP = [
  'Selamat Pagi/Siang/Sore Jenderal / Komandan,',
  'Kepada Yth.',
  '*{nama_tamu}*',
  '{instansi}',
  '',
  'Mohon izin Jenderal / Komandan, dengan penuh rasa hormat dan kerendahan hati, kami bermaksud menyampaikan undangan digital rangkaian acara pernikahan kami:',
  '',
  '✨ *{mempelai_pria}*',
  '&',
  '✨ *{mempelai_wanita}*',
  '',
  '{jadwal_acara}',
  '❖ *Lokasi:* {lokasi_utama}',
  '',
  'Tautan Undangan Resmi & Konfirmasi Kehadiran:',
  '',
  '{link_undangan}',
  '',
  '❖ *Kode Akses Undangan:* `{kode_undangan}`',
  '',
  'Merupakan suatu kehormatan dan kebahagiaan besar bagi kami apabila Jenderal / Komandan berkenan memberikan doa restu kepada kami berdua.',
  '',
  'Hormat kami,',
  '*{mempelai_pria}* & Keluarga',
].join('\n');

export interface ResolvedWhatsAppRedirectResult {
  redirectUrl: string;
  clientId: string;
  guestId: string;
  shouldMarkDelivered: boolean;
}

/**
 * Automatically marks a guest as `Sudah Dikirim` in Supabase when a human
 * opens their `/wa/<token>` quick-send link (from PDF or WA chat).
 * Never downgrades `Sudah Diterima`, and fails silently so the WA redirect is never blocked.
 */
export async function markGuestWaDeliveredInCloud(
  clientId: string,
  guestId: string
): Promise<boolean> {
  if (!clientId || !guestId) return false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const supabaseKey = getSupabaseEdgeKey();
    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      'Content-Type': 'application/json',
    };

    const getRes = await fetch(
      `${SUPABASE_URL}/rest/v1/wedding_state?id=eq.main&select=data`,
      { headers, cache: 'no-store', signal: controller.signal }
    );
    if (!getRes.ok) return false;
    const rows = (await getRes.json()) as Array<{ data?: WeddingDatabaseSchema }>;
    const currentData = rows?.[0]?.data;
    if (!currentData) return false;

    const nowIso = new Date().toISOString();
    let updatedGuestRecord: WeddingGuest | null = null;
    let changed = false;

    if (clientId === 'client-utama') {
      const list = Array.isArray(currentData.guests) ? currentData.guests : [];
      const nextGuests = list.map((g) => {
        if (g.id !== guestId) return g;
        if (g.deliveryStatus === 'Sudah Dikirim' || g.deliveryStatus === 'Sudah Diterima') {
          return g;
        }
        changed = true;
        updatedGuestRecord = {
          ...g,
          deliveryStatus: 'Sudah Dikirim',
          updatedAt: nowIso,
          updatedBy: 'auto_wa_link',
        };
        return updatedGuestRecord;
      });
      if (!changed) return false;
      currentData.guests = nextGuests;
    } else {
      const ws = currentData.settings?.clientWorkspaces?.[clientId];
      if (!ws || !Array.isArray(ws.guests)) return false;
      const nextGuests = ws.guests.map((g) => {
        if (g.id !== guestId) return g;
        if (g.deliveryStatus === 'Sudah Dikirim' || g.deliveryStatus === 'Sudah Diterima') {
          return g;
        }
        changed = true;
        updatedGuestRecord = {
          ...g,
          deliveryStatus: 'Sudah Dikirim',
          updatedAt: nowIso,
          updatedBy: 'auto_wa_link',
        };
        return updatedGuestRecord;
      });
      if (!changed) return false;
      ws.guests = nextGuests;
    }

    const patchStateRes = await fetch(
      `${SUPABASE_URL}/rest/v1/wedding_state?id=eq.main`,
      {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ data: currentData, updated_at: nowIso }),
        signal: controller.signal,
      }
    );

    if (clientId === 'client-utama' && updatedGuestRecord) {
      await fetch(
        `${SUPABASE_URL}/rest/v1/wedding_guests?id=eq.${encodeURIComponent(guestId)}`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({
            delivery_status: 'Sudah Dikirim',
            data: updatedGuestRecord,
            updated_at: nowIso,
          }),
          signal: controller.signal,
        }
      ).catch(() => undefined);
    }

    return patchStateRes.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveWhatsAppRedirectResultByHash(
  rawHashOrToken?: string
): Promise<ResolvedWhatsAppRedirectResult | null> {
  const cleanHash = (rawHashOrToken || '').trim();
  if (!cleanHash) return null;

  let matched: {
    clientId: string;
    guest: WeddingGuest;
    settings: WeddingSettings;
    fromCloud: boolean;
  } | null = null;

  // Check live Supabase cloud FIRST so updated templates, phones, and deliveryStatus are respected.
  const cloudData = await fetchLightweightCloudStateForOg({ bypassCache: true });
  if (cloudData) {
    const rootSettings: WeddingSettings = {
      ...INITIAL_SETTINGS,
      ...(cloudData.settings || {}),
    };
    const rootGuests: WeddingGuest[] =
      Array.isArray(cloudData.guests) && cloudData.guests.length > 0
        ? cloudData.guests
        : INITIAL_GUESTS;

    const cloudWorkspaces: Array<{
      clientId: string;
      clientLabel: string;
      guests: WeddingGuest[];
      settings: WeddingSettings;
    }> = [
      {
        clientId: 'client-utama',
        clientLabel: `${rootSettings.groomNickname || 'Agung'} & ${
          rootSettings.brideNickname || 'Selo'
        }`,
        guests: rootGuests,
        settings: rootSettings,
      },
    ];

    if (rootSettings.clientWorkspaces) {
      for (const [cid, ws] of Object.entries(rootSettings.clientWorkspaces)) {
        if (!ws || cid === 'client-utama') continue;
        cloudWorkspaces.push({
          clientId: cid,
          clientLabel: ws.settings?.groomNickname || cid,
          guests: ws.guests || [],
          settings: ws.settings || rootSettings,
        });
      }
    }

    const cloudMatch = resolveGuestByHashTokenAcrossWorkspaces(
      cleanHash,
      cloudWorkspaces
    );
    if (cloudMatch) {
      const activeWs =
        cloudWorkspaces.find((w) => w.clientId === cloudMatch.clientId) ||
        cloudWorkspaces[0];
      matched = {
        clientId: cloudMatch.clientId,
        guest: cloudMatch.guest,
        settings: activeWs.settings,
        fromCloud: true,
      };
    }
  }

  if (!matched) {
    const localWorkspaces = buildLocalSeedWorkspaces();
    const localMatch = resolveGuestByHashTokenAcrossWorkspaces(
      cleanHash,
      localWorkspaces
    );
    if (localMatch) {
      const targetWs =
        localWorkspaces.find((w) => w.clientId === localMatch.clientId) ||
        localWorkspaces[0];
      matched = {
        clientId: localMatch.clientId,
        guest: localMatch.guest,
        settings: targetWs.settings,
        fromCloud: false,
      };
    }
  }

  if (!matched) return null;

  const { clientId, guest, settings, fromCloud } = matched;
  const guestHashToken =
    guest.invitationToken || computeGuestInvitationHash(clientId, guest);
  const inviteUrl = `${SITE_BASE_URL}/${guestHashToken}`;

  const isVipPolri =
    guest.guestType === 'Pejabat/VIP' ||
    guest.priority === 'P1 - VIP' ||
    /KOMJEN|IRJEN|BRIGJEN|KOMBES|AKBP|JENDERAL/i.test(guest.guestName);

  const activeEvents = Array.isArray(settings.scheduleEvents)
    ? settings.scheduleEvents.filter((ev) => ev.showOnInvitation !== false)
    : [];
  const jadwalAcaraText =
    activeEvents.length > 0
      ? activeEvents
          .map((ev) => `• *${ev.title}:* ${ev.dateLabel} (${ev.timeLabel})`)
          .join('\n')
      : [
          `• *${settings.event1Title}:* ${settings.event1DateLabel} (${settings.event1TimeLabel})`,
          `• *${settings.event2Title}:* ${settings.event2DateLabel} (${settings.event2TimeLabel})`,
          `• *${settings.event3Title}:* ${settings.event3DateLabel} (${settings.event3TimeLabel})`,
        ].join('\n');

  const primaryEvent =
    activeEvents.find((ev) => ev.isMainEvent) || activeEvents[activeEvents.length - 1];
  const acaraUtamaText = primaryEvent
    ? `• *${primaryEvent.title}:* ${primaryEvent.dateLabel} (${primaryEvent.timeLabel})`
    : `• *${settings.event3Title}:* ${settings.event3DateLabel} (${settings.event3TimeLabel})`;
  const lokasiUtamaText = primaryEvent
    ? `${primaryEvent.venue}${primaryEvent.address ? ` — ${primaryEvent.address}` : ''}`
    : `${settings.event3Venue}${settings.event3Address ? ` — ${settings.event3Address}` : ''}`;

  const customTemplates = Array.isArray(settings.waTemplates)
    ? settings.waTemplates
    : [];
  const matchedTemplate =
    (guest.waTemplateId &&
      customTemplates.find((t) => t.id === guest.waTemplateId)) ||
    customTemplates.find((t) => {
      const cat = (t.matchGuestTypes || []) as string[];
      const prio = (t.matchPriorities || []) as string[];
      return (
        (cat.length > 0 && cat.includes(guest.guestType)) ||
        (prio.length > 0 && prio.includes(guest.priority))
      );
    }) ||
    customTemplates.find((t) => t.isDefault) ||
    customTemplates[0];

  const rawTemplate =
    matchedTemplate?.content?.trim() ||
    (isVipPolri
      ? settings.waTemplateVip?.trim() || DEFAULT_EDGE_WA_TEMPLATE_VIP
      : settings.waTemplateRegular?.trim() || DEFAULT_EDGE_WA_TEMPLATE_REGULAR);

  const rawInstansi = (guest.institution || '').trim();
  const isDefaultDiTempat =
    !rawInstansi ||
    rawInstansi === '-' ||
    rawInstansi.toLowerCase() === 'di tempat';
  const effectiveInstansi = isDefaultDiTempat ? 'di Tempat' : rawInstansi;
  const instansiFormatted = isVipPolri
    ? `(${effectiveInstansi})`
    : isDefaultDiTempat
      ? 'di Tempat'
      : `_${effectiveInstansi}_`;

  const templateNormalizedInstansi = isDefaultDiTempat
    ? rawTemplate.replace(/\{instansi\}[ \t]*\r?\n[ \t]*(di Tempat)/gi, '$1')
    : rawTemplate;

  const messageText = templateNormalizedInstansi
    .replace(/\{nama_tamu\}/g, guest.guestName || 'Tamu Kehormatan')
    .replace(/\{instansi\}/g, instansiFormatted)
    .replace(/\{link_undangan\}/g, inviteUrl)
    .replace(/\{mempelai_pria\}/g, settings.groomFullName || 'Mempelai Pria')
    .replace(/\{mempelai_wanita\}/g, settings.brideFullName || 'Mempelai Wanita')
    .replace(/\{panggilan_pria\}/g, settings.groomNickname || 'Mempelai Pria')
    .replace(/\{panggilan_wanita\}/g, settings.brideNickname || 'Mempelai Wanita')
    .replace(/\{acara[_ ]utama\}/gi, acaraUtamaText)
    .replace(/\{jadwal_acara\}/g, jadwalAcaraText)
    .replace(/\{lokasi_utama\}/g, lokasiUtamaText)
    .replace(/\{kode_undangan\}/g, guestHashToken)
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const digits = (guest.phone || '').replace(/\D+/g, '');
  let normalizedPhone = '';
  if (digits.startsWith('08')) {
    normalizedPhone = `62${digits.slice(1)}`;
  } else if (digits.startsWith('62')) {
    normalizedPhone = digits;
  } else if (digits.length >= 9) {
    normalizedPhone = digits;
  }

  const encodedText = encodeURIComponent(messageText);
  const redirectUrl = normalizedPhone
    ? `https://api.whatsapp.com/send?phone=${normalizedPhone}&text=${encodedText}`
    : `https://api.whatsapp.com/send?text=${encodedText}`;

  const shouldMarkDelivered =
    fromCloud &&
    guest.deliveryStatus !== 'Sudah Dikirim' &&
    guest.deliveryStatus !== 'Sudah Diterima';

  return {
    redirectUrl,
    clientId,
    guestId: guest.id,
    shouldMarkDelivered,
  };
}

export async function resolveWhatsAppRedirectUrlByHash(
  rawHashOrToken?: string
): Promise<string | null> {
  const result = await resolveWhatsAppRedirectResultByHash(rawHashOrToken);
  return result?.redirectUrl || null;
}
