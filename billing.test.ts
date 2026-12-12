/**
 * Tunza.shop Subscription & Billing Logic Test Suite
 * Run with: npx tsx --test billing.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_CATALOG,
  DEFAULT_PLANS,
  UNLIMITED_PRODUCTS_SENTINEL,
  computeAnnualSavings,
  computeEffectivePlanId,
  computeNextRenewalDateMs,
  formatProductLimit,
  getSupportedMobileMoneyMethods,
  getSupportedPaymentMethods,
  isUnlimitedProducts,
  normalizeBillingCountry,
  normalizePlanId,
  resolvePlanPrice,
  resolveStoreEntitlements,
  validateAndNormalizeMobileMoneyPhone,
} from './src/lib/billingConfig';
import {
  computeNextPeriodEndMs,
  validateAndNormalizeMobileMoneyPhone as validateBackendMobileMoneyPhone,
} from './functions/src/billing/defaults';
import {
  mapMethodToFlutterwavePaymentOptions,
  verifyFlutterwaveWebhookSignature,
} from './functions/src/billing/flutterwave';
import { StoreSubscriptionRecord } from './src/types/tunza';

describe('Tunza.shop Two-Plan Billing Configuration & UGX Pricing Rules', () => {
  it('enforces simple Free (UGX 0) and Pro (UGX 20,000/mo, UGX 200,000/yr) pricing with UGX 40,000 annual savings', () => {
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.free, 'UG', 'UGX', 'monthly'), 0);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.free, 'UG', 'UGX', 'yearly'), 0);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.pro, 'UG', 'UGX', 'monthly'), 20000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.pro, 'UG', 'UGX', 'yearly'), 200000);
    assert.equal(computeAnnualSavings(DEFAULT_PLANS.pro, 'UG', 'UGX'), 40000);

    // Annual billing gives 2 months free (10x monthly) across all configured East African currencies
    for (const country of ['UG', 'KE', 'TZ', 'RW'] as const) {
      const currency = COUNTRY_CATALOG[country].defaultCurrency;
      const monthly = resolvePlanPrice(DEFAULT_PLANS.pro, country, currency, 'monthly');
      const yearly = resolvePlanPrice(DEFAULT_PLANS.pro, country, currency, 'yearly');
      assert.ok(monthly && yearly, `Expected Pro price for ${country}/${currency}`);
      assert.equal(yearly, monthly * 10);
      assert.equal(computeAnnualSavings(DEFAULT_PLANS.pro, country, currency), monthly * 2);
    }

    // Mismatched country/currency is rejected (never converted on the fly)
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.pro, 'UG', 'KES', 'monthly'), null);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.pro, 'KE', 'UGX', 'monthly'), null);
  });

  it('handles -1 unlimited products sentinel and legacy plan normalization safely', () => {
    assert.equal(DEFAULT_PLANS.free.maxProducts, 10);
    assert.equal(DEFAULT_PLANS.pro.maxProducts, UNLIMITED_PRODUCTS_SENTINEL);
    assert.equal(isUnlimitedProducts(DEFAULT_PLANS.pro.maxProducts), true);
    assert.equal(isUnlimitedProducts(DEFAULT_PLANS.free.maxProducts), false);
    assert.equal(formatProductLimit(DEFAULT_PLANS.pro.maxProducts), 'Unlimited');
    assert.equal(formatProductLimit(DEFAULT_PLANS.free.maxProducts), '10');

    assert.equal(normalizePlanId('free'), 'free');
    assert.equal(normalizePlanId('pro'), 'pro');
    assert.equal(normalizePlanId('starter'), 'pro');
    assert.equal(normalizePlanId('growth'), 'pro');
    assert.equal(normalizePlanId('business'), 'pro');
  });

  it('shows only payment methods supported by each country and disables unready South Sudan checkout', () => {
    assert.deepEqual(getSupportedPaymentMethods('UG', 'UGX'), ['mtn_momo', 'airtel_money', 'card']);
    assert.deepEqual(getSupportedMobileMoneyMethods('UG', 'UGX'), ['mtn_momo', 'airtel_money']);
    assert.deepEqual(getSupportedPaymentMethods('KE', 'KES'), ['mpesa', 'card']);
    assert.deepEqual(getSupportedMobileMoneyMethods('KE', 'KES'), ['mpesa']);
    assert.deepEqual(getSupportedPaymentMethods('TZ', 'TZS'), [
      'airtel_money',
      'tigo_pesa',
      'halopesa',
      'card',
    ]);
    assert.deepEqual(getSupportedMobileMoneyMethods('TZ', 'TZS'), [
      'airtel_money',
      'tigo_pesa',
      'halopesa',
    ]);
    assert.deepEqual(getSupportedPaymentMethods('RW', 'RWF'), ['mtn_momo', 'airtel_money', 'card']);
    assert.deepEqual(getSupportedMobileMoneyMethods('RW', 'RWF'), ['mtn_momo', 'airtel_money']);
    assert.deepEqual(getSupportedPaymentMethods('SS', 'SSP'), []);
    assert.deepEqual(getSupportedMobileMoneyMethods('SS', 'SSP'), []);
    assert.equal(COUNTRY_CATALOG.SS.checkoutEnabled, false);
    assert.equal(normalizeBillingCountry('Rwanda'), 'RW');
    assert.equal(normalizeBillingCountry('Kenya'), 'KE');
  });

  it('maps country payment methods cleanly to Flutterwave payment_options', () => {
    assert.equal(mapMethodToFlutterwavePaymentOptions('UG', 'mtn_momo'), 'mobilemoneyuganda');
    assert.equal(mapMethodToFlutterwavePaymentOptions('KE', 'mpesa'), 'mpesa,card');
    assert.equal(mapMethodToFlutterwavePaymentOptions('TZ', 'tigo_pesa'), 'mobilemoneytanzania');
    assert.equal(mapMethodToFlutterwavePaymentOptions('RW', 'airtel_money'), 'mobilemoneyrwanda');
    assert.equal(mapMethodToFlutterwavePaymentOptions('UG', 'card'), 'card');
  });

  it('validates and normalizes Mobile Money phone numbers consistently on client and backend', () => {
    for (const validator of [validateAndNormalizeMobileMoneyPhone, validateBackendMobileMoneyPhone]) {
      const ugLocal = validator('UG', '0772 123 456');
      assert.equal(ugLocal.ok, true);
      if (ugLocal.ok) assert.equal(ugLocal.e164, '+256772123456');

      const ugE164 = validator('UG', '+256701987654');
      assert.equal(ugE164.ok, true);
      if (ugE164.ok) assert.equal(ugE164.e164, '+256701987654');

      const keMpesa = validator('KE', '0712345678');
      assert.equal(keMpesa.ok, true);
      if (keMpesa.ok) assert.equal(keMpesa.e164, '+254712345678');

      // Rejects wrong country code or too-short number
      assert.equal(validator('UG', '+254712345678').ok, false);
      assert.equal(validator('UG', '12345').ok, false);
      assert.equal(validator('UG', '').ok, false);
    }
  });

  it('computes accurate calendar renewal dates with month-end clamping', () => {
    const jan31 = Date.UTC(2026, 0, 31, 10, 0, 0);
    const febMonthly = computeNextPeriodEndMs(jan31, 'monthly');
    assert.equal(febMonthly, computeNextRenewalDateMs(jan31, 'monthly'));
    assert.equal(new Date(febMonthly).getUTCFullYear(), 2026);
    assert.equal(new Date(febMonthly).getUTCMonth(), 1);
    assert.equal(new Date(febMonthly).getUTCDate(), 28);

    const mar15 = Date.UTC(2026, 2, 15, 8, 30, 0);
    const yearly = computeNextPeriodEndMs(mar15, 'yearly');
    assert.equal(yearly, Date.UTC(2027, 2, 15, 8, 30, 0));
  });
});

describe('Tunza.shop Subscription State Machine & Entitlements', () => {
  const baseSub: StoreSubscriptionRecord = {
    storeId: 'store_1',
    ownerUid: 'owner_1',
    planId: 'pro',
    effectivePlanId: 'pro',
    status: 'active',
    interval: 'monthly',
    country: 'UG',
    currency: 'UGX',
    autoRenew: false,
    cancelAtPeriodEnd: false,
    maxProductsLimit: -1,
    entitlements: {
      maxProducts: -1,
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
    },
  };

  it('requires active period before granting Pro and reverts to Free when period expires or pending', () => {
    const now = 1_700_000_000_000;

    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'active', currentPeriodEndMs: now + 60_000 }, now),
      'pro'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'active', currentPeriodEndMs: now - 1000 }, now),
      'free'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'pending', currentPeriodEndMs: now + 60_000 }, now),
      'free'
    );
  });

  it('honors grace period, keeps canceled access until period end, and falls back to Free on expiry/suspension', () => {
    const now = 1_700_000_000_000;

    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'grace_period', gracePeriodEndsAtMs: now + 3600 }, now),
      'pro'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'grace_period', gracePeriodEndsAtMs: now - 1 }, now),
      'free'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'canceled', currentPeriodEndMs: now + 3600 }, now),
      'pro'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'canceled', currentPeriodEndMs: now - 1 }, now),
      'free'
    );
    assert.equal(computeEffectivePlanId({ ...baseSub, status: 'suspended' }, now), 'free');
    assert.equal(computeEffectivePlanId({ ...baseSub, status: 'expired' }, now), 'free');

    const freeResolved = resolveStoreEntitlements(null, DEFAULT_PLANS);
    assert.equal(freeResolved.effectivePlanId, 'free');
    assert.equal(freeResolved.entitlements.maxProducts, 10);
    assert.equal(freeResolved.entitlements.customDomain, false);
    assert.equal(freeResolved.entitlements.customBranding, false);
  });
});

describe('Flutterwave Webhook Signature Verification', () => {
  it('validates matching verif-hash with constant-time comparison and rejects invalid/missing hashes', () => {
    const prevHash = process.env.FLUTTERWAVE_SECRET_HASH;
    process.env.FLUTTERWAVE_SECRET_HASH = 'tunza_test_webhook_secret_2026';
    try {
      assert.equal(verifyFlutterwaveWebhookSignature('tunza_test_webhook_secret_2026'), true);
      assert.equal(verifyFlutterwaveWebhookSignature('tunza_test_webhook_secret_2027'), false);
      assert.equal(verifyFlutterwaveWebhookSignature('short'), false);
      assert.equal(verifyFlutterwaveWebhookSignature(undefined), false);
    } finally {
      if (prevHash === undefined) delete process.env.FLUTTERWAVE_SECRET_HASH;
      else process.env.FLUTTERWAVE_SECRET_HASH = prevHash;
    }
  });
});
