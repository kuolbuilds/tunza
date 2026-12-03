/**
 * Tunza.shop Subscription & Billing Logic Test Suite (Phase 10)
 * Run with: npx tsx --test billing.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_CATALOG,
  DEFAULT_PLANS,
  computeEffectivePlanId,
  getSupportedPaymentMethods,
  normalizeBillingCountry,
  resolvePlanPrice,
  resolveStoreEntitlements,
} from './src/lib/billingConfig';
import {
  mapMethodToFlutterwavePaymentOptions,
  verifyFlutterwaveWebhookSignature,
} from './functions/src/billing/flutterwave';
import { StoreSubscriptionRecord } from './src/types/tunza';

describe('Tunza.shop Billing Configuration & Pricing Rules', () => {
  it('supports UGX, KES, TZS, RWF independently with zero automatic live FX conversion', () => {
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.starter, 'UG', 'UGX', 'monthly'), 20000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.starter, 'UG', 'UGX', 'yearly'), 200000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.growth, 'UG', 'UGX', 'monthly'), 45000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.growth, 'UG', 'UGX', 'yearly'), 450000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.business, 'UG', 'UGX', 'monthly'), 90000);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.business, 'UG', 'UGX', 'yearly'), 900000);

    // Annual billing gives 2 months free (10x monthly) across all configured East African currencies
    for (const planId of ['starter', 'growth', 'business'] as const) {
      for (const country of ['UG', 'KE', 'TZ', 'RW'] as const) {
        const currency = COUNTRY_CATALOG[country].defaultCurrency;
        const monthly = resolvePlanPrice(DEFAULT_PLANS[planId], country, currency, 'monthly');
        const yearly = resolvePlanPrice(DEFAULT_PLANS[planId], country, currency, 'yearly');
        assert.ok(monthly && yearly, `Expected price for ${planId} in ${country}/${currency}`);
        assert.equal(yearly, monthly * 10);
      }
    }

    // Mismatched country/currency is rejected (never converted on the fly)
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.starter, 'UG', 'KES', 'monthly'), null);
    assert.equal(resolvePlanPrice(DEFAULT_PLANS.starter, 'KE', 'UGX', 'monthly'), null);
  });

  it('shows only payment methods supported by each country and disables unready South Sudan checkout', () => {
    assert.deepEqual(getSupportedPaymentMethods('UG', 'UGX'), ['mtn_momo', 'airtel_money', 'card']);
    assert.deepEqual(getSupportedPaymentMethods('KE', 'KES'), ['mpesa', 'card']);
    assert.deepEqual(getSupportedPaymentMethods('TZ', 'TZS'), [
      'airtel_money',
      'tigo_pesa',
      'halopesa',
      'card',
    ]);
    assert.deepEqual(getSupportedPaymentMethods('RW', 'RWF'), ['mtn_momo', 'airtel_money', 'card']);
    assert.deepEqual(getSupportedPaymentMethods('SS', 'SSP'), []);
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
});

describe('Tunza.shop Subscription State Machine & Entitlements', () => {
  const baseSub: StoreSubscriptionRecord = {
    storeId: 'store_1',
    ownerUid: 'owner_1',
    planId: 'growth',
    effectivePlanId: 'growth',
    status: 'active',
    interval: 'monthly',
    country: 'UG',
    currency: 'UGX',
    autoRenew: false,
    cancelAtPeriodEnd: false,
    maxProductsLimit: 250,
    entitlements: {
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
    },
  };

  it('grants Growth during active 7-day trial and reverts to Free upon expiry', () => {
    const now = 1_700_000_000_000;
    const activeTrial: StoreSubscriptionRecord = {
      ...baseSub,
      planId: 'free',
      status: 'trialing',
      trialEndsAtMs: now + 86_400_000,
    };
    assert.equal(computeEffectivePlanId(activeTrial, now), 'growth');

    const expiredTrial: StoreSubscriptionRecord = {
      ...activeTrial,
      trialEndsAtMs: now - 1000,
    };
    assert.equal(computeEffectivePlanId(expiredTrial, now), 'free');
  });

  it('honors 3-day grace period, keeps canceled access until period end, and falls back to Free on expiry/suspension', () => {
    const now = 1_700_000_000_000;

    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'grace_period', gracePeriodEndsAtMs: now + 3600 }, now),
      'growth'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'grace_period', gracePeriodEndsAtMs: now - 1 }, now),
      'free'
    );
    assert.equal(
      computeEffectivePlanId({ ...baseSub, status: 'canceled', currentPeriodEndMs: now + 3600 }, now),
      'growth'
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
