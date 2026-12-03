/**
 * Server-authoritative commercial package catalogue.
 *
 * The pricing used to live only in the React landing page, so the browser
 * decided what a package costs and what wallet should receive the money.
 * A tampered client could therefore claim to have paid Rp 1 instead of
 * Rp 375.000 and the server had no way to disagree.
 *
 * The catalogue now lives on the server. The UI reads it from
 * `GET /api/payment/catalog`; the payment verifier compares the on-chain
 * amount and recipient against these values.
 */

export type CatalogCurrency = 'IDR' | 'USD';

export interface CatalogPackage {
  id: string;
  tier: string;
  name: string;
  /** Daily rate in IDR (billed in minimum blocks, e.g. 5 days = Rp 10.000 for Mayar compatibility). */
  dailyAmount?: number;
  dailyMinDays?: number;
  /** Standard monthly / base amount charged in IDR. */
  amount: number;
  /** Optional annual subscription total (20% off monthly * 12). */
  yearlyAmount?: number;
  billingMode: 'ONE_TIME' | 'SUBSCRIPTION' | 'CUSTOM';
  currency: CatalogCurrency;
  /** Crypto amount in whole units, used for on-chain comparison. */
  cryptoAmount: number;
  /** Active event workspaces included. */
  invitations: number;
  /** Days of validity; 0 means custom/managed. */
  validityDays: number;
}

export const YEARLY_DISCOUNT_PCT = 20;

export const PACKAGE_CATALOG: CatalogPackage[] = [
  {
    id: 'GRATIS',
    tier: 'STARTER',
    name: 'Gratis',
    amount: 0,
    billingMode: 'ONE_TIME',
    currency: 'IDR',
    cryptoAmount: 0,
    invitations: 1,
    validityDays: 14,
  },
  {
    id: 'PERSONAL',
    tier: 'STARTER',
    name: 'Personal',
    dailyAmount: 2000,
    dailyMinDays: 5,
    amount: 49000,
    yearlyAmount: 470400,
    billingMode: 'SUBSCRIPTION',
    currency: 'IDR',
    cryptoAmount: 4,
    invitations: 1,
    validityDays: 30,
  },
  // Legacy alias kept for backward-compatible order lookups
  {
    id: 'PREMIUM',
    tier: 'STARTER',
    name: 'Personal',
    dailyAmount: 2000,
    dailyMinDays: 5,
    amount: 49000,
    yearlyAmount: 470400,
    billingMode: 'SUBSCRIPTION',
    currency: 'IDR',
    cryptoAmount: 4,
    invitations: 1,
    validityDays: 30,
  },
  {
    id: 'BUSINESS',
    tier: 'EXCLUSIVE',
    name: 'Business',
    dailyAmount: 6000,
    dailyMinDays: 5,
    amount: 149000,
    yearlyAmount: 1430400,
    billingMode: 'SUBSCRIPTION',
    currency: 'IDR',
    cryptoAmount: 10,
    invitations: 5,
    validityDays: 30,
  },
  {
    id: 'ENTERPRISE',
    tier: 'ROYAL VIP',
    name: 'Enterprise',
    amount: 0,
    billingMode: 'CUSTOM',
    currency: 'IDR',
    cryptoAmount: 0,
    invitations: 50,
    validityDays: 0,
  },
];

const CATALOG_BY_ID = new Map(PACKAGE_CATALOG.map((p) => [p.id, p]));

export type PackageTierKey =
  | 'GRATIS'
  | 'PERSONAL'
  | 'PREMIUM'
  | 'BUSINESS'
  | 'ENTERPRISE'
  | 'MITRA_SILVER'
  | 'MITRA_GOLD';

export interface PackageCapabilities {
  tierKey: 'GRATIS' | 'PERSONAL' | 'BUSINESS' | 'ENTERPRISE';
  rank: number;
  packageName: string;
  priceLabel: string;
  billingMode: 'ONE_TIME' | 'SUBSCRIPTION' | 'CUSTOM';
  validityDays: number;
  maxInvitations: number;
  maxGuests: number;
  maxGalleryPhotos: number;
  maxBasicThemes: number;
  storageQuotaMb: number;
  activePeriodLabel: string;
  canUsePremiumThemes: boolean;
  canUseCustomMusic: boolean;
  canUseLiveStreaming: boolean;
  canUseIgStory: boolean;
  canUseGuestReception: boolean;
  canUseBudgetPlanner: boolean;
  canExportReports: boolean;
  canUseVideoBackground: boolean;
  canUseGlobalGift: boolean;
  canUseCommentModeration: boolean;
  canManagePanitia: boolean;
  hasWhiteLabelText: boolean;
  hasWhiteLabelLogo: boolean;
}

/**
 * Single authoritative capability resolver for the 4 streamlined MEPlan tiers:
 *   GRATIS (14 hari, 1 acara, 30 tamu)
 *   -> PERSONAL (6 bulan, 1 acara pribadi)
 *   -> BUSINESS (bulanan, hingga 5 acara / EO rintisan & startup)
 *   -> ENTERPRISE (custom / ask support, multi-klien EO skala besar)
 *
 * Legacy tier aliases (`PREMIUM`, `STARTER`, `EXCLUSIVE`, `ROYAL_VIP`,
 * `MITRA_SILVER`, `MITRA_GOLD`) map cleanly so existing accounts never break.
 */
export function resolvePackageCapabilities(rawInput?: string | null): PackageCapabilities {
  const rawTier = String(rawInput || 'GRATIS')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (
    rawTier === 'GRATIS' ||
    rawTier === 'STARTER' ||
    rawTier === 'FREE' ||
    rawTier === 'TRIAL'
  ) {
    return {
      tierKey: 'GRATIS',
      rank: 0,
      packageName: 'Paket Gratis',
      priceLabel: 'Rp 0',
      billingMode: 'ONE_TIME',
      validityDays: 14,
      maxInvitations: 1,
      maxGuests: 30,
      maxGalleryPhotos: 4,
      maxBasicThemes: 3,
      storageQuotaMb: 50,
      activePeriodLabel: 'Aktif 14 Hari • Auto-Arsip Email',
      canUsePremiumThemes: false,
      canUseCustomMusic: false,
      canUseLiveStreaming: false,
      canUseIgStory: false,
      canUseGuestReception: false,
      canUseBudgetPlanner: false,
      canExportReports: false,
      canUseVideoBackground: false,
      canUseGlobalGift: false,
      canUseCommentModeration: false,
      canManagePanitia: false,
      hasWhiteLabelText: false,
      hasWhiteLabelLogo: false,
    };
  }

  if (rawTier === 'PERSONAL' || rawTier === 'PREMIUM') {
    return {
      tierKey: 'PERSONAL',
      rank: 1,
      packageName: 'Paket Personal',
      priceLabel: 'Rp 49.000 / bln',
      billingMode: 'SUBSCRIPTION',
      validityDays: 30,
      maxInvitations: 1,
      maxGuests: Infinity,
      maxGalleryPhotos: Infinity,
      maxBasicThemes: Infinity,
      storageQuotaMb: 250,
      activePeriodLabel: '1 Acara Pribadi • Harian / Bulanan / Tahunan',
      canUsePremiumThemes: true,
      canUseCustomMusic: true,
      canUseLiveStreaming: true,
      canUseIgStory: true,
      canUseGuestReception: true,
      canUseBudgetPlanner: false,
      canExportReports: false,
      canUseVideoBackground: false,
      canUseGlobalGift: false,
      canUseCommentModeration: false,
      canManagePanitia: false,
      hasWhiteLabelText: false,
      hasWhiteLabelLogo: false,
    };
  }

  if (
    rawTier === 'ENTERPRISE' ||
    rawTier === 'ROYAL_VIP' ||
    rawTier === 'MITRA_SILVER' ||
    rawTier === 'MITRA_GOLD' ||
    rawTier === 'SILVER' ||
    rawTier === 'GOLD'
  ) {
    return {
      tierKey: 'ENTERPRISE',
      rank: 3,
      packageName: 'Paket Enterprise',
      priceLabel: 'Hubungi Kami',
      billingMode: 'CUSTOM',
      validityDays: 0,
      maxInvitations: 50,
      maxGuests: Infinity,
      maxGalleryPhotos: Infinity,
      maxBasicThemes: Infinity,
      storageQuotaMb: 10240,
      activePeriodLabel: 'Multi-Klien EO • Custom SLA',
      canUsePremiumThemes: true,
      canUseCustomMusic: true,
      canUseLiveStreaming: true,
      canUseIgStory: true,
      canUseGuestReception: true,
      canUseBudgetPlanner: true,
      canExportReports: true,
      canUseVideoBackground: true,
      canUseGlobalGift: true,
      canUseCommentModeration: true,
      canManagePanitia: true,
      hasWhiteLabelText: true,
      hasWhiteLabelLogo: true,
    };
  }

  return {
    tierKey: 'BUSINESS',
    rank: 2,
    packageName: 'Paket Business',
    priceLabel: 'Rp 149.000 / bln',
    billingMode: 'SUBSCRIPTION',
    validityDays: 30,
    maxInvitations: 5,
    maxGuests: Infinity,
    maxGalleryPhotos: Infinity,
    maxBasicThemes: Infinity,
    storageQuotaMb: 2048,
    activePeriodLabel: 'Langganan Bulanan • Hingga 5 Acara Aktif',
    canUsePremiumThemes: true,
    canUseCustomMusic: true,
    canUseLiveStreaming: true,
    canUseIgStory: true,
    canUseGuestReception: true,
    canUseBudgetPlanner: true,
    canExportReports: true,
    canUseVideoBackground: true,
    canUseGlobalGift: true,
    canUseCommentModeration: true,
    canManagePanitia: true,
    hasWhiteLabelText: true,
    hasWhiteLabelLogo: false,
  };
}

export function getCatalogPackage(id: string): CatalogPackage | undefined {
  return CATALOG_BY_ID.get((id || '').trim().toUpperCase());
}

/**
 * Resolves the amount that must actually be received for a package.
 *
 * Returns null for unknown packages so the caller can reject the order
 * instead of falling back to a zero amount.
 */
export function resolveExpectedAmount(
  packageId: string
): { amount: number; cryptoAmount: number; currency: CatalogCurrency } | null {
  const pkg = getCatalogPackage(packageId);
  if (!pkg) return null;
  return {
    amount: pkg.amount,
    cryptoAmount: pkg.cryptoAmount,
    currency: pkg.currency,
  };
}

/**
 * Compares the observed on-chain amount against the expected one.
 *
 * A small tolerance absorbs exchange-rate drift for stablecoins, but a
 * materially different amount is rejected.
 */
export function isAmountSatisfied(
  observedAmount: number,
  expectedAmount: number,
  toleranceRatio = 0.02
): boolean {
  if (!Number.isFinite(observedAmount) || !Number.isFinite(expectedAmount)) {
    return false;
  }
  if (expectedAmount <= 0) return observedAmount >= 0;
  const tolerance = expectedAmount * toleranceRatio;
  return observedAmount >= expectedAmount - tolerance;
}

/**
 * Wallet addresses that are allowed to receive funds.
 *
 * Configured via env so the addresses can be rotated without a deploy, and so
 * an empty list means "no crypto channel is enabled" rather than "accept any
 * address".
 */
export function getAllowedRecipientAddresses(): string[] {
  const raw =
    process.env.PAYMENT_CRYPTO_RECIPIENTS?.split(',').map((v) => v.trim()) ?? [];
  return raw.filter(Boolean);
}

/**
 * Checks a transaction recipient against the allow-list.
 *
 * Comparison is case-insensitive for the common hex address formats.
 */
export function isAllowedRecipient(address: string | undefined): boolean {
  const allowed = getAllowedRecipientAddresses();
  if (allowed.length === 0) return false;
  if (!address) return false;
  const clean = address.trim().toLowerCase();
  return allowed.some((a) => a.trim().toLowerCase() === clean);
}
