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

export type CountryCode = 'UG' | 'KE' | 'TZ' | 'RW' | 'SS';
export type CurrencyCode = 'UGX' | 'KES' | 'TZS' | 'RWF' | 'SSP' | 'USD';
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
  Record<CountryCode, Partial<Record<CurrencyCode, IntervalPricing>>>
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
  updatedAt?: unknown;
}

export interface CountryBillingConfig {
  code: CountryCode;
  name: string;
  defaultCurrency: BillingCurrencyCodeCompat;
  supportedCurrencies: BillingCurrencyCodeCompat[];
  supportedMethods: PaymentMethodId[];
  checkoutEnabled: boolean;
  note?: string;
}

type BillingCurrencyCodeCompat = CurrencyCode;

export interface StoreSubscriptionRecord {
  storeId: string;
  ownerUid: string;
  planId: PlanId;
  effectivePlanId: PlanId;
  status: SubscriptionStatus;
  interval: BillingInterval;
  country: CountryCode;
  currency: CurrencyCode;
  paymentMethod?: PaymentMethodId;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  scheduledDowngradePlanId?: PlanId | '';
  maxProductsLimit: number;
  entitlements: PlanEntitlements;
  flutterwaveSubscriptionId?: string;
  flutterwavePlanId?: string;
  lastTxRef?: string;
  trialStartedAtMs?: number;
  trialEndsAtMs?: number;
  currentPeriodStartMs?: number;
  currentPeriodEndMs?: number;
  gracePeriodEndsAtMs?: number;
  canceledAtMs?: number;
  suspendedReason?: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface BillingPaymentRecord {
  txRef: string;
  storeId: string;
  ownerUid: string;
  ownerEmail: string;
  planId: PlanId;
  interval: BillingInterval;
  country: CountryCode;
  currency: CurrencyCode;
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
  flutterwaveSubscriptionId?: string;
  checkoutUrl?: string;
  failureReason?: string;
  expiresAtMs?: number;
  refundedAmount?: number;
  refundReason?: string;
  verifiedAtMs?: number;
  createdAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
