import {
  BillingInterval,
  BillingPlan,
  CountryBillingConfig,
  CountryCode,
  CurrencyCode,
  PaymentMethodId,
  PlanEntitlements,
  PlanId,
  StoreSubscriptionRecord,
} from './types.js';

export const UNLIMITED_PRODUCTS_SENTINEL = -1;
export const GRACE_PERIOD_DAYS = 3;
export const GRACE_PERIOD_MS = GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;
export const MONTHLY_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;
export const YEARLY_PERIOD_MS = 365 * 24 * 60 * 60 * 1000;
export const CHECKOUT_SESSION_TTL_MS = 30 * 60 * 1000;
export const PENDING_PAYMENT_EXPIRY_MS = 24 * 60 * 60 * 1000;

export const COUNTRY_DIAL_CODES: Record<CountryCode, string> = {
  UG: '+256',
  KE: '+254',
  TZ: '+255',
  RW: '+250',
  SS: '+211',
};

export function validateAndNormalizeMobileMoneyPhone(
  country: CountryCode,
  rawPhone: unknown
): { ok: true; e164: string; national: string } | { ok: false; error: string } {
  const dialCode = COUNTRY_DIAL_CODES[country];
  const dialDigits = dialCode.replace('+', '');
  const trimmed = String(rawPhone ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter the Mobile Money phone number to charge.' };
  }

  const stripped = trimmed.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(stripped)) {
    return { ok: false, error: 'Phone number can only contain digits and the country dial code.' };
  }

  let digits = stripped.startsWith('+') ? stripped.slice(1) : stripped;

  // Reject an explicit foreign East African country code that doesn't match the selected billing country
  for (const [cCode, cDial] of Object.entries(COUNTRY_DIAL_CODES)) {
    const prefix = cDial.replace('+', '');
    if (cCode !== country && digits.startsWith(prefix) && digits.length >= prefix.length + 8) {
      return {
        ok: false,
        error: `Please enter a ${COUNTRY_CATALOG[country]?.name ?? country} Mobile Money number (${dialCode} ...).`,
      };
    }
  }

  if (digits.startsWith(dialDigits)) {
    digits = digits.slice(dialDigits.length);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  const nationalPatterns: Partial<Record<CountryCode, RegExp>> = {
    UG: /^[237]\d{8}$/,
    KE: /^[17]\d{8}$/,
    TZ: /^[67]\d{8}$/,
    RW: /^7[2389]\d{7}$/,
  };

  const pattern = nationalPatterns[country];
  if (!pattern || !pattern.test(digits)) {
    return {
      ok: false,
      error: `Enter a valid ${COUNTRY_CATALOG[country]?.name ?? country} Mobile Money number starting with ${dialCode} or 0.`,
    };
  }

  return {
    ok: true,
    e164: `${dialCode}${digits}`,
    national: digits,
  };
}

export function normalizePlanId(raw: string | undefined | null): PlanId {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'pro' || clean === 'starter' || clean === 'growth' || clean === 'business') {
    return 'pro';
  }
  return 'free';
}

export function isUnlimitedProducts(limit: number | undefined | null): boolean {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return false;
  return limit < 0 || limit >= 1000000;
}

export function formatProductLimit(limit: number | undefined | null): string {
  if (isUnlimitedProducts(limit)) return 'Unlimited';
  const safe = typeof limit === 'number' && Number.isFinite(limit) ? Math.max(0, Math.round(limit)) : 10;
  return `${safe.toLocaleString('en-US')} products`;
}

export const COUNTRY_CATALOG: Record<CountryCode, CountryBillingConfig> = {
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

export const DEFAULT_PLANS: Record<PlanId, BillingPlan> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Everything you need to launch your online store and start selling.',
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
    sharingTools: false,
    promoFeatures: false,
    customDomain: false,
    supportLevel: 'Basic support',
    features: [
      'Create an online store',
      'Publish products (up to 10)',
      'Share store links',
      'Basic store customization',
      'Basic store management',
    ],
    pricing: {
      UG: { UGX: { monthly: 0, yearly: 0 } },
      KE: { KES: { monthly: 0, yearly: 0 } },
      TZ: { TZS: { monthly: 0, yearly: 0 } },
      RW: { RWF: { monthly: 0, yearly: 0 } },
      SS: { SSP: { monthly: 0, yearly: 0 }, USD: { monthly: 0, yearly: 0 } },
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'Unlimited products, premium branding, analytics, and priority support.',
    sortOrder: 1,
    active: true,
    highlighted: true,
    maxProducts: UNLIMITED_PRODUCTS_SENTINEL,
    maxStores: 1,
    maxStaff: 5,
    storageLimitMb: 2048,
    analyticsDays: 365,
    customBranding: true,
    customCategories: true,
    sharingTools: true,
    promoFeatures: true,
    customDomain: true,
    supportLevel: 'Priority support',
    features: [
      'Everything in Free',
      'Unlimited products',
      'Premium store customization',
      'Advanced store identity',
      'Store analytics',
      'Professional sharing options',
      'Advanced store management',
      'Priority support',
    ],
    pricing: {
      UG: { UGX: { monthly: 20000, yearly: 200000 } },
      KE: { KES: { monthly: 700, yearly: 7000 } },
      TZ: { TZS: { monthly: 14000, yearly: 140000 } },
      RW: { RWF: { monthly: 7500, yearly: 75000 } },
    },
  },
};

export function extractEntitlements(plan: BillingPlan): PlanEntitlements {
  return {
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
}

export function resolvePlanPrice(
  plan: BillingPlan,
  country: CountryCode,
  currency: CurrencyCode,
  interval: BillingInterval
): number | null {
  if (plan.id === 'free') return 0;
  const countryEntry = plan.pricing?.[country];
  const currencyEntry = countryEntry?.[currency];
  if (!currencyEntry) return null;
  const amount = Number(currencyEntry[interval]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount);
}

export function isPaymentMethodSupported(
  country: CountryCode,
  currency: CurrencyCode,
  method: PaymentMethodId
): boolean {
  const cfg = COUNTRY_CATALOG[country];
  if (!cfg || !cfg.checkoutEnabled) return false;
  if (!cfg.supportedCurrencies.includes(currency)) return false;
  return cfg.supportedMethods.includes(method);
}

export function computeEffectivePlanId(
  sub: Pick<
    StoreSubscriptionRecord,
    'planId' | 'status' | 'trialEndsAtMs' | 'currentPeriodEndMs' | 'gracePeriodEndsAtMs'
  >,
  nowMs = Date.now()
): PlanId {
  const normalizedPlan = normalizePlanId(sub.planId);
  if (sub.status === 'suspended' || sub.status === 'expired' || sub.status === 'pending') {
    return 'free';
  }
  if (sub.status === 'trialing') {
    if (sub.trialEndsAtMs && nowMs > sub.trialEndsAtMs) return 'free';
    return 'pro';
  }
  if (sub.status === 'grace_period' || sub.status === 'past_due') {
    if (sub.gracePeriodEndsAtMs && nowMs > sub.gracePeriodEndsAtMs) return 'free';
    return normalizedPlan;
  }
  if (sub.status === 'canceled') {
    if (sub.currentPeriodEndMs && nowMs <= sub.currentPeriodEndMs) {
      return normalizedPlan;
    }
    return 'free';
  }
  if (sub.status === 'active') {
    if (sub.currentPeriodEndMs && nowMs > sub.currentPeriodEndMs) return 'free';
    return normalizedPlan;
  }
  return 'free';
}

export function computeNextPeriodEndMs(
  startMs: number,
  interval: BillingInterval
): number {
  const start = new Date(startMs);
  const anchor = new Date(
    Date.UTC(
      start.getUTCFullYear() + (interval === 'yearly' ? 1 : 0),
      start.getUTCMonth() + (interval === 'monthly' ? 1 : 0),
      1,
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
      start.getUTCMilliseconds()
    )
  );
  const maxDayInMonth = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)
  ).getUTCDate();
  return Date.UTC(
    anchor.getUTCFullYear(),
    anchor.getUTCMonth(),
    Math.min(start.getUTCDate(), maxDayInMonth),
    start.getUTCHours(),
    start.getUTCMinutes(),
    start.getUTCSeconds(),
    start.getUTCMilliseconds()
  );
}

export function normalizeCountryCode(raw: string | undefined): CountryCode {
  const clean = String(raw ?? '').trim().toUpperCase();
  if (clean === 'UG' || clean === 'UGANDA') return 'UG';
  if (clean === 'KE' || clean === 'KENYA') return 'KE';
  if (clean === 'TZ' || clean === 'TANZANIA') return 'TZ';
  if (clean === 'RW' || clean === 'RWANDA') return 'RW';
  if (clean === 'SS' || clean === 'SOUTH SUDAN') return 'SS';
  return 'UG';
}
