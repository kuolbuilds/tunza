import { randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { adminAuth, AuthIdentity, db, enforceRateLimit, safeId } from './db.js';
import {
  CHECKOUT_SESSION_TTL_MS,
  computeEffectivePlanId,
  computeNextPeriodEndMs,
  COUNTRY_CATALOG,
  DEFAULT_PLANS,
  extractEntitlements,
  formatProductLimit,
  GRACE_PERIOD_MS,
  isPaymentMethodSupported,
  normalizeCountryCode,
  normalizePlanId,
  PENDING_PAYMENT_EXPIRY_MS,
  resolvePlanPrice,
  validateAndNormalizeMobileMoneyPhone,
} from './defaults.js';
import { sendBillingEmailIdempotent } from './email.js';
import {
  cancelFlutterwaveSubscription,
  createOrReuseFlutterwavePlan,
  FlutterwaveVerifiedTx,
  initiateFlutterwaveCheckout,
  refundFlutterwaveTransaction,
  verifyFlutterwaveTransaction,
  verifyFlutterwaveWebhookSignature,
} from './flutterwave.js';
import {
  BillingInterval,
  BillingPaymentRecord,
  BillingPlan,
  CountryCode,
  CurrencyCode,
  PaymentMethodId,
  PlanCountryPricingMap,
  PlanId,
  StoreSubscriptionRecord,
  SubscriptionStatus,
} from './types.js';

const VALID_PLAN_IDS: PlanId[] = ['free', 'pro'];
const VALID_COUNTRIES: CountryCode[] = ['UG', 'KE', 'TZ', 'RW', 'SS'];
const VALID_CURRENCIES: CurrencyCode[] = ['UGX', 'KES', 'TZS', 'RWF', 'SSP', 'USD'];
const VALID_METHODS: PaymentMethodId[] = [
  'mtn_momo',
  'airtel_money',
  'mpesa',
  'tigo_pesa',
  'halopesa',
  'card',
];

function formatMoney(amount: number, currency: string): string {
  return `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function sanitizeRedirectUrl(rawUrl: unknown, txRef: string): string {
  const fallbackBase = (process.env.APP_BASE_URL || 'https://tunza.shop').replace(/\/+$/, '');
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
        parsed.searchParams.set('billing_tx_ref', txRef);
        return parsed.toString();
      }
    } catch {
      // fallback below
    }
  }
  return `${fallbackBase}/?billing_tx_ref=${encodeURIComponent(txRef)}`;
}

export async function ensureDefaultPlansSeeded(): Promise<Record<PlanId, BillingPlan>> {
  const snaps = await db.collection('plans').get();
  const existing = new Map<string, BillingPlan>();
  for (const docSnap of snaps.docs) {
    existing.set(docSnap.id, docSnap.data() as BillingPlan);
  }

  const batch = db.batch();
  let writes = 0;
  for (const planId of VALID_PLAN_IDS) {
    if (!existing.has(planId)) {
      const plan = DEFAULT_PLANS[planId];
      batch.set(db.doc(`plans/${planId}`), {
        ...plan,
        updatedAt: FieldValue.serverTimestamp(),
      });
      existing.set(planId, plan);
      writes += 1;
    }
  }
  if (writes > 0) {
    await batch.commit();
  }

  return {
    free: existing.get('free') || DEFAULT_PLANS.free,
    pro: existing.get('pro') || DEFAULT_PLANS.pro,
  };
}

async function getStoreContext(storeId: string, expectedOwnerUid?: string) {
  const storeSnap = await db.doc(`stores/${storeId}`).get();
  if (!storeSnap.exists) {
    throw new HttpsError('not-found', 'Store not found.');
  }
  const ownerUid = String(storeSnap.get('ownerUid') ?? '');
  if (expectedOwnerUid && ownerUid !== expectedOwnerUid) {
    throw new HttpsError('permission-denied', 'You do not own this store.');
  }

  const privateSnap = await db.doc(`stores/${storeId}/private/info`).get();
  const userSnap = ownerUid ? await db.doc(`users/${ownerUid}`).get() : null;

  const ownerEmail = String(
    privateSnap.get('email') ?? userSnap?.get('email') ?? ''
  ).trim();
  const ownerName = String(
    privateSnap.get('ownerName') ?? userSnap?.get('name') ?? 'Merchant'
  ).trim();
  const storeName = String(storeSnap.get('name') ?? 'Tunza Store').trim();
  const country = normalizeCountryCode(String(storeSnap.get('country') ?? 'UG'));

  return {
    storeId,
    storeName,
    ownerUid,
    ownerEmail,
    ownerName,
    country,
    status: String(storeSnap.get('status') ?? 'Active'),
  };
}

export async function startFreeTrial(_identity: AuthIdentity, _rawStoreId: unknown) {
  throw new HttpsError(
    'failed-precondition',
    'Pro subscriptions are activated only after confirmed payment. Please upgrade to Pro through checkout.'
  );
}

export interface InitiateCheckoutInput {
  storeId: unknown;
  planId: unknown;
  interval: unknown;
  country: unknown;
  currency: unknown;
  paymentMethod: unknown;
  autoRenewRequested?: unknown;
  phoneNumber?: unknown;
  redirectUrl?: unknown;
  idempotencyKey?: unknown;
  replacePending?: unknown;
}

export async function initiateCheckout(
  identity: AuthIdentity,
  input: InitiateCheckoutInput
) {
  const storeId = safeId(input.storeId);
  await enforceRateLimit(`checkout_${identity.uid}`, 12, 10 * 60 * 1000);

  const rawPlanId = String(input.planId ?? '').trim().toLowerCase();
  if (
    rawPlanId !== 'pro' &&
    rawPlanId !== 'starter' &&
    rawPlanId !== 'growth' &&
    rawPlanId !== 'business'
  ) {
    throw new HttpsError('invalid-argument', 'Please select the Pro plan.');
  }
  const planId: PlanId = 'pro';

  const interval = String(input.interval ?? '').trim() as BillingInterval;
  if (interval !== 'monthly' && interval !== 'yearly') {
    throw new HttpsError('invalid-argument', 'Billing interval must be monthly or yearly.');
  }

  const country = String(input.country ?? '').trim().toUpperCase() as CountryCode;
  if (!VALID_COUNTRIES.includes(country)) {
    throw new HttpsError('invalid-argument', 'Unsupported billing country.');
  }

  const currency = String(input.currency ?? '').trim().toUpperCase() as CurrencyCode;
  if (!VALID_CURRENCIES.includes(currency)) {
    throw new HttpsError('invalid-argument', 'Unsupported billing currency.');
  }

  const paymentMethod = String(input.paymentMethod ?? '').trim() as PaymentMethodId;
  if (!VALID_METHODS.includes(paymentMethod)) {
    throw new HttpsError('invalid-argument', 'Unsupported payment method.');
  }

  if (!isPaymentMethodSupported(country, currency, paymentMethod)) {
    throw new HttpsError(
      'failed-precondition',
      `${paymentMethod} in ${currency} is not currently enabled for ${COUNTRY_CATALOG[country]?.name ?? country}.`
    );
  }

  let normalizedPhone: string | undefined;
  if (paymentMethod !== 'card') {
    const phoneCheck = validateAndNormalizeMobileMoneyPhone(country, input.phoneNumber);
    if (!phoneCheck.ok) {
      throw new HttpsError('invalid-argument', phoneCheck.error);
    }
    normalizedPhone = phoneCheck.e164;
  } else if (typeof input.phoneNumber === 'string' && input.phoneNumber.trim()) {
    normalizedPhone = input.phoneNumber.trim();
  }

  const rawIdempotency =
    typeof input.idempotencyKey === 'string'
      ? input.idempotencyKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : '';
  const idempotencyKey = rawIdempotency.length >= 8 ? rawIdempotency : undefined;
  const replacePending = input.replacePending === true;

  const ctx = await getStoreContext(storeId, identity.uid);
  if (ctx.status === 'Suspended') {
    throw new HttpsError(
      'failed-precondition',
      'Suspended stores must be resolved before starting billing.'
    );
  }

  const plans = await ensureDefaultPlansSeeded();
  const plan = plans[planId];
  if (!plan || !plan.active) {
    throw new HttpsError('failed-precondition', 'Selected plan is currently unavailable.');
  }

  const amount = resolvePlanPrice(plan, country, currency, interval);
  if (!amount || amount <= 0) {
    throw new HttpsError(
      'failed-precondition',
      `Pricing for ${plan.name} (${interval}) in ${country}/${currency} is not configured yet.`
    );
  }

  const autoRenewRequested =
    paymentMethod === 'card' && input.autoRenewRequested === true;

  const customerEmail = ctx.ownerEmail || identity.email;
  if (!customerEmail || !customerEmail.includes('@')) {
    throw new HttpsError(
      'failed-precondition',
      'A valid account email is required before starting checkout.'
    );
  }

  const nowMs = Date.now();

  // Protect against duplicate concurrent payment requests using single-field storeId query
  const storePaymentsSnap = await db
    .collection('payments')
    .where('storeId', '==', storeId)
    .get();

  for (const pDoc of storePaymentsSnap.docs) {
    const pData = pDoc.data() as BillingPaymentRecord;
    if (pData.status !== 'pending') continue;

    const pExpiresAtMs =
      typeof pData.expiresAtMs === 'number' && pData.expiresAtMs > 0
        ? pData.expiresAtMs
        : (pData.createdAtMs || 0) + CHECKOUT_SESSION_TTL_MS;

    if (nowMs >= pExpiresAtMs) {
      await pDoc.ref.update({
        status: 'expired',
        failureReason: 'Payment session expired without confirmation.',
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      continue;
    }

    const sameRequest =
      Boolean(idempotencyKey && pData.idempotencyKey === idempotencyKey) ||
      (pData.planId === planId &&
        pData.interval === interval &&
        pData.country === country &&
        pData.currency === currency &&
        pData.paymentMethod === paymentMethod &&
        (normalizedPhone ? pData.phoneNumber === normalizedPhone : true));

    if (sameRequest && pData.checkoutUrl && !replacePending) {
      return {
        ok: true,
        txRef: pData.txRef,
        checkoutUrl: pData.checkoutUrl,
        amount: pData.amount,
        currency: pData.currency,
        planId,
        interval: pData.interval,
        expiresAtMs: pExpiresAtMs,
        deduplicated: true,
      };
    }

    if (replacePending) {
      await pDoc.ref.update({
        status: 'cancelled',
        failureReason: 'Replaced by a newer checkout attempt.',
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (pData.checkoutUrl) {
      throw new HttpsError(
        'already-exists',
        'A payment request is already pending for this store. Complete it or cancel it before starting a new request.'
      );
    }
  }

  const expiresAtMs = nowMs + CHECKOUT_SESSION_TTL_MS;
  const txRef = `tunza_${storeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}_${nowMs}_${randomBytes(3).toString('hex')}`;
  const redirectUrl = sanitizeRedirectUrl(input.redirectUrl, txRef);

  let flutterwavePlanId: string | undefined;
  if (autoRenewRequested) {
    flutterwavePlanId = await createOrReuseFlutterwavePlan({
      name: `Tunza ${plan.name} (${country} ${interval})`,
      amount,
      currency,
      interval,
    });
  }

  const paymentRecord: BillingPaymentRecord = {
    txRef,
    storeId,
    ownerUid: identity.uid,
    ownerEmail: customerEmail,
    planId,
    interval,
    country,
    currency,
    amount,
    paymentMethod,
    ...(normalizedPhone ? { phoneNumber: normalizedPhone } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    autoRenewRequested,
    status: 'pending',
    provider: 'flutterwave',
    expiresAtMs,
    createdAtMs: nowMs,
  };

  await db.doc(`payments/${txRef}`).set({
    ...paymentRecord,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await db.doc(`billingCustomers/${identity.uid}`).set(
    {
      ownerUid: identity.uid,
      storeId,
      email: customerEmail,
      country,
      currency,
      preferredMethod: paymentMethod,
      autoRenewConsent: autoRenewRequested,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  try {
    const checkout = await initiateFlutterwaveCheckout({
      txRef,
      amount,
      currency,
      country,
      paymentMethod,
      redirectUrl,
      customerEmail,
      customerName: ctx.ownerName || 'Tunza Merchant',
      customerPhone: normalizedPhone,
      title: `Tunza.shop — ${plan.name} Plan`,
      description: `${plan.name} (${interval}) subscription for ${ctx.storeName}`,
      paymentPlanId: flutterwavePlanId,
      meta: {
        storeId,
        ownerUid: identity.uid,
        planId,
        interval,
        country,
        currency,
        paymentMethod,
        autoRenewRequested: autoRenewRequested ? 'true' : 'false',
      },
    });

    await db.doc(`payments/${txRef}`).update({
      checkoutUrl: checkout.link,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      ok: true,
      txRef,
      checkoutUrl: checkout.link,
      amount,
      currency,
      planId,
      interval,
      expiresAtMs,
      deduplicated: false,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Checkout initiation failed';
    await db.doc(`payments/${txRef}`).update({
      status: 'failed',
      failureReason: reason.slice(0, 300),
      updatedAt: FieldValue.serverTimestamp(),
    });
    throw new HttpsError('unavailable', reason);
  }
}

async function applyVerifiedTransaction(params: {
  verifiedTx: FlutterwaveVerifiedTx;
  expectedTxRef?: string;
  eventSource: 'verify_call' | 'webhook';
  cancelledHint?: boolean;
}): Promise<{
  status: 'successful' | 'failed' | 'cancelled' | 'pending' | 'expired';
  txRef: string;
  planId?: PlanId;
  interval?: BillingInterval;
  currentPeriodEndMs?: number;
  expiresAtMs?: number;
  deduplicated?: boolean;
  message?: string;
}> {
  const { verifiedTx } = params;
  const txRef = String(verifiedTx.tx_ref || params.expectedTxRef || '').trim();
  const flwStatus = String(verifiedTx.status || '').toLowerCase();
  const nowMs = Date.now();

  let paymentDocRef = txRef ? db.doc(`payments/${txRef}`) : null;
  let paymentSnap = paymentDocRef ? await paymentDocRef.get() : null;

  // Handle recurring Flutterwave charge webhook where tx_ref was generated by Flutterwave
  if ((!paymentSnap || !paymentSnap.exists) && params.eventSource === 'webhook') {
    const flwSubId = verifiedTx.subscription_id
      ? String(verifiedTx.subscription_id)
      : '';
    const metaStoreId =
      typeof verifiedTx.meta?.storeId === 'string' ? verifiedTx.meta.storeId : '';

    let matchedSub: StoreSubscriptionRecord | null = null;
    if (metaStoreId) {
      const subSnap = await db.doc(`subscriptions/${metaStoreId}`).get();
      if (subSnap.exists) matchedSub = subSnap.data() as StoreSubscriptionRecord;
    } else if (flwSubId) {
      const subQuery = await db
        .collection('subscriptions')
        .where('flutterwaveSubscriptionId', '==', flwSubId)
        .limit(1)
        .get();
      if (!subQuery.empty) {
        matchedSub = subQuery.docs[0].data() as StoreSubscriptionRecord;
      }
    }

    if (!matchedSub) {
      return {
        status: 'pending',
        txRef: txRef || `flw_${verifiedTx.id}`,
        message: 'No matching local Tunza subscription or payment found.',
      };
    }

    const recurringTxRef = txRef || `flw_rec_${verifiedTx.id}`;
    paymentDocRef = db.doc(`payments/${recurringTxRef}`);
    paymentSnap = await paymentDocRef.get();
    if (!paymentSnap.exists) {
      await paymentDocRef.set({
        txRef: recurringTxRef,
        storeId: matchedSub.storeId,
        ownerUid: matchedSub.ownerUid,
        ownerEmail: verifiedTx.customer?.email || '',
        planId: normalizePlanId(matchedSub.planId),
        interval: matchedSub.interval,
        country: matchedSub.country,
        currency: matchedSub.currency,
        amount: Number(verifiedTx.charged_amount ?? verifiedTx.amount ?? 0),
        paymentMethod: matchedSub.paymentMethod || 'card',
        autoRenewRequested: matchedSub.autoRenew,
        status: 'pending',
        provider: 'flutterwave',
        flutterwaveTxId: String(verifiedTx.id),
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      paymentSnap = await paymentDocRef.get();
    }
  }

  if (!paymentSnap || !paymentSnap.exists || !paymentDocRef) {
    throw new HttpsError('not-found', 'Payment transaction record not found.');
  }

  const payment = paymentSnap.data() as BillingPaymentRecord;
  const normalizedPaymentPlanId: PlanId =
    normalizePlanId(payment.planId) === 'pro' ? 'pro' : 'free';
  const resolvedTxRef = payment.txRef;
  const sessionExpiresAtMs =
    typeof payment.expiresAtMs === 'number' && payment.expiresAtMs > 0
      ? payment.expiresAtMs
      : (payment.createdAtMs || nowMs) + CHECKOUT_SESSION_TTL_MS;

  if (payment.status === 'successful') {
    const subSnap = await db.doc(`subscriptions/${payment.storeId}`).get();
    const subData = subSnap.exists ? (subSnap.data() as StoreSubscriptionRecord) : null;
    return {
      status: 'successful',
      txRef: resolvedTxRef,
      planId: normalizedPaymentPlanId,
      interval: payment.interval,
      currentPeriodEndMs: subData?.currentPeriodEndMs,
      deduplicated: true,
    };
  }

  if (flwStatus === 'pending') {
    if (params.cancelledHint) {
      await paymentDocRef.update({
        status: 'cancelled',
        failureReason: 'Payment was cancelled before completion.',
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        status: 'cancelled',
        txRef: resolvedTxRef,
        message: 'Payment was cancelled before completion. No charge was confirmed.',
      };
    }
    if (params.eventSource === 'verify_call' && nowMs >= sessionExpiresAtMs) {
      await paymentDocRef.update({
        status: 'expired',
        failureReason: 'Payment session expired without Mobile Money confirmation.',
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        status: 'expired',
        txRef: resolvedTxRef,
        message: 'This payment session expired before Mobile Money confirmation.',
      };
    }
    return {
      status: 'pending',
      txRef: resolvedTxRef,
      expiresAtMs: sessionExpiresAtMs,
      message: 'Waiting for Mobile Money confirmation from your phone.',
    };
  }

  const plans = await ensureDefaultPlansSeeded();
  const plan = plans[normalizedPaymentPlanId] || DEFAULT_PLANS[normalizedPaymentPlanId];
  const ctx = await getStoreContext(payment.storeId);
  const recipientEmail = payment.ownerEmail || ctx.ownerEmail;

  const paidAmount = Number(verifiedTx.charged_amount ?? verifiedTx.amount ?? 0);
  const paidCurrency = String(verifiedTx.currency || '').toUpperCase();
  const amountMatches =
    paidCurrency === payment.currency && paidAmount >= payment.amount;

  if (flwStatus !== 'successful' || !amountMatches) {
    const isCancelled = flwStatus === 'cancelled' || Boolean(params.cancelledHint && flwStatus !== 'failed');
    const isExpired = flwStatus === 'expired';
    const nextPaymentStatus: BillingPaymentRecord['status'] = !amountMatches && flwStatus === 'successful'
      ? 'failed'
      : isCancelled
        ? 'cancelled'
        : isExpired
          ? 'expired'
          : 'failed';
    const failureReason =
      flwStatus !== 'successful'
        ? String(
            verifiedTx.processor_response ||
              (isCancelled
                ? 'Payment was cancelled before completion.'
                : isExpired
                  ? 'Payment session expired before confirmation.'
                  : `Payment ${flwStatus || 'failed'}`)
          )
        : `Paid ${paidCurrency} ${paidAmount} did not match expected ${payment.currency} ${payment.amount}`;

    let enteredGrace = false;
    await db.runTransaction(async (tx) => {
      const latestPay = await tx.get(paymentDocRef!);
      if (latestPay.get('status') === 'successful') return;

      tx.update(paymentDocRef!, {
        status: nextPaymentStatus,
        flutterwaveTxId: String(verifiedTx.id || ''),
        flwRef: String(verifiedTx.flw_ref || ''),
        failureReason: failureReason.slice(0, 300),
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const subRef = db.doc(`subscriptions/${payment.storeId}`);
      const subSnap = await tx.get(subRef);
      if (subSnap.exists) {
        const currentSub = subSnap.data() as StoreSubscriptionRecord;
        const wasPaidAndDue =
          (currentSub.status === 'active' || currentSub.status === 'past_due') &&
          normalizePlanId(currentSub.planId) !== 'free' &&
          Boolean(currentSub.currentPeriodEndMs && nowMs >= currentSub.currentPeriodEndMs - 24 * 60 * 60 * 1000);

        if (wasPaidAndDue) {
          enteredGrace = true;
          tx.update(subRef, {
            status: 'grace_period',
            gracePeriodEndsAtMs: nowMs + GRACE_PERIOD_MS,
            lastTxRef: resolvedTxRef,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    });

    if (recipientEmail && nextPaymentStatus === 'failed') {
      await sendBillingEmailIdempotent({
        dedupeKey: `payment_failed_${resolvedTxRef}`,
        eventType: 'payment_failed',
        storeId: payment.storeId,
        storeName: ctx.storeName,
        ownerUid: payment.ownerUid,
        recipientEmail,
        subject: `Payment unsuccessful for ${ctx.storeName}`,
        headline: enteredGrace
          ? 'Renewal failed — 3-day grace period started'
          : 'Your payment could not be completed',
        summary: enteredGrace
          ? `Your renewal attempt failed (${failureReason}). We have granted a 3-day grace period so your store remains unaffected while you retry payment.`
          : `Your payment of ${formatMoney(payment.amount, payment.currency)} was not completed (${failureReason}).`,
        details: [
          { label: 'Reference', value: resolvedTxRef },
          { label: 'Plan', value: `${plan.name} (${payment.interval})` },
          { label: 'Amount', value: formatMoney(payment.amount, payment.currency) },
          { label: 'Reason', value: failureReason },
        ],
      });
    }

    return {
      status: nextPaymentStatus as 'failed' | 'cancelled' | 'expired',
      txRef: resolvedTxRef,
      message: failureReason,
    };
  }

  // Verified successful payment -> atomically activate subscription + issue invoice
  let periodEndMs = computeNextPeriodEndMs(nowMs, payment.interval);
  const invoiceNumber = `INV-${new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, '')}-${resolvedTxRef.slice(-6).toUpperCase()}`;
  const flwSubId = verifiedTx.subscription_id
    ? String(verifiedTx.subscription_id)
    : undefined;

  const didActivate = await db.runTransaction(async (tx) => {
    const latestPay = await tx.get(paymentDocRef!);
    if (latestPay.get('status') === 'successful') {
      return false;
    }

    const subRef = db.doc(`subscriptions/${payment.storeId}`);
    const subSnap = await tx.get(subRef);
    const existingSub = subSnap.exists
      ? (subSnap.data() as StoreSubscriptionRecord)
      : null;

    const samePlanExtendBase =
      existingSub &&
      existingSub.status === 'active' &&
      normalizePlanId(existingSub.planId) === normalizedPaymentPlanId &&
      existingSub.currentPeriodEndMs &&
      existingSub.currentPeriodEndMs > nowMs
        ? existingSub.currentPeriodEndMs
        : nowMs;

    periodEndMs = computeNextPeriodEndMs(samePlanExtendBase, payment.interval);

    const newSubRecord: StoreSubscriptionRecord = {
      storeId: payment.storeId,
      ownerUid: payment.ownerUid,
      planId: normalizedPaymentPlanId,
      effectivePlanId: normalizedPaymentPlanId,
      status: 'active',
      interval: payment.interval,
      country: payment.country,
      currency: payment.currency,
      paymentMethod: payment.paymentMethod,
      autoRenew: payment.paymentMethod === 'card' && payment.autoRenewRequested,
      cancelAtPeriodEnd: false,
      scheduledDowngradePlanId: '',
      maxProductsLimit: plan.maxProducts,
      entitlements: extractEntitlements(plan),
      flutterwaveSubscriptionId:
        flwSubId || existingSub?.flutterwaveSubscriptionId || '',
      lastTxRef: resolvedTxRef,
      currentPeriodStartMs: nowMs,
      currentPeriodEndMs: periodEndMs,
      gracePeriodEndsAtMs: 0,
    };

    tx.set(
      subRef,
      {
        ...newSubRecord,
        createdAt: subSnap.exists
          ? subSnap.get('createdAt') || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    tx.update(paymentDocRef!, {
      status: 'successful',
      flutterwaveTxId: String(verifiedTx.id),
      flwRef: String(verifiedTx.flw_ref || ''),
      ...(flwSubId ? { flutterwaveSubscriptionId: flwSubId } : {}),
      verifiedAtMs: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
    });

    // Save non-sensitive provider metadata only (never raw PAN or CVV)
    const customerPatch: Record<string, unknown> = {
      ownerUid: payment.ownerUid,
      storeId: payment.storeId,
      country: payment.country,
      currency: payment.currency,
      preferredMethod: payment.paymentMethod,
      autoRenewConsent: payment.paymentMethod === 'card' && payment.autoRenewRequested,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (verifiedTx.card?.last_4digits) {
      customerPatch.savedCardLast4 = String(verifiedTx.card.last_4digits).slice(-4);
      customerPatch.savedCardBrand = String(verifiedTx.card.type || verifiedTx.card.issuer || 'Card');
      customerPatch.savedCardExpiry = String(verifiedTx.card.expiry || '');
    }
    if (verifiedTx.card?.token) {
      customerPatch.providerTokenRef = String(verifiedTx.card.token);
    }
    tx.set(db.doc(`billingCustomers/${payment.ownerUid}`), customerPatch, { merge: true });

    tx.set(db.doc(`invoices/${invoiceNumber}`), {
      id: invoiceNumber,
      invoiceNumber,
      txRef: resolvedTxRef,
      flutterwaveTxId: String(verifiedTx.id),
      storeId: payment.storeId,
      storeName: ctx.storeName,
      ownerUid: payment.ownerUid,
      ownerEmail: recipientEmail,
      planId: normalizedPaymentPlanId,
      planName: plan.name,
      interval: payment.interval,
      country: payment.country,
      currency: payment.currency,
      amount: payment.amount,
      paymentMethod: payment.paymentMethod,
      status: 'paid',
      periodStartMs: nowMs,
      periodEndMs,
      issuedAtMs: nowMs,
      createdAt: FieldValue.serverTimestamp(),
    });

    return true;
  });

  if (!didActivate) {
    const subSnap = await db.doc(`subscriptions/${payment.storeId}`).get();
    const subData = subSnap.exists ? (subSnap.data() as StoreSubscriptionRecord) : null;
    return {
      status: 'successful',
      txRef: resolvedTxRef,
      planId: normalizedPaymentPlanId,
      interval: payment.interval,
      currentPeriodEndMs: subData?.currentPeriodEndMs ?? periodEndMs,
      deduplicated: true,
    };
  }

  if (recipientEmail) {
    await sendBillingEmailIdempotent({
      dedupeKey: `payment_successful_${resolvedTxRef}`,
      eventType: 'payment_successful',
      storeId: payment.storeId,
      storeName: ctx.storeName,
      ownerUid: payment.ownerUid,
      recipientEmail,
      subject: `Payment confirmed for ${ctx.storeName} (${formatMoney(payment.amount, payment.currency)})`,
      headline: 'Payment received & verified',
      summary: `Thank you! Your ${plan.name} (${payment.interval}) payment has been verified and applied to ${ctx.storeName}.`,
      details: [
        { label: 'Receipt / Invoice', value: invoiceNumber },
        { label: 'Plan', value: `${plan.name} (${payment.interval})` },
        { label: 'Amount Paid', value: formatMoney(payment.amount, payment.currency) },
        { label: 'Transaction Ref', value: resolvedTxRef },
        { label: 'Valid Until', value: formatDate(periodEndMs) },
      ],
    });

    await sendBillingEmailIdempotent({
      dedupeKey: `subscription_activated_${resolvedTxRef}`,
      eventType: 'subscription_activated',
      storeId: payment.storeId,
      storeName: ctx.storeName,
      ownerUid: payment.ownerUid,
      recipientEmail,
      subject: `${plan.name} plan is now active for ${ctx.storeName}`,
      headline: `${plan.name} subscription active`,
      summary: `Your storefront limits and features have been upgraded immediately (${formatProductLimit(plan.maxProducts)}).`,
      details: [
        { label: 'Store', value: ctx.storeName },
        { label: 'Active Plan', value: plan.name },
        { label: 'Product Limit', value: formatProductLimit(plan.maxProducts) },
        { label: 'Next Renewal', value: formatDate(periodEndMs) },
      ],
    });

    await sendBillingEmailIdempotent({
      dedupeKey: `invoice_receipt_${invoiceNumber}`,
      eventType: 'invoice_receipt',
      storeId: payment.storeId,
      storeName: ctx.storeName,
      ownerUid: payment.ownerUid,
      recipientEmail,
      subject: `Invoice ${invoiceNumber} — Tunza.shop`,
      headline: `Invoice ${invoiceNumber}`,
      summary: 'Your official payment receipt is archived in your Tunza.shop Billing dashboard.',
      details: [
        { label: 'Invoice Number', value: invoiceNumber },
        { label: 'Billed Store', value: ctx.storeName },
        { label: 'Method', value: payment.paymentMethod.replace('_', ' ').toUpperCase() },
        { label: 'Total Paid', value: formatMoney(payment.amount, payment.currency) },
      ],
    });
  }

  return {
    status: 'successful',
    txRef: resolvedTxRef,
    planId: normalizedPaymentPlanId,
    interval: payment.interval,
    currentPeriodEndMs: periodEndMs,
    deduplicated: false,
  };
}

export async function verifyAndApplyPayment(
  identity: AuthIdentity,
  input: { txRef?: unknown; transactionId?: unknown; cancelled?: unknown }
) {
  await enforceRateLimit(`verify_${identity.uid}`, 40, 10 * 60 * 1000);
  const txRef = typeof input.txRef === 'string' ? input.txRef.trim() : '';
  const transactionId =
    typeof input.transactionId === 'string' || typeof input.transactionId === 'number'
      ? String(input.transactionId).trim()
      : '';
  const cancelledHint = input.cancelled === true;

  if (!txRef && !transactionId) {
    throw new HttpsError('invalid-argument', 'Missing transaction reference.');
  }

  let existingPaySnap: FirebaseFirestore.DocumentSnapshot | null = null;
  if (txRef) {
    existingPaySnap = await db.doc(`payments/${txRef}`).get();
    if (!existingPaySnap.exists) {
      throw new HttpsError('not-found', 'Transaction reference not found.');
    }
    if (existingPaySnap.get('ownerUid') !== identity.uid) {
      throw new HttpsError('permission-denied', 'Unauthorized transaction reference.');
    }

    const currentPay = existingPaySnap.data() as BillingPaymentRecord;
    if (currentPay.status === 'successful') {
      const subSnap = await db.doc(`subscriptions/${currentPay.storeId}`).get();
      const subData = subSnap.exists ? (subSnap.data() as StoreSubscriptionRecord) : null;
      return {
        status: 'successful' as const,
        txRef,
        planId: normalizePlanId(currentPay.planId),
        interval: currentPay.interval,
        currentPeriodEndMs: subData?.currentPeriodEndMs,
        deduplicated: true,
      };
    }
  }

  const nowMs = Date.now();
  let verifiedTx: FlutterwaveVerifiedTx;
  try {
    verifiedTx = await verifyFlutterwaveTransaction({
      transactionId: transactionId || undefined,
      txRef: txRef || undefined,
    });
  } catch (err) {
    if (existingPaySnap?.exists && existingPaySnap.get('status') === 'pending') {
      const pData = existingPaySnap.data() as BillingPaymentRecord;
      const expiresAtMs =
        typeof pData.expiresAtMs === 'number' && pData.expiresAtMs > 0
          ? pData.expiresAtMs
          : (pData.createdAtMs || nowMs) + CHECKOUT_SESSION_TTL_MS;

      if (cancelledHint) {
        await existingPaySnap.ref.update({
          status: 'cancelled',
          failureReason: 'Payment was cancelled before completion.',
          verifiedAtMs: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return {
          status: 'cancelled' as const,
          txRef,
          message: 'Payment was cancelled before completion. No charge was confirmed.',
        };
      }

      if (nowMs >= expiresAtMs) {
        await existingPaySnap.ref.update({
          status: 'expired',
          failureReason: 'Payment session expired before Mobile Money confirmation.',
          verifiedAtMs: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return {
          status: 'expired' as const,
          txRef,
          message: 'This payment session expired before Mobile Money confirmation.',
        };
      }

      const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
      if (rawMsg.includes('no transaction was found')) {
        return {
          status: 'pending' as const,
          txRef,
          expiresAtMs,
          message: 'Waiting for you to authorize the Mobile Money request.',
        };
      }
    }
    throw err;
  }

  // Verify ownership after lookup if only transactionId was supplied
  if (verifiedTx.tx_ref) {
    const paySnap = await db.doc(`payments/${verifiedTx.tx_ref}`).get();
    if (paySnap.exists && paySnap.get('ownerUid') !== identity.uid) {
      throw new HttpsError('permission-denied', 'Unauthorized transaction.');
    }
  }

  return applyVerifiedTransaction({
    verifiedTx,
    expectedTxRef: txRef || verifiedTx.tx_ref,
    eventSource: 'verify_call',
    cancelledHint,
  });
}

export async function processWebhookEvent(
  rawBody: Record<string, unknown>,
  verifHashHeader: string | string[] | undefined
) {
  if (!verifyFlutterwaveWebhookSignature(verifHashHeader)) {
    throw new HttpsError('permission-denied', 'Invalid Flutterwave webhook signature.');
  }

  const eventName = String(rawBody.event || 'unknown').trim();
  const data =
    typeof rawBody.data === 'object' && rawBody.data !== null
      ? (rawBody.data as Record<string, unknown>)
      : {};
  const dataId = data.id ? String(data.id) : '';
  const dataTxRef = data.tx_ref ? String(data.tx_ref) : '';
  const dedupeId = `fw_${eventName}_${dataId || dataTxRef || Date.now()}`
    .replace(/[^a-zA-Z0-9_.-]/g, '_')
    .slice(0, 128);

  const eventRef = db.doc(`paymentEvents/${dedupeId}`);
  const alreadyProcessed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(eventRef);
    if (snap.exists && snap.get('status') === 'processed') {
      return true;
    }
    tx.set(
      eventRef,
      {
        id: dedupeId,
        provider: 'flutterwave',
        event: eventName,
        txRef: dataTxRef,
        flutterwaveTxId: dataId,
        status: 'processing',
        receivedAtMs: Date.now(),
        createdAt: snap.exists ? snap.get('createdAt') || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return false;
  });

  if (alreadyProcessed) {
    return { ok: true, deduplicated: true, eventId: dedupeId };
  }

  try {
    if (eventName === 'charge.completed' || eventName === 'charge.failed') {
      const verifiedTx = await verifyFlutterwaveTransaction({
        transactionId: dataId || undefined,
        txRef: dataTxRef || undefined,
      });

      const outcome = await applyVerifiedTransaction({
        verifiedTx,
        expectedTxRef: dataTxRef || verifiedTx.tx_ref,
        eventSource: 'webhook',
      });

      await eventRef.update({
        status: 'processed',
        outcome: outcome.status,
        processedAtMs: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { ok: true, deduplicated: false, outcome };
    }

    if (eventName === 'subscription.cancelled') {
      const flwSubId = dataId || (data.subscription_id ? String(data.subscription_id) : '');
      if (flwSubId) {
        const subSnap = await db
          .collection('subscriptions')
          .where('flutterwaveSubscriptionId', '==', flwSubId)
          .limit(1)
          .get();
        if (!subSnap.empty) {
          await subSnap.docs[0].ref.update({
            autoRenew: false,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
      await eventRef.update({
        status: 'processed',
        outcome: 'subscription_cancelled_synced',
        processedAtMs: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ok: true, deduplicated: false };
    }

    await eventRef.update({
      status: 'processed',
      outcome: 'ignored_event_type',
      processedAtMs: Date.now(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, deduplicated: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook processing failed';
    await eventRef.update({
      status: 'failed',
      errorMessage: msg.slice(0, 300),
      updatedAt: FieldValue.serverTimestamp(),
    });
    throw err;
  }
}

export async function manageSubscription(
  identity: AuthIdentity,
  input: {
    storeId: unknown;
    action: unknown;
    targetPlanId?: unknown;
  }
) {
  const storeId = safeId(input.storeId);
  const action = String(input.action ?? '').trim();
  await enforceRateLimit(`sub_manage_${identity.uid}`, 15, 10 * 60 * 1000);

  const ctx = await getStoreContext(storeId, identity.uid);
  const subRef = db.doc(`subscriptions/${storeId}`);
  const subSnap = await subRef.get();
  if (!subSnap.exists) {
    throw new HttpsError('not-found', 'No subscription record found for this store.');
  }

  const sub = subSnap.data() as StoreSubscriptionRecord;
  const nowMs = Date.now();

  if (action === 'cancel' || action === 'disable_auto_renew') {
    if (sub.flutterwaveSubscriptionId) {
      await cancelFlutterwaveSubscription(sub.flutterwaveSubscriptionId).catch((err) =>
        console.warn('Flutterwave cancel remote call note:', err)
      );
    }

    const patch: Record<string, unknown> = {
      autoRenew: false,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (action === 'cancel') {
      patch.cancelAtPeriodEnd = true;
      patch.canceledAtMs = nowMs;
      if (sub.status === 'active') {
        patch.status = 'canceled';
      }
    }

    await subRef.update(patch);

    if (action === 'cancel') {
      const recipientEmail = ctx.ownerEmail || identity.email;
      if (recipientEmail) {
        await sendBillingEmailIdempotent({
          dedupeKey: `sub_canceled_${storeId}_${sub.currentPeriodEndMs || nowMs}`,
          eventType: 'subscription_canceled',
          storeId,
          storeName: ctx.storeName,
          ownerUid: identity.uid,
          recipientEmail,
          subject: `Subscription canceled for ${ctx.storeName}`,
          headline: 'Automatic renewal canceled',
          summary:
            'Your paid features remain active until the end of your current billing period, after which your store safely returns to Free without losing any products or data.',
          details: [
            { label: 'Store', value: ctx.storeName },
            { label: 'Plan', value: normalizePlanId(sub.planId).toUpperCase() },
            {
              label: 'Paid Access Until',
              value: formatDate(sub.currentPeriodEndMs || sub.trialEndsAtMs || nowMs),
            },
          ],
        });
      }
    }

    return { ok: true, action };
  }

  if (action === 'schedule_downgrade') {
    const targetPlanId = normalizePlanId(String(input.targetPlanId ?? ''));
    if (!VALID_PLAN_IDS.includes(targetPlanId)) {
      throw new HttpsError('invalid-argument', 'Invalid downgrade plan.');
    }
    const currentPlanId = normalizePlanId(sub.planId);
    const order: Record<PlanId, number> = {
      free: 0,
      pro: 1,
    };
    if (order[targetPlanId] >= order[currentPlanId]) {
      throw new HttpsError(
        'invalid-argument',
        'Downgrade target must be lower than your current plan.'
      );
    }
    await subRef.update({
      scheduledDowngradePlanId: targetPlanId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, action, scheduledDowngradePlanId: targetPlanId };
  }

  if (action === 'cancel_scheduled_downgrade') {
    await subRef.update({
      scheduledDowngradePlanId: '',
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, action };
  }

  throw new HttpsError('invalid-argument', 'Unknown subscription management action.');
}

export async function manageStaff(
  identity: AuthIdentity,
  input: {
    storeId: unknown;
    action: unknown;
    email?: unknown;
    memberUid?: unknown;
  }
) {
  const storeId = safeId(input.storeId);
  const action = String(input.action ?? '').trim();
  const ctx = await getStoreContext(storeId, identity.uid);

  const subSnap = await db.doc(`subscriptions/${storeId}`).get();
  const plans = await ensureDefaultPlansSeeded();
  const sub = subSnap.exists ? (subSnap.data() as StoreSubscriptionRecord) : null;
  const effectivePlanId = sub ? computeEffectivePlanId(sub) : 'free';
  const maxStaff = plans[effectivePlanId]?.maxStaff ?? 1;

  if (action === 'invite') {
    if (maxStaff <= 1) {
      throw new HttpsError(
        'permission-denied',
        'Multiple staff accounts require the Pro plan.'
      );
    }
    const email = String(input.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) {
      throw new HttpsError('invalid-argument', 'Enter a valid staff account email.');
    }

    let userRecord;
    try {
      userRecord = await adminAuth.getUserByEmail(email);
    } catch {
      throw new HttpsError(
        'not-found',
        'That staff member must sign up on Tunza.shop first before being added.'
      );
    }

    if (userRecord.uid === identity.uid) {
      throw new HttpsError('invalid-argument', 'You are already the store owner.');
    }

    const existingMembers = await db
      .collection(`stores/${storeId}/members`)
      .where('status', '==', 'active')
      .get();

    const maxAdditionalStaff = Math.max(0, maxStaff - 1);
    if (existingMembers.size >= maxAdditionalStaff) {
      throw new HttpsError(
        'failed-precondition',
        `Your Pro plan includes up to ${maxStaff} team seats (owner + ${maxAdditionalStaff} staff).`
      );
    }

    await db.doc(`stores/${storeId}/members/${userRecord.uid}`).set({
      uid: userRecord.uid,
      storeId,
      ownerUid: ctx.ownerUid,
      email: userRecord.email || email,
      name: userRecord.displayName || email.split('@')[0],
      role: 'staff',
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, memberUid: userRecord.uid, email: userRecord.email || email };
  }

  if (action === 'remove') {
    const memberUid = safeId(input.memberUid);
    await db.doc(`stores/${storeId}/members/${memberUid}`).delete();
    return { ok: true, memberUid };
  }

  throw new HttpsError('invalid-argument', 'Invalid staff action.');
}

export async function adminBillingAction(
  adminIdentity: AuthIdentity,
  input: {
    action: unknown;
    plan?: unknown;
    storeId?: unknown;
    planId?: unknown;
    status?: unknown;
    interval?: unknown;
    extendDays?: unknown;
    reason?: unknown;
    txRef?: unknown;
    refundAmount?: unknown;
    revokeSubscription?: unknown;
  }
) {
  const action = String(input.action ?? '').trim();
  const nowMs = Date.now();

  if (action === 'upsert_plan') {
    const rawPlan = input.plan as Partial<BillingPlan> | undefined;
    const planId = String(rawPlan?.id ?? '').trim() as PlanId;
    if (!VALID_PLAN_IDS.includes(planId)) {
      throw new HttpsError('invalid-argument', 'Invalid plan ID.');
    }

    const cleanPricing: PlanCountryPricingMap = {};
    for (const country of VALID_COUNTRIES) {
      const cMap = rawPlan?.pricing?.[country];
      if (!cMap) continue;
      cleanPricing[country] = {};
      for (const curr of VALID_CURRENCIES) {
        const entry = cMap[curr];
        if (!entry) continue;
        const monthly = Math.max(0, Math.round(Number(entry.monthly ?? 0)));
        const yearly = Math.max(0, Math.round(Number(entry.yearly ?? 0)));
        if (Number.isFinite(monthly) && Number.isFinite(yearly)) {
          cleanPricing[country]![curr] = { monthly, yearly };
        }
      }
    }

    const fallback = DEFAULT_PLANS[planId];
    const parsedMaxProducts = Number(rawPlan?.maxProducts ?? fallback.maxProducts);
    const nextPlan: BillingPlan = {
      id: planId,
      name: String(rawPlan?.name ?? fallback.name).trim().slice(0, 60) || fallback.name,
      tagline: String(rawPlan?.tagline ?? fallback.tagline).trim().slice(0, 180),
      sortOrder: Number.isFinite(Number(rawPlan?.sortOrder))
        ? Number(rawPlan?.sortOrder)
        : fallback.sortOrder,
      active: rawPlan?.active !== false,
      highlighted: Boolean(rawPlan?.highlighted),
      maxProducts:
        parsedMaxProducts < 0
          ? -1
          : Math.max(1, Math.round(Number.isFinite(parsedMaxProducts) ? parsedMaxProducts : 10)),
      maxStores: Math.max(1, Math.round(Number(rawPlan?.maxStores ?? fallback.maxStores))),
      maxStaff: Math.max(1, Math.round(Number(rawPlan?.maxStaff ?? fallback.maxStaff))),
      storageLimitMb: Math.max(10, Math.round(Number(rawPlan?.storageLimitMb ?? fallback.storageLimitMb))),
      analyticsDays: Math.max(1, Math.round(Number(rawPlan?.analyticsDays ?? fallback.analyticsDays))),
      customBranding: Boolean(rawPlan?.customBranding),
      customCategories: Boolean(rawPlan?.customCategories),
      sharingTools: Boolean(rawPlan?.sharingTools),
      promoFeatures: Boolean(rawPlan?.promoFeatures),
      customDomain: Boolean(rawPlan?.customDomain),
      supportLevel: String(rawPlan?.supportLevel ?? fallback.supportLevel).trim().slice(0, 80),
      features: Array.isArray(rawPlan?.features)
        ? rawPlan!.features.map((f) => String(f).trim()).filter(Boolean).slice(0, 12)
        : fallback.features,
      pricing: Object.keys(cleanPricing).length > 0 ? cleanPricing : fallback.pricing,
    };

    await db.doc(`plans/${planId}`).set({
      ...nextPlan,
      updatedAt: FieldValue.serverTimestamp(),
    });

    // Sync limits on existing subscriptions currently on this effective plan
    const activeSubs = await db
      .collection('subscriptions')
      .where('effectivePlanId', '==', planId)
      .get();
    if (!activeSubs.empty) {
      const batch = db.batch();
      const ents = extractEntitlements(nextPlan);
      for (const sDoc of activeSubs.docs) {
        batch.update(sDoc.ref, {
          maxProductsLimit: nextPlan.maxProducts,
          entitlements: ents,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const logId = `audit_plan_${planId}_${nowMs}`;
    await db.doc(`billingAuditLogs/${logId}`).set({
      id: logId,
      action: 'upsert_plan',
      targetType: 'plan',
      targetId: planId,
      adminUid: adminIdentity.uid,
      adminEmail: adminIdentity.email,
      reason: String(input.reason ?? 'Updated plan configuration & country pricing').slice(0, 300),
      createdAtMs: nowMs,
      createdAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, planId };
  }

  if (action === 'adjust_subscription') {
    const storeId = safeId(input.storeId);
    const reason = String(input.reason ?? '').trim();
    if (reason.length < 5) {
      throw new HttpsError(
        'invalid-argument',
        'A detailed audit reason (minimum 5 characters) is required for manual subscription overrides.'
      );
    }

    const planId = String(input.planId ?? '').trim() as PlanId;
    const status = String(input.status ?? '').trim() as SubscriptionStatus;
    const interval = String(input.interval ?? 'monthly').trim() as BillingInterval;
    if (!VALID_PLAN_IDS.includes(planId)) {
      throw new HttpsError('invalid-argument', 'Invalid plan ID.');
    }

    const plans = await ensureDefaultPlansSeeded();
    const ctx = await getStoreContext(storeId);
    const extendDays = Math.max(0, Math.min(730, Math.round(Number(input.extendDays ?? 30))));

    const subRef = db.doc(`subscriptions/${storeId}`);
    const prevSnap = await subRef.get();
    const prevData = prevSnap.exists ? prevSnap.data() : null;

    const currentPeriodEndMs =
      status === 'expired' || status === 'suspended' || planId === 'free'
        ? nowMs
        : nowMs + extendDays * 24 * 60 * 60 * 1000;

    const effectivePlanId = computeEffectivePlanId(
      {
        planId,
        status,
        trialEndsAtMs: status === 'trialing' ? currentPeriodEndMs : undefined,
        currentPeriodEndMs,
        gracePeriodEndsAtMs: status === 'grace_period' ? currentPeriodEndMs : undefined,
      },
      nowMs
    );
    const effectivePlan = plans[effectivePlanId] || plans.free;

    const nextSub: StoreSubscriptionRecord = {
      storeId,
      ownerUid: ctx.ownerUid,
      planId,
      effectivePlanId,
      status,
      interval: interval === 'yearly' ? 'yearly' : 'monthly',
      country: (prevData?.country as CountryCode) || ctx.country,
      currency:
        (prevData?.currency as CurrencyCode) ||
        COUNTRY_CATALOG[ctx.country].defaultCurrency,
      autoRenew: Boolean(prevData?.autoRenew && status === 'active'),
      cancelAtPeriodEnd: status === 'canceled',
      scheduledDowngradePlanId: '',
      maxProductsLimit: effectivePlan.maxProducts,
      entitlements: extractEntitlements(effectivePlan),
      currentPeriodStartMs: nowMs,
      currentPeriodEndMs,
      ...(status === 'trialing' ? { trialEndsAtMs: currentPeriodEndMs } : {}),
      ...(status === 'grace_period' ? { gracePeriodEndsAtMs: currentPeriodEndMs } : {}),
      ...(status === 'suspended' ? { suspendedReason: reason } : {}),
    };

    await subRef.set(
      {
        ...nextSub,
        createdAt: prevSnap.exists ? prevSnap.get('createdAt') || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    const logId = `audit_sub_${storeId}_${nowMs}_${randomBytes(2).toString('hex')}`;
    await db.doc(`billingAuditLogs/${logId}`).set({
      id: logId,
      action: 'adjust_subscription',
      targetType: 'subscription',
      targetId: storeId,
      storeName: ctx.storeName,
      adminUid: adminIdentity.uid,
      adminEmail: adminIdentity.email,
      reason: reason.slice(0, 300),
      previousStatus: prevData?.status || 'none',
      previousPlanId: normalizePlanId(prevData?.planId || 'free'),
      newStatus: status,
      newPlanId: planId,
      effectivePlanId,
      createdAtMs: nowMs,
      createdAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, storeId, effectivePlanId, status };
  }

  if (action === 'refund_payment') {
    const txRef = safeId(input.txRef);
    const reason = String(input.reason ?? '').trim();
    if (reason.length < 5) {
      throw new HttpsError('invalid-argument', 'A refund reason (min 5 chars) is required.');
    }

    const payRef = db.doc(`payments/${txRef}`);
    const paySnap = await payRef.get();
    if (!paySnap.exists) {
      throw new HttpsError('not-found', 'Payment record not found.');
    }
    const payment = paySnap.data() as BillingPaymentRecord;
    if (payment.status !== 'successful') {
      throw new HttpsError(
        'failed-precondition',
        'Only successful verified payments can be refunded.'
      );
    }
    if (!payment.flutterwaveTxId) {
      throw new HttpsError(
        'failed-precondition',
        'Missing Flutterwave transaction ID for refund.'
      );
    }

    const reqAmount = Number(input.refundAmount ?? payment.amount);
    const refundAmount =
      Number.isFinite(reqAmount) && reqAmount > 0 && reqAmount <= payment.amount
        ? Math.round(reqAmount)
        : payment.amount;

    const refundRes = await refundFlutterwaveTransaction({
      transactionId: payment.flutterwaveTxId,
      amount: refundAmount,
      comments: reason,
    });

    const isFull = refundAmount >= payment.amount;
    await payRef.update({
      status: isFull ? 'refunded' : 'partially_refunded',
      refundedAmount: refundAmount,
      refundReason: reason.slice(0, 300),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (input.revokeSubscription === true) {
      const plans = await ensureDefaultPlansSeeded();
      await db.doc(`subscriptions/${payment.storeId}`).set(
        {
          planId: 'free',
          effectivePlanId: 'free',
          status: 'canceled',
          autoRenew: false,
          maxProductsLimit: plans.free.maxProducts,
          entitlements: extractEntitlements(plans.free),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    const logId = `audit_refund_${txRef}_${nowMs}`;
    await db.doc(`billingAuditLogs/${logId}`).set({
      id: logId,
      action: 'refund_payment',
      targetType: 'payment',
      targetId: txRef,
      storeId: payment.storeId,
      adminUid: adminIdentity.uid,
      adminEmail: adminIdentity.email,
      reason: reason.slice(0, 300),
      refundAmount,
      currency: payment.currency,
      flutterwaveRefundId: refundRes.id || '',
      createdAtMs: nowMs,
      createdAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, txRef, status: isFull ? 'refunded' : 'partially_refunded', refundAmount };
  }

  throw new HttpsError('invalid-argument', 'Unknown admin billing action.');
}

export async function runSubscriptionLifecycleSweep(nowMs = Date.now()): Promise<{
  checked: number;
  expiredToFree: number;
  downgraded: number;
  enteredGrace: number;
  remindersSent: number;
}> {
  const plans = await ensureDefaultPlansSeeded();
  const freePlan = plans.free;
  const freeEntitlements = extractEntitlements(freePlan);

  const subSnaps = await db
    .collection('subscriptions')
    .where('status', 'in', ['trialing', 'active', 'canceled', 'grace_period', 'past_due'])
    .get();

  let expiredToFree = 0;
  let downgraded = 0;
  let enteredGrace = 0;
  let remindersSent = 0;

  for (const docSnap of subSnaps.docs) {
    const sub = docSnap.data() as StoreSubscriptionRecord;
    const ctx = await getStoreContext(sub.storeId).catch(() => null);
    if (!ctx) continue;

    // 1. Legacy trialing check (if any legacy trial records exist)
    if (sub.status === 'trialing' && sub.trialEndsAtMs) {
      if (nowMs >= sub.trialEndsAtMs) {
        await docSnap.ref.update({
          planId: 'free',
          effectivePlanId: 'free',
          status: 'expired',
          maxProductsLimit: freePlan.maxProducts,
          entitlements: freeEntitlements,
          updatedAt: FieldValue.serverTimestamp(),
        });
        expiredToFree += 1;

        if (ctx.ownerEmail) {
          await sendBillingEmailIdempotent({
            dedupeKey: `trial_expired_${sub.storeId}_${sub.trialEndsAtMs}`,
            eventType: 'subscription_expired',
            storeId: sub.storeId,
            storeName: ctx.storeName,
            ownerUid: sub.ownerUid,
            recipientEmail: ctx.ownerEmail,
            subject: `Your Pro access for ${ctx.storeName} has ended`,
            headline: 'Access ended — store moved to Free',
            summary:
              'All of your products and store data remain safely preserved. Upgrade to Pro anytime to restore unlimited products and premium features.',
            details: [
              { label: 'Store', value: ctx.storeName },
              { label: 'Current Plan', value: 'Free (10 products)' },
            ],
          });
        }
        continue;
      }

      const msLeft = sub.trialEndsAtMs - nowMs;
      if (msLeft <= 48 * 60 * 60 * 1000 && ctx.ownerEmail) {
        const res = await sendBillingEmailIdempotent({
          dedupeKey: `trial_ending_${sub.storeId}_${sub.trialEndsAtMs}`,
          eventType: 'trial_ending_soon',
          storeId: sub.storeId,
          storeName: ctx.storeName,
          ownerUid: sub.ownerUid,
          recipientEmail: ctx.ownerEmail,
          subject: `2 days left on your Pro preview for ${ctx.storeName}`,
          headline: 'Your Pro preview ends soon',
          summary:
            'Upgrade to Pro in your Billing dashboard to keep unlimited products, custom customization, and store analytics without interruption.',
          details: [
            { label: 'Store', value: ctx.storeName },
            { label: 'Ends', value: formatDate(sub.trialEndsAtMs) },
          ],
        });
        if (res.sent) remindersSent += 1;
      }
      continue;
    }

    // 2. Grace period / past_due -> 3-day expiry check
    if (sub.status === 'grace_period' || sub.status === 'past_due') {
      if (sub.gracePeriodEndsAtMs && nowMs >= sub.gracePeriodEndsAtMs) {
        await docSnap.ref.update({
          planId: 'free',
          effectivePlanId: 'free',
          status: 'expired',
          autoRenew: false,
          maxProductsLimit: freePlan.maxProducts,
          entitlements: freeEntitlements,
          updatedAt: FieldValue.serverTimestamp(),
        });
        expiredToFree += 1;

        if (ctx.ownerEmail) {
          await sendBillingEmailIdempotent({
            dedupeKey: `grace_expired_${sub.storeId}_${sub.gracePeriodEndsAtMs}`,
            eventType: 'subscription_expired',
            storeId: sub.storeId,
            storeName: ctx.storeName,
            ownerUid: sub.ownerUid,
            recipientEmail: ctx.ownerEmail,
            subject: `Subscription expired for ${ctx.storeName}`,
            headline: 'Grace period ended — reverted to Free',
            summary:
              'Your subscription was not renewed within the 3-day grace window. None of your store products were deleted; renew anytime to reactivate.',
            details: [
              { label: 'Store', value: ctx.storeName },
              { label: 'Current Plan', value: 'Free' },
            ],
          });
        }
      }
      continue;
    }

    // 3. Active or canceled subscription period end transitions
    if ((sub.status === 'active' || sub.status === 'canceled') && sub.currentPeriodEndMs) {
      const msUntilEnd = sub.currentPeriodEndMs - nowMs;

      // Send manual renewal reminder 72h prior for Mobile Money / non-auto-renew subscriptions
      if (
        sub.status === 'active' &&
        !sub.cancelAtPeriodEnd &&
        !sub.autoRenew &&
        msUntilEnd > 0 &&
        msUntilEnd <= 72 * 60 * 60 * 1000 &&
        ctx.ownerEmail
      ) {
        const res = await sendBillingEmailIdempotent({
          dedupeKey: `renewal_reminder_${sub.storeId}_${sub.currentPeriodEndMs}`,
          eventType: 'renewal_reminder',
          storeId: sub.storeId,
          storeName: ctx.storeName,
          ownerUid: sub.ownerUid,
          recipientEmail: ctx.ownerEmail,
          subject: `Renewal due soon for ${ctx.storeName}`,
          headline: 'Subscription renewal reminder',
          summary:
            'Because Mobile Money requires your explicit authorization, please complete your renewal checkout in the Billing dashboard before expiry.',
          details: [
            { label: 'Store', value: ctx.storeName },
            { label: 'Plan', value: sub.planId.toUpperCase() },
            { label: 'Renewal Date', value: formatDate(sub.currentPeriodEndMs) },
          ],
        });
        if (res.sent) remindersSent += 1;
      }

      if (nowMs >= sub.currentPeriodEndMs) {
        if (sub.cancelAtPeriodEnd || sub.status === 'canceled') {
          await docSnap.ref.update({
            planId: 'free',
            effectivePlanId: 'free',
            status: 'expired',
            autoRenew: false,
            scheduledDowngradePlanId: '',
            maxProductsLimit: freePlan.maxProducts,
            entitlements: freeEntitlements,
            updatedAt: FieldValue.serverTimestamp(),
          });
          expiredToFree += 1;
          continue;
        }

        if (sub.scheduledDowngradePlanId) {
          const targetId = sub.scheduledDowngradePlanId as PlanId;
          const targetPlan = plans[targetId] || freePlan;
          if (targetId === 'free') {
            await docSnap.ref.update({
              planId: 'free',
              effectivePlanId: 'free',
              status: 'expired',
              autoRenew: false,
              scheduledDowngradePlanId: '',
              maxProductsLimit: freePlan.maxProducts,
              entitlements: freeEntitlements,
              updatedAt: FieldValue.serverTimestamp(),
            });
            downgraded += 1;
            continue;
          }
          // Scheduled downgrade to lower paid tier (moves to grace_period until payment if manual MoMo, or applies plan on next charge)
          await docSnap.ref.update({
            planId: targetId,
            effectivePlanId: targetId,
            status: 'grace_period',
            gracePeriodEndsAtMs: nowMs + GRACE_PERIOD_MS,
            scheduledDowngradePlanId: '',
            maxProductsLimit: targetPlan.maxProducts,
            entitlements: extractEntitlements(targetPlan),
            updatedAt: FieldValue.serverTimestamp(),
          });
          downgraded += 1;
          continue;
        }

        // Regular period end without verified renewal payment -> 3-day grace period
        await docSnap.ref.update({
          status: 'grace_period',
          gracePeriodEndsAtMs: nowMs + GRACE_PERIOD_MS,
          updatedAt: FieldValue.serverTimestamp(),
        });
        enteredGrace += 1;
      }
    }
  }

  // Expire stale pending payment sessions past their expiry window
  const pendingPays = await db
    .collection('payments')
    .where('status', '==', 'pending')
    .limit(100)
    .get();
  for (const pDoc of pendingPays.docs) {
    const pData = pDoc.data() as BillingPaymentRecord;
    const createdMs =
      typeof pData.createdAtMs === 'number' && pData.createdAtMs > 0
        ? pData.createdAtMs
        : pDoc.createTime
          ? pDoc.createTime.toMillis()
          : 0;
    const expiryMs =
      typeof pData.expiresAtMs === 'number' && pData.expiresAtMs > 0
        ? pData.expiresAtMs
        : createdMs > 0
          ? createdMs + PENDING_PAYMENT_EXPIRY_MS
          : 0;
    if (expiryMs > 0 && nowMs >= expiryMs) {
      await pDoc.ref.update({
        status: 'expired',
        failureReason: 'Payment session expired without confirmation.',
        verifiedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }

  return {
    checked: subSnaps.size,
    expiredToFree,
    downgraded,
    enteredGrace,
    remindersSent,
  };
}
