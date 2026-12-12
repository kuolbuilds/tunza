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
  DEFAULT_PLANS,
  PLAN_ORDER,
  computeAnnualSavings,
  formatBillingMoney,
  formatProductLimit,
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

const COMPARISON_ROWS: {
  feature: string;
  free: string;
  pro: string;
}[] = [
  { feature: 'Create an online store', free: '1 storefront', pro: '1 storefront' },
  { feature: 'Publish products', free: 'Up to 10 products', pro: 'Unlimited products' },
  { feature: 'Share store links', free: 'Store URL & WhatsApp', pro: 'Store URL & WhatsApp' },
  {
    feature: 'Store customization',
    free: 'Basic templates & logo',
    pro: 'Premium colors, fonts & promos',
  },
  {
    feature: 'Store identity',
    free: '.tunza.shop link & SEO',
    pro: 'Custom domain + full SEO',
  },
  { feature: 'Store analytics', free: '7-day overview', pro: '365-day analytics' },
  {
    feature: 'Professional sharing',
    free: 'Store links',
    pro: 'Links + printable QR business card',
  },
  {
    feature: 'Store management',
    free: 'Single owner',
    pro: 'Team access (up to 5 seats)',
  },
  { feature: 'Support', free: 'Basic support', pro: 'Priority support' },
];

export function PlanCardsTriad({
  plansList,
  country,
  currency,
  interval,
  mode,
  effectivePlanId = 'free',
  isTrialing = false,
  subscriptionStatus,
  actionBusy = null,
  onSelectPaidPlan,
  onDowngradeFree,
  onStartFree,
}: PlanCardsTriadProps) {
  const freePlan =
    plansList.find((p) => p.id === 'free') || DEFAULT_PLANS.free;
  const proPlan =
    plansList.find((p) => p.id === 'pro') || DEFAULT_PLANS.pro;

  const marketEnabled = COUNTRY_CATALOG[country]?.checkoutEnabled ?? true;
  const isBilling = mode === 'billing';
  const proPrice = resolvePlanPrice(proPlan, country, currency, interval);
  const annualSavings = computeAnnualSavings(proPlan, country, currency);

  const isFreeCurrent = isBilling && effectivePlanId === 'free';
  const isProCurrent = isBilling && effectivePlanId === 'pro' && !isTrialing;
  const isDowngradeToFree =
    isBilling &&
    PLAN_ORDER.free < PLAN_ORDER[effectivePlanId] &&
    subscriptionStatus === 'active';

  const freeCtaLabel = (() => {
    if (!isBilling) return 'Get Started Free';
    if (isFreeCurrent) return 'Current plan';
    if (isDowngradeToFree) return 'Switch to Free';
    return 'Free plan';
  })();

  const proCtaLabel = (() => {
    if (!isBilling) return 'Upgrade to Pro';
    if (!marketEnabled) return 'Unavailable';
    if (isProCurrent) return 'Renew Pro';
    return 'Upgrade to Pro';
  })();

  return (
    <div className="space-y-10">
      {/* Side-by-Side Two-Plan Cards (Free & Pro) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch max-w-[920px] mx-auto pt-2">
        {/* FREE PLAN CARD */}
        <div className="rounded-2xl overflow-hidden flex flex-col bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] border border-[#E5E5E5]/90 dark:border-[#262626]">
          <div className="p-7 sm:p-8 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold tracking-[-0.015em]">
                {freePlan.name}
              </h3>
              {isFreeCurrent && (
                <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                  Current plan
                </span>
              )}
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-[32px] sm:text-[36px] font-semibold tracking-[-0.04em] leading-none tabular-nums">
                {formatBillingMoney(0, currency)}
              </span>
              <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                — Forever
              </span>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] min-h-[40px]">
              {freePlan.tagline}
            </p>

            <div className="mt-5 mb-6">
              <button
                type="button"
                disabled={
                  isBilling &&
                  (isFreeCurrent || !isDowngradeToFree || !onDowngradeFree || actionBusy !== null)
                }
                onClick={() => {
                  if (!isBilling) {
                    onStartFree?.();
                    return;
                  }
                  if (isDowngradeToFree && onDowngradeFree) {
                    onDowngradeFree();
                  }
                }}
                className={`w-full min-h-[44px] px-5 py-2.5 text-xs font-medium rounded-full transition-all whitespace-nowrap disabled:opacity-50 ${
                  isFreeCurrent
                    ? 'bg-transparent border border-[#E5E5E5] dark:border-[#2C2C30]'
                    : 'bg-[#F5F5F7] text-[#111111] hover:bg-[#EAEAEF] dark:bg-[#222226] dark:text-[#FAFAFA] dark:hover:bg-[#2C2C30]'
                }`}
              >
                {freeCtaLabel}
              </button>
            </div>

            <ul className="space-y-3">
              {freePlan.features.map((feat) => (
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

        {/* PRO PLAN CARD (RECOMMENDED) */}
        <div className="rounded-2xl overflow-hidden flex flex-col bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] border-[1.5px] border-[#111111] dark:border-[#FAFAFA] shadow-[0_12px_36px_-14px_rgba(0,0,0,0.14)]">
          <div className="px-6 py-2.5 bg-[#F5F5F7] dark:bg-[#1E1E22] border-b border-[#E5E5E5]/90 dark:border-[#2A2A2E] flex items-center justify-center gap-1.5 text-xs font-medium text-[#111111] dark:text-[#FAFAFA]">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>{isProCurrent ? 'Current Plan · Recommended' : 'Recommended'}</span>
          </div>

          <div className="p-7 sm:p-8 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold tracking-[-0.015em]">
                {proPlan.name}
              </h3>
              <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                {formatProductLimit(proPlan.maxProducts)} products
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-[32px] sm:text-[36px] font-semibold tracking-[-0.04em] leading-none tabular-nums">
                {proPrice !== null ? formatBillingMoney(proPrice, currency) : '—'}
              </span>
              {proPrice !== null && (
                <span className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                  /{interval === 'yearly' ? 'year' : 'month'}
                </span>
              )}
            </div>

            {interval === 'yearly' && annualSavings > 0 ? (
              <p className="mt-2 text-xs font-medium text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                Save {formatBillingMoney(annualSavings, currency)} compared to paying monthly for 12 months
              </p>
            ) : (
              <p className="mt-2 text-xs text-[#737373] dark:text-[#A3A3A3] tabular-nums">
                Or switch to Yearly to save {formatBillingMoney(annualSavings, currency)}
              </p>
            )}

            <p className="mt-2.5 text-[13px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] min-h-[40px]">
              {proPlan.tagline}
            </p>

            <div className="mt-5 mb-6">
              <button
                type="button"
                disabled={
                  isBilling && (!marketEnabled || proPrice === null || actionBusy !== null)
                }
                onClick={() => onSelectPaidPlan('pro')}
                className="w-full min-h-[44px] px-5 py-2.5 text-xs font-medium rounded-full bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] hover:opacity-88 transition-all whitespace-nowrap disabled:opacity-50"
              >
                {proCtaLabel}
              </button>
            </div>

            <ul className="space-y-3">
              {proPlan.features.map((feat) => (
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
      </div>

      {/* Feature Comparison Table */}
      <div className="max-w-[920px] mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626]">
          <h3 className="text-sm font-semibold tracking-[-0.015em]">
            Compare Free and Pro
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/60 dark:bg-[#18181B]">
                <th className="py-3 px-6 text-xs font-medium text-[#737373]">Feature</th>
                <th className="py-3 px-5 text-xs font-medium text-[#737373]">Free</th>
                <th className="py-3 px-6 text-xs font-semibold text-[#111111] dark:text-[#FAFAFA]">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626] text-xs sm:text-[13px]">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature}>
                  <td className="py-3.5 px-6 font-medium text-[#111111] dark:text-[#FAFAFA]">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-5 text-[#737373] dark:text-[#A3A3A3]">
                    {row.free}
                  </td>
                  <td className="py-3.5 px-6 font-medium text-[#111111] dark:text-[#FAFAFA]">
                    {row.pro}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
