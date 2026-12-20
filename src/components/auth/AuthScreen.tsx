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
  Briefcase,
  Check,
  Download,
  Loader2,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
  checkHandleAvailableRemote,
  createStoreAtomic,
  ensureUserProfile,
} from '../../lib/tunzaFirestore';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import {
  OnboardingDraft,
  OnboardingProfileType,
  OwnerAccount,
  StoreProfile,
  StoreTemplateId,
} from '../../types/tunza';
import {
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
  ownerLoaded: boolean;
  hasExistingStore: boolean;
  onBack: () => void;
  onCreateStore: (store: StoreProfile, account: OwnerAccount) => void;
  onLoginAdmin: () => void;
}

const TOTAL_INPUT_STEPS = 5;

const STEP_LABELS: Record<OnboardingDraft['step'], string> = {
  1: 'Your focus',
  2: 'Details',
  3: 'Your link',
  4: 'Contact',
  5: 'Review',
  6: 'Ready',
};

interface ProfileTypeConfig {
  id: OnboardingProfileType;
  title: string;
  subtitle: string;
  icon: typeof Store;
  detailsHeading: string;
  detailsSubtitle: string;
  nameLabel: string;
  namePlaceholder: string;
  categoryLabel: string;
  bioLabel: string;
  bioPlaceholder: string;
  categories: readonly string[];
  linkHeading: string;
  linkSubtitle: string;
  photoLabel: string;
  contactHeading: string;
  contactSubtitle: string;
  locationLabel: string;
  locationPlaceholder: string;
  allowOnlinePreset: boolean;
  emailPlaceholder: string;
  launchButton: string;
  reviewLabel: string;
  doneHeading: string;
}

const PROFILE_CONFIGS: Record<OnboardingProfileType, ProfileTypeConfig> = {
  creator: {
    id: 'creator',
    title: 'Creator',
    subtitle: 'Share your work, content, or merch',
    icon: Sparkles,
    detailsHeading: 'About your brand.',
    detailsSubtitle: 'Tell people who you are and what you create.',
    nameLabel: 'Creator or brand name',
    namePlaceholder: 'e.g. Studio Maya',
    categoryLabel: 'What do you create?',
    bioLabel: 'Short bio',
    bioPlaceholder: 'What do you make or share with your audience?',
    categories: [
      'Content Creation',
      'Photography & Video',
      'Music & Audio',
      'Art & Illustration',
      'Design & Creative',
    ],
    linkHeading: 'Claim your link.',
    linkSubtitle: 'One clean address for your bio, links, and offers.',
    photoLabel: 'Profile photo or logo',
    contactHeading: 'How people reach you.',
    contactSubtitle: 'Direct messages and requests go straight to your WhatsApp.',
    locationLabel: 'Location',
    locationPlaceholder: 'e.g. Online / Worldwide or Kampala',
    allowOnlinePreset: true,
    emailPlaceholder: 'hello@yourname.com',
    launchButton: 'Launch page',
    reviewLabel: 'Creator',
    doneHeading: 'Your page is live.',
  },
  service: {
    id: 'service',
    title: 'Freelancer / Services',
    subtitle: 'Show what you do and take inquiries',
    icon: Briefcase,
    detailsHeading: 'About your services.',
    detailsSubtitle: 'Let potential clients know what you offer.',
    nameLabel: 'Your name or studio',
    namePlaceholder: 'e.g. Kato Design Studio',
    categoryLabel: 'What service do you offer?',
    bioLabel: 'Short overview',
    bioPlaceholder: 'What can clients hire you for?',
    categories: [
      'Design & Creative',
      'Web & Tech Services',
      'Marketing & Writing',
      'Coaching & Consulting',
      'Photography & Video',
    ],
    linkHeading: 'Claim your link.',
    linkSubtitle: 'Share your services and pricing from one link.',
    photoLabel: 'Photo or studio logo',
    contactHeading: 'Where inquiries arrive.',
    contactSubtitle: 'New clients message you directly on WhatsApp.',
    locationLabel: 'Where you work',
    locationPlaceholder: 'e.g. Remote / Worldwide or Nairobi',
    allowOnlinePreset: true,
    emailPlaceholder: 'hello@studio.com',
    launchButton: 'Launch storefront',
    reviewLabel: 'Freelancer / Services',
    doneHeading: 'Your storefront is live.',
  },
  digital: {
    id: 'digital',
    title: 'Digital Products',
    subtitle: 'E-books, templates, guides & courses',
    icon: Download,
    detailsHeading: 'About your digital store.',
    detailsSubtitle: 'Describe the digital goods you offer.',
    nameLabel: 'Store or creator name',
    namePlaceholder: 'e.g. Craft Templates',
    categoryLabel: 'What digital goods do you sell?',
    bioLabel: 'Short description',
    bioPlaceholder: 'What will buyers get from your products?',
    categories: [
      'E-books & Guides',
      'Templates & Tools',
      'Courses & Workshops',
      'Digital Downloads',
      'Design & Creative',
    ],
    linkHeading: 'Claim your link.',
    linkSubtitle: 'Get a clean .tunza.store link to share anywhere.',
    photoLabel: 'Store icon or logo',
    contactHeading: 'How buyers reach you.',
    contactSubtitle: 'Delivery links and questions happen straight on WhatsApp.',
    locationLabel: 'Location',
    locationPlaceholder: 'e.g. Online / Worldwide',
    allowOnlinePreset: true,
    emailPlaceholder: 'hello@store.com',
    launchButton: 'Launch store',
    reviewLabel: 'Digital Products',
    doneHeading: 'Your store is live.',
  },
  business: {
    id: 'business',
    title: 'Business / Shop',
    subtitle: 'Physical products & local catalogs',
    icon: Store,
    detailsHeading: 'Name your business.',
    detailsSubtitle: 'Tell customers what your shop is called and what you sell.',
    nameLabel: 'Business name',
    namePlaceholder: 'e.g. Kampala Goods',
    categoryLabel: 'Category',
    bioLabel: 'Short description',
    bioPlaceholder: 'What do you sell?',
    categories: [
      'Fashion & Apparel',
      'Footwear',
      'Accessories & Bags',
      'Electronics',
      'Home & Living',
      'Beauty & Personal Care',
      'Food & Beverage',
      'General Retail',
    ],
    linkHeading: 'Claim your link.',
    linkSubtitle: 'Get your own .tunza.store link and add a logo if you have one.',
    photoLabel: 'Store logo',
    contactHeading: 'Where orders arrive.',
    contactSubtitle: 'Product inquiries go straight to your WhatsApp number.',
    locationLabel: 'City or location',
    locationPlaceholder: 'e.g. Kampala, Acacia Avenue',
    allowOnlinePreset: false,
    emailPlaceholder: 'hello@business.com',
    launchButton: 'Launch store',
    reviewLabel: 'Business / Shop',
    doneHeading: 'Your store is live.',
  },
};

const PROFILE_LIST: ProfileTypeConfig[] = [
  PROFILE_CONFIGS.creator,
  PROFILE_CONFIGS.service,
  PROFILE_CONFIGS.digital,
  PROFILE_CONFIGS.business,
];

const COUNTRY_DEFAULT_CURRENCY: Record<string, string> = {
  Uganda: 'UGX',
  Kenya: 'KES',
  Tanzania: 'TZS',
  Rwanda: 'RWF',
  'South Sudan': 'SSP',
  Other: 'USD',
};

function createEmptyDraft(ownerName = '', email = ''): OnboardingDraft {
  return {
    step: 1,
    profileType: '',
    ownerName,
    email,
    shopName: '',
    businessCategory: '',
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
  ownerLoaded,
  hasExistingStore,
  onBack,
  onCreateStore,
  onLoginAdmin,
}: AuthScreenProps) {
  const savedDraft = loadOnboardingDraft(currentUser?.uid);

  const [view, setView] = useState<'auth' | 'onboarding'>(() =>
    currentUser &&
    ownerLoaded &&
    !hasExistingStore &&
    currentAccount &&
    currentAccount.uid === currentUser.uid &&
    !currentAccount.hasStore
      ? 'onboarding'
      : 'auth'
  );
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [isResetMode, setIsResetMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [openingStore, setOpeningStore] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    setAuthMode(initialMode);
    setIsResetMode(false);
    setResetSuccess('');
  }, [initialMode]);

  const [draft, setDraft] = useState<OnboardingDraft>(() => {
    if (savedDraft && savedDraft.step < 6) return savedDraft;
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
    if (
      currentUser &&
      ownerLoaded &&
      !hasExistingStore &&
      currentAccount &&
      currentAccount.uid === currentUser.uid &&
      !currentAccount.hasStore
    ) {
      const cleanEmail = (currentUser.email || '').trim().toLowerCase();
      const existing = loadOnboardingDraft(currentUser.uid);
      if (
        existing &&
        existing.email.trim().toLowerCase() === cleanEmail &&
        existing.step < 6
      ) {
        setDraft(existing);
      } else {
        setDraft(createEmptyDraft(currentUser.displayName || '', cleanEmail));
      }
      setView('onboarding');
    } else if (hasExistingStore || currentAccount?.hasStore) {
      setOpeningStore(true);
    }
  }, [currentUser, currentAccount, ownerLoaded, hasExistingStore]);

  useEffect(() => {
    if (view === 'onboarding' && draft.step < 6 && currentUser?.uid) {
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
      existingDraft.step < 6
    ) {
      setDraft(existingDraft);
    } else {
      setDraft(createEmptyDraft(name.trim(), cleanEmail));
    }
    setError('');
    setStepDirection(1);
    setView('onboarding');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const profile = await ensureUserProfile(credential.user);
      if (profile.hasStore) {
        setOpeningStore(true);
      } else {
        startOnboardingForUser(profile.name, profile.email, credential.user.uid);
      }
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
        if (profile.hasStore) {
          setOpeningStore(true);
        } else {
          startOnboardingForUser(profile.name, profile.email, credential.user.uid);
        }
      } else {
        try {
          const credential = await createUserWithEmailAndPassword(
            auth,
            cleanEmail,
            passwordInput
          );
          await updateProfile(credential.user, { displayName: cleanName }).catch(
            () => {}
          );
          const profile = await ensureUserProfile(credential.user, cleanName);
          if (profile.hasStore) {
            setOpeningStore(true);
          } else {
            startOnboardingForUser(
              cleanName || profile.name,
              profile.email,
              credential.user.uid
            );
          }
        } catch (signupErr: unknown) {
          const signupCode =
            typeof signupErr === 'object' && signupErr !== null && 'code' in signupErr
              ? String((signupErr as { code?: string }).code)
              : '';
          if (signupCode === 'auth/email-already-in-use') {
            try {
              const existingCred = await signInWithEmailAndPassword(
                auth,
                cleanEmail,
                passwordInput
              );
              const existingProfile = await ensureUserProfile(existingCred.user);
              if (existingProfile.hasStore) {
                setOpeningStore(true);
              } else {
                startOnboardingForUser(
                  existingProfile.name,
                  existingProfile.email,
                  existingCred.user.uid
                );
              }
              return;
            } catch (loginFallbackErr: unknown) {
              const fallbackCode =
                typeof loginFallbackErr === 'object' &&
                loginFallbackErr !== null &&
                'code' in loginFallbackErr
                  ? String((loginFallbackErr as { code?: string }).code)
                  : '';
              setAuthMode('login');
              if (
                fallbackCode === 'auth/invalid-credential' ||
                fallbackCode === 'auth/wrong-password'
              ) {
                setError(
                  'An account with this email already exists. Enter your password or Continue with Google to sign in.'
                );
                return;
              }
              throw loginFallbackErr;
            }
          }
          throw signupErr;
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
        setAuthMode('login');
        setError(
          'An account with this email already exists. Enter your password or Continue with Google to sign in.'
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
    setStepDirection(nextStep >= draft.step ? 1 : -1);
    updateDraft({ step: nextStep });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeProfile =
    draft.profileType ? PROFILE_CONFIGS[draft.profileType] : PROFILE_CONFIGS.business;

  const handleSelectProfileType = (type: OnboardingProfileType) => {
    const config = PROFILE_CONFIGS[type];
    setError('');
    setDraft((prev) => {
      const keepCategory = config.categories.includes(prev.businessCategory);
      const nextLocation =
        prev.location || (config.allowOnlinePreset ? '' : prev.location);
      return {
        ...prev,
        profileType: type,
        businessCategory: keepCategory ? prev.businessCategory : config.categories[0],
        location: nextLocation,
      };
    });
  };

  const handleStepContinue = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (draft.step === 1) {
      if (!draft.profileType) {
        setError('Pick the option that best matches what you do.');
        return;
      }
      goToStep(2);
      return;
    }

    if (draft.step === 2) {
      if (!draft.shopName.trim()) {
        setError(`Enter your ${activeProfile.nameLabel.toLowerCase()}.`);
        return;
      }
      if (!draft.businessCategory.trim()) {
        setError('Choose a category.');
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
        setError(slugCheck.reason || 'Choose an available link.');
        return;
      }
      updateDraft({ handle: slugCheck.normalized });
      goToStep(4);
      return;
    }

    if (draft.step === 4) {
      if (!draft.whatsapp.trim() || draft.whatsapp.trim().length < 5) {
        setError('Enter a valid WhatsApp number so people can reach you.');
        return;
      }
      if (!draft.location.trim()) {
        setError(
          activeProfile.allowOnlinePreset
            ? 'Enter your city or tap "Online / Worldwide".'
            : 'Enter your city or location.'
        );
        return;
      }
      goToStep(5);
      return;
    }

    if (draft.step === 5) {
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
      const finalWhatsapp = draft.whatsapp.trim();
      const finalPhone = draft.samePhoneAsWhatsapp
        ? finalWhatsapp
        : draft.phone.trim() || finalWhatsapp;
      const finalLocation =
        draft.location.trim() ||
        (activeProfile.allowOnlinePreset ? 'Online / Worldwide' : draft.country);
      const finalCategory =
        draft.businessCategory.trim() || activeProfile.categories[0];
      const finalDescription =
        draft.description.trim() ||
        `${cleanName} — ${finalCategory} (${finalLocation}).`;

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
        businessCategory: finalCategory,
        description: finalDescription,
        whatsapp: finalWhatsapp,
        phone: finalPhone,
        email: draft.storeEmail.trim() || activeUser.email || '',
        country: draft.country,
        location: finalLocation,
        currency: draft.currency,
        template: draft.template,
      });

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
      setStepDirection(1);
      updateDraft({ step: 6 });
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

  const isOnboarding = view === 'onboarding';
  const progressPercent = Math.min(
    100,
    Math.round(((draft.step - 1) / (TOTAL_INPUT_STEPS - 1)) * 100)
  );

  const inputClass =
    'w-full min-h-[48px] px-4 py-3 text-base sm:text-[15px] bg-[#F5F5F7] dark:bg-[#161618] border border-transparent focus:bg-white dark:focus:bg-[#111114] focus:border-[#1D1D1F]/25 dark:focus:border-white/25 focus:ring-4 focus:ring-black/[0.04] dark:focus:ring-white/[0.06] rounded-2xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] transition-all focus:outline-none';

  return (
    <div className="relative min-h-[100dvh] bg-white dark:bg-[#0A0A0A] text-[#1D1D1F] dark:text-[#F5F5F7] overflow-hidden">
      {/* Right Side Image Backdrop (covered smoothly by the expanding left panel on onboarding) */}
      <motion.div
        aria-hidden={isOnboarding}
        initial={false}
        animate={{
          scale: isOnboarding ? 0.96 : 1,
          opacity: isOnboarding ? 0.28 : 1,
        }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="hidden lg:block fixed inset-y-0 right-0 w-1/2 bg-[#F5F5F7] dark:bg-[#141416] overflow-hidden z-10 origin-center"
      >
        {!heroImageFailed ? (
          <img
            src={HERO_IMAGE}
            alt="Minimalist independent storefront interior"
            referrerPolicy="no-referrer"
            onError={() => setHeroImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#F5F5F7] to-[#E5E5E7] dark:from-[#161618] dark:to-[#0A0A0A] text-[#86868B]">
            <Store className="w-10 h-10" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10 flex flex-col justify-between p-12 text-white">
          <div className="text-[16px] font-medium tracking-[-0.01em] opacity-95">
            <BrandWordmark />
          </div>
          <div className="max-w-md space-y-2">
            <p className="font-serif italic text-sm text-white/80">
              Creators, freelancers & businesses
            </p>
            <p className="text-2xl font-semibold tracking-[-0.025em] leading-snug">
              One clean storefront for what you do or sell.
            </p>
          </div>
        </div>
      </motion.div>

      {/* Left Side Form Panel -> Smoothly Covers Right Image on Onboarding */}
      <motion.div
        initial={false}
        animate={{
          right: isDesktop ? (isOnboarding ? '0%' : '50%') : '0%',
        }}
        transition={{
          duration: 0.68,
          ease: [0.22, 1, 0.36, 1],
        }}
        className={`relative lg:fixed lg:inset-y-0 lg:left-0 min-h-[100dvh] flex flex-col justify-between bg-white dark:bg-[#0A0A0A] z-20 overflow-y-auto ${
          isOnboarding
            ? ''
            : 'lg:border-r lg:border-[#E5E5E7] dark:lg:border-[#242429] lg:shadow-[24px_0_64px_rgba(0,0,0,0.08)] dark:lg:shadow-[24px_0_64px_rgba(0,0,0,0.5)]'
        }`}
      >
        {/* Top Bar */}
        <div
          className={`w-full mx-auto px-6 sm:px-10 pt-5 pb-2 flex items-center justify-between gap-4 transition-[max-width] duration-500 ${
            isOnboarding ? 'max-w-[960px]' : 'max-w-[540px]'
          }`}
        >
          <button
            type="button"
            onClick={onBack}
            className="text-[16px] hover:opacity-70 transition-opacity min-h-[44px] inline-flex items-center"
          >
            <BrandWordmark />
          </button>

          {isOnboarding && draft.step < 6 && (
            <div className="hidden sm:flex items-center gap-3">
              <div className="w-32 h-1 rounded-full bg-[#E5E5E7] dark:bg-[#242429] overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${Math.max(16, progressPercent)}%` }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7]"
                />
              </div>
              <span className="text-[11px] font-medium text-[#86868B] tabular-nums whitespace-nowrap">
                {draft.step} of {TOTAL_INPUT_STEPS}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors px-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        {/* Center Content Container */}
        <div
          className={`w-full mx-auto px-6 sm:px-10 py-8 sm:py-12 transition-[max-width] duration-500 ${
            isOnboarding ? 'max-w-[540px]' : 'max-w-[440px]'
          }`}
        >
          <AnimatePresence mode="wait">
            {/* AUTHENTICATION VIEW */}
            {view === 'auth' && (
              <motion.div
                key="auth-view"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                <div className="space-y-1.5">
                  <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                    {isResetMode
                      ? 'Reset your password'
                      : authMode === 'login'
                        ? 'Sign in to Tunza'
                        : 'Create your account'}
                  </h1>
                  <p className="text-[14px] sm:text-[15px] text-[#6E6E73] dark:text-[#A1A1AA] leading-relaxed">
                    {isResetMode
                      ? 'Enter your email to receive a reset link.'
                      : authMode === 'login'
                        ? 'Access your storefront or finish setup.'
                        : 'Launch your page or store for free.'}
                  </p>
                </div>

                {!isResetMode && savedDraft && savedDraft.step < 6 && savedDraft.shopName && (
                  <div className="w-full p-4 bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl space-y-0.5">
                    <p className="text-xs font-medium truncate">
                      Setup draft saved: {savedDraft.shopName}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      Sign in as {savedDraft.email || 'your account'} to resume Step {savedDraft.step}.
                    </p>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#1D1D1F]/20 dark:border-white/20 rounded-2xl leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                {resetSuccess && (
                  <div
                    role="status"
                    className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#1D1D1F]/15 dark:border-white/15 rounded-2xl leading-relaxed space-y-1"
                  >
                    <p className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Reset link requested
                    </p>
                    <p className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {resetSuccess}
                    </p>
                  </div>
                )}

                {isResetMode ? (
                  <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="reset-email"
                        className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5"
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
                      className="w-full min-h-[48px] px-5 py-3 text-[14px] font-medium bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] rounded-full hover:opacity-88 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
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
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors min-h-[36px] px-2"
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
                      disabled={googleSubmitting || emailSubmitting || openingStore}
                      onClick={handleGoogleSignIn}
                      className="w-full min-h-[48px] px-5 py-2.5 text-[14px] font-medium bg-white dark:bg-[#141416] text-[#1D1D1F] dark:text-[#F5F5F7] border border-[#E5E5E7] dark:border-[#27272A] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1F] transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap"
                    >
                      {googleSubmitting || openingStore ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <GoogleIcon />
                      )}
                      <span>
                        {openingStore
                          ? 'Opening your store...'
                          : googleSubmitting
                            ? 'Connecting Google...'
                            : 'Continue with Google'}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
                      <div className="flex-1 h-px bg-[#E5E5E7] dark:bg-[#27272A]" />
                      <span className="text-[11px] font-medium text-[#86868B]">
                        or
                      </span>
                      <div className="flex-1 h-px bg-[#E5E5E7] dark:bg-[#27272A]" />
                    </div>

                    <div
                      className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5F5F7] dark:bg-[#161618]"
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
                        className={`min-h-[38px] py-1.5 px-3 text-[13px] font-medium rounded-xl transition-all whitespace-nowrap ${
                          authMode === 'login'
                            ? 'bg-white dark:bg-[#242428] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                            : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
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
                        className={`min-h-[38px] py-1.5 px-3 text-[13px] font-medium rounded-xl transition-all whitespace-nowrap ${
                          authMode === 'signup'
                            ? 'bg-white dark:bg-[#242428] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                            : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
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
                            className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5"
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
                          className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5"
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
                            className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]"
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
                              className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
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
                        disabled={emailSubmitting || googleSubmitting || openingStore}
                        className="w-full min-h-[48px] px-5 py-3 text-[14px] font-medium bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] rounded-full hover:opacity-88 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                      >
                        {(emailSubmitting || openingStore) && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>
                          {openingStore
                            ? 'Opening your store...'
                            : emailSubmitting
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

                <div className="pt-4 border-t border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-3 text-[11px] text-[#86868B]">
                  <span>Encrypted session</span>
                  <button
                    type="button"
                    onClick={onLoginAdmin}
                    className="hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors shrink-0 min-h-[36px] px-1"
                  >
                    Admin access
                  </button>
                </div>
              </motion.div>
            )}

            {/* CLEAN APPLE-STYLE FULL-STAGE ONBOARDING */}
            {view === 'onboarding' && (
              <motion.div
                key="onboarding-view"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ delay: 0.14, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-7"
              >
                {draft.step < 6 && (
                  <div className="sm:hidden space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#86868B]">
                      <span>{STEP_LABELS[draft.step]}</span>
                      <span className="tabular-nums">
                        {draft.step} of {TOTAL_INPUT_STEPS}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-[#E5E5E7] dark:bg-[#242429] overflow-hidden">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.max(16, progressPercent)}%` }}
                        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7]"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#1D1D1F]/20 dark:border-white/20 rounded-2xl"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleStepContinue} className="space-y-7">
                  <AnimatePresence mode="wait" custom={stepDirection}>
                    <motion.div
                      key={`step-${draft.step}`}
                      custom={stepDirection}
                      initial={{ opacity: 0, x: stepDirection * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: stepDirection * -24 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {/* STEP 1: CHOOSE WHAT YOU'RE BUILDING */}
                      {draft.step === 1 && (
                        <div className="space-y-6">
                          <div className="space-y-1.5 text-center sm:text-left">
                            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.035em] leading-[1.1]">
                              What are you building?
                            </h1>
                            <p className="text-[15px] text-[#6E6E73] dark:text-[#A1A1AA] leading-relaxed">
                              Pick one to tailor your setup{draft.ownerName ? `, ${draft.ownerName}` : ''}.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {PROFILE_LIST.map((item) => {
                              const Icon = item.icon;
                              const selected = draft.profileType === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleSelectProfileType(item.id)}
                                  className={`group text-left p-5 rounded-2xl border transition-all flex flex-col gap-4 ${
                                    selected
                                      ? 'border-[#1D1D1F] dark:border-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#18181B] shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                                      : 'border-[#E5E5E7] dark:border-[#242429] bg-white dark:bg-[#111114] hover:border-[#86868B]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between w-full">
                                    <span
                                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                                        selected
                                          ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                                          : 'bg-[#F5F5F7] dark:bg-[#1D1D20] text-[#1D1D1F] dark:text-[#F5F5F7]'
                                      }`}
                                    >
                                      <Icon className="w-[18px] h-[18px] stroke-[1.75]" />
                                    </span>
                                    {selected && (
                                      <span className="w-5 h-5 rounded-full bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] flex items-center justify-center">
                                        <Check className="w-3 h-3 stroke-[2.5]" />
                                      </span>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[15px] font-semibold tracking-[-0.01em]">
                                      {item.title}
                                    </p>
                                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] leading-relaxed">
                                      {item.subtitle}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* STEP 2: TAILORED DETAILS */}
                      {draft.step === 2 && (
                        <div className="space-y-5">
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#86868B]">
                              {activeProfile.reviewLabel}
                            </p>
                            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                              {activeProfile.detailsHeading}
                            </h1>
                            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                              {activeProfile.detailsSubtitle}
                            </p>
                          </div>

                          <div className="space-y-5 pt-1">
                            <div>
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5">
                                {activeProfile.nameLabel}
                              </label>
                              <input
                                type="text"
                                autoFocus
                                value={draft.shopName}
                                onChange={(e) =>
                                  updateDraft({ shopName: e.target.value })
                                }
                                placeholder={activeProfile.namePlaceholder}
                                className={inputClass}
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-2">
                                {activeProfile.categoryLabel}
                              </label>
                              <div className="flex flex-wrap gap-2">
                                {activeProfile.categories.map((cat) => {
                                  const selected = draft.businessCategory === cat;
                                  return (
                                    <button
                                      key={cat}
                                      type="button"
                                      onClick={() =>
                                        updateDraft({ businessCategory: cat })
                                      }
                                      className={`min-h-[38px] px-3.5 py-2 text-xs font-medium rounded-full border transition-all ${
                                        selected
                                          ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] border-[#1D1D1F] dark:border-[#F5F5F7]'
                                          : 'bg-[#F5F5F7] dark:bg-[#161618] border-transparent text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-[#86868B]'
                                      }`}
                                    >
                                      {cat}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5">
                                {activeProfile.bioLabel} (optional)
                              </label>
                              <textarea
                                rows={3}
                                value={draft.description}
                                onChange={(e) =>
                                  updateDraft({ description: e.target.value })
                                }
                                placeholder={activeProfile.bioPlaceholder}
                                className={inputClass}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* STEP 3: CLAIM LINK & OPTIONAL LOGO */}
                      {draft.step === 3 && (
                        <div className="space-y-5">
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#86868B]">
                              {STEP_LABELS[3]}
                            </p>
                            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                              {activeProfile.linkHeading}
                            </h1>
                            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                              {activeProfile.linkSubtitle}
                            </p>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                                Public link
                              </label>
                              <span
                                className={`text-[11px] font-medium ${
                                  slugCheck.available
                                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                                    : 'text-[#6E6E73]'
                                }`}
                              >
                                {slugCheck.available ? 'Available' : slugCheck.reason}
                              </span>
                            </div>
                            <div className="flex items-center bg-[#F5F5F7] dark:bg-[#161618] rounded-2xl overflow-hidden border border-transparent focus-within:bg-white dark:focus-within:bg-[#111114] focus-within:border-[#1D1D1F]/25 dark:focus-within:border-white/25 focus-within:ring-4 focus-within:ring-black/[0.04] dark:focus-within:ring-white/[0.06] transition-all">
                              <input
                                type="text"
                                autoFocus
                                value={draft.handle}
                                onChange={(e) =>
                                  updateDraft({
                                    handle: e.target.value
                                      .toLowerCase()
                                      .replace(/\s+/g, '-'),
                                    handleEditedManually: true,
                                  })
                                }
                                placeholder="your-name"
                                className="flex-1 min-w-0 min-h-[48px] px-4 py-3 text-base sm:text-sm font-mono bg-transparent focus:outline-none"
                              />
                              <span className="px-4 py-3 text-xs font-mono text-[#6E6E73] border-l border-[#E5E5E7] dark:border-[#242429] shrink-0">
                                .tunza.store
                              </span>
                            </div>
                          </div>

                          <div className="p-4 sm:p-5 bg-[#F5F5F7]/85 dark:bg-[#161618] border border-black/[0.04] dark:border-white/[0.06] rounded-2xl flex items-center gap-4">
                            <StoreLogo
                              name={draft.shopName || 'Store'}
                              logoText={draft.logoText || deriveLogoText(draft.shopName)}
                              logoUrl={draft.logoUrl}
                              size="lg"
                            />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <p className="text-xs font-medium">
                                {activeProfile.photoLabel}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-[#1D1D20] border border-[#E5E5E7] dark:border-[#2C2C30] rounded-full cursor-pointer hover:opacity-85 transition-opacity">
                                  {uploadingLogo ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {uploadingLogo
                                      ? 'Uploading...'
                                      : draft.logoUrl
                                        ? 'Change'
                                        : 'Upload'}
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
                                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-[#86868B]">
                                Optional — initials show if skipped.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* STEP 4: CONTACT & BASICS */}
                      {draft.step === 4 && (
                        <div className="space-y-5">
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#86868B]">
                              {STEP_LABELS[4]}
                            </p>
                            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                              {activeProfile.contactHeading}
                            </h1>
                            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                              {activeProfile.contactSubtitle}
                            </p>
                          </div>

                          <div className="space-y-4 pt-1">
                            <div>
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5">
                                WhatsApp number
                              </label>
                              <input
                                type="tel"
                                autoFocus
                                value={draft.whatsapp}
                                onChange={(e) =>
                                  updateDraft({
                                    whatsapp: e.target.value,
                                    phone: e.target.value,
                                    samePhoneAsWhatsapp: true,
                                  })
                                }
                                placeholder="+256 772 000 000"
                                className={`${inputClass} font-mono`}
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-1.5">
                                  Country
                                </label>
                                <select
                                  value={draft.country}
                                  onChange={(e) => {
                                    const nextCountry = e.target.value;
                                    updateDraft({
                                      country: nextCountry,
                                      currency:
                                        COUNTRY_DEFAULT_CURRENCY[nextCountry] ||
                                        draft.currency,
                                    });
                                  }}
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
                                <div className="flex items-center justify-between mb-1.5">
                                  <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                                    {activeProfile.locationLabel}
                                  </label>
                                  {activeProfile.allowOnlinePreset && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDraft({
                                          location: 'Online / Worldwide',
                                        })
                                      }
                                      className="text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] underline underline-offset-2 hover:opacity-70"
                                    >
                                      Online
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={draft.location}
                                  onChange={(e) =>
                                    updateDraft({ location: e.target.value })
                                  }
                                  placeholder={activeProfile.locationPlaceholder}
                                  className={inputClass}
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-2">
                                Currency
                              </label>
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {(
                                  ['UGX', 'KES', 'TZS', 'RWF', 'SSP', 'USD'] as const
                                ).map((code) => {
                                  const active = draft.currency === code;
                                  return (
                                    <button
                                      key={code}
                                      type="button"
                                      onClick={() => updateDraft({ currency: code })}
                                      className={`min-h-[42px] py-2 px-2 text-xs font-mono font-medium rounded-xl border transition-all ${
                                        active
                                          ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] border-[#1D1D1F] dark:border-[#F5F5F7]'
                                          : 'bg-[#F5F5F7] dark:bg-[#161618] border-transparent hover:border-[#86868B]'
                                      }`}
                                    >
                                      {code}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* STEP 5: REVIEW & LAUNCH */}
                      {draft.step === 5 && (
                        <div className="space-y-5">
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#86868B]">
                              {STEP_LABELS[5]}
                            </p>
                            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                              Ready to launch.
                            </h1>
                            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                              Double-check your details and pick a starting layout.
                            </p>
                          </div>

                          <div className="bg-[#F5F5F7]/85 dark:bg-[#161618] border border-black/[0.04] dark:border-white/[0.06] rounded-3xl p-5 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3.5 min-w-0">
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
                                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] truncate">
                                    {activeProfile.reviewLabel} · {draft.businessCategory}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => goToStep(2)}
                                className="text-xs font-medium underline underline-offset-2 shrink-0 min-h-[36px] px-1"
                              >
                                Edit
                              </button>
                            </div>

                            <div className="divide-y divide-[#E5E5E7] dark:divide-[#242429] text-xs pt-2 border-t border-[#E5E5E7] dark:border-[#242429]">
                              <div className="py-2.5 flex items-center justify-between gap-4">
                                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                                  Public link
                                </span>
                                <button
                                  type="button"
                                  onClick={() => goToStep(3)}
                                  className="font-mono hover:underline"
                                >
                                  {getStoreDisplayPath(draft.handle)}
                                </button>
                              </div>
                              <div className="py-2.5 flex items-center justify-between gap-4">
                                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                                  Contact
                                </span>
                                <button
                                  type="button"
                                  onClick={() => goToStep(4)}
                                  className="text-right hover:underline"
                                >
                                  {draft.whatsapp} · {draft.currency}
                                </button>
                              </div>
                              <div className="py-2.5 flex items-center justify-between gap-4">
                                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                                  Location
                                </span>
                                <button
                                  type="button"
                                  onClick={() => goToStep(4)}
                                  className="text-right hover:underline"
                                >
                                  {draft.location}, {draft.country}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] mb-2">
                              Starting layout
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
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
                                    className={`p-2.5 text-left rounded-2xl border transition-all space-y-2 ${
                                      active
                                        ? 'border-[#1D1D1F] dark:border-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#161618]'
                                        : 'border-[#E5E5E7] dark:border-[#242429] hover:border-[#86868B]'
                                    }`}
                                  >
                                    <TemplateMiniPreview templateId={tpl.id} />
                                    <div className="flex items-center justify-between gap-1 px-0.5">
                                      <p className="text-xs font-semibold truncate">
                                        {tpl.name}
                                      </p>
                                      {active && (
                                        <Check className="w-3.5 h-3.5 shrink-0" />
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* STEP 6: COMPLETE */}
                      {draft.step === 6 && completedStore && (
                        <div className="space-y-7 py-4 text-center">
                          <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                            className="w-14 h-14 mx-auto rounded-full bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] flex items-center justify-center"
                          >
                            <Check className="w-6 h-6 stroke-[2]" />
                          </motion.div>

                          <div className="space-y-2">
                            <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-[-0.03em]">
                              {activeProfile.doneHeading}
                            </h1>
                            <p className="text-sm sm:text-[16px] text-[#6E6E73] dark:text-[#A1A1AA] leading-relaxed">
                              {completedStore.name} is ready at{' '}
                              <span className="font-mono text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {getStoreDisplayPath(completedStore.handle)}
                              </span>
                            </p>
                          </div>

                          <div className="text-left p-4 sm:p-5 bg-[#F5F5F7]/85 dark:bg-[#161618] border border-black/[0.04] dark:border-white/[0.06] rounded-2xl flex items-center gap-3.5">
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
                              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] truncate">
                                {completedStore.businessCategory} · {completedStore.currency}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleFinishToDashboard}
                            className="w-full min-h-[48px] py-3 px-6 text-sm font-medium bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] rounded-full hover:opacity-88 transition-opacity inline-flex items-center justify-center gap-2"
                          >
                            <span>Open dashboard</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {/* Navigation Controls */}
                  {draft.step < 6 && (
                    <div className="flex items-center gap-3 pt-2">
                      {draft.step > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            goToStep((draft.step - 1) as OnboardingDraft['step'])
                          }
                          className="min-h-[48px] px-6 py-3 text-sm font-medium border border-[#E5E5E7] dark:border-[#242429] rounded-full text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
                        >
                          Back
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={isSubmitting || (draft.step === 1 && !draft.profileType)}
                        className="flex-1 min-h-[48px] py-3 px-6 text-sm font-medium bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] rounded-full hover:opacity-88 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isSubmitting && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>
                          {draft.step === 5
                            ? isSubmitting
                              ? 'Launching...'
                              : activeProfile.launchButton
                            : 'Continue'}
                        </span>
                        {draft.step !== 5 && !isSubmitting && (
                          <ArrowRight className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </form>

                {draft.step === 1 && (
                  <p className="text-xs text-[#86868B] text-center">
                    Signed in as {draft.email || currentUser?.email || 'your account'} ·{' '}
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="underline hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                    >
                      Switch account
                    </button>
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Quiet Footer */}
        <div
          className={`w-full mx-auto px-6 sm:px-10 pb-6 text-xs text-[#86868B] transition-[max-width] duration-500 ${
            isOnboarding ? 'max-w-[960px] text-center' : 'max-w-[540px]'
          }`}
        >
          © 2026 <BrandWordmark className="font-medium" />
        </div>
      </motion.div>
    </div>
  );
}
