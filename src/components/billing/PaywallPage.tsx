import { useState } from 'react';
import { ArrowLeft, Check, Tag } from 'lucide-react';
import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPlan,
  PaywallReason,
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
  formatBillingMoney,
  normalizeBillingCountry,
} from '../../lib/billingConfig';
import { manageStoreSubscriptionRemote } from '../../lib/tunzaBilling';
import { BrandWordmark } from '../common/BrandWordmark';
import { PlanCardsTriad } from '../common/PlanCardsTriad';

interface PaywallPageProps {
  reason?: PaywallReason;
  isAuthenticated: boolean;
  store: StoreProfile | null;
  plansList: BillingPlan[];
  subscription: StoreSubscriptionRecord | null;
  effectivePlanId: PlanId;
  entitlements: PlanEntitlements;
  trialEligibility?: TrialEligibilityRecord | null;
  onClose: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenCheckout: (opts: {
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country: BillingCountryCode;
  }) => void;
}

const PRICING_COUNTRIES: BillingCountryCode[] = ['UG', 'KE', 'TZ', 'RW'];

const REASON_COPY: Record<
  PaywallReason,
  { headline: string; summary: string }
> = {
  general: {
    headline: 'Upgrade to Tunza.shop Pro.',
    summary:
      'Unlock unlimited products, premium store customization, analytics, and Mobile Money or card billing.',
  },
  'product-limit': {
    headline: 'You reached your Free plan limit.',
    summary:
      'Upgrade to Tunza.shop Pro to publish unlimited products. Your existing products stay safe.',
  },
  promos: {
    headline: 'Unlock promo pricing and badges.',
    summary: 'Highlight sale prices and discount tags with Tunza.shop Pro.',
  },
  categories: {
    headline: 'Organize products with custom categories.',
    summary:
      'Create custom catalog filters and premium categories with Tunza.shop Pro.',
  },
  branding: {
    headline: 'Unlock premium store customization.',
    summary:
      'Customize storefront colors, accents, and typography with Tunza.shop Pro.',
  },
  domain: {
    headline: 'Connect your own custom domain.',
    summary: 'Publish your store on a branded domain with Tunza.shop Pro.',
  },
  analytics: {
    headline: 'Unlock extended store analytics.',
    summary:
      'Track long-term visitor and product view trends with Tunza.shop Pro.',
  },
  staff: {
    headline: 'Add staff to help manage your store.',
    summary:
      'Invite up to 4 additional staff members (5 total seats) with Tunza.shop Pro.',
  },
  expired: {
    headline: 'Renew Tunza.shop Pro.',
    summary:
      'Your store reverted to Free with all products intact. Renew Pro to restore all Pro tools.',
  },
};

export function PaywallPage({
  reason = 'general',
  isAuthenticated,
  store,
  plansList,
  subscription,
  effectivePlanId,
  onClose,
  onOpenAuth,
  onOpenCheckout,
}: PaywallPageProps) {
  const hasStore = Boolean(isAuthenticated && store?.id);
  const activePlans = plansList.filter((p) => p.active !== false);

  const defaultCountry =
    subscription?.country || normalizeBillingCountry(store?.country || 'Uganda');
  const [country, setCountry] = useState<BillingCountryCode>(defaultCountry);
  const [interval, setInterval] = useState<BillingInterval>(
    subscription?.interval || 'monthly'
  );

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const currency: BillingCurrencyCode =
    COUNTRY_CATALOG[country]?.defaultCurrency || 'UGX';

  const proPlan = activePlans.find((p) => p.id === 'pro') || DEFAULT_PLANS.pro;
  const annualSavings = computeAnnualSavings(proPlan, country, currency);
  const copy = REASON_COPY[reason] || REASON_COPY.general;

  const handleSelectPaidPlan = (planId: Exclude<PlanId, 'free'>) => {
    if (!hasStore || !store?.id) {
      onOpenAuth('signup');
      return;
    }
    onOpenCheckout({
      planId,
      interval,
      country,
    });
  };

  const handleDowngradeFree = async () => {
    if (!store?.id) return;
    setActionError('');
    setActionNotice('');
    setActionBusy('downgrade_free');
    try {
      await manageStoreSubscriptionRemote({
        storeId: store.id,
        action: 'schedule_downgrade',
        targetPlanId: 'free',
      });
      setActionNotice('Downgrade to Free scheduled for next renewal.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to schedule downgrade.'
      );
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onClose}
            className="text-[16px] whitespace-nowrap shrink-0 inline-flex items-center min-h-[44px]"
          >
            <BrandWordmark />
          </button>

          <div className="flex items-center gap-3 shrink-0">
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[40px] px-3 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
              >
                Log in
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{hasStore ? 'Back to dashboard' : 'Back'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16 space-y-8">
        <div className="max-w-xl mx-auto text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
            <Tag className="w-3.5 h-3.5" />
            <span>Upgrade to Pro</span>
          </div>

          <h1 className="text-[clamp(1.85rem,3.6vw,2.75rem)] font-semibold tracking-[-0.035em] leading-[1.1] [text-wrap:balance]">
            {copy.headline}
          </h1>

          <p className="text-sm sm:text-[15px] text-[#737373] dark:text-[#A3A3A3] leading-relaxed max-w-md mx-auto">
            {copy.summary}
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-[#EAEAEF] dark:bg-[#18181B] rounded-xl">
              <button
                type="button"
                onClick={() => setInterval('monthly')}
                className={`min-h-[32px] px-4 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  interval === 'monthly'
                    ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                    : 'text-[#737373] dark:text-[#A3A3A3]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setInterval('yearly')}
                className={`min-h-[32px] px-4 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  interval === 'yearly'
                    ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                    : 'text-[#737373] dark:text-[#A3A3A3]'
                }`}
              >
                <span>Yearly</span>
                {annualSavings > 0 && (
                  <span className="text-[11px] font-semibold text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                    Save {formatBillingMoney(annualSavings, currency)}
                  </span>
                )}
              </button>
            </div>

            <select
              aria-label="Country currency"
              value={country}
              onChange={(e) => setCountry(e.target.value as BillingCountryCode)}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:outline-none"
            >
              {PRICING_COUNTRIES.map((code) => (
                <option key={code} value={code}>
                  {COUNTRY_CATALOG[code].name} ({COUNTRY_CATALOG[code].defaultCurrency})
                </option>
              ))}
            </select>
          </div>
        </div>

        {(actionError || actionNotice) && (
          <div className="max-w-[920px] mx-auto space-y-2">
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
          </div>
        )}

        <PlanCardsTriad
          plansList={activePlans}
          country={country}
          currency={currency}
          interval={interval}
          mode={hasStore ? 'billing' : 'marketing'}
          effectivePlanId={effectivePlanId}
          subscriptionStatus={subscription?.status}
          actionBusy={actionBusy}
          onSelectPaidPlan={handleSelectPaidPlan}
          onDowngradeFree={hasStore ? handleDowngradeFree : undefined}
          onStartFree={!hasStore ? () => onOpenAuth('signup') : undefined}
        />
      </main>
    </div>
  );
}
