import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import { DEFAULT_PLANS, normalizePlanId } from './billingConfig';
import {
  BillingAuditLogRecord,
  BillingCountryCode,
  BillingCurrencyCode,
  BillingCustomerRecord,
  BillingInterval,
  BillingInvoiceRecord,
  BillingPaymentRecord,
  BillingPlan,
  PaymentEventRecord,
  PaymentMethodId,
  PlanId,
  StoreMemberRecord,
  StoreSubscriptionRecord,
  SubscriptionStatus,
  TrialEligibilityRecord,
} from '../types/tunza';

function normalizeSubRecord(raw: StoreSubscriptionRecord): StoreSubscriptionRecord {
  return {
    ...raw,
    planId: normalizePlanId(raw.planId),
    effectivePlanId: normalizePlanId(raw.effectivePlanId),
    scheduledDowngradePlanId: raw.scheduledDowngradePlanId
      ? normalizePlanId(raw.scheduledDowngradePlanId)
      : '',
  };
}

function normalizePaymentRecord(raw: BillingPaymentRecord): BillingPaymentRecord {
  return {
    ...raw,
    planId: normalizePlanId(raw.planId),
  };
}

function normalizeInvoiceRecord(raw: BillingInvoiceRecord): BillingInvoiceRecord {
  return {
    ...raw,
    planId: normalizePlanId(raw.planId),
  };
}

export function subscribeToBillingPlans(
  onData: (plansMap: Record<PlanId, BillingPlan>, plansList: BillingPlan[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'plans'),
    (snap) => {
      const merged: Record<PlanId, BillingPlan> = {
        free: { ...DEFAULT_PLANS.free },
        pro: { ...DEFAULT_PLANS.pro },
      };

      for (const docSnap of snap.docs) {
        const rawId = docSnap.id;
        if (rawId === 'free' || rawId === 'pro') {
          const id: PlanId = rawId;
          const d = docSnap.data() as Partial<BillingPlan>;
          merged[id] = {
            ...merged[id],
            ...d,
            id,
            pricing: d.pricing ?? merged[id].pricing,
            features: Array.isArray(d.features) ? d.features : merged[id].features,
          };
        }
      }

      const list = (['free', 'pro'] as PlanId[])
        .map((id) => merged[id])
        .sort((a, b) => a.sortOrder - b.sortOrder);

      onData(merged, list);
    },
    () => {
      const list = (['free', 'pro'] as PlanId[]).map((id) => DEFAULT_PLANS[id]);
      onData({ ...DEFAULT_PLANS }, list);
    }
  );
}

export function subscribeToStoreSubscription(
  storeId: string,
  onData: (sub: StoreSubscriptionRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'subscriptions', storeId),
    (snap) => {
      onData(
        snap.exists() ? normalizeSubRecord(snap.data() as StoreSubscriptionRecord) : null
      );
    },
    () => onData(null)
  );
}

export function subscribeToTrialEligibility(
  ownerUid: string,
  onData: (trial: TrialEligibilityRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'trialEligibility', ownerUid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as TrialEligibilityRecord) : null);
    },
    () => onData(null)
  );
}

export function subscribeToBillingCustomer(
  ownerUid: string,
  onData: (customer: BillingCustomerRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'billingCustomers', ownerUid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as BillingCustomerRecord) : null);
    },
    () => onData(null)
  );
}

export function subscribeToOwnerPayments(
  ownerUid: string,
  onData: (payments: BillingPaymentRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'payments'), where('ownerUid', '==', ownerUid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizePaymentRecord(d.data() as BillingPaymentRecord))
        .sort((a, b) => (b.verifiedAtMs || 0) - (a.verifiedAtMs || 0));
      onData(rows);
    },
    () => onData([])
  );
}

export function subscribeToOwnerInvoices(
  ownerUid: string,
  onData: (invoices: BillingInvoiceRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'invoices'), where('ownerUid', '==', ownerUid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizeInvoiceRecord(d.data() as BillingInvoiceRecord))
        .sort((a, b) => (b.issuedAtMs || 0) - (a.issuedAtMs || 0));
      onData(rows);
    },
    () => onData([])
  );
}

export function subscribeToStoreMembers(
  storeId: string,
  ownerUid: string,
  onData: (members: StoreMemberRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'stores', storeId, 'members'),
    where('ownerUid', '==', ownerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as StoreMemberRecord));
    },
    () => onData([])
  );
}

export function subscribeToAdminBillingOverview(callbacks: {
  onSubscriptions: (subs: StoreSubscriptionRecord[]) => void;
  onPayments: (payments: BillingPaymentRecord[]) => void;
  onInvoices: (invoices: BillingInvoiceRecord[]) => void;
  onAuditLogs: (logs: BillingAuditLogRecord[]) => void;
  onPaymentEvents: (events: PaymentEventRecord[]) => void;
}): () => void {
  const u1 = onSnapshot(
    collection(db, 'subscriptions'),
    (snap) => {
      callbacks.onSubscriptions(
        snap.docs.map((d) => normalizeSubRecord(d.data() as StoreSubscriptionRecord))
      );
    },
    () => callbacks.onSubscriptions([])
  );

  const u2 = onSnapshot(
    collection(db, 'payments'),
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizePaymentRecord(d.data() as BillingPaymentRecord))
        .sort((a, b) => (b.verifiedAtMs || 0) - (a.verifiedAtMs || 0));
      callbacks.onPayments(rows);
    },
    () => callbacks.onPayments([])
  );

  const u3 = onSnapshot(
    collection(db, 'invoices'),
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizeInvoiceRecord(d.data() as BillingInvoiceRecord))
        .sort((a, b) => (b.issuedAtMs || 0) - (a.issuedAtMs || 0));
      callbacks.onInvoices(rows);
    },
    () => callbacks.onInvoices([])
  );

  const u4 = onSnapshot(
    collection(db, 'billingAuditLogs'),
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as BillingAuditLogRecord)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callbacks.onAuditLogs(rows);
    },
    () => callbacks.onAuditLogs([])
  );

  const u5 = onSnapshot(
    collection(db, 'paymentEvents'),
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as PaymentEventRecord)
        .sort((a, b) => (b.receivedAtMs || 0) - (a.receivedAtMs || 0));
      callbacks.onPaymentEvents(rows);
    },
    () => callbacks.onPaymentEvents([])
  );

  return () => {
    u1();
    u2();
    u3();
    u4();
    u5();
  };
}

// --- Cloud Function Callables ---

export async function seedBillingPlansRemote(): Promise<void> {
  const fn = httpsCallable<Record<string, never>, { ok: boolean }>(
    functions,
    'billingSeedPlans'
  );
  await fn({});
}

export async function initiateBillingCheckoutRemote(input: {
  storeId: string;
  planId: Exclude<PlanId, 'free'>;
  interval: BillingInterval;
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  paymentMethod: PaymentMethodId;
  autoRenewRequested: boolean;
  phoneNumber?: string;
  redirectUrl: string;
  idempotencyKey?: string;
  replacePending?: boolean;
}): Promise<{
  ok: boolean;
  txRef: string;
  checkoutUrl: string;
  amount: number;
  currency: BillingCurrencyCode;
  planId?: PlanId;
  interval?: BillingInterval;
  expiresAtMs?: number;
  deduplicated?: boolean;
}> {
  const fn = httpsCallable<
    typeof input,
    {
      ok: boolean;
      txRef: string;
      checkoutUrl: string;
      amount: number;
      currency: BillingCurrencyCode;
      planId?: PlanId;
      interval?: BillingInterval;
      expiresAtMs?: number;
      deduplicated?: boolean;
    }
  >(functions, 'billingInitiateCheckout');
  const res = await fn(input);
  return res.data;
}

export async function verifyBillingPaymentRemote(input: {
  txRef?: string;
  transactionId?: string;
  cancelled?: boolean;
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
  const fn = httpsCallable<
    typeof input,
    {
      status: 'successful' | 'failed' | 'cancelled' | 'pending' | 'expired';
      txRef: string;
      planId?: PlanId;
      interval?: BillingInterval;
      currentPeriodEndMs?: number;
      expiresAtMs?: number;
      deduplicated?: boolean;
      message?: string;
    }
  >(functions, 'billingVerifyPayment');
  const res = await fn(input);
  return res.data;
}

export async function manageStoreSubscriptionRemote(input: {
  storeId: string;
  action: 'cancel' | 'disable_auto_renew' | 'schedule_downgrade' | 'cancel_scheduled_downgrade';
  targetPlanId?: PlanId;
}): Promise<{ ok: boolean }> {
  const fn = httpsCallable<typeof input, { ok: boolean }>(
    functions,
    'billingManageSubscription'
  );
  const res = await fn(input);
  return res.data;
}

export async function manageStoreStaffRemote(input: {
  storeId: string;
  action: 'invite' | 'remove';
  email?: string;
  memberUid?: string;
}): Promise<{ ok: boolean }> {
  const fn = httpsCallable<typeof input, { ok: boolean }>(
    functions,
    'billingManageStaff'
  );
  const res = await fn(input);
  return res.data;
}

export async function adminUpsertPlanRemote(
  plan: BillingPlan,
  reason?: string
): Promise<{ ok: boolean }> {
  const fn = httpsCallable<
    { action: 'upsert_plan'; plan: BillingPlan; reason?: string },
    { ok: boolean }
  >(functions, 'billingAdminAction');
  const res = await fn({ action: 'upsert_plan', plan, reason });
  return res.data;
}

export async function adminAdjustSubscriptionRemote(input: {
  storeId: string;
  planId: PlanId;
  status: SubscriptionStatus;
  interval: BillingInterval;
  extendDays: number;
  reason: string;
}): Promise<{ ok: boolean }> {
  const fn = httpsCallable<
    { action: 'adjust_subscription' } & typeof input,
    { ok: boolean }
  >(functions, 'billingAdminAction');
  const res = await fn({ action: 'adjust_subscription', ...input });
  return res.data;
}

export async function adminRefundPaymentRemote(input: {
  txRef: string;
  refundAmount?: number;
  reason: string;
  revokeSubscription?: boolean;
}): Promise<{ ok: boolean; status: string; refundAmount: number }> {
  const fn = httpsCallable<
    { action: 'refund_payment' } & typeof input,
    { ok: boolean; status: string; refundAmount: number }
  >(functions, 'billingAdminAction');
  const res = await fn({ action: 'refund_payment', ...input });
  return res.data;
}

export function downloadInvoiceReceipt(invoice: BillingInvoiceRecord): void {
  const issuedDate = new Date(invoice.issuedAtMs).toISOString().slice(0, 10);
  const startStr = new Date(invoice.periodStartMs).toISOString().slice(0, 10);
  const endStr = new Date(invoice.periodEndMs).toISOString().slice(0, 10);

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tunza.shop Receipt ${invoice.invoiceNumber}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111; background: #fff; margin: 40px auto; max-width: 680px; padding: 0 20px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .meta { text-align: right; font-size: 13px; color: #555; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; }
    th, td { padding: 12px 0; border-bottom: 1px solid #e5e7eb; text-align: left; font-size: 14px; }
    th { color: #6b7280; font-weight: 500; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
    .right { text-align: right; }
    .total { font-size: 18px; font-weight: 700; }
    .foot { margin-top: 36px; font-size: 12px; color: #6b7280; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="brand">Tunza.shop</div>
      <div style="font-size:13px;color:#555;margin-top:4px;">Official Subscription Receipt</div>
    </div>
    <div class="meta">
      <div><strong>${invoice.invoiceNumber}</strong></div>
      <div>Issued: ${issuedDate}</div>
      <div>Status: ${invoice.status.toUpperCase()}</div>
    </div>
  </div>
  <div style="font-size:14px;line-height:1.6;">
    <div><strong>Billed Store:</strong> ${invoice.storeName}</div>
    <div><strong>Account Email:</strong> ${invoice.ownerEmail}</div>
    <div><strong>Transaction Ref:</strong> ${invoice.txRef}</div>
    <div><strong>Payment Method:</strong> ${invoice.paymentMethod.replace(/_/g, ' ').toUpperCase()}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Billing Period</th>
        <th class="right">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Tunza.shop ${invoice.planName} Plan (${invoice.interval})</td>
        <td>${startStr} &ndash; ${endStr}</td>
        <td class="right">${invoice.currency} ${invoice.amount.toLocaleString('en-US')}</td>
      </tr>
      <tr>
        <td colspan="2" class="total">Total Paid</td>
        <td class="right total">${invoice.currency} ${invoice.amount.toLocaleString('en-US')}</td>
      </tr>
    </tbody>
  </table>
  <div class="foot">Tunza.shop Merchant Billing &middot; Verified via Flutterwave</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${invoice.invoiceNumber}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
