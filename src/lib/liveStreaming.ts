import type { LiveStreamChannel, WeddingSettings } from '@/types';

export const LIVE_STREAM_PLATFORMS = [
  'YouTube Live',
  'Instagram Live',
  'TikTok Live',
  'Facebook Live',
  'Zoom Meeting',
  'Google Meet',
  'Lainnya',
] as const;

export function extractYouTubeStreamId(url: string): string | null {
  const clean = (url || '').trim();
  if (!clean) return null;
  const match = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  return match ? match[1] : null;
}

export function validateLiveStreamUrl(rawUrl: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, normalized: '', error: 'URL siaran wajib diisi.' };
  }
  if (/^rtmps?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      normalized: trimmed,
      error:
        'URL rtmp:// adalah server encoder (OBS). Gunakan link tontonan/share (contoh: https://youtube.com/live/...).',
    };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        normalized: trimmed,
        error: 'Gunakan link diawali https://',
      };
    }
    return { ok: true, normalized: parsed.toString() };
  } catch {
    return {
      ok: false,
      normalized: trimmed,
      error: 'Format URL tidak valid. Contoh: https://youtube.com/live/...',
    };
  }
}

export function getPlatformShortLabel(platform: string): string {
  const p = (platform || '').trim();
  if (/youtube/i.test(p)) return 'YouTube';
  if (/instagram/i.test(p)) return 'Instagram';
  if (/tiktok/i.test(p)) return 'TikTok';
  if (/facebook/i.test(p)) return 'Facebook';
  if (/zoom/i.test(p)) return 'Zoom';
  if (/meet/i.test(p)) return 'Meet';
  return p || 'Live';
}

export function getPlatformStyleMeta(platform: string): {
  dotClass: string;
  activeTabClass: string;
  badgeClass: string;
  ctaClass: string;
  shortLabel: string;
} {
  const p = (platform || '').toLowerCase();
  if (p.includes('youtube')) {
    return {
      dotClass: 'bg-red-600',
      activeTabClass: 'bg-red-600 text-white border-red-600 shadow-sm',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      ctaClass: 'bg-red-600 hover:bg-red-700 text-white',
      shortLabel: 'YouTube',
    };
  }
  if (p.includes('instagram')) {
    return {
      dotClass: 'bg-pink-600',
      activeTabClass: 'bg-gradient-to-r from-pink-600 to-purple-600 text-white border-pink-600 shadow-sm',
      badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
      ctaClass: 'bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 text-white',
      shortLabel: 'Instagram',
    };
  }
  if (p.includes('tiktok')) {
    return {
      dotClass: 'bg-stone-900',
      activeTabClass: 'bg-stone-900 text-white border-stone-900 shadow-sm',
      badgeClass: 'bg-stone-100 text-stone-800 border-stone-300',
      ctaClass: 'bg-stone-900 hover:bg-stone-800 text-white',
      shortLabel: 'TikTok',
    };
  }
  if (p.includes('facebook')) {
    return {
      dotClass: 'bg-blue-600',
      activeTabClass: 'bg-blue-600 text-white border-blue-600 shadow-sm',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      ctaClass: 'bg-blue-600 hover:bg-blue-700 text-white',
      shortLabel: 'Facebook',
    };
  }
  if (p.includes('zoom')) {
    return {
      dotClass: 'bg-sky-600',
      activeTabClass: 'bg-sky-600 text-white border-sky-600 shadow-sm',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      ctaClass: 'bg-sky-600 hover:bg-sky-700 text-white',
      shortLabel: 'Zoom',
    };
  }
  if (p.includes('meet')) {
    return {
      dotClass: 'bg-emerald-600',
      activeTabClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      ctaClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      shortLabel: 'Meet',
    };
  }
  return {
    dotClass: 'bg-[#B68D40]',
    activeTabClass: 'bg-stone-900 text-white border-stone-900 shadow-sm',
    badgeClass: 'bg-[#FAF3E3] text-[#8B6914] border-[#D4AF37]/40',
    ctaClass: 'bg-gradient-to-r from-[#C5A059] to-[#B68D40] hover:from-[#B68D40] hover:to-[#9A742B] text-white',
    shortLabel: getPlatformShortLabel(platform),
  };
}

/**
 * Returns the normalized list of active live streaming channels from WeddingSettings,
 * automatically falling back to legacy single-field `liveStreamingUrl` when `liveStreamingChannels`
 * has not been populated yet.
 */
export function getEffectiveLiveStreamChannels(
  settings?: Partial<WeddingSettings> | null
): LiveStreamChannel[] {
  if (!settings) return [];
  const rawList = (settings as any).liveStreamingChannels;
  if (Array.isArray(rawList)) {
    const cleaned = rawList
      .filter((ch): ch is LiveStreamChannel => Boolean(ch && typeof ch.url === 'string' && ch.url.trim()))
      .map((ch, idx) => ({
        id: String(ch.id || `stream_${idx + 1}`),
        platform: String(ch.platform || 'YouTube Live').trim() || 'YouTube Live',
        url: String(ch.url || '').trim(),
        label: ch.label ? String(ch.label).trim() : '',
        isPrimary: Boolean(ch.isPrimary),
      }));
    if (cleaned.length > 0 && !cleaned.some((c) => c.isPrimary)) {
      const ytIndex = cleaned.findIndex((c) => Boolean(extractYouTubeStreamId(c.url)));
      cleaned[ytIndex >= 0 ? ytIndex : 0].isPrimary = true;
    }
    return cleaned;
  }

  const legacyUrl = String((settings as any).liveStreamingUrl || '').trim();
  if (!legacyUrl) return [];
  return [
    {
      id: 'stream_legacy_1',
      platform: String((settings as any).liveStreamingPlatform || 'YouTube Live').trim() || 'YouTube Live',
      url: legacyUrl,
      label: '',
      isPrimary: true,
    },
  ];
}

/**
 * Syncs legacy single-channel fields (`liveStreamingPlatform`, `liveStreamingUrl`, `showLiveStreaming`)
 * from the multi-platform channel array so older readers stay 100% compatible.
 */
export function buildLiveStreamSettingsPatch(channels: LiveStreamChannel[]): {
  showLiveStreaming: boolean;
  liveStreamingChannels: LiveStreamChannel[];
  liveStreamingPlatform: string;
  liveStreamingUrl: string;
} {
  const normalized = channels
    .filter((ch) => Boolean(ch.url && ch.url.trim()))
    .map((ch, idx) => ({
      id: ch.id || `stream_${Date.now()}_${idx}`,
      platform: (ch.platform || 'YouTube Live').trim(),
      url: ch.url.trim(),
      label: (ch.label || '').trim(),
      isPrimary: Boolean(ch.isPrimary),
    }));

  if (normalized.length > 0 && !normalized.some((c) => c.isPrimary)) {
    const ytIndex = normalized.findIndex((c) => Boolean(extractYouTubeStreamId(c.url)));
    normalized[ytIndex >= 0 ? ytIndex : 0].isPrimary = true;
  }

  const primary = normalized.find((c) => c.isPrimary) || normalized[0];
  return {
    showLiveStreaming: normalized.length > 0,
    liveStreamingChannels: normalized,
    liveStreamingPlatform: primary?.platform || 'YouTube Live',
    liveStreamingUrl: primary?.url || '',
  };
}
