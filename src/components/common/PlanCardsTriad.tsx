import { CheckCircle2, Zap } from 'lucide-react';
import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPlan,
  PlanId,
  SubscriptionStatus,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  PLAN_ORDER,
  formatBillingMoney,
  resolvePlanPrice,
} from '../../lib/billingConfig';

interface PlanCardsTriadProps {
  plansList: BillingPlan[];
  country: BillingCountryCode;
  currency: BillingCurrencyCode;
  interval: BillingInterval;
  mode: 'marketing' | 'billing';
  effectivePlanId?: PlanId;
  isTrialing?: boolean;
  canStartTrial?: boolean;
  subscriptionStatus?: SubscriptionStatus;
  actionBusy?: string | null;
  onSelectPaidPlan: (planId: Exclude<PlanId, 'free'>) => void;
  onStartTrial?: () => void;
  onDowngradeFree?: () => void;
  onStartFree?: () => void;
}

const MAIN_PLAN_IDS: Exclude<PlanId, 'free'>[] = ['starter', 'growth', 'business'];

export function PlanCardsTriad({
  plansList,
  country,
  currency,
  interval,
  mode,
  effectivePlanId = 'free',
  isTrialing = false,
  canStartTrial = false,
  subscriptionStatus,
  actionBusy = null,
  onSelectPaidPlan,
  onStartTrial,
  onDowngradeFree,
  onStartFree,
}: PlanCardsTriadProps) {
  const freePlan = plansList.find((p) => p.id === 'free');
  const mainPlans = MAIN_PLAN_IDS.map((id) =>
    plansList.find((p) => p.id === id)
  ).filter((p): p is BillingPlan => Boolean(p));

  const marketEnabled = COUNTRY_CATALOG[country]?.checkoutEnabled ?? true;
  const isBilling = mode === 'billing';
  const isDowngradeToFree =
    isBilling &&
    PLAN_ORDER.free < PLAN_ORDER[effectivePlanId] &&
    subscriptionStatus === 'active';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch lg:items-end max-w-[1040px] mx-auto pt-2">
        {mainPlans.map((plan) => {
          const paidId = plan.id as Exclude<PlanId, 'free'>;
          const isFeatured = paidId === 'growth';
          const price = resolvePlanPrice(plan, country, currency, interval);
          const isCurrent = isBilling && effectivePlanId === plan.id && !isTrialing;
          const isUpgrade =
            isBilling && PLAN_ORDER[plan.id] > PLAN_ORDER[effectivePlanId];
          const isDowngrade =
            isBilling &&
            PLAN_ORDER[plan.id] < PLAN_ORDER[effectivePlanId] &&
            subscriptionStatus === 'active';

          const useTrialAction =
            isBilling && isFeatured && canStartTrial && Boolean(onStartTrial);

          const ctaLabel = (() => {
            if (!isBilling) {
              return isFeatured ? 'Try for free' : 'Get started';
            }
            if (useTrialAction) return 'Start 7-day free trial';
            if (!marketEnabled) return 'Unavailable';
            if (isCurrent) return 'Renew plan';
            if (isDowngrade) return `Switch to ${plan.name}`;
            if (isUpgrade || isTrialing) return `Upgrade to ${plan.name}`;
            return `Choose ${plan.name}`;
          })();

          const handleCardCta = () => {
            if (useTrialAction && onStartTrial) {
              onStartTrial();
              return;
            }
            onSelectPaidPlan(paidId);
          };

          return (
            <div
              key={plan.id}
              className={`rounded-2xl overflow-hidden flex flex-col bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] transition-colors ${
                isFeatured
                  ? 'border-[1.5px] border-[#111111] dark:border-[#FAFAFA] shadow-[0_12px_36px_-14px_rgba(0,0,0,0.14)]'
                  : 'border border-[#E5E5E5]/90 dark:border-[#262626]'
              }`}
            >
              {isFeatured && (
                <div className="px-6 py-2.5 bg-[#F5F5F7] dark:bg-[#1E1E22] border-b border-[#E5E5E5]/90 dark:border-[#2A2A2E] flex items-center justify-center gap-1.5 text-xs font-medium text-[#111111] dark:text-[#FAFAFA]">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>{isCurrent ? 'Current Plan · Recommended' : 'Most Recommended'}</span>
                </div>
              )}

              <div className={`p-7 sm:p-8 flex-1 flex flex-col ${isFeatured ? 'lg:pb-9' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                    {plan.name}
                  </h3>
                  {!isFeatured && isCurrent && (
                    <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                      Current
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-[30px] sm:text-[34px] font-semibold tracking-[-0.04em] leading-none tabular-nums">
                    {price !== null ? formatBillingMoney(price, currency) : '—'}
                  </span>
                  {price !== null && (
                    <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                      /{interval === 'yearly' ? 'yr' : 'mo'}
                    </span>
                  )}
                </div>

                {plan.tagline && (
                  <p className="mt-3 text-[13px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] min-h-[40px]">
                    {plan.tagline}
                  </p>
                )}

                <div className="mt-5 mb-6">
                  <button
                    type="button"
                    disabled={
                      isBilling &&
                      ((!useTrialAction && !isDowngrade && (!marketEnabled || price === null)) ||
                        actionBusy !== null)
                    }
                    onClick={handleCardCta}
                    className={`w-full min-h-[44px] px-5 py-2.5 text-xs font-medium rounded-full transition-all whitespace-nowrap disabled:opacity-50 ${
                      isFeatured
                        ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] hover:opacity-88'
                        : isCurrent || isDowngrade
                          ? 'bg-transparent border border-[#E5E5E5] dark:border-[#2C2C30] hover:bg-[#F5F5F7] dark:hover:bg-[#1E1E22]'
                          : 'bg-[#F5F5F7] text-[#111111] hover:bg-[#EAEAEF] dark:bg-[#222226] dark:text-[#FAFAFA] dark:hover:bg-[#2C2C30]'
                    }`}
                  >
                    {ctaLabel}
                  </button>
                </div>

                <ul className="space-y-3">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-[13px] leading-snug text-[#52525B] dark:text-[#A3A3A3]"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 stroke-[1.6] text-[#111111] dark:text-[#FAFAFA]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quiet Single-Line Free Plan Option */}
      {freePlan && (
        <div className="max-w-[1040px] mx-auto pt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#737373] dark:text-[#A3A3A3]">
          <span>
            Free plan includes 1 storefront and up to {freePlan.maxProducts} products ({currency} 0).
          </span>
          {isBilling ? (
            isDowngradeToFree && onDowngradeFree ? (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={onDowngradeFree}
                className="font-medium text-[#111111] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75"
              >
                Downgrade to Free
              </button>
            ) : effectivePlanId === 'free' ? (
              <span className="font-medium text-[#111111] dark:text-[#FAFAFA]">
                Current plan
              </span>
            ) : null
          ) : (
            onStartFree && (
              <button
                type="button"
                onClick={onStartFree}
                className="font-medium text-[#111111] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75"
              >
                Start with Free
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
