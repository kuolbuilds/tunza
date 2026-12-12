import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AdminStore,
  BillingAuditLogRecord,
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPaymentRecord,
  BillingPlan,
  PaymentEventRecord,
  PlanId,
  StoreSubscriptionRecord,
  SubscriptionStatus,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  formatBillingDate,
  formatBillingMoney,
} from '../../lib/billingConfig';
import {
  adminAdjustSubscriptionRemote,
  adminRefundPaymentRemote,
  adminUpsertPlanRemote,
  seedBillingPlansRemote,
  subscribeToAdminBillingOverview,
  subscribeToBillingPlans,
} from '../../lib/tunzaBilling';

interface AdminBillingSectionProps {
  stores: AdminStore[];
}

type BillingAdminTab = 'customers' | 'transactions' | 'plans' | 'logs';

export function AdminBillingSection({ stores }: AdminBillingSectionProps) {
  const [subTab, setSubTab] = useState<BillingAdminTab>('customers');
  const [plansList, setPlansList] = useState<BillingPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<StoreSubscriptionRecord[]>([]);
  const [payments, setPayments] = useState<BillingPaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<BillingAuditLogRecord[]>([]);
  const [paymentEvents, setPaymentEvents] = useState<PaymentEventRecord[]>([]);

  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Manual subscription override modal state
  const [adjustTarget, setAdjustTarget] = useState<{
    storeId: string;
    storeName: string;
    planId: PlanId;
    status: SubscriptionStatus;
    interval: BillingInterval;
    extendDays: number;
    reason: string;
  } | null>(null);

  // Refund modal state
  const [refundTarget, setRefundTarget] = useState<{
    txRef: string;
    amount: number;
    currency: string;
    refundAmount: string;
    reason: string;
    revokeSubscription: boolean;
  } | null>(null);

  // Plan editor draft
  const [editingPlanId, setEditingPlanId] = useState<PlanId>('pro');
  const [planDraft, setPlanDraft] = useState<BillingPlan | null>(null);

  useEffect(() => {
    const uPlans = subscribeToBillingPlans((_map, list) => {
      setPlansList(list);
    });
    const uOverview = subscribeToAdminBillingOverview({
      onSubscriptions: setSubscriptions,
      onPayments: setPayments,
      onInvoices: () => {
        // Tracked inside payment & audit views
      },
      onAuditLogs: setAuditLogs,
      onPaymentEvents: setPaymentEvents,
    });
    return () => {
      uPlans();
      uOverview();
    };
  }, []);

  useEffect(() => {
    const found = plansList.find((p) => p.id === editingPlanId);
    if (found) {
      setPlanDraft(JSON.parse(JSON.stringify(found)) as BillingPlan);
    }
  }, [editingPlanId, plansList]);

  const storeById = useMemo(() => {
    const m = new Map<string, AdminStore>();
    for (const s of stores) m.set(s.id, s);
    return m;
  }, [stores]);

  const subByStoreId = useMemo(() => {
    const m = new Map<string, StoreSubscriptionRecord>();
    for (const sub of subscriptions) m.set(sub.storeId, sub);
    return m;
  }, [subscriptions]);

  // Metrics
  const activePaidCount = subscriptions.filter(
    (s) => s.status === 'active' && s.effectivePlanId !== 'free'
  ).length;
  const trialCount = subscriptions.filter((s) => s.status === 'trialing').length;
  const expiredOrGraceCount = subscriptions.filter(
    (s) => s.status === 'expired' || s.status === 'grace_period' || s.status === 'past_due'
  ).length;
  const freeStoresCount = Math.max(0, stores.length - activePaidCount - trialCount);
  const failedPaymentsCount = payments.filter((p) => p.status === 'failed').length;

  const revenueByCurrency = useMemo(() => {
    const totals = new Map<string, number>();
    for (const p of payments) {
      if (p.status === 'successful') {
        totals.set(p.currency, (totals.get(p.currency) || 0) + p.amount);
      } else if (p.status === 'partially_refunded') {
        totals.set(
          p.currency,
          (totals.get(p.currency) || 0) + Math.max(0, p.amount - (p.refundedAmount || 0))
        );
      }
    }
    return Array.from(totals.entries());
  }, [payments]);

  const mergedCustomers = useMemo(() => {
    return stores
      .map((st) => ({
        store: st,
        sub: subByStoreId.get(st.id) || null,
      }))
      .filter(({ sub }) => {
        if (statusFilter === 'All') return true;
        if (statusFilter === 'free') return !sub || sub.effectivePlanId === 'free';
        return sub?.status === statusFilter;
      });
  }, [stores, subByStoreId, statusFilter]);

  const handleSeedPlans = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await seedBillingPlansRemote();
      setNotice('Default plans & East Africa pricing seeded in Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to seed plans.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlanDraft = async (e: FormEvent) => {
    e.preventDefault();
    if (!planDraft) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminUpsertPlanRemote(
        planDraft,
        `Admin updated ${planDraft.name} configuration & country pricing`
      );
      setNotice(`Saved ${planDraft.name} plan and synced limits.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    if (adjustTarget.reason.trim().length < 5) {
      setError('Provide a clear audit reason (minimum 5 characters).');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminAdjustSubscriptionRemote(adjustTarget);
      setNotice(`Updated subscription for ${adjustTarget.storeName}.`);
      setAdjustTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust subscription.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (refundTarget.reason.trim().length < 5) {
      setError('Refund reason (min 5 chars) is required.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const parsedAmount = Number(refundTarget.refundAmount);
      await adminRefundPaymentRemote({
        txRef: refundTarget.txRef,
        refundAmount: Number.isFinite(parsedAmount) ? parsedAmount : refundTarget.amount,
        reason: refundTarget.reason.trim(),
        revokeSubscription: refundTarget.revokeSubscription,
      });
      setNotice(`Refund processed for ${refundTarget.txRef}.`);
      setRefundTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund request failed.');
    } finally {
      setBusy(false);
    }
  };

  const updatePlanCountryPrice = (
    country: BillingCountryCode,
    currency: BillingCurrencyCode,
    field: 'monthly' | 'yearly',
    value: string
  ) => {
    if (!planDraft) return;
    const numeric = Math.max(0, Math.round(Number(value) || 0));
    setPlanDraft({
      ...planDraft,
      pricing: {
        ...planDraft.pricing,
        [country]: {
          ...(planDraft.pricing[country] || {}),
          [currency]: {
            monthly: planDraft.pricing[country]?.[currency]?.monthly ?? 0,
            yearly: planDraft.pricing[country]?.[currency]?.yearly ?? 0,
            [field]: numeric,
          },
        },
      },
    });
  };

  const inputClass =
    'w-full min-h-[42px] px-3 py-2 text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none';

  return (
    <div className="space-y-6">
      {error && (
        <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-[#737373]">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Revenue & Subscription KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Verified Revenue</p>
          <div className="mt-2 space-y-0.5">
            {revenueByCurrency.length === 0 ? (
              <p className="text-lg font-semibold font-mono">UGX 0</p>
            ) : (
              revenueByCurrency.map(([curr, amt]) => (
                <p key={curr} className="text-sm font-semibold font-mono tabular-nums">
                  {formatBillingMoney(amt, curr)}
                </p>
              ))
            )}
          </div>
        </div>
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Active Paid</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{activePaidCount}</p>
        </div>
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Free Trials</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{trialCount}</p>
        </div>
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Free / Expired</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {freeStoresCount}{' '}
            <span className="text-xs font-normal text-[#737373]">
              ({expiredOrGraceCount} exp/grace)
            </span>
          </p>
        </div>
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Failed Payments</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{failedPaymentsCount}</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl overflow-x-auto max-w-full">
          {(
            [
              { id: 'customers', label: 'Customers & Subscriptions' },
              { id: 'transactions', label: 'Transactions & Refunds' },
              { id: 'plans', label: 'Plans & Country Pricing' },
              { id: 'logs', label: 'Audit & Webhook Logs' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                  : 'text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleSeedPlans}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-[#141416] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>Sync default plans</span>
        </button>
      </div>

      {/* 1. CUSTOMERS & SUBSCRIPTIONS */}
      {subTab === 'customers' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', 'active', 'pending', 'grace_period', 'canceled', 'expired', 'free'].map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[32px] px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
                    statusFilter === st
                      ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111]'
                      : 'bg-white dark:bg-[#141416] border-[#E5E5E5] dark:border-[#262626] text-[#737373]'
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>

          <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181B]">
                  <th className="py-3 px-5 text-xs font-medium text-[#737373]">Store</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Plan</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Status</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Period End</th>
                  <th className="py-3 px-5 text-xs font-medium text-[#737373] text-right">
                    Override
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                {mergedCustomers.map(({ store, sub }) => (
                  <tr key={store.id} className="text-sm">
                    <td className="py-3.5 px-5">
                      <p className="font-medium">{store.name}</p>
                      <p className="text-xs text-[#737373]">
                        {store.ownerEmail || store.owner} · {store.productsCount} products
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs uppercase">
                      {sub?.effectivePlanId || 'free'} ({sub?.interval || 'monthly'})
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs">
                      {sub?.status || 'free'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#737373]">
                      {formatBillingDate(sub?.currentPeriodEndMs || sub?.trialEndsAtMs)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setAdjustTarget({
                            storeId: store.id,
                            storeName: store.name,
                            planId: sub?.planId || 'free',
                            status: sub?.status || 'active',
                            interval: sub?.interval || 'monthly',
                            extendDays: 30,
                            reason: '',
                          })
                        }
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Adjust</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. TRANSACTIONS & REFUNDS */}
      {subTab === 'transactions' && (
        <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-x-auto">
          {payments.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#737373]">
              No transactions yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181B]">
                  <th className="py-3 px-5 text-xs font-medium text-[#737373]">Reference</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Store</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Method</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Amount</th>
                  <th className="py-3 px-4 text-xs font-medium text-[#737373]">Status</th>
                  <th className="py-3 px-5 text-xs font-medium text-[#737373] text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                {payments.map((p) => (
                  <tr key={p.txRef} className="text-xs">
                    <td className="py-3.5 px-5 font-mono">
                      <div>{p.txRef}</div>
                      {p.flutterwaveTxId && (
                        <div className="text-[11px] text-[#737373]">
                          FLW #{p.flutterwaveTxId}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium">
                        {storeById.get(p.storeId)?.name || p.storeId}
                      </p>
                      <p className="text-[#737373]">{p.ownerEmail}</p>
                    </td>
                    <td className="py-3.5 px-4 uppercase">{p.paymentMethod}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-medium">
                      {formatBillingMoney(p.amount, p.currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-medium">{p.status}</span>
                      {p.failureReason && (
                        <p className="text-[11px] text-[#737373] truncate max-w-[180px]">
                          {p.failureReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {p.status === 'successful' && p.flutterwaveTxId ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRefundTarget({
                              txRef: p.txRef,
                              amount: p.amount,
                              currency: p.currency,
                              refundAmount: String(p.amount),
                              reason: '',
                              revokeSubscription: true,
                            })
                          }
                          className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund</span>
                        </button>
                      ) : (
                        <span className="text-[#737373]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 3. PLANS & COUNTRY PRICING */}
      {subTab === 'plans' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['free', 'pro'] as PlanId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setEditingPlanId(id)}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-full border capitalize ${
                  editingPlanId === id
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111]'
                    : 'bg-white dark:bg-[#141416] border-[#E5E5E5] dark:border-[#262626] text-[#737373]'
                }`}
              >
                {id}
              </button>
            ))}
          </div>

          {planDraft && (
            <form
              onSubmit={handleSavePlanDraft}
              className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#737373] mb-1">Display Name</label>
                  <input
                    type="text"
                    value={planDraft.name}
                    onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#737373] mb-1">
                    Max Products (-1 = Unlimited)
                  </label>
                  <input
                    type="number"
                    min={-1}
                    value={planDraft.maxProducts}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      setPlanDraft({
                        ...planDraft,
                        maxProducts: Number.isFinite(num)
                          ? num < 0
                            ? -1
                            : Math.max(1, Math.round(num))
                          : 10,
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#737373] mb-1">Max Staff Seats</label>
                  <input
                    type="number"
                    min={1}
                    value={planDraft.maxStaff}
                    onChange={(e) =>
                      setPlanDraft({
                        ...planDraft,
                        maxStaff: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#737373] mb-1">Storage Limit (MB)</label>
                  <input
                    type="number"
                    min={10}
                    value={planDraft.storageLimitMb}
                    onChange={(e) =>
                      setPlanDraft({
                        ...planDraft,
                        storageLimitMb: Math.max(10, Number(e.target.value) || 10),
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#737373] mb-1">Analytics Retention (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={planDraft.analyticsDays}
                    onChange={(e) =>
                      setPlanDraft({
                        ...planDraft,
                        analyticsDays: Math.max(1, Number(e.target.value) || 7),
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#737373] mb-1">Support Level</label>
                  <input
                    type="text"
                    value={planDraft.supportLevel}
                    onChange={(e) =>
                      setPlanDraft({ ...planDraft, supportLevel: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-2">
                {(
                  [
                    ['customBranding', 'Custom branding'],
                    ['customCategories', 'Custom categories'],
                    ['sharingTools', 'QR business card'],
                    ['promoFeatures', 'Promo badges & sale prices'],
                    ['customDomain', 'Custom domains'],
                    ['active', 'Plan active'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(planDraft[key])}
                      onChange={(e) =>
                        setPlanDraft({ ...planDraft, [key]: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#111111]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              {planDraft.id !== 'free' && (
                <div className="space-y-3 pt-3 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#737373]">
                    Country-Specific Pricing (Independent of live FX)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(['UG', 'KE', 'TZ', 'RW'] as BillingCountryCode[]).map((code) => {
                      const cfg = COUNTRY_CATALOG[code];
                      const curr = cfg.defaultCurrency;
                      const current = planDraft.pricing[code]?.[curr] || {
                        monthly: 0,
                        yearly: 0,
                      };
                      return (
                        <div
                          key={code}
                          className="p-3.5 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl space-y-2.5"
                        >
                          <p className="text-xs font-semibold">
                            {cfg.name} ({curr})
                          </p>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-[#737373] mb-1">
                                Monthly ({curr})
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={current.monthly}
                                onChange={(e) =>
                                  updatePlanCountryPrice(code, curr, 'monthly', e.target.value)
                                }
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#141416] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#737373] mb-1">
                                Yearly ({curr})
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={current.yearly}
                                onChange={(e) =>
                                  updatePlanCountryPrice(code, curr, 'yearly', e.target.value)
                                }
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#141416] rounded-lg"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save {planDraft.name} plan</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 4. AUDIT & WEBHOOK LOGS */}
      {subTab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626]">
              <h3 className="text-sm font-semibold">Manual Billing Audit Log</h3>
            </div>
            {auditLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#737373]">
                No manual admin billing overrides logged.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626] max-h-[420px] overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{log.action}</span>
                      <span className="text-[#737373]">
                        {formatBillingDate(log.createdAtMs)}
                      </span>
                    </div>
                    <p className="text-[#737373]">
                      Target: <span className="font-mono">{log.storeName || log.targetId}</span> · By {log.adminEmail}
                    </p>
                    <p>Reason: {log.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626]">
              <h3 className="text-sm font-semibold">Flutterwave Webhook Events</h3>
            </div>
            {paymentEvents.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#737373]">
                No webhook events received yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626] max-h-[420px] overflow-y-auto">
                {paymentEvents.map((ev) => (
                  <div key={ev.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{ev.event}</span>
                      <span className="font-mono">{ev.status}</span>
                    </div>
                    <p className="text-[#737373] font-mono truncate">
                      {ev.txRef || ev.id} {ev.outcome ? `· ${ev.outcome}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Subscription Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleConfirmAdjust}
            className="w-full max-w-md bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                Override: {adjustTarget.storeName}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="text-[#737373]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#737373] mb-1">Plan</label>
                <select
                  value={adjustTarget.planId}
                  onChange={(e) =>
                    setAdjustTarget({ ...adjustTarget, planId: e.target.value as PlanId })
                  }
                  className={inputClass}
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#737373] mb-1">Status</label>
                <select
                  value={adjustTarget.status}
                  onChange={(e) =>
                    setAdjustTarget({
                      ...adjustTarget,
                      status: e.target.value as SubscriptionStatus,
                    })
                  }
                  className={inputClass}
                >
                  <option value="active">active</option>
                  <option value="trialing">trialing</option>
                  <option value="grace_period">grace_period</option>
                  <option value="canceled">canceled</option>
                  <option value="expired">expired</option>
                  <option value="suspended">suspended</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#737373] mb-1">Interval</label>
                <select
                  value={adjustTarget.interval}
                  onChange={(e) =>
                    setAdjustTarget({
                      ...adjustTarget,
                      interval: e.target.value as BillingInterval,
                    })
                  }
                  className={inputClass}
                >
                  <option value="monthly">monthly</option>
                  <option value="yearly">yearly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#737373] mb-1">Access Days</label>
                <input
                  type="number"
                  min={0}
                  max={730}
                  value={adjustTarget.extendDays}
                  onChange={(e) =>
                    setAdjustTarget({
                      ...adjustTarget,
                      extendDays: Number(e.target.value) || 0,
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#737373] mb-1">
                Mandatory Audit Reason
              </label>
              <textarea
                rows={2}
                required
                value={adjustTarget.reason}
                onChange={(e) =>
                  setAdjustTarget({ ...adjustTarget, reason: e.target.value })
                }
                placeholder="Explain why this subscription is being manually adjusted..."
                className={inputClass}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[40px] px-4 py-2 text-xs border border-[#E5E5E5] dark:border-[#262626] rounded-full"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
              >
                {busy ? 'Saving...' : 'Save override'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleConfirmRefund}
            className="w-full max-w-md bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Refund Payment</h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="text-[#737373]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-mono text-[#737373]">{refundTarget.txRef}</p>
            <div>
              <label className="block text-xs text-[#737373] mb-1">
                Refund Amount ({refundTarget.currency}, max {refundTarget.amount})
              </label>
              <input
                type="number"
                min={1}
                max={refundTarget.amount}
                value={refundTarget.refundAmount}
                onChange={(e) =>
                  setRefundTarget({ ...refundTarget, refundAmount: e.target.value })
                }
                className={inputClass}
              />
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={refundTarget.revokeSubscription}
                onChange={(e) =>
                  setRefundTarget({
                    ...refundTarget,
                    revokeSubscription: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#111111]"
              />
              <span>Revert store subscription to Free immediately</span>
            </label>
            <div>
              <label className="block text-xs text-[#737373] mb-1">
                Mandatory Refund Reason
              </label>
              <textarea
                rows={2}
                required
                value={refundTarget.reason}
                onChange={(e) =>
                  setRefundTarget({ ...refundTarget, reason: e.target.value })
                }
                placeholder="Reason for Flutterwave refund..."
                className={inputClass}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="min-h-[40px] px-4 py-2 text-xs border border-[#E5E5E5] dark:border-[#262626] rounded-full"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
              >
                {busy ? 'Refunding...' : 'Process refund'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
