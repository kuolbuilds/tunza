export type ExperienceMode =
  | 'marketing'
  | 'pricing'
  | 'paywall'
  | 'checkout'
  | 'auth'
  | 'storefront'
  | 'owner'
  | 'admin'
  | 'info'
  | 'not-found';

export type PaywallReason =
  | 'general'
  | 'product-limit'
  | 'promos'
  | 'categories'
  | 'branding'
  | 'domain'
  | 'analytics'
  | 'staff'
  | 'expired';

export type InfoPageId =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'acceptable-use'
  | 'help';

export type StoreTemplateId = 'minimal' | 'modern' | 'boutique' | 'market';

export type StoreFontFamily = 'sans' | 'serif' | 'mono';

export type ProductCategory = string;

export interface VisitorPoint {
  label: string;
  visitors: number;
  views: number;
}

export interface VisitorSeries {
  series7d: VisitorPoint[];
  series30d: VisitorPoint[];
}

export interface Product {
  id: string;
  storeId?: string;
  ownerUid?: string;
  storePublished?: boolean;
  name: string;
  category: ProductCategory;
  price: number;
  promoPrice?: number;
  promoBadge?: string;
  stock: number;
  views: number;
  featured: boolean;
  image: string;
  description: string;
  variants: string[];
  createdAt: string;
}

export interface StoreProfile {
  id?: string;
  ownerUid?: string;
  ownerName?: string;
  name: string;
  handle: string;
  logoText: string;
  logoUrl?: string;
  businessCategory: string;
  description: string;
  whatsapp: string;
  phone: string;
  email: string;
  country: string;
  city?: string;
  address?: string;
  location: string;
  currency: string;
  operatingHours?: string;
  socialFacebook?: string;
  socialInstagram?: string;
  socialTiktok?: string;
  published: boolean;
  status?: 'Active' | 'Pending' | 'Suspended';
  suspendedUntilMs?: number;
  suspensionDurationLabel?: string;
  suspendedReason?: string;
  suspendedAt?: string;
  template: StoreTemplateId;
  seoTitle: string;
  seoDescription: string;
  showWhatsappPublicly?: boolean;
  allowCustomerReports?: boolean;
  customCategories?: string[];
  customDomain?: string;
  customDomainStatus?: 'none' | 'pending_verification' | 'verified';
  customDomainVerificationToken?: string;
  customDomainLastCheckedAtMs?: number;
  customDomainVerificationError?: string;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: StoreFontFamily;
  visitorsCount?: number;
  productsCount?: number;
  visitorSeries?: VisitorSeries;
  createdDate?: string;
}

export interface OwnerAccount {
  id?: string;
  uid?: string;
  name: string;
  email: string;
  photoUrl?: string;
  provider?: 'google' | 'password';
  hasStore?: boolean;
  storeId?: string;
  storeName?: string;
  lowStockAlerts: boolean;
  weeklySummary: boolean;
  status?: 'Active' | 'Suspended';
  suspendedUntilMs?: number;
  suspensionDurationLabel?: string;
  suspendedReason?: string;
  suspendedAt?: string;
}

export interface OnboardingDraft {
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  ownerName: string;
  email: string;
  shopName: string;
  businessCategory: string;
  description: string;
  logoUrl?: string;
  logoText: string;
  handle: string;
  handleEditedManually: boolean;
  country: string;
  location: string;
  whatsapp: string;
  phone: string;
  samePhoneAsWhatsapp: boolean;
  storeEmail: string;
  currency: string;
  template: StoreTemplateId;
}

export interface TemplateMeta {
  id: StoreTemplateId;
  name: string;
  tagline: string;
}

export interface AdminStoreProductSummary {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  views: number;
}

export interface AdminStore {
  id: string;
  ownerUid: string;
  name: string;
  handle: string;
  owner: string;
  ownerEmail: string;
  location: string;
  whatsapp: string;
  currency: string;
  description: string;
  template: StoreTemplateId;
  productsCount: number;
  monthlyVisitors: number;
  status: 'Active' | 'Pending' | 'Suspended';
  suspendedUntilMs?: number;
  suspensionDurationLabel?: string;
  suspendedReason?: string;
  suspendedAt?: string;
  createdAt: string;
  sampleInventory?: AdminStoreProductSummary[];
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'Owner';
  storeId?: string;
  storeName: string;
  status: 'Active' | 'Suspended';
  suspendedUntilMs?: number;
  suspensionDurationLabel?: string;
  suspendedReason?: string;
  suspendedAt?: string;
  lastSeen: string;
  joinedAt: string;
}

export interface AdminReport {
  id: string;
  storeId?: string;
  storeName: string;
  reason: string;
  details: string;
  submittedBy: string;
  reporterUid?: string;
  reporterEmail?: string;
  adminResponse?: string;
  respondedAt?: string;
  date: string;
  status: 'Open' | 'Resolved' | 'Dismissed';
}

export interface StoreNotificationRecord {
  id: string;
  storeId: string;
  ownerUid: string;
  recipientEmail: string;
  subject: string;
  body: string;
  type: 'low_stock' | 'report_alert' | 'report_response' | 'test' | 'billing';
  status: 'Sent' | 'Logged';
  createdAt: string;
}

export type PlanId = 'free' | 'pro';
export type BillingInterval = 'monthly' | 'yearly';
export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'pending'
  | 'past_due'
  | 'grace_period'
  | 'canceled'
  | 'expired'
  | 'suspended';

export type BillingCountryCode = 'UG' | 'KE' | 'TZ' | 'RW' | 'SS';
export type BillingCurrencyCode = 'UGX' | 'KES' | 'TZS' | 'RWF' | 'SSP' | 'USD';
export type PaymentMethodId =
  | 'mtn_momo'
  | 'airtel_money'
  | 'mpesa'
  | 'tigo_pesa'
  | 'halopesa'
  | 'card';

export interface PlanEntitlements {
  maxProducts: number;
  maxStores: number;
  maxStaff: number;
  storageLimitMb: number;
  analyticsDays: number;
  customBranding: boolean;
  customCategories: boolean;
  sharingTools: boolean;
  promoFeatures: boolean;
  customDomain: boolean;
  supportLevel: string;
}

export interface IntervalPricing {
  monthly: number;
  yearly: number;
}

export type PlanCountryPricingMap = Partial<
  Record<BillingCountryCode, Partial<Record<BillingCurrencyCode, IntervalPricing>>>
>;

export interface BillingPlan extends PlanEntitlements {
  id: PlanId;
  name: string;
  tagline: string;
  sortOrder: number;
  active: boolean;
  highlighted?: boolean;
  features: string[];
  pricing: PlanCountryPricingMap;
}

export interface CountryBillingConfig {
  code: BillingCountryCode;
  name: string;
  defaultCurrency: BillingCurrencyCode;
  supportedCurrencies: BillingCurrencyCode[];
  supportedMethods: PaymentMethodId[];
  checkoutEnabled: boolean;
  note?: string;
}

export interface StoreSubscriptionRecord {
  storeId: string;
  ownerUid: string;
  planId: PlanId;
  effectivePlanId: PlanId;
  status: SubscriptionStatus;
  interval: BillingInterval;
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  paymentMethod?: PaymentMethodId;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  scheduledDowngradePlanId?: PlanId | '';
  maxProductsLimit: number;
  entitlements: PlanEntitlements;
  flutterwaveSubscriptionId?: string;
  lastTxRef?: string;
  trialStartedAtMs?: number;
  trialEndsAtMs?: number;
  currentPeriodStartMs?: number;
  currentPeriodEndMs?: number;
  gracePeriodEndsAtMs?: number;
  canceledAtMs?: number;
  suspendedReason?: string;
}

export interface BillingPaymentRecord {
  txRef: string;
  storeId: string;
  ownerUid: string;
  ownerEmail: string;
  planId: PlanId;
  interval: BillingInterval;
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  amount: number;
  paymentMethod: PaymentMethodId;
  phoneNumber?: string;
  idempotencyKey?: string;
  autoRenewRequested: boolean;
  status:
    | 'pending'
    | 'successful'
    | 'failed'
    | 'cancelled'
    | 'expired'
    | 'refunded'
    | 'partially_refunded';
  provider: 'flutterwave';
  flutterwaveTxId?: string;
  flwRef?: string;
  checkoutUrl?: string;
  failureReason?: string;
  expiresAtMs?: number;
  refundedAmount?: number;
  refundReason?: string;
  verifiedAtMs?: number;
  createdAtMs?: number;
  createdAtIso?: string;
}

export interface BillingInvoiceRecord {
  id: string;
  invoiceNumber: string;
  txRef: string;
  flutterwaveTxId?: string;
  storeId: string;
  storeName: string;
  ownerUid: string;
  ownerEmail: string;
  planId: PlanId;
  planName: string;
  interval: BillingInterval;
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  amount: number;
  paymentMethod: PaymentMethodId;
  status: 'paid' | 'refunded';
  periodStartMs: number;
  periodEndMs: number;
  issuedAtMs: number;
}

export interface BillingCustomerRecord {
  ownerUid: string;
  storeId: string;
  email?: string;
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  preferredMethod?: PaymentMethodId;
  autoRenewConsent?: boolean;
  savedCardLast4?: string;
  savedCardBrand?: string;
  savedCardExpiry?: string;
}

export interface TrialEligibilityRecord {
  ownerUid: string;
  storeId: string;
  usedAtMs: number;
  trialEndsAtMs: number;
}

export interface StoreMemberRecord {
  uid: string;
  storeId: string;
  ownerUid: string;
  email: string;
  name: string;
  role: 'staff';
  status: 'active';
}

export interface BillingAuditLogRecord {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  storeId?: string;
  storeName?: string;
  adminUid: string;
  adminEmail: string;
  reason: string;
  previousStatus?: string;
  previousPlanId?: string;
  newStatus?: string;
  newPlanId?: string;
  refundAmount?: number;
  currency?: string;
  createdAtMs: number;
}

export interface PaymentEventRecord {
  id: string;
  provider: string;
  event: string;
  txRef?: string;
  flutterwaveTxId?: string;
  status: string;
  outcome?: string;
  errorMessage?: string;
  receivedAtMs: number;
  processedAtMs?: number;
}
