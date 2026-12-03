import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingCustomerRecord,
  BillingInterval,
  BillingInvoiceRecord,
  BillingPaymentRecord,
  BillingPlan,
  PlanEntitlements,
  PlanId,
  StoreProfile,
  StoreSubscriptionRecord,
  TrialEligibilityRecord,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  PLAN_ORDER,
  formatBillingDate,
  formatBillingMoney,
  normalizeBillingCountry,
} from '../../lib/billingConfig';
import {
  downloadInvoiceReceipt,
  manageStoreSubscriptionRemote,
  startStoreFreeTrialRemote,
} from '../../lib/tunzaBilling';
import { PlanCardsTriad } from '../common/PlanCardsTriad';

interface BillingSectionProps {
  store: StoreProfile;
  productsCount: number;
  plansList: BillingPlan[];
  subscription: StoreSubscriptionRecord | null;
  effectivePlanId: PlanId;
  entitlements: PlanEntitlements;
  trialEligibility: TrialEligibilityRecord | null;
  billingCustomer?: BillingCustomerRecord | null;
  payments: BillingPaymentRecord[];
  invoices: BillingInvoiceRecord[];
  verifyStatusNotice?: {
    type: 'success' | 'pending' | 'error';
    message: string;
  } | null;
  onOpenCheckout: (opts: {
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country: BillingCountryCode;
  }) => void;
}

const BILLING_COUNTRIES: BillingCountryCode[] = ['UG', 'KE', 'TZ', 'RW'];

const STATUS_LABELS: Record<string, string> = {
  trialing: '7-day trial',
  active: 'Active',
  pending: 'Pending',
  past_due: 'Past due',
  grace_period: 'Grace period',
  canceled: 'Canceled',
  expired: 'Expired',
  suspended: 'Suspended',
};

export function BillingSection({
  store,
  productsCount,
  plansList,
  subscription,
  effectivePlanId,
  entitlements,
  trialEligibility,
  payments,
  invoices,
  verifyStatusNotice,
  onOpenCheckout,
}: BillingSectionProps) {
  const defaultCountry =
    subscription?.country || normalizeBillingCountry(store.country);
  const [viewCountry, setViewCountry] =
    useState<BillingCountryCode>(defaultCountry);
  const [viewInterval, setViewInterval] = useState<BillingInterval>(
    subscription?.interval || 'monthly'
  );
  const [historyOpen, setHistoryOpen] = useState(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const viewCurrency: BillingCurrencyCode =
    COUNTRY_CATALOG[viewCountry]?.defaultCurrency || 'UGX';

  const currentStatus = subscription?.status || 'active';
  const isTrialing = currentStatus === 'trialing';
  const isGrace = currentStatus === 'grace_period' || currentStatus === 'past_due';
  const isCanceled =
    currentStatus === 'canceled' || Boolean(subscription?.cancelAtPeriodEnd);
  const canStartTrial =
    !trialEligibility &&
    effectivePlanId === 'free' &&
    (!subscription || subscription.status === 'expired' || subscription.planId === 'free');

  const currentPlanName =
    plansList.find((p) => p.id === effectivePlanId)?.name || 'Free';

  const statusText = (() => {
    if (isTrialing && subscription?.trialEndsAtMs) {
      return `Trial ends ${formatBillingDate(subscription.trialEndsAtMs)}`;
    }
    if (isGrace && subscription?.gracePeriodEndsAtMs) {
      return `Grace period ends ${formatBillingDate(subscription.gracePeriodEndsAtMs)}`;
    }
    if (subscription?.currentPeriodEndMs && effectivePlanId !== 'free') {
      const label = STATUS_LABELS[currentStatus] || currentStatus;
      return `${label} · ${isCanceled ? 'Ends' : 'Renews'} ${formatBillingDate(
        subscription.currentPeriodEndMs
      )}`;
    }
    return `${productsCount} of ${entitlements.maxProducts} products used`;
  })();

  const handleStartTrial = async () => {
    if (!store.id) return;
    setActionError('');
    setActionNotice('');
    setActionBusy('trial');
    try {
      await startStoreFreeTrialRemote(store.id);
      setActionNotice('7-day Growth trial activated.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to start free trial.'
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleSubscriptionAction = async (
    action:
      | 'cancel'
      | 'disable_auto_renew'
      | 'schedule_downgrade'
      | 'cancel_scheduled_downgrade',
    targetPlanId?: PlanId
  ) => {
    if (!store.id) return;
    setActionError('');
    setActionNotice('');
    setActionBusy(`${action}_${targetPlanId || ''}`);
    try {
      await manageStoreSubscriptionRemote({
        storeId: store.id,
        action,
        targetPlanId,
      });
      if (action === 'cancel') {
        setActionNotice('Subscription canceled. Access stays active until period end.');
      } else if (action === 'disable_auto_renew') {
        setActionNotice('Auto-renew turned off.');
      } else if (action === 'schedule_downgrade') {
        setActionNotice(
          `Switch to ${targetPlanId?.toUpperCase()} scheduled for next renewal.`
        );
      } else {
        setActionNotice('Scheduled plan change canceled.');
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update subscription.'
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleSelectPaidPlan = (planId: Exclude<PlanId, 'free'>) => {
    const isDowngrade =
      PLAN_ORDER[planId] < PLAN_ORDER[effectivePlanId] &&
      subscription?.status === 'active';
    if (isDowngrade) {
      void handleSubscriptionAction('schedule_downgrade', planId);
      return;
    }
    onOpenCheckout({
      planId,
      interval: viewInterval,
      country: viewCountry,
    });
  };

  return (
    <div className="space-y-8">
      {verifyStatusNotice && (
        <div className="bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-2xl px-4 py-3 flex items-center gap-3">
          {verifyStatusNotice.type === 'success' ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span className="text-xs sm:text-sm">{verifyStatusNotice.message}</span>
        </div>
      )}

      {actionError && (
        <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Minimal Current Plan Bar */}
      <div className="max-w-[1040px] mx-auto px-5 py-3.5 bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-xs">
          <span className="font-semibold text-sm text-[#111111] dark:text-[#FAFAFA]">
            {currentPlanName} plan
          </span>
          <span className="text-[#737373] dark:text-[#A3A3A3] tabular-nums">
            {statusText}
          </span>
          {subscription?.scheduledDowngradePlanId && (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() => handleSubscriptionAction('cancel_scheduled_downgrade')}
              className="underline underline-offset-4 text-[#111111] dark:text-[#FAFAFA]"
            >
              Keep {currentPlanName}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {effectivePlanId !== 'free' && !isTrialing && subscription?.autoRenew && (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() => handleSubscriptionAction('disable_auto_renew')}
              className="text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              Turn off auto-renew
            </button>
          )}
          {effectivePlanId !== 'free' && !isTrialing && !isCanceled && (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() => handleSubscriptionAction('cancel')}
              className="text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              Cancel plan
            </button>
          )}
          {(invoices.length > 0 || payments.length > 0) && (
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              className="font-medium text-[#111111] dark:text-[#FAFAFA] underline underline-offset-4"
            >
              {historyOpen ? 'Hide receipts' : `Receipts (${invoices.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Centered Clean Pricing Header + Controls */}
      <div className="max-w-xl mx-auto text-center space-y-2.5 pt-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
          <Tag className="w-3.5 h-3.5" />
          <span>Billing</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] [text-wrap:balance]">
          Simple Pricing Structure
        </h2>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A3A3A3]">
          Choose a plan for {store.name}. Pay via Mobile Money or card through Flutterwave.
        </p>

        <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-[#EAEAEF] dark:bg-[#18181B] rounded-xl">
            <button
              type="button"
              onClick={() => setViewInterval('monthly')}
              className={`min-h-[32px] px-4 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                viewInterval === 'monthly'
                  ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                  : 'text-[#737373] dark:text-[#A3A3A3]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setViewInterval('yearly')}
              className={`min-h-[32px] px-4 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                viewInterval === 'yearly'
                  ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                  : 'text-[#737373] dark:text-[#A3A3A3]'
              }`}
            >
              <span>Yearly</span>
              <span className="text-[11px] text-[#737373] dark:text-[#A3A3A3]">
                Save 16%
              </span>
            </button>
          </div>

          <select
            aria-label="Billing country"
            value={viewCountry}
            onChange={(e) => setViewCountry(e.target.value as BillingCountryCode)}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:outline-none"
          >
            {BILLING_COUNTRIES.map((code) => (
              <option key={code} value={code}>
                {COUNTRY_CATALOG[code].name} ({COUNTRY_CATALOG[code].defaultCurrency})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Clean 3-Card Triad */}
      <PlanCardsTriad
        plansList={plansList}
        country={viewCountry}
        currency={viewCurrency}
        interval={viewInterval}
        mode="billing"
        effectivePlanId={effectivePlanId}
        isTrialing={isTrialing}
        canStartTrial={canStartTrial}
        subscriptionStatus={subscription?.status}
        actionBusy={actionBusy}
        onSelectPaidPlan={handleSelectPaidPlan}
        onStartTrial={handleStartTrial}
        onDowngradeFree={() =>
          void handleSubscriptionAction('schedule_downgrade', 'free')
        }
      />

      {/* Quiet Expandable Receipts & Payment Log */}
      {historyOpen && (invoices.length > 0 || payments.length > 0) && (
        <section className="max-w-[1040px] mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
            <h3 className="text-sm font-semibold">Receipts &amp; payment history</h3>
            <span className="text-xs text-[#737373] tabular-nums">
              {invoices.length} invoices
            </span>
          </div>
          <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="px-5 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-mono font-medium">
                    {inv.invoiceNumber}
                  </span>
                  <span className="text-xs text-[#737373]">
                    {inv.planName} ({inv.interval}) · {formatBillingDate(inv.issuedAtMs)}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono tabular-nums font-medium">
                    {formatBillingMoney(inv.amount, inv.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadInvoiceReceipt(inv)}
                    className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                  >
                    <Download className="w-3 h-3" />
                    <span>Receipt</span>
                  </button>
                </div>
              </div>
            ))}
            {invoices.length === 0 &&
              payments.map((pay) => (
                <div
                  key={pay.txRef}
                  className="px-5 py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex items-center gap-3 flex-wrap">
                    <span className="text-xs font-medium uppercase">
                      {pay.planId} ({pay.interval})
                    </span>
                    <span className="text-xs font-mono text-[#737373]">
                      {pay.status} ·{' '}
                      {pay.verifiedAtMs ? formatBillingDate(pay.verifiedAtMs) : 'Pending'}
                    </span>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-medium shrink-0">
                    {formatBillingMoney(pay.amount, pay.currency)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
