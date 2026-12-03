import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  LayoutTemplate,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  Store,
  Tags,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  PaywallReason,
  PlanEntitlements,
  Product,
  StoreFontFamily,
  StoreMemberRecord,
  StoreProfile,
  StoreTemplateId,
} from '../../types/tunza';
import {
  BUSINESS_CATEGORIES,
  STORE_COUNTRIES,
  STORE_CURRENCIES,
  STORE_TEMPLATES,
} from '../../data/mockData';
import { auth } from '../../lib/firebase';
import { checkHandleAvailableRemote } from '../../lib/tunzaFirestore';
import { manageStoreStaffRemote } from '../../lib/tunzaBilling';
import {
  collectLegacyBase64Images,
  createLegacyImageBackupJson,
  ImageMigrationProgress,
  migrateLegacyImagesToStorage,
  uploadStoreImageToStorage,
} from '../../lib/tunzaStorage';
import {
  checkSlugAvailability,
  getStoreDisplayPath,
  getStorePublicUrl,
  slugifyStoreName,
} from '../../utils/storage';
import { deriveLogoText } from '../../utils/image';
import { StoreLogo } from '../common/StoreLogo';
import { TemplateMiniPreview } from '../common/TemplateMiniPreview';
import { QrBusinessCard } from './QrBusinessCard';

export type StoreSubTab =
  | 'profile'
  | 'categories'
  | 'url-seo'
  | 'contact'
  | 'appearance'
  | 'team'
  | 'share';

interface MyStoreSectionProps {
  store: StoreProfile;
  products?: Product[];
  initialSubTab?: StoreSubTab;
  entitlements?: PlanEntitlements;
  members?: StoreMemberRecord[];
  onOpenBilling?: () => void;
  onOpenPaywall?: (reason: PaywallReason) => void;
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
}

const SUB_TABS: { id: StoreSubTab; label: string; icon: typeof Store }[] = [
  { id: 'profile', label: 'Profile', icon: Store },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'url-seo', label: 'URL & SEO', icon: Globe },
  { id: 'contact', label: 'Location & Contact', icon: MapPin },
  { id: 'appearance', label: 'Appearance', icon: LayoutTemplate },
  { id: 'team', label: 'Team & Staff', icon: Users },
  { id: 'share', label: 'Share & QR Card', icon: QrCode },
];

const THEME_PRESETS: {
  name: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
}[] = [
  {
    name: 'Classic Light',
    backgroundColor: '#FFFFFF',
    textColor: '#111111',
    accentColor: '#111111',
  },
  {
    name: 'Warm Sand',
    backgroundColor: '#FAF8F5',
    textColor: '#1F1B18',
    accentColor: '#2B2118',
  },
  {
    name: 'Midnight',
    backgroundColor: '#0B0B0D',
    textColor: '#FAFAFA',
    accentColor: '#FAFAFA',
  },
  {
    name: 'Forest',
    backgroundColor: '#F6F8F6',
    textColor: '#132118',
    accentColor: '#1B4332',
  },
  {
    name: 'Cobalt',
    backgroundColor: '#F8FAFC',
    textColor: '#0F172A',
    accentColor: '#1D4ED8',
  },
];

const FONT_OPTIONS: {
  id: StoreFontFamily;
  label: string;
  sample: string;
  className: string;
}[] = [
  { id: 'sans', label: 'Modern Sans', sample: 'Aa', className: 'font-sans' },
  { id: 'serif', label: 'Editorial Serif', sample: 'Aa', className: 'font-serif' },
  { id: 'mono', label: 'Clean Mono', sample: 'Aa', className: 'font-mono' },
];

function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 145 ? '#111111' : '#FFFFFF';
}

function getReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'You do not have permission to save this change. Please check your signed-in account and try again.';
        }
        return parsed.error;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw || fallback;
}

export function MyStoreSection({
  store,
  products = [],
  initialSubTab = 'profile',
  entitlements,
  members = [],
  onOpenBilling,
  onOpenPaywall,
  onUpdateStore,
}: MyStoreSectionProps) {
  const allowCustomBranding = entitlements ? entitlements.customBranding : true;
  const allowCustomCategories = entitlements ? entitlements.customCategories : true;
  const allowCustomDomain = entitlements ? entitlements.customDomain : false;
  const maxStaff = entitlements?.maxStaff ?? 1;

  const [activeSubTab, setActiveSubTab] = useState<StoreSubTab>(initialSubTab);
  const [draft, setDraft] = useState<StoreProfile>(store);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffNotice, setStaffNotice] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [migratingImages, setMigratingImages] = useState(false);
  const [migrationProgress, setMigrationProgress] =
    useState<ImageMigrationProgress | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingPublish, setIsTogglingPublish] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedStoreId, setCopiedStoreId] = useState(false);
  const [error, setError] = useState('');
  const [remoteSlugResult, setRemoteSlugResult] = useState<{
    available: boolean;
    normalized: string;
    reason?: string;
  } | null>(null);

  const handleCopyStoreId = async () => {
    if (!store.id) return;
    try {
      await navigator.clipboard.writeText(store.id);
      setCopiedStoreId(true);
      window.setTimeout(() => setCopiedStoreId(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe context
    }
  };

  const legacyBase64Items = useMemo(
    () => collectLegacyBase64Images(store, products),
    [store, products]
  );

  const prevStoreIdRef = useRef(store.id);
  const isDirty =
    JSON.stringify({ ...draft, handle: slugifyStoreName(draft.handle) }) !==
    JSON.stringify({ ...store, handle: slugifyStoreName(store.handle) });
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (prevStoreIdRef.current !== store.id || !isDirtyRef.current) {
      prevStoreIdRef.current = store.id;
      setDraft(store);
    }
  }, [store]);

  const localSlugCheck = checkSlugAvailability(draft.handle, store.handle);

  // Debounced live handle availability check against Firestore /handles
  useEffect(() => {
    const normalized = slugifyStoreName(draft.handle);
    if (!localSlugCheck.available) {
      setRemoteSlugResult(null);
      return;
    }
    if (normalized === slugifyStoreName(store.handle)) {
      setRemoteSlugResult({ available: true, normalized });
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkHandleAvailableRemote(normalized, store.handle);
        if (!cancelled) setRemoteSlugResult(res);
      } catch {
        if (!cancelled) setRemoteSlugResult(null);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.handle, localSlugCheck.available, store.handle]);

  const slugCheck = remoteSlugResult ?? localSlugCheck;

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ownerUid = store.ownerUid || auth.currentUser?.uid || '';
    if (!store.id || !ownerUid) {
      setError('Store session is not ready for logo upload.');
      return;
    }

    setUploadingLogo(true);
    setError('');
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid,
        storeId: store.id,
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
  };

  const handleDownloadLegacyBackup = () => {
    const json = createLegacyImageBackupJson(store, products);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${store.handle || 'store'}-legacy-images-backup.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleMigrateLegacyImages = async () => {
    const ownerUid = store.ownerUid || auth.currentUser?.uid || '';
    if (!store.id || !ownerUid || migratingImages) return;

    setMigratingImages(true);
    setError('');
    try {
      const result = await migrateLegacyImagesToStorage(
        store,
        products,
        ownerUid,
        (prog) => setMigrationProgress(prog)
      );
      setMigrationProgress(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not migrate legacy images.'
      );
    } finally {
      setMigratingImages(false);
    }
  };

  const handleInviteStaff = async () => {
    if (!store.id || !staffEmail.trim()) return;
    setStaffBusy(true);
    setError('');
    setStaffNotice('');
    try {
      await manageStoreStaffRemote({
        storeId: store.id,
        action: 'invite',
        email: staffEmail.trim(),
      });
      setStaffEmail('');
      setStaffNotice('Staff member added to your store.');
    } catch (err) {
      setError(getReadableError(err, 'Could not invite staff member.'));
    } finally {
      setStaffBusy(false);
    }
  };

  const handleRemoveStaff = async (memberUid: string) => {
    if (!store.id) return;
    setStaffBusy(true);
    setError('');
    setStaffNotice('');
    try {
      await manageStoreStaffRemote({
        storeId: store.id,
        action: 'remove',
        memberUid,
      });
      setStaffNotice('Staff member removed.');
    } catch (err) {
      setError(getReadableError(err, 'Could not remove staff member.'));
    } finally {
      setStaffBusy(false);
    }
  };

  const handleAddCategory = async () => {
    if (!allowCustomCategories) return;
    const clean = newCategoryInput.trim().slice(0, 40);
    if (!clean) return;
    const current = draft.customCategories ?? [];
    if (current.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setNewCategoryInput('');
      return;
    }

    const nextCategories = [...current, clean];
    setSavingCategory(true);
    setError('');
    try {
      await onUpdateStore({ ...store, customCategories: nextCategories });
      setDraft((prev) => ({ ...prev, customCategories: nextCategories }));
      setNewCategoryInput('');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(getReadableError(err, 'Could not add category.'));
    } finally {
      setSavingCategory(false);
    }
  };

  const handleRemoveCategory = async (categoryToRemove: string) => {
    const current = draft.customCategories ?? [];
    const nextCategories = current.filter(
      (c) => c.toLowerCase() !== categoryToRemove.toLowerCase()
    );
    setSavingCategory(true);
    setError('');
    try {
      await onUpdateStore({ ...store, customCategories: nextCategories });
      setDraft((prev) => ({ ...prev, customCategories: nextCategories }));
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(getReadableError(err, 'Could not remove category.'));
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!draft.name.trim()) {
      setError('Store name is required.');
      setActiveSubTab('profile');
      return;
    }
    if (!slugCheck.available) {
      setError(slugCheck.reason || 'Choose a valid, available store URL.');
      setActiveSubTab('url-seo');
      return;
    }
    if (!draft.location.trim()) {
      setError('Business location is required.');
      setActiveSubTab('contact');
      return;
    }
    if (!draft.whatsapp.trim()) {
      setError('WhatsApp number is required for customer inquiries.');
      setActiveSubTab('contact');
      return;
    }
    if (draft.email.trim() && !draft.email.includes('@')) {
      setError('Enter a valid contact email address.');
      setActiveSubTab('contact');
      return;
    }

    setIsSaving(true);
    try {
      const nextStore: StoreProfile = {
        ...draft,
        name: draft.name.trim(),
        handle: slugCheck.normalized,
        logoText: (draft.logoText || deriveLogoText(draft.name)).toUpperCase(),
        description: draft.description.trim(),
        whatsapp: draft.whatsapp.trim(),
        phone: draft.phone.trim() || draft.whatsapp.trim(),
        email: draft.email.trim(),
        location: draft.location.trim(),
        seoTitle:
          draft.seoTitle.trim() ||
          `${draft.name.trim()} — ${draft.businessCategory}`,
        seoDescription: draft.seoDescription.trim() || draft.description.trim(),
        accentColor: draft.accentColor || '#111111',
        backgroundColor: draft.backgroundColor || '#FFFFFF',
        textColor: draft.textColor || '#111111',
        fontFamily: draft.fontFamily || 'sans',
      };
      await onUpdateStore(nextStore);
      setDraft(nextStore);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(getReadableError(err, 'Could not save store settings.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublish = async () => {
    setIsTogglingPublish(true);
    setError('');
    try {
      const nextPublished = !store.published;
      await onUpdateStore({ ...store, published: nextPublished });
      setDraft((prev) => ({ ...prev, published: nextPublished }));
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(getReadableError(err, 'Could not update publish status.'));
    } finally {
      setIsTogglingPublish(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors';

  const previewSeoTitle =
    draft.seoTitle.trim() ||
    `${draft.name || 'Your Store'} — ${draft.businessCategory}`;
  const previewSeoDesc =
    draft.seoDescription.trim() ||
    draft.description.trim() ||
    'Browse product inventory and inquire directly on WhatsApp.';

  const publicUrl = getStorePublicUrl(store.handle);
  const customCategories = draft.customCategories ?? [];
  const bgColor = draft.backgroundColor || '#FFFFFF';
  const txtColor = draft.textColor || '#111111';
  const accentColor = draft.accentColor || '#111111';
  const accentInk = getContrastInk(accentColor);
  const fontClass =
    draft.fontFamily === 'serif'
      ? 'font-serif'
      : draft.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  return (
    <div className="space-y-5">
      {/* Compact Store Status Header */}
      <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <StoreLogo
            name={store.name}
            logoText={store.logoText}
            logoUrl={store.logoUrl}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-[-0.02em] truncate">
                {store.name}
              </h2>
              <span className="text-xs text-[#737373]">
                · {store.published ? 'Live' : 'Draft (unpublished)'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-[#737373] mt-0.5">
              <span className="truncate">
                {getStoreDisplayPath(store.handle)} · {store.businessCategory}
              </span>
              {store.id && (
                <button
                  type="button"
                  onClick={handleCopyStoreId}
                  title="Copy Store ID"
                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-md text-[11px] text-[#525252] dark:text-[#D4D4D4] hover:text-[#111111] dark:hover:text-white transition-colors"
                >
                  <span>ID: {store.id}</span>
                  {copiedStoreId ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isTogglingPublish}
            onClick={handleTogglePublish}
            className={`min-h-[44px] flex-1 sm:flex-initial px-4 py-2 text-xs font-medium rounded-full border transition-colors whitespace-nowrap ${
              store.published
                ? 'border-[#E5E5E5] dark:border-[#262626] text-[#111111] dark:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                : 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111] dark:border-[#FAFAFA]'
            }`}
          >
            {isTogglingPublish
              ? 'Updating...'
              : store.published
                ? 'Unpublish'
                : 'Publish store'}
          </button>

          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap"
          >
            <span>Open live store</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Inner Compact Sidebar + Focused Content Area */}
      <div className="flex flex-col md:flex-row gap-5 items-start">
        {/* Mobile Strip */}
        <nav
          className="w-full md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          aria-label="Store management sections"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111] dark:border-[#FAFAFA]'
                    : 'bg-white dark:bg-[#141416] border-[#E5E5E5] dark:border-[#262626] text-[#737373]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Compact Inner Sidebar */}
        <aside className="hidden md:block w-52 shrink-0 sticky top-24">
          <nav
            className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-2 space-y-0.5"
            aria-label="Store management sections"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] rounded-xl transition-colors text-left ${
                    active
                      ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                      : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                  }`}
                >
                  <Icon className="w-4 h-4 stroke-[1.75] shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Panel */}
        <div className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSubTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
          {activeSubTab === 'share' ? (
            <QrBusinessCard store={store} />
          ) : activeSubTab === 'team' ? (
            <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                    Team & staff access
                  </h3>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Allow store managers to help update products. Staff seats used: {1 + members.length} / {maxStaff}.
                  </p>
                </div>
                {maxStaff <= 1 && (onOpenPaywall || onOpenBilling) && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPaywall ? onOpenPaywall('staff') : onOpenBilling?.()
                    }
                    className="min-h-[38px] px-4 py-1.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85"
                  >
                    Upgrade to Business
                  </button>
                )}
              </div>

              {error && (
                <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                  {error}
                </div>
              )}

              {staffNotice && (
                <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{staffNotice}</span>
                </div>
              )}

              {maxStaff <= 1 ? (
                <div className="p-6 text-center bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]/60 rounded-2xl space-y-2">
                  <p className="text-sm font-medium">Multi-staff access requires Business</p>
                  <p className="text-xs text-[#737373] max-w-md mx-auto">
                    Upgrade to the Business plan to invite up to 4 additional staff members (5 total seats) to help manage your catalog.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="Staff Tunza account email (must already be signed up)"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      disabled={staffBusy || !staffEmail.trim() || 1 + members.length >= maxStaff}
                      onClick={handleInviteStaff}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {staffBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>Add staff</span>
                    </button>
                  </div>

                  {members.length === 0 ? (
                    <div className="p-6 text-center bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]/60 rounded-2xl">
                      <p className="text-xs text-[#737373]">
                        No staff accounts added yet. You have {maxStaff - 1} staff seat{maxStaff - 1 === 1 ? '' : 's'} available.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl overflow-hidden">
                      {members.map((member) => (
                        <div
                          key={member.uid}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {member.name || member.email}
                            </p>
                            <p className="text-xs font-mono text-[#737373] truncate">
                              {member.email} · {member.role}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={staffBusy}
                            onClick={() => handleRemoveStaff(member.uid)}
                            className="min-h-[34px] px-3 py-1 text-xs border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          ) : activeSubTab === 'categories' ? (
            <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                    Store categories
                  </h3>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Add only the categories your store sells. Customers filter by these categories.
                  </p>
                </div>
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </span>
                )}
              </div>

              {error && (
                <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                  {error}
                </div>
              )}

              {!allowCustomCategories && (
                <div className="px-4 py-3 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#737373]">
                    Managed store categories unlock on Starter and higher plans.
                  </span>
                  {(onOpenPaywall || onOpenBilling) && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPaywall ? onOpenPaywall('categories') : onOpenBilling?.()
                      }
                      className="px-3.5 py-1.5 font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
                    >
                      Upgrade plan
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  disabled={!allowCustomCategories}
                  value={newCategoryInput}
                  onChange={(e) => setNewCategoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCategory();
                    }
                  }}
                  placeholder={allowCustomCategories ? 'e.g. Smartphones, Audio, Chargers' : 'Upgrade to Starter to create store categories'}
                  className={`${inputClass} disabled:opacity-60`}
                />
                <button
                  type="button"
                  disabled={!allowCustomCategories || savingCategory || !newCategoryInput.trim()}
                  onClick={handleAddCategory}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {savingCategory ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Add category</span>
                </button>
              </div>

              {customCategories.length === 0 ? (
                <div className="p-6 text-center bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]/60 rounded-2xl space-y-1">
                  <p className="text-sm font-medium">No categories yet</p>
                  <p className="text-xs text-[#737373]">
                    Add your own categories above or create one directly when adding a product.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {customCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-2 pl-3.5 pr-2 py-1.5 text-xs font-medium bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                    >
                      <span>{cat}</span>
                      <button
                        type="button"
                        disabled={savingCategory}
                        onClick={() => handleRemoveCategory(cat)}
                        aria-label={`Remove category ${cat}`}
                        className="p-1 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {error && (
                <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                  {error}
                </div>
              )}

              {/* TAB 1: PROFILE */}
              {activeSubTab === 'profile' && (
                <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                      Store profile
                    </h3>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#E5E5E5]/70 dark:border-[#262626]">
                    <StoreLogo
                      name={draft.name}
                      logoText={draft.logoText}
                      logoUrl={draft.logoUrl}
                      size="lg"
                    />
                    <div className="flex-1 min-w-[180px] space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full cursor-pointer hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors">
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
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, logoUrl: '' }))
                            }
                            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#737373]">
                        {uploadingLogo
                          ? 'Compressing & uploading logo to cloud storage...'
                          : 'PNG, JPG, or WebP under 5 MB. Monogram shown if empty.'}
                      </p>
                    </div>
                    <div className="w-24">
                      <label className="block text-[11px] font-medium text-[#737373] mb-1">
                        Monogram
                      </label>
                      <input
                        type="text"
                        maxLength={3}
                        value={draft.logoText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            logoText: e.target.value.toUpperCase(),
                          })
                        }
                        className={`${inputClass} font-mono text-center`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Store name
                      </label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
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
                          setDraft({
                            ...draft,
                            businessCategory: e.target.value,
                          })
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
                  </div>

                  {store.id && (
                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Store ID
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={store.id}
                          aria-label="Store ID"
                          className={`${inputClass} font-mono text-xs text-[#525252] dark:text-[#D4D4D4]`}
                        />
                        <button
                          type="button"
                          onClick={handleCopyStoreId}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors shrink-0"
                        >
                          {copiedStoreId ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy ID</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(e) =>
                        setDraft({ ...draft, description: e.target.value })
                      }
                      placeholder="Tell customers what your business offers..."
                      className={inputClass}
                    />
                  </div>

                  {(legacyBase64Items.length > 0 || migrationProgress) && (
                    <div className="pt-4 border-t border-[#E5E5E5]/70 dark:border-[#262626] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA]">
                            Cloud image optimization
                          </p>
                          <p className="text-[11px] text-[#737373] mt-0.5">
                            {legacyBase64Items.length > 0
                              ? `${legacyBase64Items.length} legacy embedded image${legacyBase64Items.length === 1 ? '' : 's'} can be migrated to Firebase Storage. Each image is verified before updating.`
                              : 'All store and product images are stored in Firebase Storage.'}
                          </p>
                        </div>

                        {legacyBase64Items.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={migratingImages}
                              onClick={handleDownloadLegacyBackup}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] disabled:opacity-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Backup JSON</span>
                            </button>
                            <button
                              type="button"
                              disabled={migratingImages}
                              onClick={handleMigrateLegacyImages}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
                            >
                              {migratingImages && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              <span>
                                {migratingImages
                                  ? `Migrating ${migrationProgress?.completed ?? 0}/${migrationProgress?.total ?? legacyBase64Items.length}...`
                                  : 'Migrate images'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {migrationProgress && (
                        <div className="px-3.5 py-2.5 text-[11px] bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl space-y-1">
                          <p className="font-medium text-[#111111] dark:text-[#FAFAFA]">
                            Verified & migrated {migrationProgress.migrated} of{' '}
                            {migrationProgress.total}
                            {migrationProgress.failed > 0
                              ? ` · ${migrationProgress.failed} preserved on error`
                              : ''}
                          </p>
                          {migrationProgress.errors.map((errMsg, idx) => (
                            <p key={idx} className="text-[#737373]">
                              {errMsg}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 2: URL & SEO */}
              {activeSubTab === 'url-seo' && (
                <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                      Store domain & SEO
                    </h3>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#737373]">
                        Store subdomain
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
                    <div className="flex items-center bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl overflow-hidden border border-transparent focus-within:bg-white dark:focus-within:bg-[#111111] focus-within:border-[#111111] dark:focus-within:border-[#FAFAFA] transition-colors">
                      <input
                        type="text"
                        value={draft.handle}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            handle: e.target.value
                              .toLowerCase()
                              .replace(/\s+/g, '-'),
                          })
                        }
                        placeholder="example"
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono bg-transparent focus:outline-none"
                      />
                      <span className="px-3.5 py-2.5 text-xs font-mono text-[#737373] border-l border-[#E5E5E5] dark:border-[#262626] shrink-0">
                        .tunza.shop
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Page title
                    </label>
                    <input
                      type="text"
                      value={draft.seoTitle}
                      onChange={(e) =>
                        setDraft({ ...draft, seoTitle: e.target.value })
                      }
                      placeholder={`${draft.name} — ${draft.businessCategory}`}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Social sharing description
                    </label>
                    <textarea
                      rows={2}
                      value={draft.seoDescription}
                      onChange={(e) =>
                        setDraft({ ...draft, seoDescription: e.target.value })
                      }
                      placeholder={draft.description}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#737373]">
                        Custom domain (Growth & Business)
                      </label>
                      {draft.customDomainStatus && draft.customDomainStatus !== 'none' && (
                        <span className="text-[11px] font-mono text-[#737373]">
                          {draft.customDomainStatus === 'verified'
                            ? 'Verified'
                            : 'Pending DNS'}
                        </span>
                      )}
                    </div>
                    {allowCustomDomain ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={draft.customDomain || ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              customDomain: e.target.value.toLowerCase().trim(),
                            })
                          }
                          placeholder="shop.yourdomain.com"
                          className={`${inputClass} font-mono`}
                        />
                        <p className="text-[11px] text-[#737373]">
                          Point a CNAME record to <span className="font-mono">cname.tunza.shop</span> and save to queue DNS verification.
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="text-[#737373]">
                          Connect your own branded domain on Growth and Business plans.
                        </span>
                        {(onOpenPaywall || onOpenBilling) && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPaywall ? onOpenPaywall('domain') : onOpenBilling?.()
                            }
                            className="px-3.5 py-1.5 font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
                          >
                            Upgrade
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl p-4 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#737373]">
                      <Globe className="w-3 h-3" />
                      <span>
                        {getStoreDisplayPath(slugCheck.normalized || store.handle)}
                      </span>
                    </div>
                    <p className="text-sm font-medium truncate">
                      {previewSeoTitle}
                    </p>
                    <p className="text-xs text-[#737373] line-clamp-2">
                      {previewSeoDesc}
                    </p>
                  </div>
                </section>
              )}

              {/* TAB 3: LOCATION & CONTACT */}
              {activeSubTab === 'contact' && (
                <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                      Location & contact
                    </h3>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Country
                      </label>
                      <select
                        value={draft.country}
                        onChange={(e) =>
                          setDraft({ ...draft, country: e.target.value })
                        }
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
                        onChange={(e) =>
                          setDraft({ ...draft, location: e.target.value })
                        }
                        placeholder="Kampala, Uganda"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        WhatsApp number
                      </label>
                      <input
                        type="tel"
                        value={draft.whatsapp}
                        onChange={(e) =>
                          setDraft({ ...draft, whatsapp: e.target.value })
                        }
                        placeholder="+256 772 000 000"
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Phone number
                      </label>
                      <input
                        type="tel"
                        value={draft.phone}
                        onChange={(e) =>
                          setDraft({ ...draft, phone: e.target.value })
                        }
                        placeholder="+256 772 000 000"
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#737373] mb-1.5">
                      Contact email
                    </label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) =>
                        setDraft({ ...draft, email: e.target.value })
                      }
                      placeholder="hello@store.com"
                      className={inputClass}
                    />
                  </div>
                </section>
              )}

              {/* TAB 4: APPEARANCE, COLORS & TYPOGRAPHY */}
              {activeSubTab === 'appearance' && (
                <div className="space-y-4">
                  <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                        Layout & currency
                      </h3>
                      <div className="w-full sm:w-56">
                        <select
                          aria-label="Store currency"
                          value={draft.currency}
                          onChange={(e) =>
                            setDraft({ ...draft, currency: e.target.value })
                          }
                          className={inputClass}
                        >
                          {STORE_CURRENCIES.map((cur) => (
                            <option key={cur.code} value={cur.code}>
                              {cur.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                            className={`p-3.5 text-left rounded-2xl border transition-all space-y-3 ${
                              active
                                ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#1C1C1E]'
                                : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                            }`}
                          >
                            <TemplateMiniPreview templateId={tpl.id} />
                            <div className="flex items-start justify-between gap-2 px-0.5">
                              <div>
                                <p className="text-sm font-medium">{tpl.name}</p>
                                <p className="text-xs text-[#737373] mt-0.5">
                                  {tpl.tagline}
                                </p>
                              </div>
                              {active && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
                          Colors & text style
                        </h3>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Customize the background, text, button accent, and typography on your live storefront.
                        </p>
                      </div>
                      {!allowCustomBranding && (onOpenPaywall || onOpenBilling) && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPaywall ? onOpenPaywall('branding') : onOpenBilling?.()
                          }
                          className="min-h-[36px] px-4 py-1.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
                        >
                          Unlock on Starter
                        </button>
                      )}
                    </div>

                    <div className={!allowCustomBranding ? 'opacity-50 pointer-events-none select-none space-y-5' : 'space-y-5'}>
                    <div>
                      <span className="block text-xs font-medium text-[#737373] mb-2">
                        Quick themes
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {THEME_PRESETS.map((preset) => {
                          const active =
                            bgColor.toUpperCase() === preset.backgroundColor &&
                            txtColor.toUpperCase() === preset.textColor &&
                            accentColor.toUpperCase() === preset.accentColor;
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  backgroundColor: preset.backgroundColor,
                                  textColor: preset.textColor,
                                  accentColor: preset.accentColor,
                                })
                              }
                              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-full border transition-colors ${
                                active
                                  ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#1C1C1E]'
                                  : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                              }`}
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/15"
                                style={{ backgroundColor: preset.accentColor }}
                              />
                              <span>{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Background color
                        </label>
                        <div className="flex items-center gap-2 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl px-2.5 py-2 min-h-[44px]">
                          <input
                            type="color"
                            aria-label="Store background color"
                            value={bgColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                backgroundColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={bgColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                backgroundColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-full text-sm sm:text-xs font-mono bg-transparent focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Text color
                        </label>
                        <div className="flex items-center gap-2 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl px-2.5 py-2 min-h-[44px]">
                          <input
                            type="color"
                            aria-label="Store text color"
                            value={txtColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                textColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={txtColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                textColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-full text-sm sm:text-xs font-mono bg-transparent focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Button / accent color
                        </label>
                        <div className="flex items-center gap-2 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl px-2.5 py-2 min-h-[44px]">
                          <input
                            type="color"
                            aria-label="Store accent color"
                            value={accentColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                accentColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={accentColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                accentColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-full text-sm sm:text-xs font-mono bg-transparent focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#737373] mb-2">
                        Text style
                      </span>
                      <div className="grid grid-cols-3 gap-2.5">
                        {FONT_OPTIONS.map((font) => {
                          const active = (draft.fontFamily || 'sans') === font.id;
                          return (
                            <button
                              key={font.id}
                              type="button"
                              onClick={() =>
                                setDraft({ ...draft, fontFamily: font.id })
                              }
                              className={`p-3 rounded-xl border text-left transition-colors ${
                                active
                                  ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#1C1C1E]'
                                  : 'border-[#E5E5E5] dark:border-[#262626] hover:border-[#737373]'
                              }`}
                            >
                              <span className={`block text-lg ${font.className}`}>
                                {font.sample}
                              </span>
                              <span className="block text-xs font-medium mt-1">
                                {font.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div
                      className={`rounded-2xl border border-[#E5E5E5] dark:border-[#262626] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${fontClass}`}
                      style={{ backgroundColor: bgColor, color: txtColor }}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {draft.name || 'Your Store'}
                        </p>
                        <p className="text-xs opacity-75 truncate">
                          {draft.description || 'Live storefront color and typography preview'}
                        </p>
                      </div>
                      <span
                        className="px-4 py-2 text-xs font-medium rounded-full shrink-0 self-start sm:self-auto"
                        style={{ backgroundColor: accentColor, color: accentInk }}
                      >
                        Inquire on WhatsApp
                      </span>
                    </div>
                    </div>
                  </section>
                </div>
              )}

              {/* Compact Save Bar */}
              <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#737373]">
                  {isDirty ? 'Unsaved changes' : 'All changes saved'}
                </span>
                <div className="flex items-center gap-2.5">
                  {isDirty && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(store);
                        setError('');
                      }}
                      className="min-h-[44px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSaving || uploadingLogo}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity disabled:opacity-60"
                  >
                    {(isSaving || uploadingLogo) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
