/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  ExperienceMode,
  InfoPageId,
  OwnerAccount,
  Product,
  StoreNotificationRecord,
  StoreProfile,
  StoreTemplateId,
} from './types/tunza';
import {
  EMPTY_ACCOUNT,
  EMPTY_STORE_PROFILE,
} from './data/mockData';
import { auth } from './lib/firebase';
import {
  addProductAtomic,
  autoRestoreExpiredStoreIfNeeded,
  autoRestoreExpiredUserIfNeeded,
  deleteProductAtomic,
  ensureUserProfile,
  subscribeToOwnerStore,
  subscribeToPublicStoreByCustomDomain,
  subscribeToPublicStoreByHandle,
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
  extractCustomDomainFromLocation,
  extractStoreHandleFromLocation,
} from './utils/storage';
import { isEffectivelySuspended } from './utils/suspension';
import { MarketingPage } from './components/marketing/MarketingPage';
import { StorefrontExperience } from './components/storefront/StorefrontExperience';
import { OwnerDashboard } from './components/owner/OwnerDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AuthScreen } from './components/auth/AuthScreen';
import { SuspendedScreen } from './components/common/SuspendedScreen';
import { InfoPages } from './components/common/InfoPages';
import { NotFoundPage } from './components/common/NotFoundPage';

const INFO_PAGE_TITLES: Record<InfoPageId, string> = {
  terms: 'Terms of Service — Tunza.store',
  privacy: 'Privacy Policy — Tunza.store',
  cookies: 'Cookie & Storage Policy — Tunza.store',
  'acceptable-use': 'Acceptable Use & Safety — Tunza.store',
  help: 'Help & Support — Tunza.store',
};

function resolveRouteFromLocation(
  directStoreHandle: string | null,
  directCustomDomain: string | null = null
): {
  mode: ExperienceMode;
  authMode: 'login' | 'signup';
  infoPage: InfoPageId;
  attemptedPath: string;
} {
  if (directStoreHandle || directCustomDomain) {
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
    if (
      pathname === '/' ||
      pathname === '/index.html' ||
      pathname === '/home'
    ) {
      return {
        mode: 'marketing',
        authMode: 'signup',
        infoPage: 'terms',
        attemptedPath: '/',
      };
    }
    if (
      pathname === '/dashboard' ||
      pathname === '/owner' ||
      pathname === '/my-store' ||
      pathname === '/products' ||
      pathname === '/settings' ||
      pathname === '/onboarding' ||
      pathname === '/auth'
    ) {
      return {
        mode: 'auth',
        authMode: 'login',
        infoPage: 'terms',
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
  const directCustomDomain = directStoreHandle
    ? null
    : extractCustomDomainFromLocation();
  const isDirectPublicStorefront = Boolean(
    directStoreHandle || directCustomDomain
  );
  const initialRoute = resolveRouteFromLocation(
    directStoreHandle,
    directCustomDomain
  );

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [store, setStore] = useState<StoreProfile>(EMPTY_STORE_PROFILE);
  const [account, setAccount] = useState<OwnerAccount>(EMPTY_ACCOUNT);
  const [products, setProducts] = useState<Product[]>([]);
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
    isDirectPublicStorefront
  );
  const [publicError, setPublicError] = useState<string>('');
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [trackedVisitStoreId, setTrackedVisitStoreId] = useState<string>('');

  // Handle browser back/forward history updates
  useEffect(() => {
    const handlePopState = () => {
      const nextDirect = extractStoreHandleFromLocation();
      const nextDomain = nextDirect ? null : extractCustomDomainFromLocation();
      const resolved = resolveRouteFromLocation(nextDirect, nextDomain);
      setExperience(resolved.mode);
      setAuthMode(resolved.authMode);
      setActiveInfoPage(resolved.infoPage);
      setAttemptedPath(resolved.attemptedPath);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Normalize entry home aliases (/index.html, /home) to '/'
  useEffect(() => {
    if (typeof window === 'undefined' || isDirectPublicStorefront) return;
    const rawPath = window.location.pathname || '/';
    const pathname =
      rawPath.length > 1 ? rawPath.replace(/\/+$/, '').toLowerCase() : '/';
    if (pathname === '/index.html' || pathname === '/home') {
      window.history.replaceState({}, '', '/');
    }
  }, [isDirectPublicStorefront]);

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
    if (isDirectPublicStorefront) return;
    if (!firebaseUser) {
      setAccount(EMPTY_ACCOUNT);
      setStore(EMPTY_STORE_PROFILE);
      setProducts([]);
      setNotifications([]);
      setOwnerLoaded(false);
      return;
    }

    setStore(EMPTY_STORE_PROFILE);
    setProducts([]);
    setNotifications([]);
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
  }, [isDirectPublicStorefront, firebaseUser]);

  // Auto-restore owner account if timed suspension has elapsed
  useEffect(() => {
    if (isDirectPublicStorefront || !firebaseUser) return;
    if (
      account.status === 'Suspended' &&
      !isEffectivelySuspended(account.status, account.suspendedUntilMs)
    ) {
      autoRestoreExpiredUserIfNeeded(firebaseUser.uid, account);
    }
  }, [isDirectPublicStorefront, firebaseUser, account]);

  // Auto-restore owner store if timed suspension has elapsed
  useEffect(() => {
    if (isDirectPublicStorefront || !firebaseUser || !store.id) return;
    if (
      store.status === 'Suspended' &&
      !isEffectivelySuspended(store.status, store.suspendedUntilMs)
    ) {
      autoRestoreExpiredStoreIfNeeded(store.id, store);
    }
  }, [isDirectPublicStorefront, firebaseUser, store]);

  // Subscribe to owner products and notifications once store exists
  useEffect(() => {
    if (
      isDirectPublicStorefront ||
      !firebaseUser ||
      !store.id ||
      (store.ownerUid && store.ownerUid !== firebaseUser.uid)
    ) {
      if (!isDirectPublicStorefront) {
        setProducts([]);
        setNotifications([]);
      }
      return;
    }

    setProducts([]);
    setNotifications([]);

    const unsubProducts = subscribeToStoreProducts(
      store.id,
      { ownerUid: firebaseUser.uid },
      setProducts
    );
    const unsubNotifs = subscribeToStoreNotifications(
      store.id,
      firebaseUser.uid,
      setNotifications
    );

    return () => {
      unsubProducts();
      unsubNotifs();
    };
  }, [isDirectPublicStorefront, firebaseUser, store.id, store.ownerUid]);

  // Auto-route between auth / onboarding / owner dashboard based on live store state
  useEffect(() => {
    if (!authReady || isDirectPublicStorefront) return;
    if (
      experience === 'admin' ||
      experience === 'marketing' ||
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
        if (
          typeof window !== 'undefined' &&
          window.location.pathname !== '/dashboard'
        ) {
          window.history.replaceState({}, '', '/dashboard');
        }
      } else if (!store.id && experience === 'owner') {
        setExperience('auth');
      }
    }
  }, [authReady, isDirectPublicStorefront, experience, firebaseUser, ownerLoaded, store.id]);

  // Public storefront subscription (real-time Firestore by subdomain/query handle or verified custom domain)
  useEffect(() => {
    if (!directStoreHandle && !directCustomDomain) return;

    const params = new URLSearchParams(window.location.search);
    const templateParam = params.get('template');

    setPublicLoading(true);
    setPublicError('');
    const callbacks = {
      onStore: (publicStore: StoreProfile) => {
        setStore(publicStore);
        setStorefrontTemplate(
          isValidTemplate(templateParam) ? templateParam : publicStore.template
        );
        setPublicError('');
        setPublicLoading(false);
      },
      onProducts: (publicProducts: Product[]) => {
        setProducts(publicProducts);
      },
      onError: (msg: string) => {
        setPublicError(msg);
        setPublicLoading(false);
      },
    };

    const unsub = directStoreHandle
      ? subscribeToPublicStoreByHandle(directStoreHandle, callbacks)
      : subscribeToPublicStoreByCustomDomain(directCustomDomain as string, callbacks);

    return () => {
      unsub();
    };
  }, [directStoreHandle, directCustomDomain]);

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
    const defaultDesc =
      'Minimalist storefronts for creators, freelancers, digital products, and independent businesses.';
    const metaDesc = document.querySelector('meta[name="description"]');

    if (experience === 'storefront' && !publicError && store.name) {
      document.title = store.seoTitle || `${store.name} — Tunza.store`;
      if (metaDesc) {
        metaDesc.setAttribute(
          'content',
          store.seoDescription || store.description || defaultDesc
        );
      }
    } else if (experience === 'info') {
      document.title = INFO_PAGE_TITLES[activeInfoPage];
      if (metaDesc) metaDesc.setAttribute('content', defaultDesc);
    } else if (experience === 'not-found') {
      document.title = 'Page Not Found (404) — Tunza.store';
      if (metaDesc) metaDesc.setAttribute('content', defaultDesc);
    } else {
      document.title = 'Tunza.store — Storefronts for Creators, Freelancers & Businesses';
      if (metaDesc) metaDesc.setAttribute('content', defaultDesc);
    }
  }, [
    activeInfoPage,
    experience,
    publicError,
    store.description,
    store.name,
    store.seoDescription,
    store.seoTitle,
  ]);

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
      ...(next.photoUrl !== undefined ? { photoUrl: next.photoUrl } : {}),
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
    if (
      typeof window !== 'undefined' &&
      !isDirectPublicStorefront &&
      window.location.pathname !== '/dashboard'
    ) {
      window.history.replaceState({}, '', '/dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    if (firebaseUser && store.id) {
      if (
        typeof window !== 'undefined' &&
        !isDirectPublicStorefront &&
        window.location.pathname !== '/dashboard'
      ) {
        window.history.pushState({}, '', '/dashboard');
      }
      setExperience('owner');
    } else {
      const targetPath = mode === 'login' ? '/login' : '/signup';
      if (
        typeof window !== 'undefined' &&
        !extractStoreHandleFromLocation() &&
        (window.location.pathname !== targetPath || window.location.search)
      ) {
        window.history.pushState({}, '', targetPath);
      }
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
    setNotifications([]);
    navigateHome();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 bg-white dark:bg-[#0A0A0A] text-sm text-[#737373]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading Tunza.store...</span>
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
              {firebaseUser && !ownerLoaded ? (
                <div className="min-h-screen flex items-center justify-center gap-2.5 bg-white dark:bg-[#0A0A0A] text-sm text-[#737373]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening your store...</span>
                </div>
              ) : (
                <AuthScreen
                  initialMode={authMode}
                  currentUser={firebaseUser}
                  currentAccount={
                    firebaseUser && account.uid === firebaseUser.uid
                      ? account
                      : null
                  }
                  ownerLoaded={ownerLoaded}
                  hasExistingStore={Boolean(store.id)}
                  onBack={navigateHome}
                  onCreateStore={handleCreateStore}
                  onLoginAdmin={() => {
                    if (
                      typeof window !== 'undefined' &&
                      window.location.pathname !== '/admin'
                    ) {
                      window.history.pushState({}, '', '/admin');
                    }
                    setExperience('admin');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}
            </motion.div>
          )}

          {experience === 'storefront' && (
            <motion.div
              key={`storefront-${store.handle || directStoreHandle || directCustomDomain}`}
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
                  attemptedPath={
                    directCustomDomain
                      ? directCustomDomain
                      : `/?store=${directStoreHandle || ''}`
                  }
                  codeLabel={
                    publicError.toLowerCase().includes('draft') ||
                    publicError.toLowerCase().includes('private')
                      ? 'OFFLINE'
                      : '404'
                  }
                  title={
                    publicError.toLowerCase().includes('draft') ||
                    publicError.toLowerCase().includes('private')
                      ? 'This store is currently inactive.'
                      : undefined
                  }
                  message={publicError}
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

          {experience === 'owner' && firebaseUser && (!ownerLoaded || !store.id) && (
            <motion.div
              key="owner-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="min-h-screen flex items-center justify-center gap-2.5 bg-white dark:bg-[#0A0A0A] text-sm text-[#737373]"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading your store...</span>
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
                notifications={notifications}
                onUpdateStore={handleUpdateStore}
                onUpdateAccount={handleUpdateAccount}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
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
