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

export const UNLIMITED_PRODUCTS_SENTINEL = -1;

export function isUnlimitedProducts(limit: number | undefined | null): boolean {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return false;
  return limit < 0 || limit >= 1000000;
}

export function formatProductLimit(limit: number | undefined | null): string {
  if (isUnlimitedProducts(limit)) return 'Unlimited';
  const safe = typeof limit === 'number' && Number.isFinite(limit) ? Math.max(0, Math.round(limit)) : 10;
  return safe.toLocaleString('en-US');
}

export function normalizePlanId(raw: string | undefined | null): PlanId {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'pro' || clean === 'starter' || clean === 'growth' || clean === 'business') {
    return 'pro';
  }
  return 'free';
}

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

export const COUNTRY_DIAL_CODES: Record<BillingCountryCode, string> = {
  UG: '+256',
  KE: '+254',
  TZ: '+255',
  RW: '+250',
  SS: '+211',
};

export function validateAndNormalizeMobileMoneyPhone(
  country: BillingCountryCode,
  rawPhone: string
): { ok: true; e164: string; national: string } | { ok: false; error: string } {
  const dialCode = COUNTRY_DIAL_CODES[country];
  const dialDigits = dialCode.replace('+', '');
  const trimmed = String(rawPhone ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter the Mobile Money phone number to receive the payment prompt.' };
  }

  const stripped = trimmed.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(stripped)) {
    return { ok: false, error: 'Phone number must contain digits only.' };
  }

  let digits = stripped.startsWith('+') ? stripped.slice(1) : stripped;

  for (const [cCode, cDial] of Object.entries(COUNTRY_DIAL_CODES)) {
    const prefix = cDial.replace('+', '');
    if (cCode !== country && digits.startsWith(prefix) && digits.length >= prefix.length + 8) {
      return {
        ok: false,
        error: `Enter a ${COUNTRY_CATALOG[country]?.name ?? country} Mobile Money number (${dialCode} ...).`,
      };
    }
  }

  if (digits.startsWith(dialDigits)) {
    digits = digits.slice(dialDigits.length);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  const nationalPatterns: Partial<Record<BillingCountryCode, RegExp>> = {
    UG: /^[237]\d{8}$/,
    KE: /^[17]\d{8}$/,
    TZ: /^[67]\d{8}$/,
    RW: /^7[2389]\d{7}$/,
  };

  const pattern = nationalPatterns[country];
  if (!pattern || !pattern.test(digits)) {
    return {
      ok: false,
      error: `Enter a valid ${COUNTRY_CATALOG[country]?.name ?? country} Mobile Money number (9 digits after ${dialCode}).`,
    };
  }

  return {
    ok: true,
    e164: `${dialCode}${digits}`,
    national: digits,
  };
}

export const PAYMENT_METHOD_META: Record<
  PaymentMethodId,
  { label: string; subtitle: string; autoRenewEligible: boolean }
> = {
  mtn_momo: {
    label: 'MTN Mobile Money',
    subtitle: 'Authorize instant Mobile Money prompt on your phone',
    autoRenewEligible: false,
  },
  airtel_money: {
    label: 'Airtel Money',
    subtitle: 'Authorize instant Airtel Money PIN prompt on your phone',
    autoRenewEligible: false,
  },
  mpesa: {
    label: 'M-Pesa',
    subtitle: 'Authorize instant M-Pesa STK push on your phone',
    autoRenewEligible: false,
  },
  tigo_pesa: {
    label: 'Tigo Pesa',
    subtitle: 'Mobile wallet payment authorization',
    autoRenewEligible: false,
  },
  halopesa: {
    label: 'HaloPesa',
    subtitle: 'Mobile wallet payment authorization',
    autoRenewEligible: false,
  },
  card: {
    label: 'Visa / Mastercard / Card',
    subtitle: 'Instant checkout with optional automatic renewal',
    autoRenewEligible: true,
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

export const PLAN_ORDER: Record<PlanId, number> = {
  free: 0,
  pro: 1,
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

export function computeAnnualSavings(
  plan: BillingPlan | undefined,
  country: BillingCountryCode,
  currency: BillingCurrencyCode
): number {
  if (!plan || plan.id === 'free') return 0;
  const monthly = resolvePlanPrice(plan, country, currency, 'monthly');
  const yearly = resolvePlanPrice(plan, country, currency, 'yearly');
  if (!monthly || !yearly) return 0;
  return Math.max(0, monthly * 12 - yearly);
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

export function getSupportedMobileMoneyMethods(
  country: BillingCountryCode,
  currency: BillingCurrencyCode
): PaymentMethodId[] {
  return getSupportedPaymentMethods(country, currency).filter((m) => m !== 'card');
}

export function computeNextRenewalDateMs(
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

export function computeEffectivePlanId(
  sub: StoreSubscriptionRecord | null | undefined,
  nowMs = Date.now()
): PlanId {
  if (!sub) return 'free';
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
    if (sub.currentPeriodEndMs && nowMs <= sub.currentPeriodEndMs) return normalizedPlan;
    return 'free';
  }
  if (sub.status === 'active') {
    if (sub.currentPeriodEndMs && nowMs > sub.currentPeriodEndMs) return 'free';
    return normalizedPlan;
  }
  return 'free';
}

export function resolveStoreEntitlements(
  sub: StoreSubscriptionRecord | null | undefined,
  plansMap: Record<PlanId, BillingPlan>
): { effectivePlanId: PlanId; plan: BillingPlan; entitlements: PlanEntitlements } {
  const effectivePlanId = computeEffectivePlanId(sub);
  const plan = plansMap[effectivePlanId] || DEFAULT_PLANS[effectivePlanId] || DEFAULT_PLANS.free;
  const entitlements: PlanEntitlements =
    sub?.entitlements && normalizePlanId(sub.effectivePlanId) === effectivePlanId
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
