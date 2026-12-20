import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Pencil,
  Share2,
  Store,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  Product,
  StoreNotificationRecord,
  StoreProfile,
} from '../../types/tunza';
import { STORE_COUNTRIES, STORE_CURRENCIES } from '../../data/mockData';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import { deriveLogoText } from '../../utils/image';
import { getStoreDisplayPath, getStorePublicUrl } from '../../utils/storage';
import { StoreLogo } from '../common/StoreLogo';

interface MyStoreViewProps {
  user: User;
  store: StoreProfile;
  products: Product[];
  visitorsCount: number;
  notifications: StoreNotificationRecord[];
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
  onCustomizeStorefront?: () => void;
}

interface ActivityItem {
  id: string;
  title: string;
  detail: string;
  timestampMs: number;
  timestampLabel: string;
  kind: 'product-add' | 'product-update' | 'store-update' | 'notification';
}

function parseTimestampMs(raw?: string): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatActivityTimestamp(ms: number, fallbackDate?: string): string {
  if (!ms || !Number.isFinite(ms)) {
    return fallbackDate || 'Recently';
  }
  const date = new Date(ms);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return `Today, ${date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  }

  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function extractCityFallback(store: StoreProfile): string {
  if (store.city?.trim()) return store.city.trim();
  const rawLocation = store.location?.trim() || '';
  const country = store.country?.trim() || 'Uganda';
  if (!rawLocation || rawLocation.toLowerCase() === country.toLowerCase()) {
    return '';
  }
  return rawLocation.split(',')[0]?.trim() || '';
}

export function MyStoreView({
  user,
  store,
  products,
  visitorsCount,
  notifications,
  onUpdateStore,
  onCustomizeStorefront,
}: MyStoreViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Edit Store Sheet state (Store Profile + Location combined)
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [draftName, setDraftName] = useState(store.name);
  const [draftDescription, setDraftDescription] = useState(store.description ?? '');
  const [draftLogoUrl, setDraftLogoUrl] = useState(store.logoUrl ?? '');
  const [draftWhatsapp, setDraftWhatsapp] = useState(store.whatsapp ?? '');
  const [draftCountry, setDraftCountry] = useState(store.country || 'Uganda');
  const [draftCity, setDraftCity] = useState(() => extractCityFallback(store));
  const [draftAddress, setDraftAddress] = useState(store.address ?? '');
  const [draftCurrency, setDraftCurrency] = useState(store.currency || 'UGX');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const copyTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!editOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit) {
        setEditOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [editOpen, savingEdit]);

  const openEditSheet = () => {
    setDraftName(store.name);
    setDraftDescription(store.description ?? '');
    setDraftLogoUrl(store.logoUrl ?? '');
    setDraftWhatsapp(store.whatsapp ?? '');
    setDraftCountry(store.country || 'Uganda');
    setDraftCity(extractCityFallback(store));
    setDraftAddress(store.address ?? '');
    setDraftCurrency(store.currency || 'UGX');
    setEditError('');
    setEditOpen(true);
  };

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !store.id) return;

    setUploadingLogo(true);
    setEditError('');
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid: user.uid,
        storeId: store.id,
        folder: 'logo',
        filePrefix: 'store-logo',
      });
      setDraftLogoUrl(uploaded.url);
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : 'Could not upload store logo. Choose a JPG, PNG, or WebP file.'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveStore = async (e: FormEvent) => {
    e.preventDefault();
    setEditError('');

    const cleanName = draftName.trim();
    if (!cleanName) {
      setEditError('Store name is required.');
      return;
    }

    const cleanWhatsapp = draftWhatsapp.trim();
    if (cleanWhatsapp.length < 5) {
      setEditError('Enter a valid WhatsApp number.');
      return;
    }

    const cleanCountry = draftCountry.trim() || 'Uganda';
    const cleanCity = draftCity.trim();
    const derivedLocation = cleanCity
      ? cleanCity.toLowerCase().includes(cleanCountry.toLowerCase())
        ? cleanCity
        : `${cleanCity}, ${cleanCountry}`
      : cleanCountry;

    setSavingEdit(true);
    try {
      await onUpdateStore({
        ...store,
        name: cleanName,
        logoText: deriveLogoText(cleanName),
        logoUrl: draftLogoUrl.trim(),
        description: draftDescription.trim(),
        whatsapp: cleanWhatsapp,
        country: cleanCountry,
        city: cleanCity,
        address: draftAddress.trim(),
        location: derivedLocation,
        currency: draftCurrency,
      });
      setEditOpen(false);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      setSavedNotice(true);
      savedTimerRef.current = window.setTimeout(() => {
        setSavedNotice(false);
        savedTimerRef.current = null;
      }, 3000);
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : 'Could not save store changes. Please try again.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const publicUrl = useMemo(() => getStorePublicUrl(store.handle), [store.handle]);
  const displayUrl = useMemo(() => getStoreDisplayPath(store.handle), [store.handle]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      setCopiedLink(true);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShareStore = async () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: store.name,
          text: store.description || `Visit ${store.name} on Tunza.store`,
          url: publicUrl,
        });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }

    try {
      await navigator.clipboard.writeText(publicUrl);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      setSharedFeedback(true);
      shareTimerRef.current = window.setTimeout(() => {
        setSharedFeedback(false);
        shareTimerRef.current = null;
      }, 2000);
    } catch {
      // Share fallback unavailable
    }
  };

  const recentActivity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];

    for (const product of products) {
      const createdMs = parseTimestampMs(product.createdAtIso || product.createdAt);
      const updatedMs = parseTimestampMs(product.updatedAt);

      if (createdMs > 0) {
        items.push({
          id: `prod-add-${product.id}`,
          title: 'Product added',
          detail: product.name,
          timestampMs: createdMs,
          timestampLabel: formatActivityTimestamp(createdMs, product.createdAt),
          kind: 'product-add',
        });
      }

      if (updatedMs > 0 && createdMs > 0 && updatedMs - createdMs > 5000) {
        items.push({
          id: `prod-upd-${product.id}`,
          title: 'Product updated',
          detail: product.name,
          timestampMs: updatedMs,
          timestampLabel: formatActivityTimestamp(updatedMs),
          kind: 'product-update',
        });
      }
    }

    const storeUpdatedMs = parseTimestampMs(store.updatedAt);
    const storeCreatedMs = parseTimestampMs(store.createdDate);
    if (storeUpdatedMs > 0 && storeUpdatedMs - storeCreatedMs > 5000) {
      items.push({
        id: 'store-updated',
        title: 'Store information updated',
        detail: store.name,
        timestampMs: storeUpdatedMs,
        timestampLabel: formatActivityTimestamp(storeUpdatedMs),
        kind: 'store-update',
      });
    } else if (storeCreatedMs > 0) {
      items.push({
        id: 'store-created',
        title: 'Store created',
        detail: store.name,
        timestampMs: storeCreatedMs,
        timestampLabel: formatActivityTimestamp(storeCreatedMs, store.createdDate),
        kind: 'store-update',
      });
    }

    for (const notif of notifications) {
      const notifMs = parseTimestampMs(notif.createdAt);
      items.push({
        id: `notif-${notif.id}`,
        title: notif.subject,
        detail: notif.body,
        timestampMs: notifMs,
        timestampLabel: formatActivityTimestamp(notifMs, notif.createdAt),
        kind: 'notification',
      });
    }

    return items
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .slice(0, 8);
  }, [notifications, products, store.createdDate, store.name, store.updatedAt]);

  const locationDisplay = [store.location, store.country]
    .filter((part, idx, arr) => {
      const clean = part?.trim();
      if (!clean) return false;
      return (
        idx ===
        arr.findIndex((other) => other?.trim().toLowerCase() === clean.toLowerCase())
      );
    })
    .join(', ');

  const cardClass =
    'bg-white border border-black/[0.06] rounded-3xl shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)]';
  const iconButtonClass =
    'inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED] transition-all active:scale-95 shrink-0';
  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#1D1D1F] bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-[#1D1D1F]/25 focus:ring-4 focus:ring-black/[0.04] rounded-2xl placeholder:text-[#86868B] transition-all focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
            My Store
          </h1>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Your storefront at a glance.
          </p>
        </div>

        <AnimatePresence>
          {savedNotice && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-xs font-medium text-emerald-700 self-start sm:self-auto"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Changes saved</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Overview Metrics: Visitors & Products */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className={`${cardClass} p-6`}>
          <p className="text-[12px] font-medium text-[#86868B]">Visitors</p>
          <p className="mt-2 text-[34px] font-semibold tracking-[-0.03em] text-[#1D1D1F] tabular-nums leading-none">
            {visitorsCount.toLocaleString()}
          </p>
          <p className="mt-2 text-[12px] text-[#6E6E73]">Total storefront visits</p>
        </div>

        <div className={`${cardClass} p-6`}>
          <p className="text-[12px] font-medium text-[#86868B]">Products</p>
          <p className="mt-2 text-[34px] font-semibold tracking-[-0.03em] text-[#1D1D1F] tabular-nums leading-none">
            {products.length.toLocaleString()}
          </p>
          <p className="mt-2 text-[12px] text-[#6E6E73]">Total listed items</p>
        </div>
      </div>

      {/* Store Information Card (View first, Edit in smooth modal sheet) */}
      <section aria-labelledby="store-info-heading" className={`${cardClass} p-6 space-y-6`}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <StoreLogo
              name={store.name}
              logoText={store.logoText}
              logoUrl={store.logoUrl}
              size="lg"
              className="!w-14 !h-14 !rounded-2xl !border-black/[0.06] !text-base shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
            />
            <div className="min-w-0 flex-1">
              <h2
                id="store-info-heading"
                className="text-[19px] font-semibold tracking-[-0.02em] text-[#1D1D1F] truncate"
              >
                {store.name}
              </h2>
              {store.businessCategory && (
                <p className="mt-0.5 text-xs font-medium text-[#86868B]">
                  {store.businessCategory}
                </p>
              )}
              <p className="mt-2 text-[14px] text-[#6E6E73] leading-relaxed max-w-2xl">
                {store.description?.trim() ||
                  'Tap Edit to add a short description so visitors know what you do or sell.'}
              </p>
            </div>
          </div>

          {/* Minimal Icon Controls: Share, Copy, View, Edit */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShareStore}
              title={sharedFeedback ? 'Link copied to share' : 'Share store'}
              aria-label="Share store"
              className={iconButtonClass}
            >
              {sharedFeedback ? (
                <Check className="w-4 h-4 text-emerald-600 stroke-[2]" />
              ) : (
                <Share2 className="w-4 h-4 stroke-[1.75]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              title={copiedLink ? 'Link copied' : 'Copy link'}
              aria-label="Copy store link"
              className={iconButtonClass}
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-emerald-600 stroke-[2]" />
              ) : (
                <Copy className="w-4 h-4 stroke-[1.75]" />
              )}
            </button>

            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="View store"
              aria-label="View store"
              className={iconButtonClass}
            >
              <ExternalLink className="w-4 h-4 stroke-[1.75]" />
            </a>

            {onCustomizeStorefront && (
              <button
                type="button"
                onClick={onCustomizeStorefront}
                title="Customize template, colors & text"
                aria-label="Customize storefront"
                className={iconButtonClass}
              >
                <Palette className="w-4 h-4 stroke-[1.75]" />
              </button>
            )}

            <button
              type="button"
              onClick={openEditSheet}
              title="Edit store info & location"
              aria-label="Edit store info"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#1D1D1F] text-white text-xs font-medium hover:opacity-88 active:scale-[0.98] transition-all shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>Edit</span>
            </button>
          </div>
        </div>

        {/* Store Details Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-5 border-t border-black/[0.06]">
          <div className="flex items-start gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-[#86868B] shrink-0 mt-0.5 stroke-[1.75]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#86868B]">Link</p>
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 text-[13px] font-medium text-[#1D1D1F] hover:underline truncate block"
              >
                {displayUrl}
              </a>
            </div>
          </div>

          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin className="w-4 h-4 text-[#86868B] shrink-0 mt-0.5 stroke-[1.75]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#86868B]">Location</p>
              <p className="mt-0.5 text-[13px] font-medium text-[#1D1D1F] truncate">
                {locationDisplay || 'Not set'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 min-w-0">
            <MessageCircle className="w-4 h-4 text-[#86868B] shrink-0 mt-0.5 stroke-[1.75]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#86868B]">WhatsApp</p>
              <p className="mt-0.5 text-[13px] font-medium text-[#1D1D1F] truncate tabular-nums">
                {store.whatsapp?.trim() || 'Not set'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 min-w-0">
            <Wallet className="w-4 h-4 text-[#86868B] shrink-0 mt-0.5 stroke-[1.75]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#86868B]">Currency</p>
              <p className="mt-0.5 text-[13px] font-medium text-[#1D1D1F]">
                {store.currency || 'UGX'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Activity */}
      <section aria-labelledby="recent-activity-heading" className={`${cardClass} p-6`}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2
            id="recent-activity-heading"
            className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F]"
          >
            Recent Activity
          </h2>
          <span className="text-xs text-[#86868B]">Latest updates</span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl bg-[#F5F5F7]/70">
            <Clock className="w-5 h-5 text-[#86868B] mx-auto mb-2.5 stroke-[1.6]" />
            <p className="text-sm font-medium text-[#1D1D1F]">No activity yet</p>
            <p className="mt-1 text-xs text-[#6E6E73] max-w-sm mx-auto">
              Updates from adding products and editing your store appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.05]">
            {recentActivity.map((item) => {
              const Icon =
                item.kind === 'product-add' || item.kind === 'product-update'
                  ? Package
                  : item.kind === 'notification'
                    ? Bell
                    : Store;

              return (
                <li
                  key={item.id}
                  className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#1D1D1F] stroke-[1.75]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#1D1D1F] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#6E6E73] truncate mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-[#86868B] whitespace-nowrap shrink-0 tabular-nums pt-0.5">
                    {item.timestampLabel}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Edit Store Sheet (Profile + Location combined cleanly) */}
      <AnimatePresence>
        {editOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-store-sheet-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[6px]"
              onClick={() => {
                if (!savingEdit) setEditOpen(false);
              }}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-lg max-h-[88dvh] overflow-y-auto bg-white border border-black/[0.08] rounded-3xl p-6 shadow-[0_24px_64px_rgba(0,0,0,0.16)]"
            >
              <div className="flex items-center justify-between gap-3 mb-5">
                <div>
                  <h2
                    id="edit-store-sheet-title"
                    className="text-[19px] font-semibold tracking-[-0.02em] text-[#1D1D1F]"
                  >
                    Edit Store
                  </h2>
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    Update your details, contact, and location.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditOpen(false)}
                  aria-label="Close edit sheet"
                  className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {editError && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/70 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <form onSubmit={handleSaveStore} className="space-y-4">
                {/* Logo row */}
                <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#F5F5F7]/70">
                  <StoreLogo
                    name={draftName || store.name}
                    logoText={deriveLogoText(draftName || store.name)}
                    logoUrl={draftLogoUrl}
                    size="lg"
                    className="!w-14 !h-14 !rounded-2xl !border-black/[0.06] shrink-0"
                  />
                  <div className="space-y-1.5">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium bg-white border border-black/[0.08] text-[#1D1D1F] rounded-full hover:bg-[#F5F5F7] transition-colors disabled:opacity-50"
                      >
                        {uploadingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingLogo ? 'Uploading...' : 'Change logo'}</span>
                      </button>
                      {draftLogoUrl && (
                        <button
                          type="button"
                          disabled={uploadingLogo}
                          onClick={() => setDraftLogoUrl('')}
                          className="text-xs font-medium text-red-600 hover:opacity-75 px-1.5"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#86868B]">
                      PNG, JPG, or WebP square image.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="edit-store-name"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Store name
                    </label>
                    <input
                      id="edit-store-name"
                      type="text"
                      required
                      maxLength={120}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-store-whatsapp"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      WhatsApp number
                    </label>
                    <input
                      id="edit-store-whatsapp"
                      type="tel"
                      required
                      maxLength={32}
                      value={draftWhatsapp}
                      onChange={(e) => setDraftWhatsapp(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-store-desc"
                    className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-store-desc"
                    rows={3}
                    maxLength={600}
                    value={draftDescription}
                    onChange={(e) => setDraftDescription(e.target.value)}
                    placeholder="What do you do or sell?"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label
                      htmlFor="edit-store-country"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Country
                    </label>
                    <select
                      id="edit-store-country"
                      value={draftCountry}
                      onChange={(e) => setDraftCountry(e.target.value)}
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
                    <label
                      htmlFor="edit-store-city"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      City / Location
                    </label>
                    <input
                      id="edit-store-city"
                      type="text"
                      maxLength={80}
                      value={draftCity}
                      onChange={(e) => setDraftCity(e.target.value)}
                      placeholder="e.g. Kampala or Online"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="edit-store-address"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Address (optional)
                    </label>
                    <input
                      id="edit-store-address"
                      type="text"
                      maxLength={200}
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      placeholder="Street or landmark"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-store-currency"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Currency
                    </label>
                    <select
                      id="edit-store-currency"
                      value={draftCurrency}
                      onChange={(e) => setDraftCurrency(e.target.value)}
                      className={inputClass}
                    >
                      {STORE_CURRENCIES.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {cur.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => setEditOpen(false)}
                    className="min-h-[42px] px-5 py-2 text-sm font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit || uploadingLogo}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 transition-opacity disabled:opacity-60"
                  >
                    {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
