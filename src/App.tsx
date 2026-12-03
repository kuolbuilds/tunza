/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  BillingCountryCode,
  BillingCustomerRecord,
  BillingInterval,
  BillingInvoiceRecord,
  BillingPaymentRecord,
  BillingPlan,
  ExperienceMode,
  InfoPageId,
  OwnerAccount,
  PaywallReason,
  PlanId,
  Product,
  StoreMemberRecord,
  StoreNotificationRecord,
  StoreProfile,
  StoreSubscriptionRecord,
  StoreTemplateId,
  TrialEligibilityRecord,
  VisitorSeries,
} from './types/tunza';
import {
  EMPTY_ACCOUNT,
  EMPTY_STORE_PROFILE,
  EMPTY_VISITOR_SERIES,
} from './data/mockData';
import { DEFAULT_PLANS, resolveStoreEntitlements } from './lib/billingConfig';
import {
  subscribeToBillingCustomer,
  subscribeToBillingPlans,
  subscribeToOwnerInvoices,
  subscribeToOwnerPayments,
  subscribeToStoreMembers,
  subscribeToStoreSubscription,
  subscribeToTrialEligibility,
  verifyBillingPaymentRemote,
} from './lib/tunzaBilling';
import { auth } from './lib/firebase';
import {
  addProductAtomic,
  autoRestoreExpiredStoreIfNeeded,
  autoRestoreExpiredUserIfNeeded,
  deleteProductAtomic,
  ensureUserProfile,
  subscribeToOwnerStore,
  subscribeToPublicStoreByHandle,
  subscribeToStoreDailyStats,
  subscribeToStoreNotifications,
  subscribeToStoreProducts,
  subscribeToUserProfile,
  updateOwnerAccountPreferences,
  updateProductAtomic,
  updateStoreAtomic,
} from './lib/tunzaFirestore';
import {
  isAnalyticsConfigured,
  trackPublicProductView,
  trackPublicStoreVisit,
} from './lib/analytics';
import {
  clearOnboardingDraft,
  extractStoreHandleFromLocation,
} from './utils/storage';
import { isEffectivelySuspended } from './utils/suspension';
import { MarketingPage } from './components/marketing/MarketingPage';
import { PricingPage } from './components/marketing/PricingPage';
import { StorefrontExperience } from './components/storefront/StorefrontExperience';
import { OwnerDashboard, OwnerTab } from './components/owner/OwnerDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AuthScreen } from './components/auth/AuthScreen';
import { SuspendedScreen } from './components/common/SuspendedScreen';
import { InfoPages } from './components/common/InfoPages';
import { NotFoundPage } from './components/common/NotFoundPage';
import { PaywallPage } from './components/billing/PaywallPage';
import {
  CheckoutPage,
  CheckoutReturnNotice,
} from './components/billing/CheckoutPage';

const INFO_PAGE_TITLES: Record<InfoPageId, string> = {
  terms: 'Terms of Service — Tunza.shop',
  privacy: 'Privacy Policy — Tunza.shop',
  cookies: 'Cookie & Storage Policy — Tunza.shop',
  'acceptable-use': 'Acceptable Use & Safety — Tunza.shop',
  help: 'Help & Support — Tunza.shop',
};

function resolveRouteFromLocation(directStoreHandle: string | null): {
  mode: ExperienceMode;
  authMode: 'login' | 'signup';
  infoPage: InfoPageId;
  attemptedPath: string;
} {
  if (directStoreHandle) {
    return {
      mode: 'storefront',
      authMode: 'signup',
      infoPage: 'terms',
      attemptedPath: '',
    };
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const rawPath = window.location.pathname || '/';
    const pathname =
      rawPath.length > 1 ? rawPath.replace(/\/+$/, '').toLowerCase() : '/';

    if (params.get('admin') === '1' || pathname === '/admin') {
      return {
        mode: 'admin',
        authMode: 'login',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (params.get('auth') === 'login' || pathname === '/login') {
      return {
        mode: 'auth',
        authMode: 'login',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (params.get('auth') === 'signup' || pathname === '/signup') {
      return {
        mode: 'auth',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }

    const pageParam = params.get('page')?.toLowerCase();
    if (pathname === '/pricing' || pathname === '/plans' || pageParam === 'pricing') {
      return {
        mode: 'pricing',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (pathname === '/paywall' || pathname === '/upgrade' || pageParam === 'paywall') {
      return {
        mode: 'paywall',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (
      pathname === '/checkout' ||
      pageParam === 'checkout' ||
      Boolean(
        params.get('billing_tx_ref') ||
          params.get('tx_ref') ||
          params.get('transaction_id')
      )
    ) {
      return {
        mode: 'checkout',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (pathname === '/terms' || pageParam === 'terms') {
      return {
        mode: 'info',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: rawPath,
      };
    }
    if (pathname === '/privacy' || pageParam === 'privacy') {
      return {
        mode: 'info',
        authMode: 'signup',
        infoPage: 'privacy',
        attemptedPath: rawPath,
      };
    }
    if (pathname === '/cookies' || pageParam === 'cookies') {
      return {
        mode: 'info',
        authMode: 'signup',
        infoPage: 'cookies',
        attemptedPath: rawPath,
      };
    }
    if (
      pathname === '/acceptable-use' ||
      pathname === '/safety' ||
      pageParam === 'acceptable-use'
    ) {
      return {
        mode: 'info',
        authMode: 'signup',
        infoPage: 'acceptable-use',
        attemptedPath: rawPath,
      };
    }
    if (
      pathname === '/help' ||
      pathname === '/support' ||
      pathname === '/contact' ||
      pageParam === 'help'
    ) {
      return {
        mode: 'info',
        authMode: 'signup',
        infoPage: 'help',
        attemptedPath: rawPath,
      };
    }
    if (pathname === '/404' || pathname !== '/') {
      return {
        mode: 'not-found',
        authMode: 'signup',
        infoPage: 'help',
        attemptedPath: rawPath,
      };
    }
  }
  return {
    mode: 'marketing',
    authMode: 'signup',
    infoPage: 'terms',
    attemptedPath: '/',
  };
}

function isValidTemplate(val: string | null): val is StoreTemplateId {
  return (
    val === 'minimal' ||
    val === 'modern' ||
    val === 'boutique' ||
    val === 'market'
  );
}

export default function App() {
  const directStoreHandle = extractStoreHandleFromLocation();
  const initialRoute = resolveRouteFromLocation(directStoreHandle);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [store, setStore] = useState<StoreProfile>(EMPTY_STORE_PROFILE);
  const [account, setAccount] = useState<OwnerAccount>(EMPTY_ACCOUNT);
  const [products, setProducts] = useState<Product[]>([]);
  const [visitorSeries, setVisitorSeries] = useState<VisitorSeries>(EMPTY_VISITOR_SERIES);
  const [notifications, setNotifications] = useState<StoreNotificationRecord[]>([]);

  const [experience, setExperience] = useState<ExperienceMode>(initialRoute.mode);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(
    initialRoute.authMode
  );
  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageId>(
    initialRoute.infoPage
  );
  const [attemptedPath, setAttemptedPath] = useState<string>(
    initialRoute.attemptedPath
  );
  const [storefrontTemplate, setStorefrontTemplate] = useState<StoreTemplateId>(
    EMPTY_STORE_PROFILE.template
  );

  const [publicLoading, setPublicLoading] = useState<boolean>(
    Boolean(directStoreHandle)
  );
  const [publicError, setPublicError] = useState<string>('');
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [trackedVisitStoreId, setTrackedVisitStoreId] = useState<string>('');

  // Billing state
  const [plansMap, setPlansMap] = useState<Record<PlanId, BillingPlan>>(DEFAULT_PLANS);
  const [plansList, setPlansList] = useState<BillingPlan[]>(() =>
    (['free', 'starter', 'growth', 'business'] as PlanId[]).map((id) => DEFAULT_PLANS[id])
  );
  const [subscription, setSubscription] = useState<StoreSubscriptionRecord | null>(null);
  const [trialEligibility, setTrialEligibility] = useState<TrialEligibilityRecord | null>(null);
  const [billingCustomer, setBillingCustomer] = useState<BillingCustomerRecord | null>(null);
  const [payments, setPayments] = useState<BillingPaymentRecord[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoiceRecord[]>([]);
  const [members, setMembers] = useState<StoreMemberRecord[]>([]);
  const [initialOwnerTab, setInitialOwnerTab] = useState<OwnerTab>('overview');
  const [paywallReason, setPaywallReason] = useState<PaywallReason>('general');
  const [checkoutDraft, setCheckoutDraft] = useState<{
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country?: BillingCountryCode;
  }>({
    planId: 'growth',
    interval: 'monthly',
  });
  const [checkoutReturnNotice, setCheckoutReturnNotice] =
    useState<CheckoutReturnNotice | null>(null);
  const [pendingVerifyParams, setPendingVerifyParams] = useState<{
    txRef?: string;
    transactionId?: string;
  } | null>(null);
  const [verifyStatusNotice, setVerifyStatusNotice] = useState<{
    type: 'success' | 'pending' | 'error';
    message: string;
  } | null>(null);

  // Handle browser back/forward history updates
  useEffect(() => {
    const handlePopState = () => {
      const nextDirect = extractStoreHandleFromLocation();
      const resolved = resolveRouteFromLocation(nextDirect);
      setExperience(resolved.mode);
      setAuthMode(resolved.authMode);
      setActiveInfoPage(resolved.infoPage);
      setAttemptedPath(resolved.attemptedPath);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Ensure Firestore user doc and subscribe to owner profile + store
  useEffect(() => {
    if (directStoreHandle) return;
    if (!firebaseUser) {
      setAccount(EMPTY_ACCOUNT);
      setStore(EMPTY_STORE_PROFILE);
      setProducts([]);
      setVisitorSeries(EMPTY_VISITOR_SERIES);
      setNotifications([]);
      setSubscription(null);
      setTrialEligibility(null);
      setBillingCustomer(null);
      setPayments([]);
      setInvoices([]);
      setMembers([]);
      setOwnerLoaded(false);
      return;
    }

    setStore(EMPTY_STORE_PROFILE);
    setProducts([]);
    setVisitorSeries(EMPTY_VISITOR_SERIES);
    setNotifications([]);
    setSubscription(null);
    setMembers([]);
    setOwnerLoaded(false);

    let active = true;
    ensureUserProfile(firebaseUser)
      .then((acc) => {
        if (active) setAccount(acc);
      })
      .catch(() => {
        // Error captured by handleFirestoreError / ErrorBoundary if unrecoverable
      });

    const unsubUser = subscribeToUserProfile(firebaseUser.uid, (acc) => {
      if (acc) setAccount(acc);
    });

    const unsubStore = subscribeToOwnerStore(firebaseUser.uid, (ownerStore) => {
      setOwnerLoaded(true);
      if (ownerStore && (!ownerStore.ownerUid || ownerStore.ownerUid === firebaseUser.uid)) {
        setStore(ownerStore);
        setStorefrontTemplate(ownerStore.template);
      } else {
        setStore(EMPTY_STORE_PROFILE);
      }
    });

    return () => {
      active = false;
      unsubUser();
      unsubStore();
    };
  }, [directStoreHandle, firebaseUser]);

  // Auto-restore owner account if timed suspension has elapsed
  useEffect(() => {
    if (directStoreHandle || !firebaseUser) return;
    if (
      account.status === 'Suspended' &&
      !isEffectivelySuspended(account.status, account.suspendedUntilMs)
    ) {
      autoRestoreExpiredUserIfNeeded(firebaseUser.uid, account);
    }
  }, [directStoreHandle, firebaseUser, account]);

  // Auto-restore owner store if timed suspension has elapsed
  useEffect(() => {
    if (directStoreHandle || !firebaseUser || !store.id) return;
    if (
      store.status === 'Suspended' &&
      !isEffectivelySuspended(store.status, store.suspendedUntilMs)
    ) {
      autoRestoreExpiredStoreIfNeeded(store.id, store);
    }
  }, [directStoreHandle, firebaseUser, store]);

  // Subscribe to owner products, daily stats, notifications, and billing once store exists
  useEffect(() => {
    if (
      directStoreHandle ||
      !firebaseUser ||
      !store.id ||
      (store.ownerUid && store.ownerUid !== firebaseUser.uid)
    ) {
      if (!directStoreHandle) {
        setProducts([]);
        setVisitorSeries(EMPTY_VISITOR_SERIES);
        setNotifications([]);
        setSubscription(null);
        setMembers([]);
      }
      return;
    }

    setProducts([]);
    setVisitorSeries(EMPTY_VISITOR_SERIES);
    setNotifications([]);

    const unsubProducts = subscribeToStoreProducts(
      store.id,
      { ownerUid: firebaseUser.uid },
      setProducts
    );
    const unsubStats = subscribeToStoreDailyStats(
      store.id,
      firebaseUser.uid,
      setVisitorSeries
    );
    const unsubNotifs = subscribeToStoreNotifications(
      store.id,
      firebaseUser.uid,
      setNotifications
    );
    const unsubPlans = subscribeToBillingPlans((map, list) => {
      setPlansMap(map);
      setPlansList(list);
    });
    const unsubSub = subscribeToStoreSubscription(store.id, setSubscription);
    const unsubTrial = subscribeToTrialEligibility(firebaseUser.uid, setTrialEligibility);
    const unsubCustomer = subscribeToBillingCustomer(firebaseUser.uid, setBillingCustomer);
    const unsubPayments = subscribeToOwnerPayments(firebaseUser.uid, setPayments);
    const unsubInvoices = subscribeToOwnerInvoices(firebaseUser.uid, setInvoices);
    const unsubMembers = subscribeToStoreMembers(store.id, firebaseUser.uid, setMembers);

    return () => {
      unsubProducts();
      unsubStats();
      unsubNotifs();
      unsubPlans();
      unsubSub();
      unsubTrial();
      unsubCustomer();
      unsubPayments();
      unsubInvoices();
      unsubMembers();
    };
  }, [directStoreHandle, firebaseUser, store.id, store.ownerUid]);

  const runPaymentVerification = (
    txRef?: string,
    transactionId?: string,
    isCancelled?: () => boolean
  ) => {
    setCheckoutReturnNotice({
      type: 'pending',
      message: 'Verifying your payment directly with Flutterwave...',
      txRef: txRef || undefined,
    });
    setVerifyStatusNotice({
      type: 'pending',
      message: 'Verifying your payment directly with Flutterwave...',
    });

    verifyBillingPaymentRemote({
      txRef: txRef || undefined,
      transactionId: transactionId || undefined,
    })
      .then((res) => {
        if (isCancelled?.()) return;
        if (res.status === 'successful') {
          const msg =
            res.message ||
            'Payment verified and your subscription plan is now active.';
          setCheckoutReturnNotice({
            type: 'success',
            message: msg,
            txRef: res.txRef || txRef || undefined,
            planId: res.planId,
          });
          setVerifyStatusNotice({ type: 'success', message: msg });
        } else if (res.status === 'pending') {
          const msg =
            res.message ||
            'Payment is still pending confirmation from your payment provider. Your plan updates automatically once confirmed.';
          setCheckoutReturnNotice({
            type: 'pending',
            message: msg,
            txRef: res.txRef || txRef || undefined,
          });
          setVerifyStatusNotice({ type: 'pending', message: msg });
        } else {
          const msg =
            res.message ||
            'Payment could not be completed. No subscription changes were made.';
          setCheckoutReturnNotice({
            type: 'error',
            message: msg,
            txRef: res.txRef || txRef || undefined,
          });
          setVerifyStatusNotice({ type: 'error', message: msg });
        }
      })
      .catch((err) => {
        if (isCancelled?.()) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not verify payment status. Check payment history in Billing.';
        setCheckoutReturnNotice({
          type: 'error',
          message: msg,
          txRef: txRef || undefined,
        });
        setVerifyStatusNotice({ type: 'error', message: msg });
      });
  };

  // Verify Flutterwave checkout return parameters server-side when owner loads
  useEffect(() => {
    if (directStoreHandle || !authReady || !firebaseUser || !store.id) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const txRef = params.get('billing_tx_ref') || params.get('tx_ref') || '';
    const transactionId = params.get('transaction_id') || '';
    if (!txRef && !transactionId) return;

    setPendingVerifyParams({
      txRef: txRef || undefined,
      transactionId: transactionId || undefined,
    });
    setExperience('checkout');
    window.history.replaceState({}, '', '/checkout');

    let cancelled = false;
    runPaymentVerification(txRef, transactionId, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [authReady, directStoreHandle, firebaseUser, store.id]);

  // Auto-route between auth / onboarding / owner dashboard based on live store state
  useEffect(() => {
    if (!authReady || directStoreHandle) return;
    if (
      experience === 'admin' ||
      experience === 'marketing' ||
      experience === 'pricing' ||
      experience === 'paywall' ||
      experience === 'checkout' ||
      experience === 'info' ||
      experience === 'not-found'
    ) {
      return;
    }

    if (!firebaseUser) {
      if (experience === 'owner') {
        setExperience('marketing');
      }
      return;
    }

    if (ownerLoaded) {
      if (store.id && experience === 'auth') {
        setExperience('owner');
      } else if (!store.id && experience === 'owner') {
        setExperience('auth');
      }
    }
  }, [authReady, directStoreHandle, experience, firebaseUser, ownerLoaded, store.id]);

  // Public storefront subscription (real-time Firestore)
  useEffect(() => {
    if (!directStoreHandle) return;

    const params = new URLSearchParams(window.location.search);
    const templateParam = params.get('template');

    setPublicLoading(true);
    setPublicError('');
    const unsub = subscribeToPublicStoreByHandle(directStoreHandle, {
      onStore: (publicStore) => {
        setStore(publicStore);
        setStorefrontTemplate(
          isValidTemplate(templateParam) ? templateParam : publicStore.template
        );
        setPublicError('');
        setPublicLoading(false);
      },
      onProducts: (publicProducts) => {
        setProducts(publicProducts);
      },
      onError: (msg) => {
        setPublicError(msg);
        setPublicLoading(false);
      },
    });

    return () => {
      unsub();
    };
  }, [directStoreHandle]);

  // Record a session-deduplicated visit when analytics is configured
  useEffect(() => {
    if (
      !isAnalyticsConfigured() ||
      experience !== 'storefront' ||
      publicLoading ||
      publicError ||
      !store.id ||
      !store.published ||
      isEffectivelySuspended(store.status, store.suspendedUntilMs) ||
      trackedVisitStoreId === store.id
    ) {
      return;
    }
    setTrackedVisitStoreId(store.id);
    void trackPublicStoreVisit(store.id);
  }, [
    experience,
    publicLoading,
    publicError,
    store.id,
    store.published,
    store.status,
    store.suspendedUntilMs,
    trackedVisitStoreId,
  ]);

  useEffect(() => {
    if (experience === 'storefront' && !publicError && store.name) {
      document.title = store.seoTitle || `${store.name} — Tunza.shop`;
    } else if (experience === 'pricing') {
      document.title = 'Pricing — Tunza.shop';
    } else if (experience === 'paywall') {
      document.title = 'Upgrade Plan — Tunza.shop';
    } else if (experience === 'checkout') {
      document.title = 'Checkout — Tunza.shop';
    } else if (experience === 'info') {
      document.title = INFO_PAGE_TITLES[activeInfoPage];
    } else if (experience === 'not-found') {
      document.title = 'Page Not Found (404) — Tunza.shop';
    } else {
      document.title = 'Tunza.shop — Minimalist Online Storefronts';
    }
  }, [activeInfoPage, experience, publicError, store.name, store.seoTitle]);

  const navigateHome = (sectionId?: string) => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/' || window.location.search)
    ) {
      window.history.pushState({}, '', '/');
    }
    setAttemptedPath('');
    setExperience('marketing');
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 260);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openInfoPage = (page: InfoPageId = 'help') => {
    if (typeof window !== 'undefined') {
      const targetPath = `/${page}`;
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setActiveInfoPage(page);
    setExperience('info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPricingPage = () => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/pricing' || window.location.search)
    ) {
      window.history.pushState({}, '', '/pricing');
    }
    setAttemptedPath('/pricing');
    setExperience('pricing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPaywallPage = (reason: PaywallReason = 'general') => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/paywall' || window.location.search)
    ) {
      window.history.pushState({}, '', '/paywall');
    }
    setPaywallReason(reason);
    setAttemptedPath('/paywall');
    setExperience('paywall');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClosePaywall = () => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/' || window.location.search)
    ) {
      window.history.pushState({}, '', '/');
    }
    if (firebaseUser && store.id) {
      setExperience('owner');
    } else {
      setExperience('marketing');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCheckoutPage = (opts: {
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country: BillingCountryCode;
  }) => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/checkout' || window.location.search)
    ) {
      window.history.pushState({}, '', '/checkout');
    }
    setCheckoutDraft(opts);
    setCheckoutReturnNotice(null);
    setPendingVerifyParams(null);
    setAttemptedPath('/checkout');
    setExperience('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromCheckout = () => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/' || window.location.search)
    ) {
      window.history.pushState({}, '', '/');
    }
    setCheckoutReturnNotice(null);
    if (firebaseUser && store.id) {
      setInitialOwnerTab('billing');
      setExperience('owner');
    } else {
      setExperience('pricing');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateStore = async (next: StoreProfile) => {
    if (!firebaseUser || !store.id) return;
    if (store.ownerUid && store.ownerUid !== firebaseUser.uid) {
      throw new Error('Store ownership mismatch. Please refresh and sign in again.');
    }
    await updateStoreAtomic(store.id, firebaseUser.uid, store, next, products);
  };

  const handleUpdateAccount = async (next: OwnerAccount) => {
    if (!firebaseUser) return;
    await updateOwnerAccountPreferences(firebaseUser.uid, {
      name: next.name,
      lowStockAlerts: next.lowStockAlerts,
      weeklySummary: next.weeklySummary,
    });
  };

  const handleAddProduct = async (
    data: Omit<Product, 'id' | 'views' | 'createdAt'>
  ) => {
    if (!firebaseUser || !store.id) {
      throw new Error('Your store session is not active yet. Please refresh and try again.');
    }
    if (store.ownerUid && store.ownerUid !== firebaseUser.uid) {
      throw new Error('You can only add products to your own store.');
    }
    await addProductAtomic(
      store.id,
      firebaseUser.uid,
      store.published,
      store.customCategories ?? [],
      products.length,
      store.email || account.email || firebaseUser.email || '',
      account.lowStockAlerts,
      data
    );
  };

  const handleUpdateProduct = async (
    id: string,
    data: Omit<Product, 'id' | 'views' | 'createdAt'>
  ) => {
    if (!firebaseUser || !store.id) {
      throw new Error('Your store session is not active yet. Please refresh and try again.');
    }
    if (store.ownerUid && store.ownerUid !== firebaseUser.uid) {
      throw new Error('You can only edit products in your own store.');
    }
    await updateProductAtomic(
      store.id,
      firebaseUser.uid,
      id,
      store.published,
      store.customCategories ?? [],
      store.email || account.email || firebaseUser.email || '',
      account.lowStockAlerts,
      data
    );
  };

  const handleDeleteProduct = async (id: string) => {
    if (!firebaseUser || !store.id) return;
    if (store.ownerUid && store.ownerUid !== firebaseUser.uid) {
      throw new Error('You can only delete products from your own store.');
    }
    await deleteProductAtomic(store.id, id, products.length);
  };

  const handleProductView = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, views: p.views + 1 } : p))
    );
    if (store.id && !productId.startsWith('showcase-')) {
      void trackPublicProductView(store.id, productId);
    }
  };

  const handleCreateStore = (
    newStore: StoreProfile,
    newAccount: OwnerAccount
  ) => {
    setStore(newStore);
    setStorefrontTemplate(newStore.template);
    setAccount(newAccount);
    setExperience('owner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    const targetPath = mode === 'login' ? '/login' : '/signup';
    if (
      typeof window !== 'undefined' &&
      !extractStoreHandleFromLocation() &&
      (window.location.pathname !== targetPath || window.location.search)
    ) {
      window.history.pushState({}, '', targetPath);
    }
    if (firebaseUser && store.id) {
      setExperience('owner');
    } else {
      setExperience('auth');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOutOwner = async () => {
    clearOnboardingDraft(firebaseUser?.uid);
    try {
      await signOut(auth);
    } catch {
      // Ignore signout error
    }
    setStore(EMPTY_STORE_PROFILE);
    setAccount(EMPTY_ACCOUNT);
    setProducts([]);
    setVisitorSeries(EMPTY_VISITOR_SERIES);
    setNotifications([]);
    setSubscription(null);
    setTrialEligibility(null);
    setBillingCustomer(null);
    setPayments([]);
    setInvoices([]);
    setMembers([]);
    setInitialOwnerTab('overview');
    setVerifyStatusNotice(null);
    setCheckoutReturnNotice(null);
    setPendingVerifyParams(null);
    navigateHome();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 bg-white dark:bg-[#0A0A0A] text-sm text-[#737373]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading Tunza.shop...</span>
      </div>
    );
  }

  const accountSuspended = Boolean(
    firebaseUser &&
      isEffectivelySuspended(account.status, account.suspendedUntilMs)
  );
  const ownerStoreSuspended = Boolean(
    firebaseUser &&
      store.id &&
      isEffectivelySuspended(store.status, store.suspendedUntilMs)
  );
  const publicStoreSuspended = Boolean(
    experience === 'storefront' &&
      !publicLoading &&
      !publicError &&
      store.id &&
      isEffectivelySuspended(store.status, store.suspendedUntilMs)
  );

  if (publicStoreSuspended) {
    return (
      <MotionConfig reducedMotion="user">
        <SuspendedScreen
          kind="public-store"
          storeId={store.id}
          storeName={store.name}
          durationLabel={store.suspensionDurationLabel}
          suspendedUntilMs={store.suspendedUntilMs}
          reason={store.suspendedReason}
          currentUser={firebaseUser}
          onBackHome={navigateHome}
          onOpenHelp={(page = 'help') => openInfoPage(page)}
        />
      </MotionConfig>
    );
  }

  if (
    (experience === 'owner' || experience === 'auth') &&
    (accountSuspended || ownerStoreSuspended)
  ) {
    const isAccount = accountSuspended;
    return (
      <MotionConfig reducedMotion="user">
        <SuspendedScreen
          kind={isAccount ? 'account' : 'store'}
          storeId={store.id}
          storeName={isAccount ? undefined : store.name}
          durationLabel={
            isAccount
              ? account.suspensionDurationLabel
              : store.suspensionDurationLabel
          }
          suspendedUntilMs={
            isAccount ? account.suspendedUntilMs : store.suspendedUntilMs
          }
          reason={isAccount ? account.suspendedReason : store.suspendedReason}
          currentUser={firebaseUser}
          onRefresh={() => {
            if (firebaseUser) {
              autoRestoreExpiredUserIfNeeded(firebaseUser.uid, account);
              if (store.id) {
                autoRestoreExpiredStoreIfNeeded(store.id, store);
              }
            }
          }}
          onSignOut={handleSignOutOwner}
          onBackHome={navigateHome}
          onOpenHelp={(page = 'help') => openInfoPage(page)}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] overflow-x-hidden">
        <AnimatePresence mode="wait">
          {experience === 'marketing' && (
            <motion.div
              key="marketing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <MarketingPage
                onOpenAuth={handleOpenAuth}
                onOpenInfo={openInfoPage}
                onOpenPricing={openPricingPage}
              />
            </motion.div>
          )}

          {experience === 'pricing' && (
            <motion.div
              key="pricing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <PricingPage
                onBackHome={(sectionId) => navigateHome(sectionId)}
                onOpenAuth={handleOpenAuth}
                onOpenInfo={openInfoPage}
                onOpenCheckout={
                  firebaseUser && store.id ? openCheckoutPage : undefined
                }
              />
            </motion.div>
          )}

          {experience === 'paywall' && (
            <motion.div
              key="paywall"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {(() => {
                const { effectivePlanId, entitlements } = resolveStoreEntitlements(
                  subscription,
                  plansMap
                );
                return (
                  <PaywallPage
                    reason={paywallReason}
                    isAuthenticated={Boolean(firebaseUser)}
                    store={firebaseUser && store.id ? store : null}
                    plansList={plansList}
                    subscription={subscription}
                    effectivePlanId={effectivePlanId}
                    entitlements={entitlements}
                    trialEligibility={trialEligibility}
                    onClose={handleClosePaywall}
                    onOpenAuth={handleOpenAuth}
                    onOpenCheckout={openCheckoutPage}
                  />
                );
              })()}
            </motion.div>
          )}

          {experience === 'checkout' && (
            <motion.div
              key="checkout"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <CheckoutPage
                isAuthenticated={Boolean(firebaseUser)}
                store={firebaseUser && store.id ? store : null}
                ownerEmail={
                  store.email || account.email || firebaseUser?.email || ''
                }
                plansList={plansList}
                initialPlanId={checkoutDraft.planId}
                initialInterval={checkoutDraft.interval}
                initialCountry={checkoutDraft.country}
                returnNotice={checkoutReturnNotice}
                onRetryVerify={
                  pendingVerifyParams
                    ? () =>
                        runPaymentVerification(
                          pendingVerifyParams.txRef,
                          pendingVerifyParams.transactionId
                        )
                    : undefined
                }
                onDismissNotice={() => setCheckoutReturnNotice(null)}
                onBack={handleBackFromCheckout}
                onOpenAuth={handleOpenAuth}
                onOpenBillingHistory={
                  firebaseUser && store.id
                    ? () => {
                        if (
                          typeof window !== 'undefined' &&
                          (window.location.pathname !== '/' || window.location.search)
                        ) {
                          window.history.pushState({}, '', '/');
                        }
                        setCheckoutReturnNotice(null);
                        setInitialOwnerTab('billing');
                        setExperience('owner');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    : undefined
                }
              />
            </motion.div>
          )}

          {experience === 'info' && (
            <motion.div
              key={`info-${activeInfoPage}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <InfoPages
                activePage={activeInfoPage}
                currentUser={firebaseUser}
                onSelectPage={(page) => openInfoPage(page)}
                onBack={navigateHome}
                onOpenAuth={handleOpenAuth}
              />
            </motion.div>
          )}

          {experience === 'not-found' && (
            <motion.div
              key="not-found"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <NotFoundPage
                attemptedPath={attemptedPath}
                onGoHome={navigateHome}
                onOpenAuth={handleOpenAuth}
                onOpenInfo={openInfoPage}
              />
            </motion.div>
          )}

          {experience === 'auth' && (
            <motion.div
              key="auth"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <AuthScreen
                initialMode={authMode}
                currentUser={firebaseUser}
                currentAccount={firebaseUser ? account : null}
                onBack={navigateHome}
                onCreateStore={handleCreateStore}
                onLoginAdmin={() => {
                  setExperience('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </motion.div>
          )}

          {experience === 'storefront' && (
            <motion.div
              key={`storefront-${store.handle || directStoreHandle}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              {publicLoading ? (
                <div className="min-h-screen flex items-center justify-center gap-2 text-sm text-[#737373]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading storefront...</span>
                </div>
              ) : publicError ? (
                <NotFoundPage
                  attemptedPath={`/?store=${directStoreHandle || ''}`}
                  onGoHome={navigateHome}
                  onOpenAuth={handleOpenAuth}
                  onOpenInfo={openInfoPage}
                />
              ) : (
                <StorefrontExperience
                  store={store}
                  products={products}
                  activeTemplate={storefrontTemplate}
                  onProductView={handleProductView}
                />
              )}
            </motion.div>
          )}

          {experience === 'owner' &&
            firebaseUser &&
            store.id &&
            (!store.ownerUid || store.ownerUid === firebaseUser.uid) && (
            <motion.div
              key="owner"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <OwnerDashboard
                user={firebaseUser}
                store={store}
                account={account}
                products={products}
                visitorsCount={store.visitorsCount ?? 0}
                visitorSeries={visitorSeries}
                notifications={notifications}
                plansList={plansList}
                plansMap={plansMap}
                subscription={subscription}
                trialEligibility={trialEligibility}
                billingCustomer={billingCustomer}
                payments={payments}
                invoices={invoices}
                members={members}
                initialTab={initialOwnerTab}
                verifyStatusNotice={verifyStatusNotice}
                onUpdateStore={handleUpdateStore}
                onUpdateAccount={handleUpdateAccount}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onOpenPaywall={openPaywallPage}
                onOpenCheckout={openCheckoutPage}
                onSignOut={handleSignOutOwner}
              />
            </motion.div>
          )}

          {experience === 'admin' && (
            <motion.div
              key="admin"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <AdminDashboard currentUser={firebaseUser} onExit={navigateHome} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
