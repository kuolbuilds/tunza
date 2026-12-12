import { FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Smartphone,
  X,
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
  formatProductLimit,
  getSupportedPaymentMethods,
  normalizeBillingCountry,
  resolvePlanPrice,
} from '../../lib/billingConfig';
import { initiateBillingCheckoutRemote } from '../../lib/tunzaBilling';

interface CheckoutModalProps {
  isOpen: boolean;
  store: StoreProfile;
  ownerEmail: string;
  plansList: BillingPlan[];
  initialPlanId: Exclude<PlanId, 'free'>;
  initialInterval: BillingInterval;
  onClose: () => void;
}

export function CheckoutModal({
  isOpen,
  store,
  ownerEmail,
  plansList,
  initialPlanId,
  initialInterval,
  onClose,
}: CheckoutModalProps) {
  const defaultCountry = normalizeBillingCountry(store.country);
  const [planId, setPlanId] = useState<Exclude<PlanId, 'free'>>(initialPlanId);
  const [interval, setInterval] = useState<BillingInterval>(initialInterval);
  const [country, setCountry] = useState<BillingCountryCode>(defaultCountry);
  const [currency, setCurrency] = useState<BillingCurrencyCode>(
    COUNTRY_CATALOG[defaultCountry].defaultCurrency
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('mtn_momo');
  const [phoneNumber, setPhoneNumber] = useState(store.whatsapp || store.phone || '');
  const [autoRenewConsent, setAutoRenewConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingTx, setPendingTx] = useState<{
    txRef: string;
    checkoutUrl: string;
    amount: number;
    currency: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const c = normalizeBillingCountry(store.country);
    const curr = COUNTRY_CATALOG[c].defaultCurrency;
    const methods = getSupportedPaymentMethods(c, curr);
    setPlanId(initialPlanId);
    setInterval(initialInterval);
    setCountry(c);
    setCurrency(curr);
    setPaymentMethod(methods[0] ?? 'card');
    setPhoneNumber(store.whatsapp || store.phone || '');
    setAutoRenewConsent(false);
    setError('');
    setPendingTx(null);
  }, [isOpen, initialPlanId, initialInterval, store.country, store.whatsapp, store.phone]);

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
  const selectedPlan =
    plansList.find((p) => p.id === planId) ||
    plansList.find((p) => p.id === 'pro') ||
    plansList[0];

  const amount = resolvePlanPrice(selectedPlan, country, currency, interval);
  const isCard = paymentMethod === 'card';
  const paidPlans = plansList.filter((p) => p.id !== 'free' && p.active);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!store.id) {
      setError('Store profile is not loaded yet.');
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
      setError('Enter your Mobile Money phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const redirectBase = `${window.location.origin}${window.location.pathname}`;
      const res = await initiateBillingCheckoutRemote({
        storeId: store.id,
        planId,
        interval,
        country,
        currency,
        paymentMethod,
        autoRenewRequested: isCard && autoRenewConsent,
        phoneNumber: !isCard ? phoneNumber.trim() : undefined,
        redirectUrl: redirectBase,
      });

      setPendingTx({
        txRef: res.txRef,
        checkoutUrl: res.checkoutUrl,
        amount: res.amount,
        currency: res.currency,
      });

      window.location.assign(res.checkoutUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start checkout. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full min-h-[42px] px-3.5 py-2 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          onClick={() => !submitting && onClose()}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
              <h2
                id="checkout-modal-title"
                className="text-base font-semibold tracking-[-0.015em]"
              >
                Checkout · {store.name}
              </h2>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close checkout"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingTx ? (
              <div className="p-6 space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Continue to payment</h3>
                    <p className="text-xs text-[#737373]">
                      Ref <span className="font-mono">{pendingTx.txRef}</span> ·{' '}
                      <strong>{formatBillingMoney(pendingTx.amount, pendingTx.currency)}</strong>
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                  >
                    Close
                  </button>
                  <a
                    href={pendingTx.checkoutUrl}
                    className="min-h-[40px] inline-flex items-center px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
                  >
                    Pay now
                  </a>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="p-5 space-y-4 max-h-[82vh] overflow-y-auto pb-safe"
              >
                {error && (
                  <div className="px-3.5 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1">
                      Plan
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
                          {p.name} ({formatProductLimit(p.maxProducts)} products)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1">
                      Billing cycle
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl min-h-[42px]">
                      <button
                        type="button"
                        onClick={() => setInterval('monthly')}
                        className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors ${
                          interval === 'monthly'
                            ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA]'
                            : 'text-[#737373]'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setInterval('yearly')}
                        className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors ${
                          interval === 'yearly'
                            ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA]'
                            : 'text-[#737373]'
                        }`}
                      >
                        Yearly
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1">
                      Country
                    </label>
                    <select
                      value={country}
                      onChange={(e) =>
                        handleCountryChange(e.target.value as BillingCountryCode)
                      }
                      className={inputClass}
                    >
                      {(Object.keys(COUNTRY_CATALOG) as BillingCountryCode[]).map(
                        (code) => (
                          <option key={code} value={code}>
                            {COUNTRY_CATALOG[code].name}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1">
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

                {!countryConfig.checkoutEnabled || supportedMethods.length === 0 ? (
                  <div className="p-3.5 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl text-xs text-[#737373]">
                    {countryConfig.note || 'Checkout unavailable in this market.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#737373]">
                      Payment method
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                            }}
                            className={`px-3.5 py-2.5 text-left rounded-xl border transition-colors flex items-center gap-2.5 ${
                              active
                                ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#1C1C1E]'
                                : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                            }`}
                          >
                            {m === 'card' ? (
                              <CreditCard className="w-4 h-4 shrink-0" />
                            ) : (
                              <Smartphone className="w-4 h-4 shrink-0" />
                            )}
                            <span className="text-xs font-medium truncate">
                              {meta.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!isCard && (
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1">
                          Mobile Money number
                        </label>
                        <input
                          type="tel"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="+256 772 000 000"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    )}

                    {isCard && (
                      <label className="flex items-start gap-2.5 p-3 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoRenewConsent}
                          onChange={(e) => setAutoRenewConsent(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-[#111111] dark:accent-[#FAFAFA] shrink-0"
                        />
                        <span className="text-xs text-[#737373] leading-snug">
                          Enable automatic {interval} card renewal via Flutterwave. Cancel anytime.
                        </span>
                      </label>
                    )}
                  </div>
                )}

                {/* Order Total */}
                <div className="pt-3 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">
                      {formatBillingMoney(amount, currency)}
                    </p>
                    <p className="text-[11px] text-[#737373] truncate max-w-[240px]">
                      {selectedPlan?.name} · {interval} · {ownerEmail || store.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={onClose}
                      className="min-h-[40px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        !countryConfig.checkoutEnabled ||
                        !amount ||
                        amount <= 0
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {submitting
                          ? 'Redirecting...'
                          : `Pay ${formatBillingMoney(amount, currency)}`}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
