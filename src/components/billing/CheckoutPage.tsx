import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPlan,
  PaymentMethodId,
  PlanId,
  StoreProfile,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  PAYMENT_METHOD_META,
  formatBillingMoney,
  getSupportedPaymentMethods,
  normalizeBillingCountry,
  resolvePlanPrice,
} from '../../lib/billingConfig';
import { initiateBillingCheckoutRemote } from '../../lib/tunzaBilling';
import { BrandWordmark } from '../common/BrandWordmark';
import {
  AirtelMoneyBadge,
  FlutterwaveMark,
  MastercardBadge,
  MpesaBadge,
  MtnMomoBadge,
  PaymentMethodBrandIcons,
  VisaBadge,
} from '../common/PaymentBrandIcons';

export interface CheckoutReturnNotice {
  type: 'success' | 'pending' | 'error';
  message: string;
  txRef?: string;
  planId?: PlanId;
}

interface CheckoutPageProps {
  isAuthenticated: boolean;
  store: StoreProfile | null;
  ownerEmail: string;
  plansList: BillingPlan[];
  initialPlanId: Exclude<PlanId, 'free'>;
  initialInterval: BillingInterval;
  initialCountry?: BillingCountryCode;
  returnNotice?: CheckoutReturnNotice | null;
  onRetryVerify?: () => void;
  onDismissNotice?: () => void;
  onBack: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenBillingHistory?: () => void;
}

const CHECKOUT_COUNTRIES: BillingCountryCode[] = ['UG', 'KE', 'TZ', 'RW'];

const DIAL_CODE_HINTS: Record<BillingCountryCode, string> = {
  UG: '+256 772 000 000',
  KE: '+254 712 000 000',
  TZ: '+255 712 000 000',
  RW: '+250 788 000 000',
  SS: '+211 912 000 000',
};

export function CheckoutPage({
  isAuthenticated,
  store,
  ownerEmail,
  plansList,
  initialPlanId,
  initialInterval,
  initialCountry,
  returnNotice = null,
  onRetryVerify,
  onDismissNotice,
  onBack,
  onOpenAuth,
  onOpenBillingHistory,
}: CheckoutPageProps) {
  const defaultCountry =
    initialCountry || normalizeBillingCountry(store?.country || 'Uganda');
  const [planId, setPlanId] = useState<Exclude<PlanId, 'free'>>(initialPlanId);
  const [interval, setInterval] = useState<BillingInterval>(initialInterval);
  const [country, setCountry] = useState<BillingCountryCode>(defaultCountry);
  const [currency, setCurrency] = useState<BillingCurrencyCode>(
    COUNTRY_CATALOG[defaultCountry]?.defaultCurrency || 'UGX'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(() => {
    const methods = getSupportedPaymentMethods(
      defaultCountry,
      COUNTRY_CATALOG[defaultCountry]?.defaultCurrency || 'UGX'
    );
    return methods[0] ?? 'card';
  });
  const [phoneNumber, setPhoneNumber] = useState(
    store?.whatsapp || store?.phone || ''
  );
  const [autoRenewConsent, setAutoRenewConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingRedirect, setPendingRedirect] = useState<{
    txRef: string;
    checkoutUrl: string;
    amount: number;
    currency: string;
  } | null>(null);

  useEffect(() => {
    setPlanId(initialPlanId);
    setInterval(initialInterval);
    const nextCountry =
      initialCountry || normalizeBillingCountry(store?.country || 'Uganda');
    const nextCurr = COUNTRY_CATALOG[nextCountry]?.defaultCurrency || 'UGX';
    const methods = getSupportedPaymentMethods(nextCountry, nextCurr);
    setCountry(nextCountry);
    setCurrency(nextCurr);
    setPaymentMethod(methods[0] ?? 'card');
  }, [initialPlanId, initialInterval, initialCountry, store?.country]);

  useEffect(() => {
    if (store?.whatsapp || store?.phone) {
      setPhoneNumber((prev) => prev || store.whatsapp || store.phone || '');
    }
  }, [store?.whatsapp, store?.phone]);

  const handleCountryChange = (nextCountry: BillingCountryCode) => {
    const cfg = COUNTRY_CATALOG[nextCountry];
    const nextCurrency = cfg.defaultCurrency;
    const methods = getSupportedPaymentMethods(nextCountry, nextCurrency);
    setCountry(nextCountry);
    setCurrency(nextCurrency);
    setPaymentMethod(methods[0] ?? 'card');
    setAutoRenewConsent(false);
    setError('');
  };

  const countryConfig = COUNTRY_CATALOG[country];
  const supportedMethods = getSupportedPaymentMethods(country, currency);
  const paidPlans = plansList.filter((p) => p.id !== 'free' && p.active !== false);
  const selectedPlan =
    paidPlans.find((p) => p.id === planId) ||
    paidPlans.find((p) => p.id === 'growth') ||
    paidPlans[0];

  const amount = resolvePlanPrice(selectedPlan, country, currency, interval);
  const isCard = paymentMethod === 'card';
  const receiptEmail = ownerEmail || store?.email || '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!store?.id) {
      setError('Sign in and create your store before completing checkout.');
      return;
    }
    if (!countryConfig.checkoutEnabled || supportedMethods.length === 0) {
      setError(countryConfig.note || 'Checkout is unavailable for this country.');
      return;
    }
    if (!amount || amount <= 0) {
      setError(`No price configured for ${selectedPlan?.name ?? planId}.`);
      return;
    }
    if (!isCard && phoneNumber.trim().length < 7) {
      setError('Enter the Mobile Money phone number you want to pay with.');
      return;
    }

    setSubmitting(true);
    try {
      const redirectUrl = `${window.location.origin}/checkout`;
      const res = await initiateBillingCheckoutRemote({
        storeId: store.id,
        planId,
        interval,
        country,
        currency,
        paymentMethod,
        autoRenewRequested: isCard && autoRenewConsent,
        phoneNumber: !isCard ? phoneNumber.trim() : undefined,
        redirectUrl,
      });

      setPendingRedirect({
        txRef: res.txRef,
        checkoutUrl: res.checkoutUrl,
        amount: res.amount,
        currency: res.currency,
      });

      window.location.assign(res.checkoutUrl);
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Unable to start Flutterwave checkout.';
      if (rawMsg.toLowerCase().includes('flutterwave_secret_key')) {
        setError(
          'Flutterwave is not connected yet. Add FLUTTERWAVE_SECRET_KEY and FLUTTERWAVE_SECRET_HASH to your Firebase Cloud Functions environment and redeploy functions.'
        );
      } else {
        setError(rawMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors';

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      {/* Checkout Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-white/95 dark:bg-[#111111]/95 backdrop-blur-xs">
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <span className="text-[#E5E5E5] dark:text-[#262626]" aria-hidden="true">
              |
            </span>
            <BrandWordmark className="text-[15px]" />
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Secured by</span>
            <FlutterwaveMark className="w-4 h-4" />
            <span className="font-medium text-[#111111] dark:text-[#FAFAFA]">
              Flutterwave
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {/* Return / Verification State */}
        {returnNotice ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-7 sm:p-9 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-[#F5F5F7] dark:bg-[#1E1E22] mx-auto flex items-center justify-center">
              {returnNotice.type === 'success' ? (
                <CheckCircle2 className="w-6 h-6 text-[#111111] dark:text-[#FAFAFA]" />
              ) : returnNotice.type === 'pending' ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#111111] dark:text-[#FAFAFA]" />
              ) : (
                <AlertCircle className="w-6 h-6 text-[#111111] dark:text-[#FAFAFA]" />
              )}
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold tracking-[-0.02em]">
                {returnNotice.type === 'success'
                  ? 'Payment verified'
                  : returnNotice.type === 'pending'
                    ? 'Confirming payment'
                    : 'Payment not completed'}
              </h1>
              <p className="text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
                {returnNotice.message}
              </p>
              {returnNotice.txRef && (
                <p className="text-xs font-mono text-[#737373] pt-1">
                  Ref: {returnNotice.txRef}
                </p>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              {returnNotice.type === 'pending' && onRetryVerify && (
                <button
                  type="button"
                  onClick={onRetryVerify}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check again</span>
                </button>
              )}
              {returnNotice.type === 'error' && onDismissNotice && (
                <button
                  type="button"
                  onClick={onDismissNotice}
                  className="min-h-[42px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90"
                >
                  Try again
                </button>
              )}
              {returnNotice.type === 'success' && onOpenBillingHistory && (
                <button
                  type="button"
                  onClick={onOpenBillingHistory}
                  className="min-h-[42px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90"
                >
                  View receipts &amp; billing
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="min-h-[42px] px-5 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
              >
                Back to dashboard
              </button>
            </div>
          </div>
        ) : !isAuthenticated || !store?.id ? (
          <div className="max-w-md mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-7 text-center space-y-4">
            <h1 className="text-lg font-semibold tracking-[-0.02em]">
              Sign in to complete checkout
            </h1>
            <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
              Sign in to your Tunza.shop account so your subscription attaches to your storefront.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[42px] px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="min-h-[42px] px-5 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
              >
                Create store
              </button>
            </div>
          </div>
        ) : pendingRedirect ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-7 sm:p-9 text-center space-y-5">
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#111111] dark:text-[#FAFAFA]" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-[-0.02em]">
                Opening Flutterwave Checkout
              </h1>
              <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                {formatBillingMoney(pendingRedirect.amount, pendingRedirect.currency)} · Ref{' '}
                <span className="font-mono">{pendingRedirect.txRef}</span>
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <a
                href={pendingRedirect.checkoutUrl}
                className="min-h-[42px] inline-flex items-center px-6 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
              >
                Continue to payment
              </a>
              <button
                type="button"
                onClick={() => setPendingRedirect(null)}
                className="min-h-[42px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start">
            {/* Left Column: Order Summary */}
            <section className="lg:col-span-5 bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-6">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#737373]">Order summary</p>
                <h1 className="text-xl font-semibold tracking-[-0.025em]">
                  {store.name}
                </h1>
                <p className="text-xs font-mono text-[#737373]">
                  tunza.shop/{store.handle}
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                <div>
                  <label className="block text-xs font-medium text-[#737373] mb-1.5">
                    Selected plan
                  </label>
                  <select
                    value={planId}
                    onChange={(e) =>
                      setPlanId(e.target.value as Exclude<PlanId, 'free'>)
                    }
                    className={inputClass}
                  >
                    {paidPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.maxProducts.toLocaleString()} products)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#737373] mb-1.5">
                    Billing cycle
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setInterval('monthly')}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        interval === 'monthly'
                          ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                          : 'text-[#737373]'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setInterval('yearly')}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        interval === 'yearly'
                          ? 'bg-white dark:bg-[#26262A] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                          : 'text-[#737373]'
                      }`}
                    >
                      Yearly · Save 16%
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Country
                    </label>
                    <select
                      value={country}
                      onChange={(e) =>
                        handleCountryChange(e.target.value as BillingCountryCode)
                      }
                      className={inputClass}
                    >
                      {CHECKOUT_COUNTRIES.map((code) => (
                        <option key={code} value={code}>
                          {COUNTRY_CATALOG[code].name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => {
                        const nextCurr = e.target.value as BillingCurrencyCode;
                        setCurrency(nextCurr);
                        const methods = getSupportedPaymentMethods(country, nextCurr);
                        if (methods.length > 0 && !methods.includes(paymentMethod)) {
                          setPaymentMethod(methods[0]);
                        }
                      }}
                      className={inputClass}
                    >
                      {countryConfig.supportedCurrencies.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="pt-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-[#737373] text-xs">
                  <span>
                    {selectedPlan?.name} ({interval === 'yearly' ? '12 months' : '1 month'})
                  </span>
                  <span className="font-mono tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                    {formatBillingMoney(amount, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#737373] text-xs">
                  <span>Sales commission</span>
                  <span className="font-mono tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                    {currency} 0
                  </span>
                </div>
                <div className="pt-3 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-baseline justify-between">
                  <span className="text-sm font-semibold">Total due today</span>
                  <span className="text-2xl font-semibold tracking-[-0.03em] tabular-nums">
                    {formatBillingMoney(amount, currency)}
                  </span>
                </div>
              </div>

              {/* Supported Real Payment Icons Strip */}
              <div className="pt-3 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#737373]">Accepted rails</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {country === 'KE' ? <MpesaBadge className="h-5 w-8" /> : <MtnMomoBadge className="h-5 w-8" />}
                  {country !== 'KE' && <AirtelMoneyBadge className="h-5 w-8" />}
                  <VisaBadge className="h-5 w-8" />
                  <MastercardBadge className="h-5 w-8" />
                </div>
              </div>
            </section>

            {/* Right Column: Payment Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white dark:bg-[#141416] border border-[#E5E5E5]/90 dark:border-[#262626] rounded-2xl p-6 sm:p-8 space-y-6"
            >
              <div>
                <h2 className="text-lg font-semibold tracking-[-0.02em]">
                  Payment method
                </h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  Select how you want to authorize payment via Flutterwave.
                </p>
              </div>

              {error && (
                <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-start gap-2.5 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {!countryConfig.checkoutEnabled || supportedMethods.length === 0 ? (
                <div className="p-4 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl text-xs text-[#737373]">
                  {countryConfig.note || 'Checkout is unavailable in this market.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {supportedMethods.map((m) => {
                    const meta = PAYMENT_METHOD_META[m];
                    const active = paymentMethod === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(m);
                          if (m !== 'card') setAutoRenewConsent(false);
                          setError('');
                        }}
                        className={`w-full p-4 text-left rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                          active
                            ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]'
                            : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <PaymentMethodBrandIcons method={m} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {meta.label}
                            </p>
                            <p className="text-xs text-[#737373] truncate mt-0.5">
                              {meta.subtitle}
                            </p>
                          </div>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                            active
                              ? 'border-[#111111] dark:border-[#FAFAFA]'
                              : 'border-[#D4D4D8] dark:border-[#3F3F46]'
                          }`}
                        >
                          {active && (
                            <span className="w-2 h-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!isCard && countryConfig.checkoutEnabled && (
                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-medium text-[#737373]">
                    Mobile Money phone number
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder={DIAL_CODE_HINTS[country] || '+256 772 000 000'}
                    className={`${inputClass} font-mono`}
                  />
                  <p className="text-[11px] text-[#737373]">
                    Flutterwave will prompt you to approve the charge on this number.
                  </p>
                </div>
              )}

              {isCard && countryConfig.checkoutEnabled && (
                <label className="flex items-start gap-3 p-4 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-2xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRenewConsent}
                    onChange={(e) => setAutoRenewConsent(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#111111] dark:accent-[#FAFAFA] shrink-0"
                  />
                  <span className="text-xs text-[#737373] leading-relaxed">
                    Enable automatic {interval} renewal via Flutterwave. We never store your card number or CVV, and you can cancel anytime.
                  </span>
                </label>
              )}

              <div className="pt-2 space-y-3">
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !countryConfig.checkoutEnabled ||
                    !amount ||
                    amount <= 0
                  }
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Connecting to Flutterwave...'
                      : `Pay ${formatBillingMoney(amount, currency)}`}
                  </span>
                </button>

                <p className="text-[11px] text-center text-[#737373] leading-relaxed">
                  Receipt sent to <span className="font-mono">{receiptEmail || 'your email'}</span>. Plan activates only after verified Flutterwave confirmation.
                </p>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
