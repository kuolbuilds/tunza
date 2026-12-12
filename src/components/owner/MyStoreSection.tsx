import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  FileText,
  Globe,
  Info,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Pencil,
  Settings,
  Share2,
  Store,
  Tag,
  Upload,
  Users,
} from 'lucide-react';
import { StoreProfile, StoreTemplateId } from '../../types/tunza';
import {
  BUSINESS_CATEGORIES,
  STORE_COUNTRIES,
  STORE_CURRENCIES,
  STORE_TEMPLATES,
} from '../../data/mockData';
import { auth } from '../../lib/firebase';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import { checkHandleAvailableRemote } from '../../lib/tunzaFirestore';
import {
  CustomDomainCheckResult,
  DEFAULT_CUSTOM_DOMAIN_CNAME_TARGET,
  verifyStoreCustomDomainRemote,
} from '../../lib/tunzaDomains';
import {
  createDomainVerificationToken,
  getStoreDisplayPath,
  getStorePublicUrl,
  normalizeCustomDomainHost,
  sanitizeSocialUrl,
  slugifyStoreName,
  validateCustomDomainHost,
} from '../../utils/storage';
import { deriveLogoText } from '../../utils/image';
import { StoreLogo } from '../common/StoreLogo';
import { TemplateMiniPreview } from '../common/TemplateMiniPreview';

type MyStoreTab = 'info' | 'appearance' | 'sharing';

interface MyStoreSectionProps {
  store: StoreProfile;
  visitorsCount: number;
  productsCount: number;
  onOpenProducts: () => void;
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
}

const TABS: {
  id: MyStoreTab;
  label: string;
  icon: typeof Settings;
}[] = [
  { id: 'info', label: 'Store Info', icon: Settings },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'sharing', label: 'Sharing', icon: Share2 },
];

function getReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'You do not have permission to save this change. Refresh the page and confirm you are signed in as the store owner.';
        }
        return parsed.error;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw || fallback;
}

function hydrateDraft(store: StoreProfile): StoreProfile {
  return {
    ...store,
    city: store.city?.trim() || store.location?.trim() || '',
    address: store.address ?? '',
    operatingHours: store.operatingHours ?? '',
    socialFacebook: store.socialFacebook ?? '',
    socialInstagram: store.socialInstagram ?? '',
    socialTiktok: store.socialTiktok ?? '',
    customDomain: store.customDomain ?? '',
    customDomainStatus: store.customDomainStatus ?? 'none',
    customDomainVerificationToken: store.customDomainVerificationToken ?? '',
    customDomainVerificationError: store.customDomainVerificationError ?? '',
  };
}

function pickEditableFields(s: StoreProfile) {
  return {
    name: s.name,
    logoUrl: s.logoUrl ?? '',
    businessCategory: s.businessCategory,
    description: s.description,
    country: s.country,
    city: s.city ?? '',
    address: s.address ?? '',
    phone: s.phone,
    whatsapp: s.whatsapp,
    email: s.email,
    handle: slugifyStoreName(s.handle),
    currency: s.currency,
    published: s.published,
    template: s.template,
    operatingHours: s.operatingHours ?? '',
    socialFacebook: s.socialFacebook ?? '',
    socialInstagram: s.socialInstagram ?? '',
    socialTiktok: s.socialTiktok ?? '',
  };
}

function deriveLegacyLocation(
  city: string,
  country: string,
  fallback: string
): string {
  const cleanCity = city.trim();
  const cleanCountry = country.trim() || 'Uganda';
  if (!cleanCity) return fallback.trim() || cleanCountry;
  if (cleanCity.toLowerCase().includes(cleanCountry.toLowerCase())) {
    return cleanCity;
  }
  return `${cleanCity}, ${cleanCountry}`;
}

function formatCurrencyDisplay(code: string): string {
  const match = STORE_CURRENCIES.find((c) => c.code === code);
  if (!match) return code || 'UGX';
  const parts = match.label.split('—').map((p) => p.trim());
  if (parts.length === 2) {
    return `${parts[0]} (${parts[1]})`;
  }
  return match.label;
}

export function MyStoreSection({
  store,
  visitorsCount,
  productsCount,
  onOpenProducts,
  onUpdateStore,
}: MyStoreSectionProps) {
  const [activeTab, setActiveTab] = useState<MyStoreTab>('info');
  const [isEditingInfo, setIsEditingInfo] = useState(false);

  const [draft, setDraft] = useState<StoreProfile>(() => hydrateDraft(store));
  const [customDomainInput, setCustomDomainInput] = useState<string>(
    store.customDomain ?? ''
  );

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingPublish, setIsTogglingPublish] = useState(false);

  const [handleCheckState, setHandleCheckState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'unavailable';
    message?: string;
  }>({ status: 'idle' });

  const [domainBusy, setDomainBusy] = useState<
    'idle' | 'connecting' | 'verifying' | 'disconnecting'
  >('idle');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [domainCheckResult, setDomainCheckResult] =
    useState<CustomDomainCheckResult | null>(null);

  const [copiedKey, setCopiedKey] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');

  const normalizedOriginal = pickEditableFields(hydrateDraft(store));
  const normalizedDraft = pickEditableFields(draft);
  const isDirty =
    JSON.stringify(normalizedDraft) !== JSON.stringify(normalizedOriginal);

  const prevStoreIdRef = useRef(store.id);
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    if (prevStoreIdRef.current !== store.id || !isDirtyRef.current) {
      prevStoreIdRef.current = store.id;
      setDraft(hydrateDraft(store));
      setCustomDomainInput(store.customDomain ?? '');
      setConfirmDisconnect(false);
      setHandleCheckState({ status: 'idle' });
    }
  }, [store]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(''), 3500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  useEffect(() => {
    if (!copiedKey) return;
    const timer = window.setTimeout(() => setCopiedKey(''), 2200);
    return () => window.clearTimeout(timer);
  }, [copiedKey]);

  useEffect(() => {
    const cleanNext = slugifyStoreName(draft.handle);
    const cleanPrev = slugifyStoreName(store.handle);

    if (!cleanNext || cleanNext === cleanPrev) {
      setHandleCheckState({ status: 'idle' });
      return;
    }

    setHandleCheckState({
      status: 'checking',
      message: 'Checking link availability...',
    });
    let cancelled = false;
    const timer = window.setTimeout(() => {
      checkHandleAvailableRemote(cleanNext, cleanPrev)
        .then((res) => {
          if (cancelled) return;
          setHandleCheckState(
            res.available
              ? {
                  status: 'available',
                  message: `${res.normalized}.tunza.shop is available`,
                }
              : {
                  status: 'unavailable',
                  message: res.reason || 'This store link is already in use.',
                }
          );
        })
        .catch(() => {
          if (!cancelled) {
            setHandleCheckState({ status: 'idle' });
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.handle, store.handle]);

  const copyValue = async (value: string, key: string) => {
    setError('');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement('textarea');
        helper.value = value;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setCopiedKey(key);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleShareStore = async () => {
    const url = getStorePublicUrl(store.handle);
    setError('');
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: store.name || 'Tunza.shop Store',
          text: store.description || `View products from ${store.name}`,
          url,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }
    await copyValue(url, 'share-card');
    setSuccessMessage('Store link copied.');
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ownerUid = store.ownerUid || auth.currentUser?.uid || '';
    if (!store.id || !ownerUid) {
      setError('Store session is not ready for image upload.');
      return;
    }

    setUploadingLogo(true);
    setError('');
    setSuccessMessage('');
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid,
        storeId: store.id,
        folder: 'logo',
        filePrefix: 'logo',
      });
      setDraft((prev) => ({ ...prev, logoUrl: uploaded.url }));
      setSuccessMessage('Logo ready. Save changes to update your store.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not upload logo image.'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleTogglePublish = async () => {
    setIsTogglingPublish(true);
    setError('');
    setSuccessMessage('');
    try {
      const nextPublished = !store.published;
      await onUpdateStore({ ...store, published: nextPublished });
      setDraft((prev) => ({ ...prev, published: nextPublished }));
      setSuccessMessage(
        nextPublished
          ? 'Your store is live and open to customers.'
          : 'Your store is now hidden as a draft.'
      );
    } catch (err) {
      setError(getReadableError(err, 'Could not update store visibility.'));
    } finally {
      setIsTogglingPublish(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanName = draft.name.trim();
    const cleanCity = (draft.city ?? '').trim();
    const cleanAddress = (draft.address ?? '').trim();
    const cleanCountry = draft.country.trim() || 'Uganda';
    const cleanWhatsapp = draft.whatsapp.trim();
    const cleanPhone = draft.phone.trim() || cleanWhatsapp;
    const cleanEmail = draft.email.trim();
    const cleanHandle = slugifyStoreName(draft.handle);

    if (!cleanName) {
      setError('Enter a store name.');
      setActiveTab('info');
      setIsEditingInfo(true);
      return;
    }
    if (!cleanCity) {
      setError('Enter your city or town.');
      setActiveTab('info');
      setIsEditingInfo(true);
      return;
    }
    if (!cleanWhatsapp || cleanWhatsapp.length < 5) {
      setError('Enter a valid WhatsApp number.');
      setActiveTab('info');
      setIsEditingInfo(true);
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      setActiveTab('info');
      setIsEditingInfo(true);
      return;
    }
    if (!cleanHandle || cleanHandle.length < 3) {
      setError('Store link name must be at least 3 letters or numbers.');
      setActiveTab('sharing');
      return;
    }
    if (handleCheckState.status === 'unavailable') {
      setError(handleCheckState.message || 'This store link is unavailable.');
      setActiveTab('sharing');
      return;
    }

    const socialFacebook = (draft.socialFacebook ?? '').trim()
      ? sanitizeSocialUrl(draft.socialFacebook, 'facebook')
      : '';
    const socialInstagram = (draft.socialInstagram ?? '').trim()
      ? sanitizeSocialUrl(draft.socialInstagram, 'instagram')
      : '';
    const socialTiktok = (draft.socialTiktok ?? '').trim()
      ? sanitizeSocialUrl(draft.socialTiktok, 'tiktok')
      : '';

    if ((draft.socialFacebook ?? '').trim() && !socialFacebook) {
      setError('Enter a valid Facebook link or username.');
      setActiveTab('sharing');
      return;
    }
    if ((draft.socialInstagram ?? '').trim() && !socialInstagram) {
      setError('Enter a valid Instagram link or username.');
      setActiveTab('sharing');
      return;
    }
    if ((draft.socialTiktok ?? '').trim() && !socialTiktok) {
      setError('Enter a valid TikTok link or username.');
      setActiveTab('sharing');
      return;
    }

    setIsSaving(true);
    try {
      const nextLocation = deriveLegacyLocation(
        cleanCity,
        cleanCountry,
        store.location
      );
      const nextStore: StoreProfile = {
        ...store,
        name: cleanName,
        handle: cleanHandle,
        logoText: (store.logoText || deriveLogoText(cleanName)).toUpperCase(),
        logoUrl: draft.logoUrl,
        businessCategory:
          draft.businessCategory || store.businessCategory || 'General Retail',
        description: draft.description.trim(),
        country: cleanCountry,
        city: cleanCity,
        address: cleanAddress,
        location: nextLocation,
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        email: cleanEmail,
        currency: draft.currency || store.currency || 'UGX',
        published: draft.published,
        template: draft.template || store.template || 'minimal',
        operatingHours: (draft.operatingHours ?? '').trim(),
        socialFacebook,
        socialInstagram,
        socialTiktok,
      };

      await onUpdateStore(nextStore);
      setDraft(hydrateDraft(nextStore));
      setHandleCheckState({ status: 'idle' });
      setIsEditingInfo(false);
      setSuccessMessage('Store details saved.');
    } catch (err) {
      setError(getReadableError(err, 'Could not save store changes.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConnectDomain = async () => {
    setError('');
    setSuccessMessage('');
    setDomainCheckResult(null);

    const validation = validateCustomDomainHost(customDomainInput);
    if (!validation.valid) {
      setError(validation.reason || 'Enter a valid domain name.');
      return;
    }

    setDomainBusy('connecting');
    try {
      const token =
        store.customDomain === validation.normalized &&
        store.customDomainVerificationToken
          ? store.customDomainVerificationToken
          : createDomainVerificationToken();

      const nextStore: StoreProfile = {
        ...store,
        customDomain: validation.normalized,
        customDomainStatus: 'pending_verification',
        customDomainVerificationToken: token,
        customDomainLastCheckedAtMs: 0,
        customDomainVerificationError: '',
      };

      await onUpdateStore(nextStore);
      setCustomDomainInput(validation.normalized);
      setDraft((prev) => ({
        ...prev,
        customDomain: validation.normalized,
        customDomainStatus: 'pending_verification',
        customDomainVerificationToken: token,
      }));
      setSuccessMessage(
        `Domain saved. Add the DNS records below for ${validation.normalized}, then click Verify domain.`
      );
    } catch (err) {
      setError(getReadableError(err, 'Could not save custom domain.'));
    } finally {
      setDomainBusy('idle');
    }
  };

  const handleVerifyDomain = async () => {
    const activeDomain = normalizeCustomDomainHost(store.customDomain ?? '');
    if (!store.id || !activeDomain) {
      setError('Add a custom domain first before verifying.');
      return;
    }

    setError('');
    setSuccessMessage('');
    setDomainBusy('verifying');
    try {
      const result = await verifyStoreCustomDomainRemote({
        storeId: store.id,
        domain: activeDomain,
        verificationToken: store.customDomainVerificationToken,
      });
      setDomainCheckResult(result);

      if (result.status === 'verified') {
        setSuccessMessage(result.message);
      } else {
        setError(result.message);
      }
    } catch (err) {
      setError(getReadableError(err, 'Could not check DNS records right now.'));
    } finally {
      setDomainBusy('idle');
    }
  };

  const handleDisconnectDomain = async () => {
    setError('');
    setSuccessMessage('');
    setDomainCheckResult(null);
    setDomainBusy('disconnecting');
    try {
      const nextStore: StoreProfile = {
        ...store,
        customDomain: '',
        customDomainStatus: 'none',
        customDomainVerificationToken: '',
        customDomainLastCheckedAtMs: 0,
        customDomainVerificationError: '',
      };
      await onUpdateStore(nextStore);
      setCustomDomainInput('');
      setConfirmDisconnect(false);
      setDraft((prev) => ({
        ...prev,
        customDomain: '',
        customDomainStatus: 'none',
        customDomainVerificationToken: '',
      }));
      setSuccessMessage('Custom domain removed.');
    } catch (err) {
      setError(getReadableError(err, 'Could not remove custom domain.'));
    } finally {
      setDomainBusy('idle');
    }
  };

  const publicUrl = getStorePublicUrl(store.handle);
  const displayLink = `https://${getStoreDisplayPath(store.handle)}`;
  const draftSubdomainPreview = getStoreDisplayPath(
    draft.handle || store.handle
  );

  const categoryList: readonly string[] = BUSINESS_CATEGORIES;
  const categoryOptions = categoryList.includes(draft.businessCategory)
    ? categoryList
    : [draft.businessCategory, ...categoryList].filter(Boolean);

  const countryList: readonly string[] = STORE_COUNTRIES;
  const countryOptions = countryList.includes(draft.country)
    ? countryList
    : [draft.country, ...countryList].filter(Boolean);

  const connectedDomain = normalizeCustomDomainHost(store.customDomain ?? '');
  const domainStatus = store.customDomainStatus ?? 'none';
  const isDomainNotConfigured =
    domainCheckResult?.status === 'not_configured' ||
    (store.customDomainVerificationError || '')
      .toLowerCase()
      .includes('not configured');

  const verificationToken =
    store.customDomainVerificationToken || 'Save domain to generate token';
  const cnameTarget =
    domainCheckResult?.cnameTarget || DEFAULT_CUSTOM_DOMAIN_CNAME_TARGET;
  const txtRecordHost = connectedDomain
    ? `_tunza-verify.${connectedDomain}`
    : '_tunza-verify.yourdomain.com';

  const domainStatusLabel = !connectedDomain
    ? 'Not connected'
    : domainStatus === 'verified'
      ? 'Connected'
      : isDomainNotConfigured
        ? 'Waiting on server hosting'
        : 'Waiting for DNS update';

  const cardSurface =
    'bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)]';

  const inputClass =
    'w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[15px] bg-[#F5F5F7] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31] focus:bg-white dark:focus:bg-[#111114] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors text-[#111111] dark:text-[#FAFAFA]';

  return (
    <div className="space-y-8">
      {/* Feedback Banners */}
      {error && (
        <div
          role="alert"
          className="px-5 py-3.5 text-sm bg-white dark:bg-[#131316] border border-[#111111] dark:border-[#FAFAFA] rounded-2xl flex items-start gap-3 text-[#111111] dark:text-[#FAFAFA]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && !error && (
        <div
          role="status"
          className="px-5 py-3.5 text-sm bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl flex items-center gap-3 text-[#111111] dark:text-[#FAFAFA]"
        >
          <Check className="w-5 h-5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 1. UNIFIED STORE PROFILE & METRICS ANCHOR */}
      <section className={`${cardSurface} overflow-hidden`}>
        <div className="relative p-6 sm:p-8 lg:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(100,116,139,0.06),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(148,163,184,0.09),transparent_60%)]"
          />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5 sm:gap-6 min-w-0">
              <StoreLogo
                name={store.name}
                logoText={store.logoText}
                logoUrl={store.logoUrl}
                size="lg"
                className="w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-2xl text-2xl sm:text-3xl font-bold shrink-0 ring-1 ring-black/5 dark:ring-white/10"
              />

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="text-2xl sm:text-[30px] leading-tight font-semibold tracking-[-0.03em] text-[#111111] dark:text-[#FAFAFA] truncate">
                    {store.name || 'Your Store'}
                  </h1>
                  <span
                    className="text-[#D4D4D8] dark:text-[#3F3F46]"
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span
                    className={`text-sm font-medium ${
                      store.published
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : 'text-[#71717A] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {store.published ? 'Live' : 'Draft'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#71717A] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>
                      {store.location || store.country || 'Location not set'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="w-4 h-4 shrink-0" />
                    <span>{store.businessCategory || 'General Retail'}</span>
                  </span>
                </div>

                {store.description ? (
                  <p className="text-sm sm:text-[15px] text-[#52525B] dark:text-[#D4D4D8] line-clamp-2 max-w-2xl leading-relaxed">
                    {store.description}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('info');
                      setIsEditingInfo(true);
                    }}
                    className="text-sm text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                  >
                    + Add a short description for your store
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity whitespace-nowrap"
              >
                <span>View Store</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {/* FLUSH METRICS BAR: VISITORS & PRODUCTS */}
        <div className="grid grid-cols-2 divide-x divide-[#E5E5E7] dark:divide-[#242429] border-t border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013]">
          <div className="px-6 sm:px-8 py-5 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs sm:text-sm font-medium text-[#71717A] dark:text-[#A1A1AA]">
                Visitors
              </p>
              <p className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                {visitorsCount.toLocaleString('en-US')}
              </p>
            </div>
            <div className="hidden sm:flex w-11 h-11 rounded-xl bg-white dark:bg-[#18181C] border border-[#E5E5E7] dark:border-[#242429] items-center justify-center shrink-0 text-[#71717A] dark:text-[#A1A1AA]">
              <Users className="w-5 h-5 stroke-[1.75]" />
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenProducts}
            className="text-left px-6 sm:px-8 py-5 flex items-center justify-between gap-4 hover:bg-[#F3F4F6]/80 dark:hover:bg-[#17171B] transition-colors group"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs sm:text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] inline-flex items-center gap-1.5">
                <span>Products</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
              </p>
              <p className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                {productsCount.toLocaleString('en-US')}
              </p>
            </div>
            <div className="hidden sm:flex w-11 h-11 rounded-xl bg-white dark:bg-[#18181C] border border-[#E5E5E7] dark:border-[#242429] items-center justify-center shrink-0 text-[#71717A] dark:text-[#A1A1AA]">
              <Package className="w-5 h-5 stroke-[1.75]" />
            </div>
          </button>
        </div>
      </section>

      {/* 2. CLEAN UNDERLINE SECTION TABS */}
      <nav
        className="flex items-center gap-7 sm:gap-9 border-b border-[#E5E5E7] dark:border-[#242429] overflow-x-auto no-scrollbar"
        aria-label="Store management sections"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setError('');
              }}
              className={`min-h-[44px] inline-flex items-center gap-2 pb-3.5 -mb-px text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#111111] dark:border-[#FAFAFA] text-[#111111] dark:text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 3. TAB CONTENT */}
      {activeTab === 'info' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: STORE INFORMATION CARD */}
          <section className={`lg:col-span-7 ${cardSurface} overflow-hidden`}>
            <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                  Store Information
                </h2>
                <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                  Core details shown on your storefront.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isEditingInfo) {
                    setDraft(hydrateDraft(store));
                    setError('');
                    setIsEditingInfo(false);
                  } else {
                    setError('');
                    setIsEditingInfo(true);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors shrink-0 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEditingInfo ? 'Cancel' : 'Edit'}</span>
              </button>
            </div>

            {!isEditingInfo ? (
              <div className="px-6 sm:px-8 py-2 divide-y divide-[#E5E5E7]/80 dark:divide-[#242429]">
                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <Store className="w-4 h-4" />
                    </span>
                    <span>Store Name</span>
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA] truncate">
                    {store.name || 'Not set'}
                  </span>
                </div>

                <div className="py-4 flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0 pt-1">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <span>Description</span>
                  </div>
                  <span className="text-sm sm:text-[15px] text-right text-[#111111] dark:text-[#FAFAFA] max-w-md leading-relaxed">
                    {store.description || 'Not added'}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </span>
                    <span>Business Category</span>
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA]">
                    {store.businessCategory || 'General Retail'}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <span>Location</span>
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA]">
                    {store.location || store.country || 'Not set'}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <span>WhatsApp</span>
                  </div>
                  <span className="text-sm sm:text-[15px] font-mono tabular-nums text-right text-[#111111] dark:text-[#FAFAFA]">
                    {store.whatsapp || 'Not set'}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <Coins className="w-4 h-4" />
                    </span>
                    <span>Currency</span>
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA]">
                    {formatCurrencyDisplay(store.currency)}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <span>Store Status</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm sm:text-[15px] font-medium ${
                        store.published
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : 'text-[#71717A] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {store.published ? 'Active' : 'Draft'}
                    </span>
                    <button
                      type="button"
                      disabled={isTogglingPublish}
                      onClick={handleTogglePublish}
                      className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] underline underline-offset-4 disabled:opacity-50"
                    >
                      {isTogglingPublish
                        ? 'Updating...'
                        : store.published
                          ? 'Hide store'
                          : 'Publish'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSave} className="p-6 sm:p-8 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="store-name-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Store Name
                    </label>
                    <input
                      id="store-name-input"
                      type="text"
                      required
                      maxLength={120}
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                      placeholder="Your store name"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="store-category-select"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Business Category
                    </label>
                    <select
                      id="store-category-select"
                      value={draft.businessCategory}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          businessCategory: e.target.value,
                        })
                      }
                      className={inputClass}
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="store-description-input"
                    className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                  >
                    Description
                  </label>
                  <textarea
                    id="store-description-input"
                    rows={3}
                    maxLength={600}
                    value={draft.description}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                    placeholder="Short description of what you sell..."
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="store-country-select"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Country
                    </label>
                    <select
                      id="store-country-select"
                      value={draft.country}
                      onChange={(e) =>
                        setDraft({ ...draft, country: e.target.value })
                      }
                      className={inputClass}
                    >
                      {countryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="store-city-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      City or Town
                    </label>
                    <input
                      id="store-city-input"
                      type="text"
                      required
                      maxLength={80}
                      value={draft.city ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, city: e.target.value })
                      }
                      placeholder="Kampala"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="store-currency-select"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Currency
                    </label>
                    <select
                      id="store-currency-select"
                      value={draft.currency}
                      onChange={(e) =>
                        setDraft({ ...draft, currency: e.target.value })
                      }
                      className={inputClass}
                    >
                      {STORE_CURRENCIES.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {formatCurrencyDisplay(cur.code)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="store-status-select"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Store Status
                    </label>
                    <select
                      id="store-status-select"
                      value={draft.published ? 'active' : 'draft'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          published: e.target.value === 'active',
                        })
                      }
                      className={inputClass}
                    >
                      <option value="active">Active (Live to customers)</option>
                      <option value="draft">Draft (Hidden)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E5E7] dark:border-[#242429]">
                  <div>
                    <label
                      htmlFor="store-whatsapp-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      WhatsApp Number
                    </label>
                    <input
                      id="store-whatsapp-input"
                      type="tel"
                      required
                      maxLength={32}
                      value={draft.whatsapp}
                      onChange={(e) =>
                        setDraft({ ...draft, whatsapp: e.target.value })
                      }
                      placeholder="+256 772 000 000"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="store-phone-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Phone Number
                    </label>
                    <input
                      id="store-phone-input"
                      type="tel"
                      maxLength={32}
                      value={draft.phone}
                      onChange={(e) =>
                        setDraft({ ...draft, phone: e.target.value })
                      }
                      placeholder="+256 772 000 000"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="store-email-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Business Email{' '}
                      <span className="font-normal">(optional)</span>
                    </label>
                    <input
                      id="store-email-input"
                      type="email"
                      maxLength={160}
                      value={draft.email}
                      onChange={(e) =>
                        setDraft({ ...draft, email: e.target.value })
                      }
                      placeholder="hello@yourstore.com"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="store-hours-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Opening Hours{' '}
                      <span className="font-normal">(optional)</span>
                    </label>
                    <input
                      id="store-hours-input"
                      type="text"
                      maxLength={120}
                      value={draft.operatingHours ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, operatingHours: e.target.value })
                      }
                      placeholder="Mon–Sat, 8:30 AM – 7:00 PM"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E5E7] dark:border-[#242429] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setDraft(hydrateDraft(store));
                      setError('');
                      setIsEditingInfo(false);
                    }}
                    className="min-h-[42px] px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || !isDirty}
                    className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-45"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* RIGHT: YOUR STORE LINK CARD */}
          <section className={`lg:col-span-5 ${cardSurface} overflow-hidden`}>
            <div className="px-6 sm:px-7 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429]">
              <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                Your Store Link
              </h2>
              <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                Share this link so customers can browse your store.
              </p>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Link2 className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                  <span className="text-sm font-mono text-[#111111] dark:text-[#FAFAFA] truncate">
                    {displayLink}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(publicUrl, 'link-box')}
                  aria-label="Copy store link"
                  title="Copy store link"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-white dark:hover:bg-[#27272D] transition-colors shrink-0"
                >
                  {copiedKey === 'link-box' ? (
                    <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={handleShareStore}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Store</span>
              </button>

              <div className="p-4 rounded-xl border border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Info className="w-4 h-4 mt-0.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                  <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
                    {store.published
                      ? 'Your store is live and ready for customers.'
                      : 'Your store is hidden as a draft until you publish it.'}
                  </p>
                </div>
                {store.published ? (
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                ) : (
                  <button
                    type="button"
                    disabled={isTogglingPublish}
                    onClick={handleTogglePublish}
                    className="text-xs font-medium text-[#111111] dark:text-[#FAFAFA] hover:underline shrink-0"
                  >
                    Publish
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: APPEARANCE */}
      {activeTab === 'appearance' && (
        <form onSubmit={handleSave} className="space-y-6">
          <section className={`${cardSurface} overflow-hidden`}>
            <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429]">
              <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                Logo &amp; Storefront Layout
              </h2>
              <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                Upload your store logo and choose how your storefront looks to customers.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-7">
              <div className="flex flex-wrap items-center gap-5 pb-6 border-b border-[#E5E5E7] dark:border-[#242429]">
                <StoreLogo
                  name={draft.name}
                  logoText={draft.logoText}
                  logoUrl={draft.logoUrl}
                  size="lg"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ring-1 ring-black/5 dark:ring-white/10"
                />
                <div className="flex-1 min-w-[220px] space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl cursor-pointer hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap">
                      {uploadingLogo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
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
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, logoUrl: '' }))
                        }
                        className="min-h-[42px] px-4 py-2 text-sm font-medium text-[#71717A] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors disabled:opacity-50"
                      >
                        Remove logo
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                    {uploadingLogo
                      ? 'Uploading logo image...'
                      : 'PNG, JPG, or WebP up to 5 MB.'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  Storefront layout
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {STORE_TEMPLATES.map((tpl) => {
                    const active = draft.template === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            template: tpl.id as StoreTemplateId,
                          })
                        }
                        className={`p-3.5 text-left rounded-2xl border transition-colors space-y-3 ${
                          active
                            ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F4F4F5] dark:bg-[#1B1B1F]'
                            : 'border-[#E5E5E7] dark:border-[#242429] hover:border-[#71717A]'
                        }`}
                      >
                        <TemplateMiniPreview templateId={tpl.id} />
                        <div className="flex items-start justify-between gap-2 px-0.5">
                          <div>
                            <p className="text-sm font-semibold">{tpl.name}</p>
                            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                              {tpl.tagline}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-4">
                <span className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                  {isDirty ? 'You have unsaved changes' : 'All changes saved'}
                </span>
                <button
                  type="submit"
                  disabled={isSaving || uploadingLogo || !isDirty}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-45"
                >
                  {(isSaving || uploadingLogo) && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
                </button>
              </div>
            </div>
          </section>
        </form>
      )}

      {/* TAB 3: SHARING */}
      {activeTab === 'sharing' && (
        <div className="space-y-6">
          <form onSubmit={handleSave} className="space-y-6">
            <section className={`${cardSurface} overflow-hidden`}>
              <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                    Store Web Address &amp; Social Links
                  </h2>
                  <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                    Edit your store link name and add social profiles for your storefront.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(publicUrl, 'sharing-url')}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap"
                >
                  {copiedKey === 'sharing-url' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <div className="space-y-2.5">
                  <label
                    htmlFor="store-handle-input"
                    className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA]"
                  >
                    Store link name
                  </label>
                  <div className="flex items-stretch rounded-xl border border-[#E5E5E7] dark:border-[#2B2B31] overflow-hidden bg-[#F5F5F7] dark:bg-[#1B1B1F] focus-within:border-[#111111] dark:focus-within:border-[#FAFAFA] focus-within:bg-white dark:focus-within:bg-[#111114] transition-colors">
                    <input
                      id="store-handle-input"
                      type="text"
                      maxLength={48}
                      value={draft.handle}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          handle: e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, ''),
                        })
                      }
                      placeholder="storename"
                      className="flex-1 min-w-0 min-h-[46px] px-4 py-2 text-base font-mono bg-transparent focus:outline-none"
                    />
                    <span className="px-4 flex items-center text-sm font-mono text-[#71717A] dark:text-[#A1A1AA] border-l border-[#E5E5E7] dark:border-[#2B2B31] bg-[#FAFAFB] dark:bg-[#131316] select-none">
                      .tunza.shop
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#71717A] dark:text-[#A1A1AA]">
                    <span>
                      Your link:{' '}
                      <span className="font-mono text-[#111111] dark:text-[#FAFAFA]">
                        {draftSubdomainPreview}
                      </span>
                    </span>
                    {handleCheckState.status !== 'idle' && (
                      <span
                        className={
                          handleCheckState.status === 'unavailable'
                            ? 'font-medium text-[#111111] dark:text-[#FAFAFA]'
                            : 'text-[#71717A] dark:text-[#A1A1AA]'
                        }
                      >
                        {handleCheckState.message}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[#E5E5E7] dark:border-[#242429]">
                  <div>
                    <label
                      htmlFor="store-facebook-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Facebook
                    </label>
                    <input
                      id="store-facebook-input"
                      type="text"
                      maxLength={200}
                      value={draft.socialFacebook ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, socialFacebook: e.target.value })
                      }
                      placeholder="https://facebook.com/yourshop"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="store-instagram-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      Instagram
                    </label>
                    <input
                      id="store-instagram-input"
                      type="text"
                      maxLength={200}
                      value={draft.socialInstagram ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          socialInstagram: e.target.value,
                        })
                      }
                      placeholder="@yourshop"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="store-tiktok-input"
                      className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                    >
                      TikTok
                    </label>
                    <input
                      id="store-tiktok-input"
                      type="text"
                      maxLength={200}
                      value={draft.socialTiktok ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, socialTiktok: e.target.value })
                      }
                      placeholder="@yourshop"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="pt-5 border-t border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-4">
                  <span className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                    {isDirty ? 'You have unsaved changes' : 'All changes saved'}
                  </span>
                  <button
                    type="submit"
                    disabled={isSaving || !isDirty}
                    className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-45"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
                  </button>
                </div>
              </div>
            </section>
          </form>

          <section className={`${cardSurface} overflow-hidden`}>
            <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Globe className="w-5 h-5 mt-0.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                <div>
                  <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                    Custom Domain{' '}
                    <span className="text-sm font-normal text-[#71717A] dark:text-[#A1A1AA]">
                      (optional)
                    </span>
                  </h2>
                  <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                    Connect your own web address such as www.yourbusiness.com.
                  </p>
                </div>
              </div>
              <span className="text-sm font-medium text-[#71717A] dark:text-[#A1A1AA]">
                {domainStatusLabel}
              </span>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="custom-domain-input"
                  type="text"
                  value={customDomainInput}
                  onChange={(e) => setCustomDomainInput(e.target.value)}
                  disabled={domainBusy !== 'idle'}
                  placeholder="www.yourbusiness.com"
                  className={`flex-1 min-w-0 ${inputClass} font-mono`}
                />
                <button
                  type="button"
                  disabled={domainBusy !== 'idle' || !customDomainInput.trim()}
                  onClick={handleConnectDomain}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {domainBusy === 'connecting' && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>{connectedDomain ? 'Update domain' : 'Add domain'}</span>
                </button>
              </div>

              {connectedDomain && (
                <div className="pt-6 border-t border-[#E5E5E7] dark:border-[#242429] space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-base font-medium font-mono">
                        {connectedDomain}
                      </p>
                      <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                        {domainStatus === 'verified'
                          ? 'Domain connected and active.'
                          : isDomainNotConfigured
                            ? 'Custom domain hosting is not enabled on the server yet.'
                            : 'Add both DNS records with your domain provider, then check again.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={domainBusy !== 'idle'}
                        onClick={handleVerifyDomain}
                        className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#111111] dark:border-[#FAFAFA] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        {domainBusy === 'verifying' && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>Verify domain</span>
                      </button>

                      {!confirmDisconnect ? (
                        <button
                          type="button"
                          disabled={domainBusy !== 'idle'}
                          onClick={() => setConfirmDisconnect(true)}
                          className="min-h-[40px] px-4 py-2 text-sm font-medium text-[#71717A] hover:text-[#111111] dark:hover:text-[#FAFAFA] border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl transition-colors whitespace-nowrap"
                        >
                          Remove domain
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={domainBusy !== 'idle'}
                            onClick={handleDisconnectDomain}
                            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl whitespace-nowrap"
                          >
                            {domainBusy === 'disconnecting' && (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            )}
                            <span>Confirm remove</span>
                          </button>
                          <button
                            type="button"
                            disabled={domainBusy !== 'idle'}
                            onClick={() => setConfirmDisconnect(false)}
                            className="min-h-[40px] px-3 py-2 text-sm text-[#71717A]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {(domainCheckResult || store.customDomainVerificationError) && (
                    <div className="p-4 border border-[#E5E5E7] dark:border-[#242429] rounded-xl bg-[#FAFAFB] dark:bg-[#101013] space-y-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">Latest check</span>
                        {(domainCheckResult?.checkedAtMs ||
                          store.customDomainLastCheckedAtMs) ? (
                          <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                            {new Date(
                              domainCheckResult?.checkedAtMs ||
                                Number(store.customDomainLastCheckedAtMs)
                            ).toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                      {domainCheckResult && (
                        <p className="text-[#71717A] dark:text-[#A1A1AA]">
                          CNAME:{' '}
                          {domainCheckResult.cnameMatched
                            ? 'Matched'
                            : 'Not found'}
                          {' · '}
                          TXT:{' '}
                          {domainCheckResult.txtMatched
                            ? 'Matched'
                            : 'Not found'}
                        </p>
                      )}
                      <p className="text-[#111111] dark:text-[#FAFAFA]">
                        {domainCheckResult?.message ||
                          store.customDomainVerificationError}
                      </p>
                    </div>
                  )}

                  <div className="border border-[#E5E5E7] dark:border-[#242429] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-[#FAFAFB] dark:bg-[#101013] border-b border-[#E5E5E7] dark:border-[#242429] text-[#71717A] dark:text-[#A1A1AA]">
                            <th className="py-3 px-4 font-medium">Type</th>
                            <th className="py-3 px-4 font-medium">Name</th>
                            <th className="py-3 px-4 font-medium">Target</th>
                            <th className="py-3 px-4 font-medium text-right">
                              Copy
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E5E7] dark:divide-[#242429]">
                          <tr>
                            <td className="py-3.5 px-4 font-mono font-medium">
                              CNAME
                            </td>
                            <td className="py-3.5 px-4 font-mono break-all">
                              {connectedDomain}
                            </td>
                            <td className="py-3.5 px-4 font-mono break-all">
                              {cnameTarget}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(cnameTarget, 'dns-cname')
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E5E7] dark:border-[#2A2A30] rounded-lg hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21]"
                              >
                                {copiedKey === 'dns-cname' ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {copiedKey === 'dns-cname' ? 'Copied' : 'Copy'}
                                </span>
                              </button>
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3.5 px-4 font-mono font-medium">
                              TXT
                            </td>
                            <td className="py-3.5 px-4 font-mono break-all">
                              {txtRecordHost}
                            </td>
                            <td className="py-3.5 px-4 font-mono break-all">
                              {verificationToken}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(verificationToken, 'dns-txt')
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E5E7] dark:border-[#2A2A30] rounded-lg hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21]"
                              >
                                {copiedKey === 'dns-txt' ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {copiedKey === 'dns-txt' ? 'Copied' : 'Copy'}
                                </span>
                              </button>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
