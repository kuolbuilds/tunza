import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPlan,
  CountryBillingConfig,
  PaymentMethodId,
  PlanEntitlements,
  PlanId,
  StoreSubscriptionRecord,
} from '../types/tunza';

export const COUNTRY_CATALOG: Record<BillingCountryCode, CountryBillingConfig> = {
  UG: {
    code: 'UG',
    name: 'Uganda',
    defaultCurrency: 'UGX',
    supportedCurrencies: ['UGX'],
    supportedMethods: ['mtn_momo', 'airtel_money', 'card'],
    checkoutEnabled: true,
  },
  KE: {
    code: 'KE',
    name: 'Kenya',
    defaultCurrency: 'KES',
    supportedCurrencies: ['KES'],
    supportedMethods: ['mpesa', 'card'],
    checkoutEnabled: true,
  },
  TZ: {
    code: 'TZ',
    name: 'Tanzania',
    defaultCurrency: 'TZS',
    supportedCurrencies: ['TZS'],
    supportedMethods: ['airtel_money', 'tigo_pesa', 'halopesa', 'card'],
    checkoutEnabled: true,
  },
  RW: {
    code: 'RW',
    name: 'Rwanda',
    defaultCurrency: 'RWF',
    supportedCurrencies: ['RWF'],
    supportedMethods: ['mtn_momo', 'airtel_money', 'card'],
    checkoutEnabled: true,
  },
  SS: {
    code: 'SS',
    name: 'South Sudan',
    defaultCurrency: 'SSP',
    supportedCurrencies: ['SSP', 'USD'],
    supportedMethods: [],
    checkoutEnabled: false,
    note: 'Online Mobile Money & card settlement for South Sudan will be enabled once local merchant rails are activated.',
  },
};

export const PAYMENT_METHOD_META: Record<
  PaymentMethodId,
  { label: string; subtitle: string; autoRenewEligible: boolean }
> = {
  mtn_momo: {
    label: 'MTN Mobile Money',
    subtitle: 'Manual renewal approval via MoMo prompt',
    autoRenewEligible: false,
  },
  airtel_money: {
    label: 'Airtel Money',
    subtitle: 'Manual renewal approval via Airtel prompt',
    autoRenewEligible: false,
  },
  mpesa: {
    label: 'M-Pesa',
    subtitle: 'Manual STK push approval on renewal',
    autoRenewEligible: false,
  },
  tigo_pesa: {
    label: 'Tigo Pesa',
    subtitle: 'Manual mobile wallet authorization',
    autoRenewEligible: false,
  },
  halopesa: {
    label: 'HaloPesa',
    subtitle: 'Manual mobile wallet authorization',
    autoRenewEligible: false,
  },
  card: {
    label: 'Visa / Mastercard / Eligible Card',
    subtitle: 'Instant checkout with optional automatic renewal',
    autoRenewEligible: true,
  },
};

export const DEFAULT_PLANS: Record<PlanId, BillingPlan> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Launch one minimalist storefront and collect WhatsApp orders.',
    sortOrder: 0,
    active: true,
    highlighted: false,
    maxProducts: 10,
    maxStores: 1,
    maxStaff: 1,
    storageLimitMb: 25,
    analyticsDays: 7,
    customBranding: false,
    customCategories: false,
    sharingTools: true,
    promoFeatures: false,
    customDomain: false,
    supportLevel: 'Community support',
    features: [
      'Up to 10 products',
      '1 online storefront',
      'Public storefront link & QR',
      'Direct WhatsApp inquiries',
      'Basic product management',
    ],
    pricing: {
      UG: { UGX: { monthly: 0, yearly: 0 } },
      KE: { KES: { monthly: 0, yearly: 0 } },
      TZ: { TZS: { monthly: 0, yearly: 0 } },
      RW: { RWF: { monthly: 0, yearly: 0 } },
      SS: { SSP: { monthly: 0, yearly: 0 }, USD: { monthly: 0, yearly: 0 } },
    },
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'Custom branding, category filters, and 30-day shop insights.',
    sortOrder: 1,
    active: true,
    highlighted: false,
    maxProducts: 50,
    maxStores: 1,
    maxStaff: 1,
    storageLimitMb: 150,
    analyticsDays: 30,
    customBranding: true,
    customCategories: true,
    sharingTools: true,
    promoFeatures: false,
    customDomain: false,
    supportLevel: 'Standard email support',
    features: [
      'Up to 50 products',
      'Custom store colors & typography',
      'Custom product categories',
      'Store sharing & QR business card',
      '30-day visitor analytics',
    ],
    pricing: {
      UG: { UGX: { monthly: 20000, yearly: 200000 } },
      KE: { KES: { monthly: 700, yearly: 7000 } },
      TZ: { TZS: { monthly: 14000, yearly: 140000 } },
      RW: { RWF: { monthly: 7500, yearly: 75000 } },
    },
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    tagline: 'Scale your catalog with promos, custom domains, and priority help.',
    sortOrder: 2,
    active: true,
    highlighted: true,
    maxProducts: 250,
    maxStores: 1,
    maxStaff: 1,
    storageLimitMb: 500,
    analyticsDays: 90,
    customBranding: true,
    customCategories: true,
    sharingTools: true,
    promoFeatures: true,
    customDomain: true,
    supportLevel: 'Priority support',
    features: [
      'Up to 250 products',
      'Everything in Starter',
      'Promotional badges & sale prices',
      'Custom domain connection',
      'Advanced 90-day analytics',
      'Priority merchant support',
    ],
    pricing: {
      UG: { UGX: { monthly: 45000, yearly: 450000 } },
      KE: { KES: { monthly: 1600, yearly: 16000 } },
      TZ: { TZS: { monthly: 31500, yearly: 315000 } },
      RW: { RWF: { monthly: 17000, yearly: 170000 } },
    },
  },
  business: {
    id: 'business',
    name: 'Business',
    tagline: 'High-capacity catalog, staff access, and dedicated support.',
    sortOrder: 3,
    active: true,
    highlighted: false,
    maxProducts: 1000,
    maxStores: 1,
    maxStaff: 5,
    storageLimitMb: 2048,
    analyticsDays: 365,
    customBranding: true,
    customCategories: true,
    sharingTools: true,
    promoFeatures: true,
    customDomain: true,
    supportLevel: 'Dedicated support',
    features: [
      'Up to 1,000 products',
      'Everything in Growth',
      'Up to 5 staff accounts',
      '2 GB high-capacity image storage',
      'Full 365-day analytics retention',
      'Dedicated account support',
    ],
    pricing: {
      UG: { UGX: { monthly: 90000, yearly: 900000 } },
      KE: { KES: { monthly: 3200, yearly: 32000 } },
      TZ: { TZS: { monthly: 63000, yearly: 630000 } },
      RW: { RWF: { monthly: 34000, yearly: 340000 } },
    },
  },
};

export const PLAN_ORDER: Record<PlanId, number> = {
  free: 0,
  starter: 1,
  growth: 2,
  business: 3,
};

export function normalizeBillingCountry(raw: string | undefined): BillingCountryCode {
  const clean = String(raw ?? '').trim().toUpperCase();
  if (clean === 'UG' || clean === 'UGANDA') return 'UG';
  if (clean === 'KE' || clean === 'KENYA') return 'KE';
  if (clean === 'TZ' || clean === 'TANZANIA') return 'TZ';
  if (clean === 'RW' || clean === 'RWANDA') return 'RW';
  if (clean === 'SS' || clean === 'SOUTH SUDAN') return 'SS';
  return 'UG';
}

export function resolvePlanPrice(
  plan: BillingPlan | undefined,
  country: BillingCountryCode,
  currency: BillingCurrencyCode,
  interval: BillingInterval
): number | null {
  if (!plan) return null;
  if (plan.id === 'free') return 0;
  const val = plan.pricing?.[country]?.[currency]?.[interval];
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return Math.round(val);
}

export function getSupportedPaymentMethods(
  country: BillingCountryCode,
  currency: BillingCurrencyCode
): PaymentMethodId[] {
  const cfg = COUNTRY_CATALOG[country];
  if (!cfg || !cfg.checkoutEnabled) return [];
  if (!cfg.supportedCurrencies.includes(currency)) return [];
  return cfg.supportedMethods;
}

export function computeEffectivePlanId(
  sub: StoreSubscriptionRecord | null | undefined,
  nowMs = Date.now()
): PlanId {
  if (!sub) return 'free';
  if (sub.status === 'suspended' || sub.status === 'expired') return 'free';
  if (sub.status === 'trialing') {
    if (sub.trialEndsAtMs && nowMs > sub.trialEndsAtMs) return 'free';
    return 'growth';
  }
  if (sub.status === 'grace_period' || sub.status === 'past_due') {
    if (sub.gracePeriodEndsAtMs && nowMs > sub.gracePeriodEndsAtMs) return 'free';
    return sub.planId;
  }
  if (sub.status === 'canceled') {
    if (sub.currentPeriodEndMs && nowMs <= sub.currentPeriodEndMs) return sub.planId;
    return 'free';
  }
  if (sub.status === 'active') return sub.planId;
  return 'free';
}

export function resolveStoreEntitlements(
  sub: StoreSubscriptionRecord | null | undefined,
  plansMap: Record<PlanId, BillingPlan>
): { effectivePlanId: PlanId; plan: BillingPlan; entitlements: PlanEntitlements } {
  const effectivePlanId = computeEffectivePlanId(sub);
  const plan = plansMap[effectivePlanId] || DEFAULT_PLANS[effectivePlanId] || DEFAULT_PLANS.free;
  const entitlements: PlanEntitlements = sub?.entitlements && sub.effectivePlanId === effectivePlanId
    ? sub.entitlements
    : {
        maxProducts: plan.maxProducts,
        maxStores: plan.maxStores,
        maxStaff: plan.maxStaff,
        storageLimitMb: plan.storageLimitMb,
        analyticsDays: plan.analyticsDays,
        customBranding: plan.customBranding,
        customCategories: plan.customCategories,
        sharingTools: plan.sharingTools,
        promoFeatures: plan.promoFeatures,
        customDomain: plan.customDomain,
        supportLevel: plan.supportLevel,
      };
  return { effectivePlanId, plan, entitlements };
}

export function formatBillingMoney(amount: number | null, currency: string): string {
  if (amount === null || !Number.isFinite(amount)) return 'Not configured';
  return `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
}

export function formatBillingDate(ms: number | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
