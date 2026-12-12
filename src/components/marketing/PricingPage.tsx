import { useEffect, useState } from 'react';
import { Menu, Tag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BillingCountryCode,
  BillingInterval,
  BillingPlan,
  InfoPageId,
  PlanId,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  DEFAULT_PLANS,
  computeAnnualSavings,
  formatBillingMoney,
} from '../../lib/billingConfig';
import { subscribeToBillingPlans } from '../../lib/tunzaBilling';
import { BrandWordmark } from '../common/BrandWordmark';
import { PlanCardsTriad } from '../common/PlanCardsTriad';

interface PricingPageProps {
  onBackHome: (sectionId?: string) => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenInfo: (page: InfoPageId) => void;
  onOpenCheckout?: (opts: {
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country: BillingCountryCode;
  }) => void;
}

const INITIAL_PLAN_LIST: BillingPlan[] = (
  ['free', 'pro'] as PlanId[]
).map((id) => DEFAULT_PLANS[id]);

const PRICING_COUNTRIES: BillingCountryCode[] = ['UG', 'KE', 'TZ', 'RW'];

export function PricingPage({
  onBackHome,
  onOpenAuth,
  onOpenInfo,
  onOpenCheckout,
}: PricingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [plansList, setPlansList] = useState<BillingPlan[]>(INITIAL_PLAN_LIST);
  const [country, setCountry] = useState<BillingCountryCode>('UG');
  const [interval, setInterval] = useState<BillingInterval>('monthly');

  const currency = COUNTRY_CATALOG[country]?.defaultCurrency || 'UGX';
  const proPlan = plansList.find((p) => p.id === 'pro') || DEFAULT_PLANS.pro;
  const annualSavings = computeAnnualSavings(proPlan, country, currency);

  useEffect(() => {
    const unsub = subscribeToBillingPlans((_map, list) => {
      setPlansList(list.filter((p) => p.active !== false));
    });
    return () => unsub();
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 h-16 lg:h-[72px] flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onBackHome()}
            className="text-[16px] whitespace-nowrap shrink-0 inline-flex items-center min-h-[44px]"
          >
            <BrandWordmark />
          </button>

          <nav
            className="hidden md:flex items-center gap-7 text-[14px] text-[#737373] dark:text-[#A3A3A3]"
            aria-label="Primary"
          >
            <button
              type="button"
              onClick={() => onBackHome()}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => onBackHome('features')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Features
            </button>
            <span className="font-medium text-[#111111] dark:text-[#FAFAFA] whitespace-nowrap shrink-0 py-1">
              Pricing
            </span>
            <button
              type="button"
              onClick={() => onBackHome('faq')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => onOpenInfo('help')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Help
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex min-h-[44px] items-center text-[14px] font-medium text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 px-3"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-5 py-2 text-[13px] sm:text-[14px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Get Started Free
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#262626]"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden overflow-hidden border-t border-[#E5E5E5]/80 dark:border-[#262626] bg-white dark:bg-[#0A0A0A]"
            >
              <div className="px-5 py-4 space-y-1 text-[15px]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackHome();
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackHome('features');
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Features
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackHome('faq');
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  FAQ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenInfo('help');
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Help &amp; Policies
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full min-h-[44px] text-left px-2 font-medium border-t border-[#E5E5E5]/70 dark:border-[#262626] mt-2 pt-2"
                >
                  Log in
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Centered Clean Pricing Canvas */}
      <main className="flex-1 max-w-[1160px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
        <div className="max-w-xl mx-auto text-center space-y-3 mb-10">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
            <Tag className="w-3.5 h-3.5" />
            <span>Pricing</span>
          </div>

          <h1 className="text-[clamp(2rem,4vw,3rem)] font-semibold tracking-[-0.035em] leading-[1.08] [text-wrap:balance]">
            Simple Pricing Structure
          </h1>

          <p className="text-sm sm:text-[15px] text-[#737373] dark:text-[#A3A3A3] leading-relaxed max-w-md mx-auto">
            Start free forever, or upgrade to Pro anytime with Mobile Money or card.
          </p>

          {/* Clean Toggle + Currency */}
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

        <PlanCardsTriad
          plansList={plansList}
          country={country}
          currency={currency}
          interval={interval}
          mode="marketing"
          onSelectPaidPlan={(planId) => {
            if (onOpenCheckout) {
              onOpenCheckout({ planId, interval, country });
            } else {
              onOpenAuth('signup');
            }
          }}
          onStartFree={() => onOpenAuth('signup')}
        />
      </main>

      <footer className="border-t border-[#E5E5E5]/80 dark:border-[#262626] bg-white dark:bg-[#111111]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#737373] dark:text-[#A3A3A3]">
          <p>
            © 2026 <BrandWordmark className="font-medium" />. Mobile Money &amp; cards via Flutterwave.
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onBackHome()}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => onOpenInfo('terms')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenInfo('help')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              Help
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
