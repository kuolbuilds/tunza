import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  User,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
  checkHandleAvailableRemote,
  createStoreAtomic,
  ensureUserProfile,
} from '../../lib/tunzaFirestore';
import { startStoreFreeTrialRemote } from '../../lib/tunzaBilling';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import {
  OnboardingDraft,
  OwnerAccount,
  StoreProfile,
  StoreTemplateId,
} from '../../types/tunza';
import {
  BUSINESS_CATEGORIES,
  HERO_IMAGE,
  STORE_COUNTRIES,
  STORE_TEMPLATES,
} from '../../data/mockData';
import {
  checkSlugAvailability,
  clearOnboardingDraft,
  getStoreDisplayPath,
  loadOnboardingDraft,
  saveOnboardingDraft,
  slugifyStoreName,
} from '../../utils/storage';
import { deriveLogoText, isLegacyBase64Image, resizeImageFile } from '../../utils/image';
import { StoreLogo } from '../common/StoreLogo';
import { BrandWordmark } from '../common/BrandWordmark';
import { TemplateMiniPreview } from '../common/TemplateMiniPreview';

interface AuthScreenProps {
  initialMode: 'login' | 'signup';
  currentUser: User | null;
  currentAccount: OwnerAccount | null;
  onBack: () => void;
  onCreateStore: (store: StoreProfile, account: OwnerAccount) => void;
  onLoginAdmin: () => void;
}

const TOTAL_STEPS = 8;

const STEP_LABELS: Record<OnboardingDraft['step'], string> = {
  1: 'Welcome',
  2: 'Business details',
  3: 'Store identity',
  4: 'Location',
  5: 'Contact details',
  6: 'Store preferences',
  7: 'Review',
  8: 'Complete',
};

function createEmptyDraft(ownerName = '', email = ''): OnboardingDraft {
  return {
    step: 1,
    ownerName,
    email,
    shopName: '',
    businessCategory: BUSINESS_CATEGORIES[0],
    description: '',
    logoUrl: '',
    logoText: 'TS',
    handle: '',
    handleEditedManually: false,
    country: 'Uganda',
    location: '',
    whatsapp: '',
    phone: '',
    samePhoneAsWhatsapp: true,
    storeEmail: email,
    currency: 'UGX',
    template: 'minimal',
  };
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.98h5.27c-.45 2.38-2.54 4.02-5.27 4.02a5.88 5.88 0 0 1 0-11.76c1.54 0 2.93.58 3.99 1.54l2.24-2.24A9 9 0 1 0 12.18 21c4.97 0 9.17-3.6 9.17-9 0-.31-.03-.6-.08-.9h.08Z"
      />
    </svg>
  );
}

export function AuthScreen({
  initialMode,
  currentUser,
  currentAccount,
  onBack,
  onCreateStore,
  onLoginAdmin,
}: AuthScreenProps) {
  const savedDraft = loadOnboardingDraft(currentUser?.uid);

  const [view, setView] = useState<'auth' | 'onboarding'>(() =>
    currentUser && currentAccount && !currentAccount.hasStore ? 'onboarding' : 'auth'
  );
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [isResetMode, setIsResetMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');

  useEffect(() => {
    setAuthMode(initialMode);
    setIsResetMode(false);
    setResetSuccess('');
  }, [initialMode]);

  const [draft, setDraft] = useState<OnboardingDraft>(() => {
    if (savedDraft && savedDraft.step < 8) return savedDraft;
    return createEmptyDraft(
      currentUser?.displayName || '',
      currentUser?.email || ''
    );
  });
  const [pendingStoreId] = useState(() => {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
        : `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
    return `store-${rand}`;
  });
  const [startTrialWithStore, setStartTrialWithStore] = useState(true);
  const [trialStartedOnCreate, setTrialStartedOnCreate] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedStore, setCompletedStore] = useState<StoreProfile | null>(null);
  const [completedAccount, setCompletedAccount] = useState<OwnerAccount | null>(null);
  const [error, setError] = useState('');
  const [remoteSlugResult, setRemoteSlugResult] = useState<{
    available: boolean;
    normalized: string;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    if (currentUser && currentAccount && !currentAccount.hasStore) {
      const cleanEmail = (currentUser.email || '').trim().toLowerCase();
      const existing = loadOnboardingDraft(currentUser.uid);
      if (
        existing &&
        existing.email.trim().toLowerCase() === cleanEmail &&
        existing.step < 8
      ) {
        setDraft(existing);
      } else {
        setDraft(createEmptyDraft(currentUser.displayName || '', cleanEmail));
      }
      setView('onboarding');
    }
  }, [currentUser, currentAccount]);

  useEffect(() => {
    if (view === 'onboarding' && draft.step < 8 && currentUser?.uid) {
      saveOnboardingDraft(draft, currentUser.uid);
    }
  }, [currentUser?.uid, draft, view]);

  const localSlugCheck = checkSlugAvailability(draft.handle);

  useEffect(() => {
    if (view !== 'onboarding' || draft.step !== 3) return;
    const normalized = slugifyStoreName(draft.handle);
    if (!localSlugCheck.available) {
      setRemoteSlugResult(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkHandleAvailableRemote(normalized);
        if (!cancelled) setRemoteSlugResult(res);
      } catch {
        if (!cancelled) setRemoteSlugResult(null);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.handle, draft.step, localSlugCheck.available, view]);

  const slugCheck = remoteSlugResult ?? localSlugCheck;

  const startOnboardingForUser = (name: string, email: string, uid?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const existingDraft = loadOnboardingDraft(uid);
    if (
      existingDraft &&
      existingDraft.email.trim().toLowerCase() === cleanEmail &&
      existingDraft.step < 8
    ) {
      setDraft(existingDraft);
    } else {
      setDraft(createEmptyDraft(name.trim(), cleanEmail));
    }
    setError('');
    setView('onboarding');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const profile = await ensureUserProfile(credential.user);
      if (!profile.hasStore) {
        startOnboardingForUser(profile.name, profile.email, credential.user.uid);
      }
      // If profile.hasStore is true, App's onAuthStateChanged & Firestore listeners
      // automatically transition the user directly into their OwnerDashboard.
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in window was closed.');
      } else if (code === 'auth/popup-blocked') {
        setError('Pop-up was blocked by your browser. Allow pop-ups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('This preview domain is not authorized for Google Sign-In.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleEmailAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = fullName.trim();
    const cleanEmail = emailInput.trim().toLowerCase();

    if (authMode === 'signup' && cleanName.length < 2) {
      setError('Enter your full name to create an account.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (passwordInput.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setEmailSubmitting(true);
    try {
      if (authMode === 'login') {
        const credential = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          passwordInput
        );
        const profile = await ensureUserProfile(credential.user);
        if (!profile.hasStore) {
          startOnboardingForUser(profile.name, profile.email, credential.user.uid);
        }
      } else {
        const credential = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          passwordInput
        );
        await updateProfile(credential.user, { displayName: cleanName }).catch(
          () => {}
        );
        const profile = await ensureUserProfile(credential.user, cleanName);
        if (!profile.hasStore) {
          startOnboardingForUser(cleanName || profile.name, profile.email, credential.user.uid);
        }
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password. Check your details and try again.');
      } else if (code === 'auth/email-already-in-use') {
        setError(
          'An account with this email already exists. Switch to Sign in instead.'
        );
      } else if (code === 'auth/weak-password') {
        setError('Password must be at least 6 characters.');
      } else if (code === 'auth/invalid-email') {
        setError('Enter a valid email address.');
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/password sign-in is not enabled yet in Firebase Authentication. Enable Email/Password in Firebase Console or use Continue with Google.'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a moment and try again.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not authenticate. Please try again.'
        );
      }
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handlePasswordResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanEmail = emailInput.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailPattern.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setResetSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSuccess(
        `If an account exists for ${cleanEmail}, a password reset link has been sent. Check your inbox and spam folder.`
      );
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/user-not-found') {
        // Privacy-preserving success response prevents account enumeration
        setResetSuccess(
          `If an account exists for ${cleanEmail}, a password reset link has been sent. Check your inbox and spam folder.`
        );
      } else if (code === 'auth/invalid-email') {
        setError('Enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many reset requests. Please wait a few minutes and try again.');
      } else if (code === 'auth/network-request-failed') {
        setError('Network error. Check your connection and try again.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('Password reset is not enabled in Firebase Authentication.');
      } else {
        setError('Could not send reset email. Please try again.');
      }
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    clearOnboardingDraft(currentUser?.uid);
    await signOut(auth).catch(() => {});
    setView('auth');
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const activeUser = auth.currentUser;
    if (activeUser) {
      setUploadingLogo(true);
      setError('');
      try {
        const uploaded = await uploadStoreImageToStorage({
          source: file,
          ownerUid: activeUser.uid,
          storeId: pendingStoreId,
          folder: 'logo',
          filePrefix: 'logo',
        });
        setDraft((prev) => ({ ...prev, logoUrl: uploaded.url }));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not upload logo image.'
        );
      } finally {
        setUploadingLogo(false);
      }
      return;
    }

    try {
      const dataUrl = await resizeImageFile(file, 400, 340000);
      setDraft((prev) => ({ ...prev, logoUrl: dataUrl }));
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not read logo image.'
      );
    }
  };

  const updateDraft = (patch: Partial<OnboardingDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const goToStep = (nextStep: OnboardingDraft['step']) => {
    setError('');
    updateDraft({ step: nextStep });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStepContinue = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (draft.step === 1) {
      goToStep(2);
      return;
    }

    if (draft.step === 2) {
      if (!draft.shopName.trim()) {
        setError('Enter your store name.');
        return;
      }
      if (!draft.businessCategory.trim()) {
        setError('Select a business category.');
        return;
      }
      const nextHandle = draft.handleEditedManually
        ? draft.handle
        : slugifyStoreName(draft.shopName);
      updateDraft({
        handle: nextHandle,
        logoText: deriveLogoText(draft.shopName),
      });
      goToStep(3);
      return;
    }

    if (draft.step === 3) {
      if (!slugCheck.available) {
        setError(slugCheck.reason || 'Choose an available store URL.');
        return;
      }
      updateDraft({ handle: slugCheck.normalized });
      goToStep(4);
      return;
    }

    if (draft.step === 4) {
      if (!draft.location.trim()) {
        setError('Enter your city or business location.');
        return;
      }
      goToStep(5);
      return;
    }

    if (draft.step === 5) {
      if (!draft.whatsapp.trim() || draft.whatsapp.trim().length < 5) {
        setError('Enter a valid WhatsApp number for customer inquiries.');
        return;
      }
      if (!draft.samePhoneAsWhatsapp && !draft.phone.trim()) {
        setError('Enter a phone number or use your WhatsApp number.');
        return;
      }
      if (draft.storeEmail.trim() && !draft.storeEmail.includes('@')) {
        setError('Enter a valid email address or leave it empty.');
        return;
      }
      goToStep(6);
      return;
    }

    if (draft.step === 6) {
      goToStep(7);
      return;
    }

    if (draft.step === 7) {
      void handleCreateStoreFinal();
    }
  };

  const handleCreateStoreFinal = async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setError('Please sign in first.');
      setView('auth');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const cleanName = draft.shopName.trim();
      const finalHandle = slugCheck.available
        ? slugCheck.normalized
        : slugifyStoreName(cleanName);
      const finalPhone = draft.samePhoneAsWhatsapp
        ? draft.whatsapp.trim()
        : draft.phone.trim() || draft.whatsapp.trim();
      const finalDescription =
        draft.description.trim() ||
        `${cleanName} — ${draft.businessCategory} in ${draft.location.trim()}.`;

      let resolvedLogoUrl = draft.logoUrl || '';
      if (isLegacyBase64Image(resolvedLogoUrl)) {
        const uploaded = await uploadStoreImageToStorage({
          source: resolvedLogoUrl,
          ownerUid: activeUser.uid,
          storeId: pendingStoreId,
          folder: 'logo',
          filePrefix: 'logo',
        });
        resolvedLogoUrl = uploaded.url;
      }

      const createdStore = await createStoreAtomic(activeUser, {
        storeId: pendingStoreId,
        name: cleanName,
        handle: finalHandle,
        logoUrl: resolvedLogoUrl,
        businessCategory: draft.businessCategory,
        description: finalDescription,
        whatsapp: draft.whatsapp.trim(),
        phone: finalPhone,
        email: draft.storeEmail.trim() || activeUser.email || '',
        country: draft.country,
        location: draft.location.trim(),
        currency: draft.currency,
        template: draft.template,
      });

      let activatedTrial = false;
      if (startTrialWithStore && createdStore.id) {
        try {
          await startStoreFreeTrialRemote(createdStore.id);
          activatedTrial = true;
        } catch {
          // If ineligible or offline, store still creates cleanly on Free plan
        }
      }
      setTrialStartedOnCreate(activatedTrial);

      clearOnboardingDraft(activeUser.uid);
      setCompletedStore(createdStore);
      setCompletedAccount(
        currentAccount ?? {
          uid: activeUser.uid,
          name: activeUser.displayName || draft.ownerName || 'Store Owner',
          email: activeUser.email || '',
          provider: activeUser.providerData.some(
            (p) => p.providerId === 'google.com'
          )
            ? 'google'
            : 'password',
          hasStore: true,
          storeId: createdStore.id,
          storeName: createdStore.name,
          lowStockAlerts: true,
          weeklySummary: true,
        }
      );
      updateDraft({ step: 8 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      let msg = 'Could not create store. Try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinishToDashboard = () => {
    if (completedStore && completedAccount) {
      onCreateStore(completedStore, completedAccount);
    }
  };

  const inputClass =
    'w-full min-h-[46px] px-4 py-3 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#161618] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#737373] transition-colors focus:outline-none';

  return (
    <div className="min-h-[100dvh] grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] overflow-x-hidden">
      {/* Left Side */}
      <div className="flex flex-col justify-between px-5 py-5 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="text-[15px] hover:opacity-70 transition-opacity min-h-[44px] inline-flex items-center"
          >
            <BrandWordmark />
          </button>

          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors px-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="w-full max-w-[400px] mx-auto py-8 sm:py-12">
          <AnimatePresence mode="wait">
          {/* AUTHENTICATION VIEW */}
          {view === 'auth' && (
            <motion.div
              key="auth-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.03em] leading-tight">
                  {isResetMode
                    ? 'Reset your password'
                    : authMode === 'login'
                      ? 'Sign in to Tunza'
                      : 'Create your account'}
                </h1>
                <p className="text-[13.5px] sm:text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
                  {isResetMode
                    ? 'Enter your email to receive a password reset link.'
                    : authMode === 'login'
                      ? 'Access your store dashboard or finish setup.'
                      : 'Start with a 7-day free trial — no card required.'}
                </p>
              </div>

              {!isResetMode && savedDraft && savedDraft.step < 8 && savedDraft.shopName && (
                <div className="w-full p-3.5 bg-[#F5F5F7] dark:bg-[#161618] border border-[#E5E5E5] dark:border-[#262626] rounded-xl space-y-0.5">
                  <p className="text-xs font-medium truncate">
                    Setup draft saved: {savedDraft.shopName}
                  </p>
                  <p className="text-[11px] text-[#737373]">
                    Continue as {savedDraft.email || 'your account'} to resume Step {savedDraft.step} of {TOTAL_STEPS}.
                  </p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#111111] dark:border-[#FAFAFA] rounded-xl leading-relaxed"
                >
                  {error}
                </div>
              )}

              {resetSuccess && (
                <div
                  role="status"
                  className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#111111]/20 dark:border-[#FAFAFA]/20 rounded-xl leading-relaxed space-y-1"
                >
                  <p className="font-medium text-[#111111] dark:text-[#FAFAFA]">
                    Reset link requested
                  </p>
                  <p className="text-[#737373] dark:text-[#A3A3A3]">
                    {resetSuccess}
                  </p>
                </div>
              )}

              {isResetMode ? (
                <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-[11px] font-medium text-[#737373] dark:text-[#A3A3A3] mb-1.5"
                    >
                      Email
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      autoFocus
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="you@business.com"
                      className={inputClass}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="w-full min-h-[46px] px-5 py-3 text-[13px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                  >
                    {resetSubmitting && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {resetSubmitting ? 'Sending link...' : 'Send reset link'}
                    </span>
                  </button>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsResetMode(false);
                        setError('');
                        setResetSuccess('');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors min-h-[36px] px-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={googleSubmitting || emailSubmitting}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[46px] px-5 py-2.5 text-[13px] font-medium bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap"
                  >
                    {googleSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <GoogleIcon />
                    )}
                    <span>
                      {googleSubmitting
                        ? 'Connecting Google...'
                        : 'Continue with Google'}
                    </span>
                  </button>

                  <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
                    <div className="flex-1 h-px bg-[#E5E5E5] dark:bg-[#262626]" />
                    <span className="text-[10px] font-medium tracking-wider text-[#737373]">
                      OR
                    </span>
                    <div className="flex-1 h-px bg-[#E5E5E5] dark:bg-[#262626]" />
                  </div>

                  <div
                    className="grid grid-cols-2 p-1 rounded-xl bg-[#F5F5F7] dark:bg-[#161618]"
                    role="tablist"
                    aria-label="Authentication mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'login'}
                      onClick={() => {
                        setAuthMode('login');
                        setError('');
                        setResetSuccess('');
                      }}
                      className={`min-h-[36px] py-1.5 px-3 text-[12.5px] font-medium rounded-lg transition-all whitespace-nowrap ${
                        authMode === 'login'
                          ? 'bg-white dark:bg-[#242428] text-[#111111] dark:text-[#FAFAFA] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                          : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signup'}
                      onClick={() => {
                        setAuthMode('signup');
                        setError('');
                        setResetSuccess('');
                      }}
                      className={`min-h-[36px] py-1.5 px-3 text-[12.5px] font-medium rounded-lg transition-all whitespace-nowrap ${
                        authMode === 'signup'
                          ? 'bg-white dark:bg-[#242428] text-[#111111] dark:text-[#FAFAFA] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                          : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      Create account
                    </button>
                  </div>

                  <form onSubmit={handleEmailAuthSubmit} className="space-y-4">
                    {authMode === 'signup' && (
                      <div>
                        <label
                          htmlFor="auth-full-name"
                          className="block text-[11px] font-medium text-[#737373] dark:text-[#A3A3A3] mb-1.5"
                        >
                          Full name
                        </label>
                        <input
                          id="auth-full-name"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alex Kato"
                          className={inputClass}
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-[11px] font-medium text-[#737373] dark:text-[#A3A3A3] mb-1.5"
                      >
                        Email
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@business.com"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="auth-password"
                          className="block text-[11px] font-medium text-[#737373] dark:text-[#A3A3A3]"
                        >
                          Password
                        </label>
                        {authMode === 'login' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsResetMode(true);
                              setError('');
                              setResetSuccess('');
                            }}
                            className="text-[11px] font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <input
                        id="auth-password"
                        type="password"
                        autoComplete={
                          authMode === 'login' ? 'current-password' : 'new-password'
                        }
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={
                          authMode === 'login'
                            ? 'Enter your password'
                            : 'At least 6 characters'
                        }
                        className={inputClass}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={emailSubmitting || googleSubmitting}
                      className="w-full min-h-[46px] px-5 py-3 text-[13px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                    >
                      {emailSubmitting && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      <span>
                        {emailSubmitting
                          ? authMode === 'login'
                            ? 'Signing in...'
                            : 'Creating account...'
                          : authMode === 'login'
                            ? 'Continue'
                            : 'Create account'}
                      </span>
                    </button>
                  </form>
                </>
              )}

              <div className="pt-3.5 border-t border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between gap-3 text-[11px] text-[#737373]">
                <span>Protected by encrypted sessions</span>
                <button
                  type="button"
                  onClick={onLoginAdmin}
                  className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors shrink-0 min-h-[36px] px-1"
                >
                  Admin access
                </button>
              </div>
            </motion.div>
          )}

          {/* 8-STEP ONBOARDING FLOW */}
          {view === 'onboarding' && (
            <motion.div
              key="onboarding-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {draft.step < 8 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#737373]">
                      Step {draft.step} of {TOTAL_STEPS} · {STEP_LABELS[draft.step]}
                    </span>
                    <span className="text-[11px] text-[#737373]">
                      Progress saved
                    </span>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {([1, 2, 3, 4, 5, 6, 7, 8] as const).map((idx) => (
                      <div
                        key={idx}
                        className={`h-1 rounded-full transition-colors ${
                          idx <= draft.step
                            ? 'bg-[#111111] dark:bg-[#FAFAFA]'
                            : 'bg-[#E5E5E5] dark:bg-[#262626]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                  {error}
                </div>
              )}

              <form onSubmit={handleStepContinue} className="space-y-5">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`step-${draft.step}`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                {/* STEP 1 */}
                {draft.step === 1 && (
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Welcome{draft.ownerName ? `, ${draft.ownerName}` : ''}.
                      </h1>
                      <p className="text-sm sm:text-[15px] text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
                        Let’s set up your Tunza.shop storefront in a few quick steps.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl">
                        <p className="text-sm font-medium">1. Build your catalog</p>
                        <p className="text-xs text-[#737373] mt-1">
                          Display products, prices, and real-time stock cleanly.
                        </p>
                      </div>
                      <div className="p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl">
                        <p className="text-sm font-medium">2. Claim your subdomain</p>
                        <p className="text-xs text-[#737373] mt-1">
                          Get your own address like example.tunza.shop and a QR business card.
                        </p>
                      </div>
                      <div className="p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl">
                        <p className="text-sm font-medium">3. Receive WhatsApp inquiries</p>
                        <p className="text-xs text-[#737373] mt-1">
                          Customers tap any product to message your WhatsApp directly.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2 */}
                {draft.step === 2 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5 pb-1">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Business details
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Tell customers the name and focus of your store.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Store name
                      </label>
                      <input
                        type="text"
                        value={draft.shopName}
                        onChange={(e) => updateDraft({ shopName: e.target.value })}
                        placeholder="e.g. Kampala Goods"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Business category
                      </label>
                      <select
                        value={draft.businessCategory}
                        onChange={(e) =>
                          updateDraft({ businessCategory: e.target.value })
                        }
                        className={inputClass}
                      >
                        {BUSINESS_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Short description
                      </label>
                      <textarea
                        rows={3}
                        value={draft.description}
                        onChange={(e) =>
                          updateDraft({ description: e.target.value })
                        }
                        placeholder="What do you sell?"
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 3 */}
                {draft.step === 3 && (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Store identity
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Upload a logo and claim your unique Tunza.shop domain.
                      </p>
                    </div>

                    <div className="p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl flex items-center gap-4">
                      <StoreLogo
                        name={draft.shopName || 'Store'}
                        logoText={draft.logoText || deriveLogoText(draft.shopName)}
                        logoUrl={draft.logoUrl}
                        size="lg"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#111111] border border-[#E5E5E5] dark:border-[#262626] rounded-full cursor-pointer hover:opacity-80">
                            {uploadingLogo ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {uploadingLogo
                                ? 'Uploading...'
                                : draft.logoUrl
                                  ? 'Change logo'
                                  : 'Upload logo'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={uploadingLogo}
                              onChange={handleLogoUpload}
                              className="sr-only"
                            />
                          </label>
                          {draft.logoUrl && (
                            <button
                              type="button"
                              disabled={uploadingLogo}
                              onClick={() => updateDraft({ logoUrl: '' })}
                              className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-[#737373]">
                          {uploadingLogo
                            ? 'Compressing & uploading logo...'
                            : 'Optional — initials are used if skipped.'}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-medium text-[#737373]">
                          Store domain
                        </label>
                        <span
                          className={`text-[11px] font-medium ${
                            slugCheck.available
                              ? 'text-[#111111] dark:text-[#FAFAFA]'
                              : 'text-[#737373]'
                          }`}
                        >
                          {slugCheck.available ? 'Available' : slugCheck.reason}
                        </span>
                      </div>
                      <div className="flex items-center bg-[#F5F5F7] dark:bg-[#161618] rounded-xl overflow-hidden border border-transparent focus-within:bg-white dark:focus-within:bg-[#111111] focus-within:border-[#111111] dark:focus-within:border-[#FAFAFA] transition-colors">
                        <input
                          type="text"
                          value={draft.handle}
                          onChange={(e) =>
                            updateDraft({
                              handle: e.target.value
                                .toLowerCase()
                                .replace(/\s+/g, '-'),
                              handleEditedManually: true,
                            })
                          }
                          placeholder="example"
                          className="flex-1 min-w-0 min-h-[46px] px-3.5 py-3 text-base sm:text-sm font-mono bg-transparent focus:outline-none"
                        />
                        <span className="px-3.5 py-3 text-xs font-mono text-[#737373] border-l border-[#E5E5E5] dark:border-[#262626] shrink-0">
                          .tunza.shop
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4 */}
                {draft.step === 4 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5 pb-1">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Location
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Help local customers know where your business operates.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Country
                      </label>
                      <select
                        value={draft.country}
                        onChange={(e) => updateDraft({ country: e.target.value })}
                        className={inputClass}
                      >
                        {STORE_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        City or business location
                      </label>
                      <input
                        type="text"
                        value={draft.location}
                        onChange={(e) => updateDraft({ location: e.target.value })}
                        placeholder="e.g. Kampala, Acacia Avenue"
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 5 */}
                {draft.step === 5 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5 pb-1">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Contact details
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Product inquiries go straight to your WhatsApp number.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        WhatsApp number
                      </label>
                      <input
                        type="tel"
                        value={draft.whatsapp}
                        onChange={(e) =>
                          updateDraft({
                            whatsapp: e.target.value,
                            ...(draft.samePhoneAsWhatsapp
                              ? { phone: e.target.value }
                              : {}),
                          })
                        }
                        placeholder="+256 772 000 000"
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-medium text-[#737373]">
                          Phone number
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-[#737373] cursor-pointer py-1">
                          <input
                            type="checkbox"
                            checked={draft.samePhoneAsWhatsapp}
                            onChange={(e) =>
                              updateDraft({
                                samePhoneAsWhatsapp: e.target.checked,
                                phone: e.target.checked ? draft.whatsapp : draft.phone,
                              })
                            }
                            className="w-4 h-4 accent-[#111111] dark:accent-[#FAFAFA]"
                          />
                          <span>Same as WhatsApp</span>
                        </label>
                      </div>
                      {!draft.samePhoneAsWhatsapp && (
                        <input
                          type="tel"
                          value={draft.phone}
                          onChange={(e) => updateDraft({ phone: e.target.value })}
                          placeholder="+256 700 000 000"
                          className={`${inputClass} font-mono`}
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Business email (optional)
                      </label>
                      <input
                        type="email"
                        value={draft.storeEmail}
                        onChange={(e) =>
                          updateDraft({ storeEmail: e.target.value })
                        }
                        placeholder="hello@business.com"
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 6 */}
                {draft.step === 6 && (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Store preferences
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Choose your currency and storefront template.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Currency
                      </label>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {(['UGX', 'SSP', 'USD', 'KES', 'RWF'] as const).map((code) => {
                          const active = draft.currency === code;
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => updateDraft({ currency: code })}
                              className={`min-h-[44px] py-2.5 px-3 text-sm font-mono font-medium rounded-xl border transition-colors ${
                                active
                                  ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111] dark:border-[#FAFAFA]'
                                  : 'bg-[#F5F5F7] dark:bg-[#161618] border-transparent hover:border-[#737373]'
                              }`}
                            >
                              {code}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-2">
                        Storefront template
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {STORE_TEMPLATES.map((tpl) => {
                          const active = draft.template === tpl.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() =>
                                updateDraft({
                                  template: tpl.id as StoreTemplateId,
                                })
                              }
                              className={`p-3 text-left rounded-2xl border transition-all space-y-2.5 ${
                                active
                                  ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#161618]'
                                  : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                              }`}
                            >
                              <TemplateMiniPreview templateId={tpl.id} />
                              <div className="flex items-start justify-between gap-2 px-0.5">
                                <div>
                                  <p className="text-xs font-semibold">{tpl.name}</p>
                                  <p className="text-[11px] text-[#737373] mt-0.5">
                                    {tpl.tagline}
                                  </p>
                                </div>
                                {active && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 7 */}
                {draft.step === 7 && (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Review your store
                      </h1>
                      <p className="text-sm text-[#737373] dark:text-[#A3A3A3]">
                        Confirm your details before creating your storefront.
                      </p>
                    </div>

                    <div className="bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <StoreLogo
                            name={draft.shopName}
                            logoText={deriveLogoText(draft.shopName)}
                            logoUrl={draft.logoUrl}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <p className="text-base font-semibold truncate">
                              {draft.shopName}
                            </p>
                            <p className="text-xs text-[#737373] truncate">
                              {draft.businessCategory}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-medium underline shrink-0 min-h-[36px] px-1"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] text-xs pt-2 border-t border-[#E5E5E5] dark:border-[#262626]">
                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#737373]">Store URL</span>
                          <button
                            type="button"
                            onClick={() => goToStep(3)}
                            className="font-mono hover:underline"
                          >
                            {getStoreDisplayPath(draft.handle)}
                          </button>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#737373]">Location</span>
                          <button
                            type="button"
                            onClick={() => goToStep(4)}
                            className="text-right hover:underline"
                          >
                            {draft.location}, {draft.country}
                          </button>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#737373]">WhatsApp</span>
                          <button
                            type="button"
                            onClick={() => goToStep(5)}
                            className="font-mono hover:underline"
                          >
                            {draft.whatsapp}
                          </button>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#737373]">Preferences</span>
                          <button
                            type="button"
                            onClick={() => goToStep(6)}
                            className="hover:underline"
                          >
                            {draft.currency} ·{' '}
                            {
                              STORE_TEMPLATES.find((t) => t.id === draft.template)
                                ?.name
                            }
                          </button>
                        </div>
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 p-3.5 bg-[#F5F5F7] dark:bg-[#161618] rounded-xl cursor-pointer">
                      <input
                        type="checkbox"
                        checked={startTrialWithStore}
                        onChange={(e) => setStartTrialWithStore(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-[#111111] dark:accent-[#FAFAFA] shrink-0"
                      />
                      <span className="text-xs text-[#737373] leading-snug">
                        <strong className="text-[#111111] dark:text-[#FAFAFA]">
                          Start 7-day Growth free trial
                        </strong>{' '}
                        — no card required, reverts to Free automatically.
                      </span>
                    </label>
                  </div>
                )}

                {/* STEP 8 */}
                {draft.step === 8 && completedStore && (
                  <div className="space-y-6 py-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] flex items-center justify-center">
                      <Check className="w-6 h-6" />
                    </div>

                    <div className="space-y-2">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        Your store is ready.
                      </h1>
                      <p className="text-sm sm:text-[15px] text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
                        {completedStore.name} is live at{' '}
                        <span className="font-mono text-[#111111] dark:text-[#FAFAFA]">
                          {getStoreDisplayPath(completedStore.handle)}
                        </span>
                        .{trialStartedOnCreate ? ' Your 7-day Growth free trial is active.' : ''}
                      </p>
                    </div>

                    <div className="p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl flex items-center gap-3.5">
                      <StoreLogo
                        name={completedStore.name}
                        logoText={completedStore.logoText}
                        logoUrl={completedStore.logoUrl}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {completedStore.name}
                        </p>
                        <p className="text-xs text-[#737373] truncate">
                          {completedStore.location} · {completedStore.currency}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleFinishToDashboard}
                      className="w-full min-h-[48px] py-3 px-6 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2"
                    >
                      <span>Go to dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
                  </motion.div>
                </AnimatePresence>

                {/* Navigation Controls */}
                {draft.step < 8 && (
                  <div className="flex items-center gap-3 pt-2">
                    {draft.step > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          goToStep((draft.step - 1) as OnboardingDraft['step'])
                        }
                        className="min-h-[48px] px-5 py-3 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                      >
                        Back
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex-1 min-h-[48px] py-3 px-5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {isSubmitting && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      <span>
                        {draft.step === 1
                          ? 'Get started'
                          : draft.step === 7
                            ? isSubmitting
                              ? 'Creating store...'
                              : startTrialWithStore
                                ? 'Create store & start trial'
                                : 'Create store'
                            : 'Continue'}
                      </span>
                      {draft.step !== 7 && !isSubmitting && (
                        <ArrowRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </form>

              {draft.step === 1 && (
                <p className="text-xs text-[#737373] text-center">
                  Signed in as {draft.email || currentUser?.email || 'your account'} ·{' '}
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    className="underline hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                  >
                    Switch account
                  </button>
                </p>
              )}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        <div className="text-xs text-[#737373] dark:text-[#A3A3A3]">
          © 2026 <BrandWordmark className="font-medium" />
        </div>
      </div>

      {/* Right Side */}
      <div className="hidden lg:block relative bg-[#F5F5F7] dark:bg-[#141416] border-l border-[#E5E5E5]/80 dark:border-[#262626]">
        <img
          src={HERO_IMAGE}
          alt="Minimalist independent storefront interior"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-14 text-white">
          <p className="text-xl font-medium tracking-[-0.02em] max-w-md leading-snug">
            A calm, fast inventory storefront built for independent businesses.
          </p>
        </div>
      </div>
    </div>
  );
}
