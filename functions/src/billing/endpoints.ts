import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { assertAdmin, requireAuth } from './db.js';
import {
  adminBillingAction,
  ensureDefaultPlansSeeded,
  initiateCheckout,
  manageStaff,
  manageSubscription,
  processWebhookEvent,
  runSubscriptionLifecycleSweep,
  startFreeTrial,
  verifyAndApplyPayment,
} from './processor.js';

const FUNCTION_OPTIONS = {
  region: 'us-central1',
  cors: true,
};

export const billingSeedPlans = onCall(FUNCTION_OPTIONS, async (request) => {
  requireAuth(request.auth);
  const plans = await ensureDefaultPlansSeeded();
  return { ok: true, count: Object.keys(plans).length };
});

export const billingStartTrial = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return startFreeTrial(identity, data.storeId);
});

export const billingInitiateCheckout = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return initiateCheckout(identity, {
    storeId: data.storeId,
    planId: data.planId,
    interval: data.interval,
    country: data.country,
    currency: data.currency,
    paymentMethod: data.paymentMethod,
    autoRenewRequested: data.autoRenewRequested,
    phoneNumber: data.phoneNumber,
    redirectUrl: data.redirectUrl,
    idempotencyKey: data.idempotencyKey,
    replacePending: data.replacePending,
  });
});

export const billingVerifyPayment = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return verifyAndApplyPayment(identity, {
    txRef: data.txRef,
    transactionId: data.transactionId,
    cancelled: data.cancelled,
  });
});

export const billingManageSubscription = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return manageSubscription(identity, {
    storeId: data.storeId,
    action: data.action,
    targetPlanId: data.targetPlanId,
  });
});

export const billingManageStaff = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return manageStaff(identity, {
    storeId: data.storeId,
    action: data.action,
    email: data.email,
    memberUid: data.memberUid,
  });
});

export const billingAdminAction = onCall(FUNCTION_OPTIONS, async (request) => {
  const adminIdentity = await assertAdmin(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  return adminBillingAction(adminIdentity, {
    action: data.action,
    plan: data.plan,
    storeId: data.storeId,
    planId: data.planId,
    status: data.status,
    interval: data.interval,
    extendDays: data.extendDays,
    reason: data.reason,
    txRef: data.txRef,
    refundAmount: data.refundAmount,
    revokeSubscription: data.revokeSubscription,
  });
});

export const flutterwaveWebhook = onRequest(
  {
    region: 'us-central1',
    cors: false,
    maxInstances: 20,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const verifHash = req.headers['verif-hash'];
    const body =
      typeof req.body === 'object' && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};

    try {
      const result = await processWebhookEvent(body, verifHash);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof HttpsError && err.code === 'permission-denied') {
        res.status(401).json({ error: 'Unauthorized webhook signature' });
        return;
      }
      console.error('flutterwaveWebhook error:', err);
      res.status(500).json({ error: 'Webhook processing error' });
    }
  }
);

export const billingLifecycleCron = onSchedule(
  {
    region: 'us-central1',
    schedule: 'every 6 hours',
  },
  async () => {
    const summary = await runSubscriptionLifecycleSweep(Date.now());
    console.log('billingLifecycleCron completed:', summary);
  }
);
