import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CreditCard,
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
  DEFAULT_PLANS,
  computeAnnualSavings,
  formatBillingDate,
  formatBillingMoney,
  formatProductLimit,
  normalizeBillingCountry,
} from '../../lib/billingConfig';
import {
  downloadInvoiceReceipt,
  manageStoreSubscriptionRemote,
} from '../../lib/tunzaBilling';
import { PlanCardsTriad } from '../common/PlanCardsTriad';

interface BillingSectionProps {
  store: StoreProfile;
  productsCount: number;
  plansList: BillingPlan[];
  subscription: StoreSubscriptionRecord | null;
  effectivePlanId: PlanId;
  entitlements: PlanEntitlements;
  trialEligibility?: TrialEligibilityRecord | null;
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
  trialing: 'Pro access',
  active: 'Active',
  pending: 'Pending confirmation',
  past_due: 'Past due',
  grace_period: 'Grace period',
  canceled: 'Canceled',
  expired: 'Expired',
  suspended: 'Suspended',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  successful: 'Successful',
  pending: 'Pending',
  failed: 'Failed',
  cancelled: 'Cancelled',
  expired: 'Expired',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
};

export function BillingSection({
  store,
  productsCount,
  plansList,
  subscription,
  effectivePlanId,
  entitlements,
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

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const viewCurrency: BillingCurrencyCode =
    COUNTRY_CATALOG[viewCountry]?.defaultCurrency || 'UGX';

  const proPlan = plansList.find((p) => p.id === 'pro') || DEFAULT_PLANS.pro;
  const annualSavings = computeAnnualSavings(proPlan, viewCountry, viewCurrency);

  const currentStatus = subscription?.status || 'active';
  const isGrace = currentStatus === 'grace_period' || currentStatus === 'past_due';
  const isCanceled =
    currentStatus === 'canceled' || Boolean(subscription?.cancelAtPeriodEnd);

  const currentPlanName =
    plansList.find((p) => p.id === effectivePlanId)?.name ||
    (effectivePlanId === 'pro' ? 'Pro' : 'Free');

  const displayStatus = (() => {
    if (!subscription || (effectivePlanId === 'free' && currentStatus === 'active')) {
      return 'Active';
    }
    return STATUS_LABELS[currentStatus] || currentStatus;
  })();

  const periodHeadline = (() => {
    if (isGrace && subscription?.gracePeriodEndsAtMs) {
      return `Grace period ends ${formatBillingDate(subscription.gracePeriodEndsAtMs)}`;
    }
    if (subscription?.currentPeriodEndMs && effectivePlanId !== 'free') {
      return `${isCanceled ? 'Access ends' : 'Renews'} ${formatBillingDate(
        subscription.currentPeriodEndMs
      )}`;
    }
    if (subscription?.status === 'expired' && subscription.currentPeriodEndMs) {
      return `Expired ${formatBillingDate(subscription.currentPeriodEndMs)}`;
    }
    if (subscription?.status === 'pending') {
      return 'Waiting for Mobile Money confirmation';
    }
    return 'No expiry · Upgrade to Pro anytime';
  })();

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
        setActionNotice(
          'Subscription canceled. Pro access stays active until the end of your current billing period.'
        );
      } else if (action === 'disable_auto_renew') {
        setActionNotice('Auto-renew turned off.');
      } else if (action === 'schedule_downgrade') {
        setActionNotice(
          'Downgrade to Free scheduled for the end of your current billing period.'
        );
      } else {
        setActionNotice('Scheduled downgrade canceled. Pro will stay active.');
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
    onOpenCheckout({
      planId,
      interval: viewInterval,
      country: viewCountry,
    });
  };

  const invoiceByTxRef = new Map(invoices.map((inv) => [inv.txRef, inv]));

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

      {/* Subscription Management Summary Card */}
      <section className="max-w-[920px] mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#737373]">Current subscription</p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="text-xl font-semibold tracking-[-0.02em]">
                {currentPlanName} plan
              </h2>
              <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                · {displayStatus}
              </span>
            </div>
            <p className="text-xs text-[#737373] dark:text-[#A3A3A3] flex items-center gap-1.5 pt-0.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>{periodHeadline}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {effectivePlanId === 'free' ? (
              <button
                type="button"
                onClick={() => handleSelectPaidPlan('pro')}
                className="min-h-[40px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity"
              >
                Upgrade to Pro
              </button>
            ) : (
              <>
                {subscription?.scheduledDowngradePlanId && (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleSubscriptionAction('cancel_scheduled_downgrade')}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-medium border border-[#111111] dark:border-[#FAFAFA] rounded-full"
                  >
                    Keep Pro
                  </button>
                )}
                {subscription?.autoRenew && !isCanceled && (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleSubscriptionAction('disable_auto_renew')}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                  >
                    Turn off auto-renew
                  </button>
                )}
                {!isCanceled && (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleSubscriptionAction('cancel')}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                  >
                    Cancel subscription
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] text-xs">
          <div>
            <p className="text-[#737373]">Products</p>
            <p className="font-semibold mt-1 tabular-nums">
              {productsCount} / {formatProductLimit(entitlements.maxProducts)}
            </p>
          </div>
          <div>
            <p className="text-[#737373]">Billing cycle</p>
            <p className="font-semibold mt-1 capitalize">
              {effectivePlanId === 'free'
                ? 'Forever free'
                : subscription?.interval || 'monthly'}
            </p>
          </div>
          <div>
            <p className="text-[#737373]">Period start</p>
            <p className="font-semibold mt-1 tabular-nums">
              {effectivePlanId === 'pro' && subscription?.currentPeriodStartMs
                ? formatBillingDate(subscription.currentPeriodStartMs)
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-[#737373]">
              {isCanceled ? 'Expiry date' : 'Renewal / expiry'}
            </p>
            <p className="font-semibold mt-1 tabular-nums">
              {subscription?.currentPeriodEndMs && effectivePlanId !== 'free'
                ? formatBillingDate(subscription.currentPeriodEndMs)
                : 'No expiry'}
            </p>
          </div>
        </div>
      </section>

      {/* Plans Header + Monthly / Yearly Controls */}
      <div className="max-w-xl mx-auto text-center space-y-2.5 pt-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
          <Tag className="w-3.5 h-3.5" />
          <span>Plans &amp; Billing</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] [text-wrap:balance]">
          Free or Pro — keep it simple
        </h2>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A3A3A3]">
          Choose Monthly or Yearly billing for {store.name}. Pay securely via Mobile Money or card.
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
              {annualSavings > 0 && (
                <span className="text-[11px] font-semibold text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                  Save {formatBillingMoney(annualSavings, viewCurrency)}
                </span>
              )}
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

      {/* Free & Pro Cards + Comparison Matrix */}
      <PlanCardsTriad
        plansList={plansList}
        country={viewCountry}
        currency={viewCurrency}
        interval={viewInterval}
        mode="billing"
        effectivePlanId={effectivePlanId}
        subscriptionStatus={subscription?.status}
        actionBusy={actionBusy}
        onSelectPaidPlan={handleSelectPaidPlan}
        onDowngradeFree={() =>
          void handleSubscriptionAction('schedule_downgrade', 'free')
        }
      />

      {/* Payment History & Receipts */}
      <section className="max-w-[920px] mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#737373]" />
            <h3 className="text-sm font-semibold">Payment history &amp; receipts</h3>
          </div>
          <span className="text-xs text-[#737373] tabular-nums">
            {payments.length} payment{payments.length === 1 ? '' : 's'}
          </span>
        </div>

        {payments.length === 0 && invoices.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#737373]">
            No subscription payments recorded yet. Payments made via Mobile Money or card will appear here with downloadable receipts.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
            {payments.map((pay) => {
              const matchingInv = invoiceByTxRef.get(pay.txRef);
              return (
                <div
                  key={pay.txRef}
                  className="px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold uppercase">
                        {pay.planId} ({pay.interval})
                      </span>
                      <span className="text-xs text-[#737373]">
                        · {PAYMENT_STATUS_LABELS[pay.status] || pay.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[#737373] truncate">
                      {pay.txRef} ·{' '}
                      {formatBillingDate(
                        pay.verifiedAtMs ||
                          (pay.createdAtIso ? Date.parse(pay.createdAtIso) : undefined)
                      )}
                      {pay.failureReason ? ` · ${pay.failureReason}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono tabular-nums font-medium">
                      {formatBillingMoney(pay.amount, pay.currency)}
                    </span>
                    {matchingInv && (
                      <button
                        type="button"
                        onClick={() => downloadInvoiceReceipt(matchingInv)}
                        className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                      >
                        <Download className="w-3 h-3" />
                        <span>Receipt</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {payments.length === 0 &&
              invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-xs font-mono font-medium">
                      {inv.invoiceNumber}
                    </span>
                    <p className="text-xs text-[#737373]">
                      {inv.planName} ({inv.interval}) · {formatBillingDate(inv.issuedAtMs)}
                    </p>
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
          </div>
        )}
      </section>
    </div>
  );
}
