export type TaskCategory =
  | 'Polri'
  | 'Gereja'
  | 'Kependudukan'
  | 'Kesehatan & Dokumen'
  | 'Acara'
  | 'Setelah Menikah'
  | 'Seserahan & Adat'
  | 'Vendor & Logistik';

export type TimelinePhase =
  | 'H-6 Bulan'
  | 'H-3 Bulan'
  | 'H-1 Bulan'
  | 'H-7'
  | 'Hari-H'
  | 'Setelah Menikah';

export type TaskStatus = 'BELUM' | 'PROSES' | 'SELESAI';

export type TaskPriority = 'Tinggi' | 'Sedang' | 'Rendah';

export type TaskOwner = 'Saya' | 'Calon' | 'Bersama' | 'Keluarga' | 'WO / Panitia';

export interface WeddingTask {
  id: string;
  category: TaskCategory;
  timelinePhase: TimelinePhase;
  title: string;
  due: string; // YYYY-MM-DD
  priority: TaskPriority;
  owner: TaskOwner;
  status: TaskStatus;
  notes: string;
  done: boolean;
  doneAt: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type GuestType =
  | 'Pejabat/VIP'
  | 'Keluarga'
  | 'Rekan Kerja/Polri'
  | 'Teman/Sahabat'
  | 'Tetangga/Gereja';

export type GuestSide =
  | 'Mempelai Pria'
  | 'Mempelai Wanita'
  | 'Orang Tua Pria'
  | 'Orang Tua Wanita'
  | 'Bersama';

export type InvitationFormat =
  | 'Cetak Tebal'
  | 'Cetak Biasa'
  | 'Online'
  | 'Cetak Reguler'
  | 'Digital WA'
  | 'Cetak & Digital';

export type GuestInvitationScope = 'PERSONAL' | 'GROUP';

export type GuestPriority = 'P1 - VIP' | 'P2 - Utama' | 'P3 - Reguler';

export type DeliveryStatus =
  | 'Belum Disiapkan'
  | 'Siap Kirim'
  | 'Sudah Dikirim'
  | 'Sudah Diterima';

export type RsvpStatus =
  | 'Belum Konfirmasi'
  | 'Hadir'
  | 'Tidak Hadir'
  | 'Masih Ragu';

export type AttendanceStatus =
  | 'Belum Dicek'
  | 'Hadir di Lokasi'
  | 'Berhalangan';

export interface WeddingGuest {
  id: string;
  invitationCode: string; // e.g., INV-0001
  invitationToken?: string; // Unique 21-char Base62 multi-client hash token (e.g., JHi4b3XgT2RQIDhZ9coLw)
  guestName: string;
  invitationScope?: GuestInvitationScope;
  guestType: GuestType;
  side: GuestSide;
  institution: string;
  invitationFormat: InvitationFormat;
  priority: GuestPriority;
  cardQty: number;
  pax: number;
  confirmedPax?: number;
  phone: string;
  address: string;
  deliveryStatus: DeliveryStatus;
  rsvpStatus: RsvpStatus;
  attendanceStatus: AttendanceStatus;
  notes: string;
  wishes?: string;
  waTemplateId?: string;
  sessionChoice?: 'Biston & Pemberkatan' | 'Pemberkatan & Resepsi' | 'Resepsi Saja' | 'Semua Sesi' | string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface GuestWish {
  id: string;
  guestId?: string;
  invitationCode?: string;
  guestName: string;
  institution?: string;
  relation: string;
  phone?: string;
  rsvpStatus: RsvpStatus;
  sessionChoice?: string;
  pax: number;
  message: string;
  createdAt: string;
  isPinned?: boolean;
  replyFromCouple?: string;
  // Forensic & Comment Moderation Metadata (Superadmin Perpetrator Audit)
  moderationStatus?: 'APPROVED' | 'FLAGGED' | 'HIDDEN';
  flaggedReason?: string;
  originalUrlGuestParam?: string;
  originalUrlCodeParam?: string;
  matchedGuestRecordName?: string;
  ipAddress?: string;
  userAgent?: string;
  devicePlatform?: string;
  clientId?: string;
}

export type VendorCategory =
  | 'Gedung & Venue'
  | 'Katering & Jamuan'
  | 'Dekorasi & Lighting'
  | 'MUA & Busana'
  | 'Dokumentasi Foto & Video'
  | 'Cincin & Seserahan'
  | 'Hiburan & Musik'
  | 'Undangan & Souvenir'
  | 'Akomodasi & Transportasi'
  | 'Administrasi & Lainnya';

export type VendorPaymentStatus = 'BELUM_DP' | 'DP_TERBAYAR' | 'CICILAN' | 'LUNAS';

export interface BudgetVendorItem {
  id: string;
  category: VendorCategory;
  itemName: string;
  vendorName: string;
  vendorContact: string;
  pic: string;
  estimatedCost: number;
  actualCost: number;
  paidAmount: number;
  paymentStatus: VendorPaymentStatus;
  dueDate: string; // YYYY-MM-DD
  notes: string;
  revisionNote?: string;
  revisionCount?: number;
  updatedAt: string;
}

export type GiftGatewayProvider =
  | 'MIDTRANS'
  | 'XENDIT'
  | 'KONVERT_ID'
  | 'LEVELWISE'
  | 'MAYAR'
  | 'SAWERIA'
  | 'CUSTOM';

export interface GiftGatewayConfig {
  enabled: boolean;
  provider: GiftGatewayProvider;
  mode: 'PAYMENT_LINK' | 'API_CHECKOUT';
  /** When true, hides manual bank & manual QRIS cards so all digital gifts flow through the payment gateway */
  hideManualChannels?: boolean;
  label?: string;
  paymentLinkUrl?: string;
  description?: string;
  presetAmounts?: number[];
}

export type GiftTransactionStatus =
  | 'PENDING'
  | 'CONFIRMED_BY_GUEST'
  | 'PAID_VERIFIED'
  | 'CANCELLED';

export type GiftTransactionChannel =
  | 'QRIS'
  | 'BANK_TRANSFER'
  | 'EWALLET'
  | 'CRYPTO'
  | 'PAYPAL'
  | 'PHYSICAL_GIFT'
  | 'MIDTRANS'
  | 'XENDIT'
  | 'MAYAR'
  | 'PAYMENT_LINK';

export interface EmailRoutingConfig {
  noReplyFrom: string;
  supportFrom: string;
  supportForwardToEmail?: string;
  enableOtpEmails: boolean;
  enablePaymentReceipts: boolean;
  enableArchiveEmails: boolean;
  enableSupportAutoReply: boolean;
  supportAutoReplySubject?: string;
  supportAutoReplyMessage?: string;
}

export interface AutoArchiveConfig {
  enabled: boolean;
  sendViaEmail: boolean;
  sendViaGoogleDrive: boolean;
  googleDriveWebhookUrl?: string;
  googleDriveFolderLabel?: string;
  ccAdminEmail?: string;
  gracePeriodDays: number;
  remindBeforeDays: number;
  autoPurgeAfterDelivery: boolean;
  lastCronRunAt?: string;
  lastCronSummary?: string;
}

export interface PlanCatalogConfig {
  freeTrialDays: number;
  freeMaxGuests: number;
  freeMaxPhotos: number;
  freeBasicThemes: number;
  personalDailyPrice: number;
  personalMinDays: number;
  personalMonthlyPrice: number;
  personalYearlyDiscountPct: number;
  businessDailyPrice: number;
  businessMinDays: number;
  businessMonthlyPrice: number;
  businessYearlyDiscountPct: number;
  businessMaxEvents: number;
  enterpriseLabel?: string;
}

export interface EnterpriseInquiryRecord {
  id: string;
  name: string;
  contact: string;
  company: string;
  eventEstimate: string;
  requirements: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

export type WorkspaceLifecycleStatus =
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'GRACE_ARCHIVE'
  | 'ARCHIVED';

export interface GiftTransactionRecord {
  id: string;
  orderRef: string;
  clientId: string;
  guestName: string;
  invitationCode?: string;
  channel: GiftTransactionChannel;
  providerLabel: string;
  accountNumber?: string;
  amount: number;
  amountDisplay: string;
  currency: string;
  note?: string;
  referenceNo?: string;
  status: GiftTransactionStatus;
  gatewayOrderId?: string;
  gatewayPaymentType?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DigitalGiftAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  branchOrNote: string;
  type: 'BANK' | 'EWALLET' | 'QRIS' | 'CRYPTO' | 'PAYPAL';
  cryptoNetwork?: string;
  currencySymbol?: string;
}

export interface WaTemplateItem {
  id: string;
  name: string;
  matchGuestTypes?: GuestType[];
  matchPriorities?: GuestPriority[];
  isDefault?: boolean;
  content: string;
}

export interface LoveStoryItem {
  id: string;
  dateLabel: string;
  title: string;
  location: string;
  description: string;
}

export interface PhotoAdjustment {
  zoom: number; // 0.4 to 4.0 (default 1)
  x: number; // -150 to 150 (negative = left, positive = right)
  y: number; // -150 to 150 (negative = up, positive = down)
  rotation?: number; // 0, 90, 180, 270
  flipX?: boolean;
  fitMode?: 'cover' | 'contain';
  aspectRatio?: 'auto' | '1:1' | '16:9' | '4:3' | '3:4' | '9:16' | 'free';
  cropBox?: {
    x: number; // 0 to 100 (% from left of stage)
    y: number; // 0 to 100 (% from top of stage)
    w: number; // 10 to 100 (% width of stage)
    h: number; // 10 to 100 (% height of stage)
  };
  baked?: boolean;
}

export interface GalleryPhotoItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  originalImageUrl?: string;
  category: string;
  adjustment?: PhotoAdjustment;
}

export interface WeddingScheduleEvent {
  id: string;
  title: string;
  badge: string;
  subtitle: string;
  datetime: string; // ISO string e.g. '2026-12-19T09:00:00+07:00' for Countdown
  dateLabel: string; // e.g. 'Sabtu, 19 Desember 2026'
  timeLabel: string; // e.g. '09.00 WIB - Selesai'
  venue: string;
  address: string;
  mapsUrl: string;
  dresscode: string;
  enableCountdown: boolean; // Switch ON/OFF for Countdown
  showOnInvitation?: boolean; // Switch ON/OFF for visibility on invitation
  isMainEvent?: boolean; // Switch ON/OFF for Acara Utama (Primary Event)
}

export type EventCategoryType =
  | 'WEDDING'
  | 'BIRTHDAY'
  | 'GRADUATION'
  | 'MEETING'
  | 'GALA_DINNER';

export interface BackgroundSlideItem {
  id: string;
  imageUrl: string;
  originalImageUrl?: string;
  title?: string;
  adjustment?: PhotoAdjustment;
}

export type InvitationThemePresetId =
  | 'champagne_gold'
  | 'sage_botanical'
  | 'blush_rose'
  | 'royal_navy'
  | 'terracotta_rust'
  | 'javanese_kraton'
  | 'wayang_gold'
  | 'midnight_elegance'
  | 'espresso_rustic'
  | 'blubloom_azure'
  | 'pearl-champagne'
  | 'ivory-rose'
  | 'sage-garden'
  | 'royal-navy';

export interface LiveStreamChannel {
  id: string;
  platform: string;
  url: string;
  label?: string;
  isPrimary?: boolean;
}

export interface WeddingSettings {
  // Core Settings
  siteTitle: string;
  subtitle: string;
  brandLogoUrl?: string; // Custom brand logo URL (PNG/WebP/SVG in Supabase Storage)
  eventType?: EventCategoryType; // default 'WEDDING'
  eventHostRoleLabel?: string; // custom label for host/celebrant in non-wedding events
  weddingDatetime: string;
  bistonDatetime: string;
  timezone: string;
  autoRefreshSeconds: number;
  googleSheetId: string;
  googleSiteUrl: string;

  // Dynamic Schedule Events (Add/Edit/Delete like Panitia + Countdown Switch ON/OFF)
  scheduleEvents?: WeddingScheduleEvent[];

  // Budget Target / Cap (Editable / Revisable)
  totalBudgetCap: number;

  // Section Visibility Toggles on Public Invitation
  showCoupleSection: boolean;
  showQuoteSection: boolean;
  showScheduleSection?: boolean; // Unified visibility toggle for Rangkaian Jadwal Acara (default true)
  showEvent1: boolean;
  showEvent2: boolean;
  showEvent3: boolean;
  showLoveStorySection: boolean;
  showGallerySection: boolean;
  showRsvpSection: boolean;
  showGiftSection: boolean;

  // Full Invitation Element & Ornament Customization (Multi-Event Ready)
  showFloralOrnaments?: boolean; // default true for Wedding, toggleable for corporate/minimalist events
  showFloatingPetals?: boolean; // default true
  showHeroBadge?: boolean; // default false (keeps hero photo clean unless enabled)
  heroBadgeText?: string;
  showSaveToCalendarButton?: boolean; // default true
  showSecondProfile?: boolean; // true = 2 profiles (couple/co-hosts), false = 1 spotlight profile
  showProfilePhotos?: boolean; // default true
  profileFrameStyle?: 'ARCH_DOME' | 'CIRCLE' | 'EDITORIAL_RECT'; // default 'ARCH_DOME'

  // Customizable Section Headings & Labels
  coverBadgeText?: string;
  coverGreetingLabel?: string;
  coverApologyNote?: string;
  coverButtonLabel?: string;
  countdownSectionLabel?: string;
  profileSectionTitle?: string;
  scheduleSectionTitle?: string;
  storySectionTitle?: string;
  rsvpSectionTitle?: string;
  rsvpSectionSubtitle?: string;
  rsvpMessageLabel?: string;
  wishesSectionTitle?: string;
  closingBadgeText?: string;
  closingSignatureLabel?: string;

  // Couple Profiles
  groomFullName: string;
  groomNickname: string;
  groomRankAndTitle: string;
  groomUnit: string;
  groomParents: string;
  groomOrigin: string;
  groomInstagram: string;
  groomPhotoUrl: string;

  brideFullName: string;
  brideNickname: string;
  brideTitle: string;
  brideParents: string;
  brideOrigin: string;
  brideInstagram: string;
  bridePhotoUrl: string;

  // Event 1: Biston / Acara Keluarga
  event1Title: string;
  event1Subtitle: string;
  event1DateLabel: string;
  event1TimeLabel: string;
  event1Venue: string;
  event1Address: string;
  event1MapsUrl: string;
  event1Dresscode: string;

  // Event 2: Pemberkatan / Akad Pernikahan
  event2Title: string;
  event2Subtitle: string;
  event2DateLabel: string;
  event2TimeLabel: string;
  event2Venue: string;
  event2Address: string;
  event2MapsUrl: string;
  event2Dresscode: string;

  // Event 3: Resepsi Pernikahan
  event3Title: string;
  event3Subtitle: string;
  event3DateLabel: string;
  event3TimeLabel: string;
  event3Venue: string;
  event3Address: string;
  event3MapsUrl: string;
  event3Dresscode: string;

  // Texts & Quotes
  quoteVerse: string;
  quoteSource: string;
  invitationOpeningText: string;
  invitationClosingText: string;

  // Flexible Multi-Category WhatsApp Invitation Templates (User-defined categories + auto-match rules)
  waTemplates?: WaTemplateItem[];
  // Legacy fallback fields (kept synced for backward compatibility)
  waTemplateVip?: string;
  waTemplateRegular?: string;

  // Digital Envelope / Gift
  giftSectionTitle?: string;
  giftSectionSubtitle?: string;
  showPhysicalGiftAddress?: boolean;
  giftShippingNote?: string;
  giftRecipientName: string;
  giftShippingAddress: string;
  qrisImageUrl?: string;
  qrisPayload?: string;
  showQrisButton?: boolean;
  bankAccounts: DigitalGiftAccount[];
  giftGatewayConfig?: GiftGatewayConfig;
  giftTransactions?: GiftTransactionRecord[];

  // Love Story & Gallery
  loveStory: LoveStoryItem[];
  galleryPhotos: GalleryPhotoItem[];
  gallerySectionSubtitle?: string;
  gallerySectionTitle?: string;
  gallerySlideDurationSeconds?: number; // Duration each photo stays on screen before auto-transition (default 6s, 0 = manual/off)
  galleryTransitionDurationMs?: number; // Smoothing transition duration in milliseconds (default 1400ms)
  galleryTransitionStyle?: 'CROSSFADE' | 'ZOOM_DISSOLVE' | 'SMOOTH_SLIDE'; // default 'CROSSFADE'
  galleryAspectRatio?: '16:9' | '3:2' | '4:3' | '1:1' | '4:5' | '9:16' | 'auto'; // Configurable gallery frame ratio (default '16:9')

  // Custom Background & Theme Settings
  backgroundSlides?: BackgroundSlideItem[]; // Unified 1-or-many background photos (auto-slideshows when >= 2)
  coverSlides?: BackgroundSlideItem[]; // Slideshow for Sampul Depan (when > 1 photo uploaded to Cover)
  heroSlides?: BackgroundSlideItem[];  // Slideshow for Banner Hero (when > 1 photo uploaded to Hero)
  pageSlides?: BackgroundSlideItem[];  // Slideshow for Wallpaper Latar (when > 1 photo uploaded to Page Background)
  coverBgUrl?: string;
  heroPrewedUrl?: string;
  pageBgUrl?: string;
  coverVideoUrl?: string; // Up to 25 MB MP4/WebM/MOV in Supabase Storage
  heroVideoUrl?: string;
  pageVideoUrl?: string;
  videoFocusY?: number; // 0 to 100 (default 28: upper-center highlight focus when 9:16 mobile video stretches on 16:9 PC)
  videoDesktopMode?: 'HIGHLIGHT_COVER' | 'CINEMA_BLUR'; // default 'HIGHLIGHT_COVER'
  bgOverlayOpacity?: number; // 40 to 95 (percentage of bright pearl overlay)
  bgBlurIntensity?: 'none' | 'sm' | 'md' | 'lg';
  themePreset?: InvitationThemePresetId;
  selectedCatalogThemeId?: string;
  selectedCatalogThemeName?: string;
  themeLayoutArchetype?:
    | 'EDITORIAL_CLASSIC'
    | 'POLAROID_MAGAZINE'
    | 'BOTANICAL_AIRY'
    | 'NUSANTARA_HERITAGE'
    | 'MODERN_BENTO'
    | 'CINEMA_3D';
  cinema3dWorld?:
    | 'PENDOPO_NUSANTARA'
    | 'GLASS_ATRIUM'
    | 'STARLIGHT_PAVILION';
  /** Optional alpha-trimmed 2.5D transparent PNG/WebP cutouts standing inside the 3D WebGL world */
  coupleCutoutUrl?: string;
  groomCutoutUrl?: string;
  brideCutoutUrl?: string;
  motionStylePreset?:
    | 'AUTO'
    | 'ROYAL_GUNUNGAN'
    | 'ROYAL_MANDALA'
    | 'AMPLOP_KRIYA'
    | 'BOTANICAL_SILK'
    | 'NIGHT_COLLAGE'
    | 'EDITORIAL_RIBBON'
    | 'MINIMAL_SOFT'
    | 'OFF';
  motionSfxEnabled?: boolean;

  // Package & Subscription Synchronization (Catalog <-> Manager <-> Public Invitation)
  subscriptionPackageId?:
    | 'GRATIS'
    | 'PERSONAL'
    | 'PREMIUM'
    | 'BUSINESS'
    | 'ENTERPRISE'
    | 'MITRA_SILVER'
    | 'MITRA_GOLD';
  subscriptionStartedAt?: string;
  subscriptionExpiresAt?: string;
  subscriptionBillingCycle?: 'daily' | 'one_time' | 'monthly' | 'yearly' | 'custom';
  archiveExportedAt?: string;
  archiveExportedToEmail?: string;
  lifecycleStatus?: WorkspaceLifecycleStatus;
  enterpriseInquiries?: EnterpriseInquiryRecord[];
  ownerGoogleEmail?: string;

  // Extended Catalog-Synced Invitation Modules (Live Streaming, Wishlist, IG Story)
  showLiveStreaming?: boolean;
  liveStreamingPlatform?: string;
  liveStreamingUrl?: string;
  liveStreamingLabel?: string;
  liveStreamingChannels?: LiveStreamChannel[];
  giftWishlistItems?: Array<{
    id: string;
    itemName: string;
    priceEstimate?: string;
    storeUrl?: string;
    reservedBy?: string;
  }>;
  showIgStorySection?: boolean;
  igFilterUrl?: string;
  igStoryNote?: string;

  // Photo Zoom & Pan Adjustments for Couple, Backgrounds, etc.
  photoAdjustments?: {
    groomPhotoUrl?: PhotoAdjustment;
    bridePhotoUrl?: PhotoAdjustment;
    coverBgUrl?: PhotoAdjustment;
    heroPrewedUrl?: PhotoAdjustment;
    pageBgUrl?: PhotoAdjustment;
  };

  // Uncropped Original Photos for Non-Destructive Re-Cropping
  originalPhotos?: {
    groomPhotoUrl?: string;
    bridePhotoUrl?: string;
    coverBgUrl?: string;
    heroPrewedUrl?: string;
    pageBgUrl?: string;
  };

  // Music & Playlist
  musicTitle: string;
  musicArtist: string;
  musicSourceType?: 'NCS_BUILTIN' | 'EXTERNAL_EMBED' | 'CUSTOM_UPLOAD';
  musicExternalUrl?: string; // Official Spotify track/playlist URL or YouTube URL
  musicPlaylist?: MusicTrackItem[];
  activeMusicTrackId?: string;
  musicVolume?: number; // 0 to 100 (default 75)
  musicAutoplay?: boolean; // default true

  // Superadmin & Multi-Client SaaS Commercial Settings
  globalShareToken?: string; // 21-char Base62 encrypted/CSPRNG global share key (replaces guessable slugs)
  globalShareEnabled?: boolean; // Kill switch: set false to immediately revoke global status share link (404)
  clientGroups?: ClientGroupItem[];
  activeClientId?: string;
  clientWorkspaces?: Record<string, ClientWorkspaceData>;
  invitationModerationMode?: 'LIVE' | 'MAINTENANCE' | 'VIP_CODE_ONLY';
  invitationMaintenanceMessage?: string;
  disableRsvpSubmission?: boolean;
  storageQuotaLimitMb?: number; // default 500 MB
  showFooterCredit?: boolean; // default true
  developerCreditUrl?: string; // default https://github.com/omeko42
  contactWhatsappNumber?: string;
  contactBusinessEmail?: string; // default e98.bisnis@gmail.com
  defaultLanguage?: 'ID' | 'EN';
  commercialBankTransferInfo?: string;
  commercialQrisImageUrl?: string;
  commercialCreditCardUrl?: string;
  commercialPaypalUrl?: string;
  commercialCryptoWalletAddress?: string;
  commercialCryptoNetwork?: string;
  commercialPaymentChannels?: CommercialPaymentChannel[];
  commercialPayments?: CommercialPaymentTransaction[];
  commercialGatewayConfig?: CommercialGatewayConfig;
  planCatalogConfig?: PlanCatalogConfig;
  autoArchiveConfig?: AutoArchiveConfig;
  emailRoutingConfig?: EmailRoutingConfig;
  autoHideFlaggedWishes?: boolean; // default true
  moderationBlockedKeywords?: string; // custom comma-separated negative keywords
  invitationAnalytics?: InvitationAnalyticsData;
  deletedIdsRegistry?: {
    guests?: string[];
    tasks?: string[];
    wishes?: string[];
    budgets?: string[];
  };

  // Ruang Panitia (Committee Collaboration Hub — isolated from public invitation!)
  committeeHub?: CommitteeHubConfig;
  // Link Pendaftaran Panitia Global (Self-Register + ACC Admin)
  teamJoinConfig?: TeamJoinConfig;
  pendingTeamRequests?: PendingTeamJoinRequest[];

  updatedAt: string;
  updatedBy: string;
}

export interface CommercialGatewayConfig {
  paypalClientId?: string;
  midtransClientKey?: string;
  midtransEnvironment?: 'sandbox' | 'production';
  /** Toggle ON once Mayar KYC is approved & MAYAR_API_KEY is active on Vercel */
  enableMayarAutoCheckout?: boolean;
  /** Keep Manual QRIS (e.g. DANA Bisnis + receipt upload) active */
  enableManualQrisCheckout?: boolean;
  enableWeb3AutoConnect?: boolean;
  enableOnChainAutoVerify?: boolean;
  autoProvisionClientOnPaid?: boolean;
}

export type CommercialPaymentCategory =
  | 'BANK_TRANSFER'
  | 'QRIS'
  | 'EWALLET'
  | 'CREDIT_CARD'
  | 'PAYPAL'
  | 'CRYPTO';

export interface CommercialPaymentChannel {
  id: string;
  category: CommercialPaymentCategory;
  marketScope: 'ID' | 'EN' | 'BOTH';
  providerName: string;
  accountOrWalletAddress: string;
  accountHolder: string;
  networkOrBranch?: string;
  qrCodeImageUrl?: string;
  checkoutUrl?: string;
  minAmountNote?: string;
  instructions?: string;
  isActive: boolean;
  updatedAt: string;
}

export type CommercialPaymentStatus =
  | 'INITIATED'
  | 'PENDING_VERIFICATION'
  | 'PAID_VERIFIED'
  | 'FAILED_TIMEOUT'
  | 'EXPIRED'
  | 'REFUNDED';

export interface CommercialPaymentTransaction {
  id: string;
  orderId: string;
  idempotencyKey: string;
  packageTier: 'STARTER' | 'EXCLUSIVE' | 'ROYAL VIP';
  packageId?: string;
  packageName?: string;
  affiliateCode?: string;
  eventType?: EventCategoryType;
  selectedThemeId?: string;
  selectedThemeName?: string;
  marketLang: 'ID' | 'EN';
  currency: 'IDR' | 'USD' | 'USDT';
  amountNumeric: number;
  amountDisplay: string;
  channelId: string;
  channelCategory: CommercialPaymentCategory;
  channelProviderName: string;
  channelTargetAccount: string;
  buyerEmail: string;
  buyerCoupleName: string;
  buyerWhatsapp?: string;
  paymentReference?: string;
  /** Compressed receipt screenshot uploaded by buyer for manual QRIS / Bank Transfer */
  proofImageUrl?: string;
  proofFileName?: string;
  proofUploadedAt?: string;
  status: CommercialPaymentStatus;
  retryCount: number;
  lastErrorOrTimeoutReason?: string;
  expiresAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  provisionedClientId?: string;
  provisionedClientCode?: string;
  provisionedInitialPassword?: string;
  verificationMethod?:
    | 'ONCHAIN_RPC'
    | 'WEB3_WALLET'
    | 'PAYPAL_SDK'
    | 'MIDTRANS_SNAP'
    | 'GATEWAY_AUTO'
    | 'MANUAL_RECEIPT';
  onChainVerified?: boolean;
  blockchainExplorerUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export type InvitationInteractionType =
  | 'SHARE_WA'
  | 'COPY_LINK'
  | 'PAGE_VIEW'
  | 'OPEN_COVER'
  | 'CLICK_MAPS'
  | 'CLICK_GIFT_COPY'
  | 'CLICK_QRIS'
  | 'SUBMIT_RSVP';

export interface InvitationAnalyticsEvent {
  id: string;
  type: InvitationInteractionType;
  guestName?: string;
  invitationCode?: string;
  detail?: string;
  deviceInfo?: string;
  timestamp: string;
}

export interface InvitationAnalyticsData {
  totalShares: number;
  waShares: number;
  linkCopies: number;
  totalViews: number;
  uniqueVisitors: number;
  totalClicks: number;
  openCoverClicks: number;
  mapsClicks: number;
  giftCopyClicks: number;
  qrisClicks: number;
  rsvpSubmits: number;
  visitedGuestKeys?: string[];
  recentEvents: InvitationAnalyticsEvent[];
  lastUpdatedAt?: string;
}

export interface ClientWorkspaceData {
  clientId: string;
  settings: WeddingSettings;
  tasks: WeddingTask[];
  guests: WeddingGuest[];
  wishes: GuestWish[];
  budgetItems: BudgetVendorItem[];
  updatedAt: string;
}

export interface ClientGroupItem {
  id: string;
  clientCode: string;
  clientName: string;
  coupleLabel: string;
  packageTier: 'STARTER' | 'EXCLUSIVE' | 'ROYAL_VIP';
  status: 'ACTIVE' | 'PREVIEW' | 'SUSPENDED';
  eventType?: EventCategoryType;
  isPublicShowcaseVisible?: boolean;
  eventDate?: string;
  notes?: string;
  createdAt: string;
}

export interface MusicTrackItem {
  id: string;
  title: string;
  artist: string;
  url: string; // 'synth:canon-in-d' | 'synth:thousand-years' | 'synth:beautiful-in-white' | data:audio/... | https://...
  isDefault?: boolean;
}

export type AdminRole =
  | 'SUPERADMIN'
  | 'MEMPELAI_PRIA'
  | 'MEMPELAI_WANITA'
  | 'KELUARGA_PRIA'
  | 'KELUARGA_WANITA'
  | 'PANITIA';

/**
 * Admin user as seen by the browser.
 *
 * Credential material (`password`, `passwordHash`) is deliberately absent
 * here: hashes live only in the server-side credential vault
 * (`public.app_user_credentials`), so they can never be serialised into a
 * client payload, a React prop, or localStorage.
 *
 * Server-side code that genuinely handles credentials uses
 * `AdminUserWithCredentials` below.
 */
export type CommitteeRundownStatus = 'BELUM' | 'BERJALAN' | 'SELESAI';
export type CommitteeScriptStatus = 'DRAFT' | 'REVIEW' | 'FINAL';
export type CommitteeAssetCategory =
  | 'DENAH'
  | 'BAGAN_PANITIA'
  | 'FOTO_VENUE'
  | 'LAINNYA';
export type CommitteeCommentTarget =
  | 'RUNDOWN'
  | 'SCRIPT'
  | 'VENUE'
  | 'DIVISION'
  | 'GENERAL';
export type CommitteePermissionScope =
  | 'rundown'
  | 'divisions'
  | 'venue'
  | 'scripts'
  | 'briefing';

export interface CommitteeAccessPass {
  id: string;
  label: string; // e.g. "Tim Acara & Stage", "MC & Musik", "Tim Venue"
  divisionHint?: string;
  shareToken: string; // Strict 21-char Base62 CSPRNG
  pinCode: string; // AES-256-GCM encrypted at rest (enc:v1:...)
  enabled: boolean;
  /** When false, clicking the encrypted WA link allows direct access (Turnstile + name) without re-typing a PIN. Defaults to true. */
  requirePin?: boolean;
  scopes: CommitteePermissionScope[]; // Editable modules; [] = read-only + comment + ack
  allowUpload: boolean;
  updatedAt?: string;
}

export interface TeamJoinConfig {
  enabled: boolean;
  inviteToken: string; // Strict 21-char Base62 CSPRNG token for /panitia/daftar/<token>
  welcomeNote?: string;
  updatedAt?: string;
}

export interface PendingTeamJoinRequest {
  id: string;
  clientId: string;
  nama: string;
  requestedRole: string; // Custom role/task entered by applicant
  username: string;
  email?: string; // Optional Google email for 1-click login once approved
  phone?: string; // Optional WhatsApp number
  note?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  /** Server-only scrypt hash; always stripped before sending to browser or wedding_state JSON. */
  passwordHash?: string;
}

export interface CommitteeActivityEntry {
  id: string;
  actor: string;
  roleBadge?: string;
  module: CommitteePermissionScope | 'discussion' | 'access';
  summary: string;
  createdAt: string;
}

export interface CommitteeAccessConfig {
  enabled: boolean;
  shareToken: string; // 21-char Base62 CSPRNG token for /panitia/<token>
  pinCode: string; // 4-8 char PIN code (AES-256-GCM encrypted at rest)
  /** When false, opening the encrypted Master link allows direct access without re-typing PIN. Defaults to true. */
  requirePin?: boolean;
  allowPanitiaEdit: boolean; // allow PIN-authenticated panitia to edit rundown/divisions/scripts/notes
  allowPanitiaUpload: boolean; // allow PIN-authenticated panitia to upload venue maps & photos
  updatedAt?: string;
}

export interface CommitteeRundownItem {
  id: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  pic: string;
  location?: string;
  notes?: string;
  status: CommitteeRundownStatus;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CommitteeEquipmentItem {
  id: string;
  label: string;
  pic?: string;
  checked: boolean;
}

export interface CommitteeRundownSession {
  id: string;
  name: string;
  dateLabel?: string;
  venueLabel?: string;
  items: CommitteeRundownItem[];
  equipmentChecklist: CommitteeEquipmentItem[];
}

export interface CommitteeMember {
  id: string;
  name: string;
  phone?: string;
  roleTitle?: string;
  notes?: string;
}

export interface CommitteeDivision {
  id: string;
  name: string;
  jobdesk: string;
  members: CommitteeMember[];
}

export interface VenueMapPin {
  id: string;
  xPercent: number; // 0..100
  yPercent: number; // 0..100
  label: string;
  note?: string;
  color?: 'gold' | 'emerald' | 'sky' | 'rose' | 'violet';
}

export interface CommitteeVenueAsset {
  id: string;
  title: string;
  category: CommitteeAssetCategory;
  imageUrl: string;
  description?: string;
  pins?: VenueMapPin[];
  zoneChecklist?: Array<{ id: string; label: string; checked: boolean }>;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface CommitteeScriptDoc {
  id: string;
  title: string;
  sessionLabel?: string;
  status: CommitteeScriptStatus;
  content: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CommitteePronunciationItem {
  id: string;
  roleLabel: string;
  fullNameAndTitle: string;
  pronunciationNote?: string;
}

export interface CommitteeAnnouncement {
  id: string;
  title: string;
  body: string;
  pinned?: boolean;
  author: string;
  createdAt: string;
  ackBy?: string[];
}

export interface CommitteeMeetingActionItem {
  id: string;
  task: string;
  pic: string;
  dueDate?: string;
  done: boolean;
}

export interface CommitteeMeetingNote {
  id: string;
  dateLabel: string;
  summary: string;
  actionItems: CommitteeMeetingActionItem[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface CommitteeComment {
  id: string;
  targetType: CommitteeCommentTarget;
  targetId?: string;
  author: string;
  message: string;
  status?: 'OPEN' | 'RESOLVED';
  createdAt: string;
}

export interface CommitteeHubConfig {
  access: CommitteeAccessConfig;
  accessPasses?: CommitteeAccessPass[]; // Additional scoped EO/crew passes (each with own 21-char key + AES-256 PIN + module scopes)
  rundowns: CommitteeRundownSession[];
  divisions: CommitteeDivision[];
  venueAssets: CommitteeVenueAsset[];
  scripts: CommitteeScriptDoc[];
  pronunciations: CommitteePronunciationItem[];
  announcements: CommitteeAnnouncement[];
  meetingNotes: CommitteeMeetingNote[];
  comments: CommitteeComment[];
  activityLog?: CommitteeActivityEntry[];
  revision?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type GuestAccessLevel = 'NONE' | 'CHECKIN_ONLY' | 'MANAGE';

export interface AdminUserPermissions {
  checklist: boolean;
  finance: boolean; // Anggaran, Vendor, Amplop Digital & Rekap Keuangan
  guests: GuestAccessLevel; // 'NONE' | 'CHECKIN_ONLY' | 'MANAGE'
  committee: boolean; // Ruang Panitia (Rundown, Susunan Tim, Denah, Naskah MC)
  committeeScopes?: CommitteePermissionScope[]; // Granular sub-scopes inside Ruang Panitia
  invitationSettings: boolean; // Aggregate: true if any of settingsContent / settingsTheme / settingsSchedule is granted
  settingsContent?: boolean; // Pengaturan -> Konten Undangan (Profil, Kisah Kasih, Galeri, Amplop)
  settingsTheme?: boolean; // Pengaturan -> Tema, Latar Foto/Video & Musik
  settingsSchedule?: boolean; // Pengaturan -> Jadwal Acara, Maps & Countdown
  settingsDatabase?: boolean; // Pengaturan -> Database, Cloud Sync & Export
  workspaceAdmin: boolean; // Delegasi Kelola Akun Tim & Pass Ruang Panitia khusus di klien ini saja
}

export interface AdminUser {
  id: string;
  username: string;
  nama: string;
  role: AdminRole;
  jabatan: string;
  email: string;
  isDefaultUser?: boolean;
  clientId?: string;
  clientName?: string;
  permissions?: AdminUserPermissions;
  /** @deprecated Server-side only — use `AdminUserWithCredentials`. */
  password?: string;
  /** @deprecated Server-side only — use `AdminUserWithCredentials`. */
  passwordHash?: string;
}

/**
 * Admin user as held on the server. Extends the client shape with the
 * credential fields and is never returned from an API route.
 */
export type AdminUserWithCredentials = AdminUser;

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  module:
    | 'MEMPELAI'
    | 'CHECKLIST'
    | 'TAMU'
    | 'DOA_RSVP'
    | 'MONETER'
    | 'KEAMANAN'
    | 'DATABASE'
    | 'MUSIK_PLAYLIST'
    | 'JADWAL_ACARA'
    | 'VISIBILITAS'
    | 'KISAH_KASIH'
    | 'FOTO_TEMA'
    | 'GALERI_FOTO'
    | 'AMPLOP_DIGITAL'
    | 'KEAMANAN_AKUN'
    | 'AKUN_PANITIA'
    | 'RUANG_PANITIA'
    | 'GOOGLE_SHEETS'
    | 'BACKUP_JSON'
    | 'KONFIRMASI_AKSI'
    | string;
  action: 'TAMBAH' | 'EDIT' | 'HAPUS' | 'SIMPAN' | 'SYNC' | 'RESET' | 'ERROR';
  status: 'SUCCESS' | 'ERROR' | 'WARNING';
  summary: string;
  detail?: string;
}

export interface WeddingDatabaseSchema {
  settings: WeddingSettings;
  tasks: WeddingTask[];
  guests: WeddingGuest[];
  wishes: GuestWish[];
  budgetItems: BudgetVendorItem[];
  adminUsers: AdminUser[];
  lastSyncedAt: string;
}

