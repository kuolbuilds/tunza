import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  BillingCountryCode,
  BillingCurrencyCode,
  BillingInterval,
  BillingPaymentRecord,
  BillingPlan,
  PaymentMethodId,
  PlanId,
  StoreProfile,
  StoreSubscriptionRecord,
} from '../../types/tunza';
import {
  COUNTRY_CATALOG,
  COUNTRY_DIAL_CODES,
  DEFAULT_PLANS,
  PAYMENT_METHOD_META,
  computeAnnualSavings,
  computeNextRenewalDateMs,
  formatBillingDate,
  formatBillingMoney,
  getSupportedMobileMoneyMethods,
  normalizeBillingCountry,
  resolvePlanPrice,
  validateAndNormalizeMobileMoneyPhone,
} from '../../lib/billingConfig';
import {
  initiateBillingCheckoutRemote,
  verifyBillingPaymentRemote,
} from '../../lib/tunzaBilling';
import { BrandWordmark } from '../common/BrandWordmark';
import { PaymentMethodBrandIcons } from '../common/PaymentBrandIcons';

export interface CheckoutReturnNotice {
  type: 'success' | 'pending' | 'failed' | 'cancelled' | 'expired' | 'error';
  message: string;
  txRef?: string;
  planId?: PlanId;
  interval?: BillingInterval;
  currentPeriodEndMs?: number;
  expiresAtMs?: number;
  amount?: number;
  currency?: BillingCurrencyCode;
  paymentMethod?: PaymentMethodId;
  phoneNumber?: string;
}

interface CheckoutPageProps {
  isAuthenticated: boolean;
  store: StoreProfile | null;
  ownerEmail: string;
  plansList: BillingPlan[];
  subscription?: StoreSubscriptionRecord | null;
  payments?: BillingPaymentRecord[];
  initialPlanId: Exclude<PlanId, 'free'>;
  initialInterval: BillingInterval;
  initialCountry?: BillingCountryCode;
  isSuccessRoute?: boolean;
  returnNotice?: CheckoutReturnNotice | null;
  onRetryVerify?: () => void;
  onDismissNotice?: () => void;
  onSyncUrl?: (path: string) => void;
  onBack: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenBillingHistory?: () => void;
}

interface ActiveSessionState {
  txRef: string;
  checkoutUrl: string;
  amount: number;
  currency: BillingCurrencyCode;
  interval: BillingInterval;
  paymentMethod: PaymentMethodId;
  phoneNumber: string;
  expiresAtMs: number;
  deduplicated?: boolean;
}

interface VerifiedSuccessState {
  txRef: string;
  planName: string;
  interval: BillingInterval;
  amount?: number;
  currency?: BillingCurrencyCode;
  paymentMethod?: PaymentMethodId;
  renewalDateMs?: number;
  storeName: string;
}

const CHECKOUT_COUNTRIES: BillingCountryCode[] = ['UG', 'KE', 'TZ', 'RW'];

const DIAL_CODE_PLACEHOLDERS: Record<BillingCountryCode, string> = {
  UG: '772 000 000',
  KE: '712 000 000',
  TZ: '712 000 000',
  RW: '788 000 000',
  SS: '912 000 000',
};

function createAttemptKey(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `ck_${Date.now()}_${rand}`;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function stripLeadingCountryCode(raw: string, country: BillingCountryCode): string {
  const clean = raw.trim();
  const dialDigits = COUNTRY_DIAL_CODES[country]?.replace('+', '') || '';
  const digitsOnly = clean.replace(/[\s\-().]/g, '');
  if (dialDigits && digitsOnly.startsWith(`+${dialDigits}`)) {
    return digitsOnly.slice(dialDigits.length + 1);
  }
  if (dialDigits && digitsOnly.startsWith(dialDigits) && digitsOnly.length > 9) {
    return digitsOnly.slice(dialDigits.length);
  }
  return clean;
}

export function CheckoutPage({
  isAuthenticated,
  store,
  ownerEmail,
  plansList,
  subscription = null,
  payments = [],
  initialPlanId,
  initialInterval,
  initialCountry,
  isSuccessRoute = false,
  returnNotice = null,
  onRetryVerify,
  onDismissNotice,
  onSyncUrl,
  onBack,
  onOpenAuth,
  onOpenBillingHistory,
}: CheckoutPageProps) {
  const defaultCountry =
    initialCountry || normalizeBillingCountry(store?.country || 'Uganda');

  const [interval, setInterval] = useState<BillingInterval>(initialInterval);
  const [country, setCountry] = useState<BillingCountryCode>(defaultCountry);
  const [currency, setCurrency] = useState<BillingCurrencyCode>(
    COUNTRY_CATALOG[defaultCountry]?.defaultCurrency || 'UGX'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(() => {
    const methods = getSupportedMobileMoneyMethods(
      defaultCountry,
      COUNTRY_CATALOG[defaultCountry]?.defaultCurrency || 'UGX'
    );
    return methods[0] ?? 'mtn_momo';
  });

  const [phoneInput, setPhoneInput] = useState(() =>
    stripLeadingCountryCode(store?.phone || store?.whatsapp || '', defaultCountry)
  );
  const [phoneTouched, setPhoneTouched] = useState(false);

  const [attemptKey, setAttemptKey] = useState<string>(createAttemptKey);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingManual, setVerifyingManual] = useState(false);
  const [cancellingPending, setCancellingPending] = useState(false);
  const [formError, setFormError] = useState('');
  const [duplicateConflictMessage, setDuplicateConflictMessage] = useState('');

  const [activeSession, setActiveSession] = useState<ActiveSessionState | null>(null);
  const [terminalState, setTerminalState] = useState<{
    kind: 'failed' | 'cancelled' | 'expired';
    message: string;
    txRef?: string;
  } | null>(null);
  const [verifiedSuccess, setVerifiedSuccess] = useState<VerifiedSuccessState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const submittingLockRef = useRef(false);

  // Sync URL cleanly when transition to verified success screen happens
  useEffect(() => {
    if (verifiedSuccess) {
      onSyncUrl?.('/checkout/success');
    }
  }, [verifiedSuccess, onSyncUrl]);

  // Sync defaults when store country or draft changes
  useEffect(() => {
    setInterval(initialInterval);
    const nextCountry =
      initialCountry || normalizeBillingCountry(store?.country || 'Uganda');
    const nextCurr = COUNTRY_CATALOG[nextCountry]?.defaultCurrency || 'UGX';
    const methods = getSupportedMobileMoneyMethods(nextCountry, nextCurr);
    setCountry(nextCountry);
    setCurrency(nextCurr);
    if (methods.length > 0) {
      setPaymentMethod(methods[0]);
    }
  }, [initialPlanId, initialInterval, initialCountry, store?.country]);

  useEffect(() => {
    const candidate = store?.phone || store?.whatsapp || '';
    if (candidate) {
      setPhoneInput((prev) => prev || stripLeadingCountryCode(candidate, defaultCountry));
    }
  }, [store?.phone, store?.whatsapp, defaultCountry]);

  // Reflect redirect verification notices passed from App.tsx
  useEffect(() => {
    if (!returnNotice) return;
    if (returnNotice.type === 'success') {
      const matchedPay = returnNotice.txRef
        ? payments.find((p) => p.txRef === returnNotice.txRef)
        : payments.find((p) => p.status === 'successful');
      setActiveSession(null);
      setTerminalState(null);
      setVerifiedSuccess({
        txRef: returnNotice.txRef || matchedPay?.txRef || '',
        planName: 'Pro',
        interval:
          returnNotice.interval ||
          matchedPay?.interval ||
          subscription?.interval ||
          interval,
        amount: returnNotice.amount ?? matchedPay?.amount,
        currency: returnNotice.currency ?? matchedPay?.currency ?? subscription?.currency,
        paymentMethod:
          returnNotice.paymentMethod ?? matchedPay?.paymentMethod ?? subscription?.paymentMethod,
        renewalDateMs:
          returnNotice.currentPeriodEndMs ?? subscription?.currentPeriodEndMs,
        storeName: store?.name || 'Your store',
      });
      return;
    }

    if (returnNotice.type === 'pending' && returnNotice.txRef) {
      const matchedPay = payments.find((p) => p.txRef === returnNotice.txRef);
      setTerminalState(null);
      setActiveSession((prev) => ({
        txRef: returnNotice.txRef!,
        checkoutUrl: prev?.checkoutUrl || matchedPay?.checkoutUrl || '',
        amount:
          returnNotice.amount ??
          matchedPay?.amount ??
          prev?.amount ??
          (resolvePlanPrice(DEFAULT_PLANS.pro, country, currency, interval) || 20000),
        currency: returnNotice.currency ?? matchedPay?.currency ?? prev?.currency ?? currency,
        interval: returnNotice.interval ?? matchedPay?.interval ?? prev?.interval ?? interval,
        paymentMethod:
          returnNotice.paymentMethod ??
          matchedPay?.paymentMethod ??
          prev?.paymentMethod ??
          paymentMethod,
        phoneNumber:
          returnNotice.phoneNumber ?? matchedPay?.phoneNumber ?? prev?.phoneNumber ?? '',
        expiresAtMs:
          returnNotice.expiresAtMs ??
          matchedPay?.expiresAtMs ??
          prev?.expiresAtMs ??
          Date.now() + 30 * 60 * 1000,
        deduplicated: prev?.deduplicated,
      }));
      return;
    }

    if (
      returnNotice.type === 'failed' ||
      returnNotice.type === 'cancelled' ||
      returnNotice.type === 'expired' ||
      returnNotice.type === 'error'
    ) {
      setActiveSession(null);
      setTerminalState({
        kind:
          returnNotice.type === 'cancelled'
            ? 'cancelled'
            : returnNotice.type === 'expired'
              ? 'expired'
              : 'failed',
        message: returnNotice.message,
        txRef: returnNotice.txRef,
      });
    }
  }, [returnNotice, payments, subscription, store?.name, country, currency, interval, paymentMethod]);

  // If loaded directly on /checkout/success and subscription is active Pro, render verified state; otherwise bounce to /checkout
  useEffect(() => {
    if (!isSuccessRoute || verifiedSuccess || returnNotice) return;
    if (subscription?.status === 'active' && subscription.effectivePlanId === 'pro') {
      const latestPaid = payments.find((p) => p.status === 'successful');
      setVerifiedSuccess({
        txRef: subscription.lastTxRef || latestPaid?.txRef || '',
        planName: 'Pro',
        interval: subscription.interval,
        amount: latestPaid?.amount,
        currency: subscription.currency,
        paymentMethod: subscription.paymentMethod,
        renewalDateMs: subscription.currentPeriodEndMs,
        storeName: store?.name || 'Your store',
      });
    } else if (!returnNotice) {
      onSyncUrl?.('/checkout');
    }
  }, [isSuccessRoute, verifiedSuccess, returnNotice, subscription, payments, store?.name, onSyncUrl]);

  // Reactive Firestore payment listener while pending (catches Flutterwave webhooks instantaneously)
  useEffect(() => {
    if (!activeSession?.txRef) return;
    const match = payments.find((p) => p.txRef === activeSession.txRef);
    if (!match) return;

    if (match.status === 'successful') {
      setActiveSession(null);
      setVerifiedSuccess({
        txRef: match.txRef,
        planName: 'Pro',
        interval: match.interval,
        amount: match.amount,
        currency: match.currency,
        paymentMethod: match.paymentMethod,
        renewalDateMs: subscription?.currentPeriodEndMs,
        storeName: store?.name || 'Your store',
      });
    } else if (match.status === 'failed' || match.status === 'cancelled' || match.status === 'expired') {
      setActiveSession(null);
      setTerminalState({
        kind: match.status,
        message:
          match.failureReason ||
          (match.status === 'cancelled'
            ? 'Payment was cancelled before completion.'
            : match.status === 'expired'
              ? 'This payment session expired before Mobile Money confirmation.'
              : 'Payment could not be completed.'),
        txRef: match.txRef,
      });
    }
  }, [payments, activeSession?.txRef, subscription?.currentPeriodEndMs, store?.name]);

  // 1-second session countdown ticker while on Pending screen
  useEffect(() => {
    if (!activeSession) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession]);

  // Server-side verification polling every 4 seconds while payment session is pending
  useEffect(() => {
    if (!activeSession?.txRef) return;
    let disposed = false;

    const checkStatus = async () => {
      try {
        const res = await verifyBillingPaymentRemote({ txRef: activeSession.txRef });
        if (disposed) return;
        if (res.status === 'successful') {
          setActiveSession(null);
          setVerifiedSuccess({
            txRef: res.txRef || activeSession.txRef,
            planName: 'Pro',
            interval: res.interval || activeSession.interval,
            amount: activeSession.amount,
            currency: activeSession.currency,
            paymentMethod: activeSession.paymentMethod,
            renewalDateMs: res.currentPeriodEndMs ?? subscription?.currentPeriodEndMs,
            storeName: store?.name || 'Your store',
          });
        } else if (res.status === 'failed' || res.status === 'cancelled' || res.status === 'expired') {
          setActiveSession(null);
          setTerminalState({
            kind: res.status,
            message:
              res.message ||
              (res.status === 'cancelled'
                ? 'Payment was cancelled before confirmation.'
                : res.status === 'expired'
                  ? 'This payment session expired before confirmation.'
                  : 'Payment was declined by the provider.'),
            txRef: res.txRef || activeSession.txRef,
          });
        } else if (res.expiresAtMs) {
          setActiveSession((prev) =>
            prev && prev.txRef === activeSession.txRef
              ? { ...prev, expiresAtMs: res.expiresAtMs! }
              : prev
          );
        }
      } catch {
        // Silent retry on transient network error during polling
      }
    };

    const pollTimer = window.setInterval(() => {
      void checkStatus();
    }, 4500);

    return () => {
      disposed = true;
      window.clearInterval(pollTimer);
    };
  }, [
    activeSession?.txRef,
    activeSession?.interval,
    activeSession?.amount,
    activeSession?.currency,
    activeSession?.paymentMethod,
    subscription?.currentPeriodEndMs,
    store?.name,
  ]);

  const handleCountryChange = (nextCountry: BillingCountryCode) => {
    const cfg = COUNTRY_CATALOG[nextCountry];
    const nextCurrency = cfg.defaultCurrency;
    const methods = getSupportedMobileMoneyMethods(nextCountry, nextCurrency);
    setCountry(nextCountry);
    setCurrency(nextCurrency);
    if (methods.length > 0) {
      setPaymentMethod(methods[0]);
    }
    setFormError('');
    setDuplicateConflictMessage('');
  };

  const countryConfig = COUNTRY_CATALOG[country];
  const supportedMoMoMethods = useMemo(
    () => getSupportedMobileMoneyMethods(country, currency),
    [country, currency]
  );

  const proPlan = useMemo(
    () => plansList.find((p) => p.id === 'pro') || DEFAULT_PLANS.pro,
    [plansList]
  );

  const monthlyAmount = resolvePlanPrice(proPlan, country, currency, 'monthly');
  const yearlyAmount = resolvePlanPrice(proPlan, country, currency, 'yearly');
  const selectedAmount = resolvePlanPrice(proPlan, country, currency, interval);
  const annualSavings = computeAnnualSavings(proPlan, country, currency);
  const receiptEmail = ownerEmail || store?.email || '';
  const estimatedNextRenewalMs = useMemo(
    () => computeNextRenewalDateMs(Date.now(), interval),
    [interval]
  );

  const phoneValidation = useMemo(
    () => validateAndNormalizeMobileMoneyPhone(country, phoneInput),
    [country, phoneInput]
  );

  const startFreshCheckoutAttempt = () => {
    setTerminalState(null);
    setActiveSession(null);
    setFormError('');
    setDuplicateConflictMessage('');
    setAttemptKey(createAttemptKey());
    onDismissNotice?.();
    onSyncUrl?.('/checkout');
  };

  const submitCheckout = async (replacePending = false) => {
    if (submittingLockRef.current) return;
    setFormError('');
    setDuplicateConflictMessage('');
    setPhoneTouched(true);

    if (!store?.id) {
      setFormError('Sign in and create your store before completing checkout.');
      return;
    }
    if (!countryConfig.checkoutEnabled || supportedMoMoMethods.length === 0) {
      setFormError(
        countryConfig.note || 'Mobile Money checkout is not yet available for this country.'
      );
      return;
    }
    if (!supportedMoMoMethods.includes(paymentMethod)) {
      setFormError('Select a supported Mobile Money provider.');
      return;
    }
    if (!selectedAmount || selectedAmount <= 0) {
      setFormError('Subscription pricing is not configured for this country.');
      return;
    }
    if (!phoneValidation.ok) {
      setFormError(phoneValidation.error);
      return;
    }

    submittingLockRef.current = true;
    setSubmitting(true);
    try {
      const redirectUrl = `${window.location.origin}/checkout`;
      const res = await initiateBillingCheckoutRemote({
        storeId: store.id,
        planId: 'pro',
        interval,
        country,
        currency,
        paymentMethod,
        autoRenewRequested: false,
        phoneNumber: phoneValidation.e164,
        redirectUrl,
        idempotencyKey: attemptKey,
        replacePending,
      });

      setTerminalState(null);
      setActiveSession({
        txRef: res.txRef,
        checkoutUrl: res.checkoutUrl,
        amount: res.amount,
        currency: res.currency,
        interval: res.interval || interval,
        paymentMethod,
        phoneNumber: phoneValidation.e164,
        expiresAtMs: res.expiresAtMs || Date.now() + 30 * 60 * 1000,
        deduplicated: Boolean(res.deduplicated),
      });
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Unable to start Mobile Money checkout.';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('already pending') || lower.includes('already-exists')) {
        setDuplicateConflictMessage(
          'You already have an active pending Mobile Money payment session for this store. You can replace it to pay with your updated details.'
        );
      } else if (lower.includes('flutterwave_secret_key')) {
        setFormError(
          'Mobile Money payments are not configured on the server yet. Add FLUTTERWAVE_SECRET_KEY and FLUTTERWAVE_SECRET_HASH to Firebase Cloud Functions secrets.'
        );
      } else {
        setFormError(rawMsg);
      }
    } finally {
      submittingLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitCheckout(false);
  };

  const handleManualVerify = async () => {
    if (!activeSession) {
      onRetryVerify?.();
      return;
    }
    setVerifyingManual(true);
    try {
      const res = await verifyBillingPaymentRemote({ txRef: activeSession.txRef });
      if (res.status === 'successful') {
        setActiveSession(null);
        setVerifiedSuccess({
          txRef: res.txRef || activeSession.txRef,
          planName: 'Pro',
          interval: res.interval || activeSession.interval,
          amount: activeSession.amount,
          currency: activeSession.currency,
          paymentMethod: activeSession.paymentMethod,
          renewalDateMs: res.currentPeriodEndMs ?? subscription?.currentPeriodEndMs,
          storeName: store?.name || 'Your store',
        });
      } else if (res.status === 'failed' || res.status === 'cancelled' || res.status === 'expired') {
        setActiveSession(null);
        setTerminalState({
          kind: res.status,
          message: res.message || 'Payment could not be confirmed.',
          txRef: res.txRef || activeSession.txRef,
        });
      } else if (res.message) {
        setFormError('');
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not check payment status right now.'
      );
    } finally {
      setVerifyingManual(false);
    }
  };

  const handleCancelPending = async () => {
    if (!activeSession) return;
    setCancellingPending(true);
    try {
      const res = await verifyBillingPaymentRemote({
        txRef: activeSession.txRef,
        cancelled: true,
      });
      if (res.status === 'successful') {
        setActiveSession(null);
        setVerifiedSuccess({
          txRef: res.txRef || activeSession.txRef,
          planName: 'Pro',
          interval: res.interval || activeSession.interval,
          amount: activeSession.amount,
          currency: activeSession.currency,
          paymentMethod: activeSession.paymentMethod,
          renewalDateMs: res.currentPeriodEndMs ?? subscription?.currentPeriodEndMs,
          storeName: store?.name || 'Your store',
        });
      } else {
        setActiveSession(null);
        setTerminalState({
          kind: 'cancelled',
          message:
            res.message ||
            'Payment was cancelled before completion. No subscription charge was applied.',
          txRef: res.txRef || activeSession.txRef,
        });
      }
    } catch {
      setActiveSession(null);
      setTerminalState({
        kind: 'cancelled',
        message: 'Payment attempt cancelled. Your store plan was not changed.',
        txRef: activeSession.txRef,
      });
    } finally {
      setCancellingPending(false);
    }
  };

  const sessionRemainingMs = activeSession
    ? Math.max(0, activeSession.expiresAtMs - nowMs)
    : 0;
  const sessionLocallyExpired = Boolean(activeSession && sessionRemainingMs <= 0);

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5] dark:border-[#262626] bg-white/95 dark:bg-[#0F0F10]/95 backdrop-blur-xs">
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <span className="text-[#E5E5E5] dark:text-[#262626]" aria-hidden="true">
              /
            </span>
            <BrandWordmark className="text-[15px]" />
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-[#525252] dark:text-[#A3A3A3] whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 text-[#111111] dark:text-[#FAFAFA]" />
            <span>Subscription Checkout</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {/* 1. Payment Success Page */}
        {verifiedSuccess ? (
          <section className="max-w-xl mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-8 sm:p-10 space-y-8">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#737373]">
                  Payment Confirmed
                </p>
                <h1 className="text-2xl font-semibold tracking-[-0.025em]">
                  Tunza.shop {verifiedSuccess.planName} is active
                </h1>
                <p className="text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                  Payment has been verified server-side and all Pro features are now unlocked for{' '}
                  <span className="font-medium text-[#111111] dark:text-[#FAFAFA]">
                    {verifiedSuccess.storeName}
                  </span>
                  .
                </p>
              </div>
            </div>

            <dl className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626] text-sm">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[#737373]">Subscription</dt>
                <dd className="font-medium">Tunza.shop {verifiedSuccess.planName}</dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[#737373]">Billing period</dt>
                <dd className="font-medium capitalize">{verifiedSuccess.interval}</dd>
              </div>
              {typeof verifiedSuccess.amount === 'number' && verifiedSuccess.currency && (
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-[#737373]">Amount paid</dt>
                  <dd className="font-mono tabular-nums font-medium">
                    {formatBillingMoney(verifiedSuccess.amount, verifiedSuccess.currency)}
                  </dd>
                </div>
              )}
              {verifiedSuccess.paymentMethod && (
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-[#737373]">Payment method</dt>
                  <dd className="font-medium">
                    {PAYMENT_METHOD_META[verifiedSuccess.paymentMethod]?.label ||
                      verifiedSuccess.paymentMethod}
                  </dd>
                </div>
              )}
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[#737373]">Valid &amp; renews on</dt>
                <dd className="font-medium tabular-nums">
                  {verifiedSuccess.renewalDateMs
                    ? formatBillingDate(verifiedSuccess.renewalDateMs)
                    : formatBillingDate(
                        computeNextRenewalDateMs(Date.now(), verifiedSuccess.interval)
                      )}
                </dd>
              </div>
              {verifiedSuccess.txRef && (
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-[#737373]">Reference</dt>
                  <dd className="font-mono text-xs text-[#525252] dark:text-[#A3A3A3] truncate max-w-[260px]">
                    {verifiedSuccess.txRef}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onBack}
                className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Go to Dashboard
              </button>
              {onOpenBillingHistory && (
                <button
                  type="button"
                  onClick={onOpenBillingHistory}
                  className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
                >
                  View Billing &amp; Invoices
                </button>
              )}
            </div>
          </section>
        ) : !isAuthenticated || !store?.id ? (
          /* 2. Unauthenticated Guard */
          <section className="max-w-md mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-8 text-center space-y-5">
            <div className="space-y-2">
              <h1 className="text-xl font-semibold tracking-[-0.02em]">
                Sign in to subscribe your store
              </h1>
              <p className="text-sm text-[#737373] leading-relaxed">
                This checkout upgrades your Tunza.shop store subscription. Sign in to continue.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl whitespace-nowrap"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="min-h-[44px] px-5 py-2 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl whitespace-nowrap"
              >
                Create store
              </button>
            </div>
          </section>
        ) : activeSession ? (
          /* 3. Payment Pending / Expired Session Screen */
          <section className="max-w-xl mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-8 sm:p-10 space-y-7">
            {sessionLocallyExpired ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="w-11 h-11 rounded-full bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                  <h1 className="text-xl font-semibold tracking-[-0.02em]">
                    Payment session expired
                  </h1>
                  <p className="text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                    This Mobile Money payment session timed out before confirmation was received. No subscription changes were made.
                  </p>
                  <p className="text-xs font-mono text-[#737373]">
                    Reference: {activeSession.txRef}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={startFreshCheckoutAttempt}
                    className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-90 whitespace-nowrap"
                  >
                    Start a new payment
                  </button>
                  <button
                    type="button"
                    onClick={handleManualVerify}
                    disabled={verifyingManual}
                    className="min-h-[46px] px-5 py-2.5 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] whitespace-nowrap"
                  >
                    {verifyingManual ? 'Checking...' : 'Check status once'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-7">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="w-11 h-11 rounded-full bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                    <h1 className="text-xl font-semibold tracking-[-0.02em]">
                      Waiting for Mobile Money confirmation
                    </h1>
                    <p className="text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                      Approve the payment request sent to{' '}
                      <span className="font-mono font-medium text-[#111111] dark:text-[#FAFAFA]">
                        {activeSession.phoneNumber || 'your phone'}
                      </span>{' '}
                      to activate Tunza.shop Pro. We check confirmation automatically.
                    </p>
                  </div>
                </div>

                {activeSession.deduplicated && (
                  <div className="px-4 py-3 text-xs bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl text-[#525252] dark:text-[#A3A3A3]">
                    Resumed your active payment session to prevent duplicate charges.
                  </div>
                )}

                {formError && (
                  <div className="px-4 py-3 text-xs bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <dl className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626] text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Provider</dt>
                    <dd className="font-medium">
                      {PAYMENT_METHOD_META[activeSession.paymentMethod]?.label ||
                        activeSession.paymentMethod}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Amount</dt>
                    <dd className="font-mono tabular-nums font-medium">
                      {formatBillingMoney(activeSession.amount, activeSession.currency)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Session expires in</dt>
                    <dd className="font-mono tabular-nums font-medium">
                      {formatCountdown(sessionRemainingMs)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Reference</dt>
                    <dd className="font-mono text-xs text-[#525252] dark:text-[#A3A3A3] truncate max-w-[260px]">
                      {activeSession.txRef}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-3">
                  {activeSession.checkoutUrl && (
                    <a
                      href={activeSession.checkoutUrl}
                      target="_top"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <span>Authorize payment with Flutterwave</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleManualVerify}
                      disabled={verifyingManual || cancellingPending}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${verifyingManual ? 'animate-spin' : ''}`}
                      />
                      <span>{verifyingManual ? 'Verifying...' : 'Check payment status'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCancelPending}
                      disabled={verifyingManual || cancellingPending}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl text-[#525252] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{cancellingPending ? 'Cancelling...' : 'Cancel payment'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : terminalState ? (
          /* 4. Failed / Cancelled / Expired Screen */
          <section className="max-w-lg mx-auto bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-8 sm:p-10 space-y-6">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-full bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center">
                {terminalState.kind === 'expired' ? (
                  <Clock className="w-5 h-5" />
                ) : terminalState.kind === 'cancelled' ? (
                  <XCircle className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
              </div>
              <h1 className="text-xl font-semibold tracking-[-0.02em]">
                {terminalState.kind === 'cancelled'
                  ? 'Payment cancelled'
                  : terminalState.kind === 'expired'
                    ? 'Payment session expired'
                    : 'Payment not completed'}
              </h1>
              <p className="text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                {terminalState.message}
              </p>
              {terminalState.txRef && (
                <p className="text-xs font-mono text-[#737373] pt-1">
                  Reference: {terminalState.txRef}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={startFreshCheckoutAttempt}
                className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-90 whitespace-nowrap"
              >
                {terminalState.kind === 'expired' ? 'Start a new payment' : 'Try again'}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[46px] px-5 py-2.5 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] whitespace-nowrap"
              >
                Back to Billing
              </button>
            </div>
          </section>
        ) : (
          /* 5. Main Single-Page Merchant Subscription Checkout */
          <div className="space-y-8">
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#737373]">
                Tunza.shop Plan Upgrade
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                Subscribe {store.name} to Pro
              </h1>
              <p className="text-sm text-[#525252] dark:text-[#A3A3A3]">
                This checkout covers your store&apos;s Tunza.shop subscription via Mobile Money.
              </p>
            </div>

            <form
              onSubmit={handleFormSubmit}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              {/* Left Column: Sections 1 – 4 */}
              <div className="lg:col-span-7 space-y-6">
                {/* SECTION 1: Subscription Summary */}
                <section className="bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#737373]">
                        1. Subscription Summary
                      </p>
                      <h2 className="text-lg font-semibold tracking-[-0.02em]">
                        Tunza.shop {proPlan.name}
                      </h2>
                      <p className="text-xs text-[#737373]">{proPlan.tagline}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg sm:text-xl font-semibold tabular-nums tracking-[-0.02em]">
                        {formatBillingMoney(selectedAmount, currency)}
                      </p>
                      <p className="text-xs text-[#737373]">
                        per {interval === 'yearly' ? 'year' : 'month'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
                    <p className="text-xs font-medium text-[#737373] mb-3">
                      Included with Pro
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
                      {proPlan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#111111] dark:text-[#FAFAFA]" />
                          <span className="text-[#262626] dark:text-[#E5E5E5] text-[13px] leading-snug">
                            {feature}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* SECTION 2: Billing Period */}
                <section className="bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#737373]">
                      2. Billing Period
                    </p>
                    <h2 className="text-base font-semibold tracking-[-0.02em] mt-1">
                      Choose how often you pay
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setInterval('monthly');
                        setFormError('');
                      }}
                      className={`p-4 text-left rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                        interval === 'monthly'
                          ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F5] dark:bg-[#1C1C1E]'
                          : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">Monthly</span>
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            interval === 'monthly'
                              ? 'border-[#111111] dark:border-[#FAFAFA]'
                              : 'border-[#D4D4D8] dark:border-[#3F3F46]'
                          }`}
                        >
                          {interval === 'monthly' && (
                            <span className="w-2 h-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                          )}
                        </span>
                      </div>
                      <div>
                        <p className="text-base font-semibold tabular-nums">
                          {formatBillingMoney(monthlyAmount, currency)}
                        </p>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Billed every month
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInterval('yearly');
                        setFormError('');
                      }}
                      className={`p-4 text-left rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                        interval === 'yearly'
                          ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F5] dark:bg-[#1C1C1E]'
                          : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">Yearly</span>
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            interval === 'yearly'
                              ? 'border-[#111111] dark:border-[#FAFAFA]'
                              : 'border-[#D4D4D8] dark:border-[#3F3F46]'
                          }`}
                        >
                          {interval === 'yearly' && (
                            <span className="w-2 h-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                          )}
                        </span>
                      </div>
                      <div>
                        <p className="text-base font-semibold tabular-nums">
                          {formatBillingMoney(yearlyAmount, currency)}
                        </p>
                        <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5 font-medium">
                          {annualSavings > 0
                            ? `Save ${formatBillingMoney(annualSavings, currency)} per year`
                            : 'Billed every 12 months'}
                        </p>
                      </div>
                    </button>
                  </div>
                </section>

                {/* SECTION 3: Payment Method */}
                <section className="bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#737373]">
                        3. Payment Method
                      </p>
                      <h2 className="text-base font-semibold tracking-[-0.02em] mt-1">
                        Select Mobile Money provider
                      </h2>
                    </div>

                    <div className="shrink-0">
                      <label htmlFor="billing-country" className="sr-only">
                        Billing country
                      </label>
                      <select
                        id="billing-country"
                        value={country}
                        onChange={(e) =>
                          handleCountryChange(e.target.value as BillingCountryCode)
                        }
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-lg focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA]"
                      >
                        {CHECKOUT_COUNTRIES.map((code) => (
                          <option key={code} value={code}>
                            {COUNTRY_CATALOG[code].name} ({COUNTRY_CATALOG[code].defaultCurrency})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {!countryConfig.checkoutEnabled || supportedMoMoMethods.length === 0 ? (
                    <div className="p-4 bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl text-xs text-[#525252] dark:text-[#A3A3A3]">
                      {countryConfig.note ||
                        'Mobile Money checkout is not yet available for this country.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {supportedMoMoMethods.map((method) => {
                        const meta = PAYMENT_METHOD_META[method];
                        const isSelected = paymentMethod === method;
                        return (
                          <button
                            key={method}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(method);
                              setFormError('');
                            }}
                            className={`w-full p-4 text-left rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                              isSelected
                                ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F5] dark:bg-[#1C1C1E]'
                                : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <PaymentMethodBrandIcons method={method} />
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
                                isSelected
                                  ? 'border-[#111111] dark:border-[#FAFAFA]'
                                  : 'border-[#D4D4D8] dark:border-[#3F3F46]'
                              }`}
                            >
                              {isSelected && (
                                <span className="w-2 h-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* SECTION 4: Phone Number */}
                <section className="bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#737373]">
                      4. Phone Number
                    </p>
                    <h2 className="text-base font-semibold tracking-[-0.02em] mt-1">
                      Mobile Money number
                    </h2>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="momo-phone"
                      className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A3]"
                    >
                      Registered {PAYMENT_METHOD_META[paymentMethod]?.label || 'Mobile Money'} phone number
                    </label>

                    <div className="flex items-stretch gap-2">
                      <select
                        aria-label="Country dial code"
                        value={country}
                        onChange={(e) =>
                          handleCountryChange(e.target.value as BillingCountryCode)
                        }
                        className="min-h-[46px] px-3 py-2 text-sm font-mono bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA] shrink-0"
                      >
                        {CHECKOUT_COUNTRIES.map((code) => (
                          <option key={code} value={code}>
                            {code} ({COUNTRY_DIAL_CODES[code]})
                          </option>
                        ))}
                      </select>

                      <div className="relative flex-1">
                        <input
                          id="momo-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          value={phoneInput}
                          onChange={(e) => {
                            setPhoneInput(e.target.value);
                            setFormError('');
                          }}
                          onBlur={() => setPhoneTouched(true)}
                          placeholder={DIAL_CODE_PLACEHOLDERS[country] || '772 000 000'}
                          className="w-full min-h-[46px] pl-3.5 pr-10 py-2.5 text-base sm:text-sm font-mono bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] focus:outline-none transition-colors"
                        />
                        <Smartphone
                          aria-hidden="true"
                          className="w-4 h-4 text-[#737373] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        />
                      </div>
                    </div>

                    {phoneTouched && !phoneValidation.ok ? (
                      <p className="text-xs text-[#111111] dark:text-[#FAFAFA] font-medium">
                        {phoneValidation.error}
                      </p>
                    ) : (
                      <p className="text-xs text-[#737373] leading-relaxed">
                        This number will receive a Mobile Money payment request to confirm your payment.
                      </p>
                    )}
                  </div>
                </section>
              </div>

              {/* Right Column: SECTION 5 — Payment Summary */}
              <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-6 sm:p-7 space-y-6">
                <div className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#737373]">
                    5. Payment Summary
                  </p>
                  <h2 className="text-lg font-semibold tracking-[-0.02em]">
                    Review &amp; Pay
                  </h2>
                </div>

                {formError && (
                  <div className="px-4 py-3 text-xs bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-start gap-2.5 leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                {duplicateConflictMessage && (
                  <div className="p-4 text-xs bg-[#F5F5F5] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl space-y-3">
                    <p className="leading-relaxed">{duplicateConflictMessage}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void submitCheckout(true)}
                        disabled={submitting}
                        className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-lg whitespace-nowrap"
                      >
                        Cancel previous &amp; pay now
                      </button>
                    </div>
                  </div>
                )}

                <dl className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626] text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Selected subscription</dt>
                    <dd className="font-medium text-right">Tunza.shop {proPlan.name}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Store</dt>
                    <dd className="font-medium text-right truncate max-w-[200px]">
                      {store.name}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Billing period</dt>
                    <dd className="font-medium capitalize text-right">{interval}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Currency</dt>
                    <dd className="font-mono text-right">{currency}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Renewal frequency</dt>
                    <dd className="text-right font-medium">
                      {interval === 'yearly' ? 'Every year' : 'Every month'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#737373]">Next renewal date</dt>
                    <dd className="text-right tabular-nums text-xs text-[#525252] dark:text-[#A3A3A3]">
                      {formatBillingDate(estimatedNextRenewalMs)}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-semibold">Total amount</span>
                  <span className="text-2xl font-semibold tracking-[-0.03em] tabular-nums">
                    {formatBillingMoney(selectedAmount, currency)}
                  </span>
                </div>

                <div className="space-y-3">
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !countryConfig.checkoutEnabled ||
                      supportedMoMoMethods.length === 0 ||
                      !selectedAmount ||
                      selectedAmount <= 0
                    }
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Initiating payment...</span>
                      </>
                    ) : (
                      <span>
                        {selectedAmount
                          ? `Pay ${formatBillingMoney(selectedAmount, currency)}`
                          : 'Pay'}
                      </span>
                    )}
                  </button>

                  <p className="text-[11px] text-center text-[#737373] leading-relaxed">
                    Receipt sent to{' '}
                    <span className="font-mono">{receiptEmail || 'your email'}</span>. Pro
                    activates only after verified Mobile Money confirmation.
                  </p>
                </div>
              </aside>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
