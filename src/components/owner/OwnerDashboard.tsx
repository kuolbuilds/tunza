import { useEffect, useMemo, useState, FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { User } from 'firebase/auth';
import {
  Package,
  Store,
  Settings,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  X,
  Check,
  LogOut,
  ShieldCheck,
  Flag,
  Loader2,
  UserCheck,
  Bell,
  MessageCircle,
  Share2,
  Mail,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import {
  OwnerAccount,
  Product,
  StoreNotificationRecord,
  StoreProfile,
  VisitorSeries,
} from '../../types/tunza';
import {
  EMPTY_VISITOR_SERIES,
  formatPrice,
} from '../../data/mockData';
import {
  sendOwnerTestNotification,
  submitSafetyReport,
} from '../../lib/tunzaFirestore';
import { getStorePublicUrl } from '../../utils/storage';
import { ProductImage } from '../common/ProductImage';
import { StoreLogo } from '../common/StoreLogo';
import { ProductsEmptyState } from './ProductsEmptyState';
import { ProductFormModal } from './ProductFormModal';
import { MyStoreSection } from './MyStoreSection';
import { ReportSentConfirmation } from '../common/ReportSentConfirmation';

export type OwnerTab = 'store' | 'products' | 'settings';
type SettingsSubTab = 'account' | 'alerts' | 'safety' | 'report';
type ProductSortMode = 'newest' | 'most-viewed' | 'price-asc' | 'price-desc';

const SETTINGS_SUB_TABS: {
  id: SettingsSubTab;
  label: string;
  icon: typeof UserCheck;
}[] = [
  { id: 'account', label: 'Account', icon: UserCheck },
  { id: 'alerts', label: 'Notifications', icon: Bell },
  { id: 'safety', label: 'Privacy', icon: ShieldCheck },
  { id: 'report', label: 'Support', icon: Flag },
];

interface OwnerDashboardProps {
  user: User;
  store: StoreProfile;
  account: OwnerAccount;
  products: Product[];
  visitorsCount: number;
  visitorSeries?: VisitorSeries;
  notifications: StoreNotificationRecord[];
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
  onUpdateAccount: (next: OwnerAccount) => Promise<void> | void;
  onAddProduct: (
    data: Omit<Product, 'id' | 'views' | 'createdAt'>
  ) => Promise<void> | void;
  onUpdateProduct: (
    id: string,
    data: Omit<Product, 'id' | 'views' | 'createdAt'>
  ) => Promise<void> | void;
  onDeleteProduct: (id: string) => Promise<void> | void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: OwnerTab; label: string; icon: typeof Store }[] = [
  { id: 'store', label: 'My Store', icon: Store },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const OWNER_REPORT_REASONS = [
  'Store display or technical issue',
  'Domain or store link question',
  'Suspicious activity or impersonation',
  'Spam or unwanted messages',
  'Other',
];

export function OwnerDashboard({
  user,
  store,
  account,
  products,
  visitorsCount,
  visitorSeries: _visitorSeries = EMPTY_VISITOR_SERIES,
  notifications,
  onUpdateStore,
  onUpdateAccount,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onSignOut,
}: OwnerDashboardProps) {
  const [activeTab, setActiveTab] = useState<OwnerTab>('store');
  const [settingsSubTab, setSettingsSubTab] =
    useState<SettingsSubTab>('account');
  const [mobileShareCopied, setMobileShareCopied] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<ProductSortMode>('newest');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productError, setProductError] = useState('');

  // Settings: Account
  const [accountDraft, setAccountDraft] = useState<OwnerAccount>(account);
  const [isEditingAccount, setIsEditingAccount] = useState(false);
  const [accountPhotoFailed, setAccountPhotoFailed] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  // Settings: Notifications
  const [sendingTestAlert, setSendingTestAlert] = useState(false);
  const [testAlertNotice, setTestAlertNotice] = useState('');
  const [testAlertError, setTestAlertError] = useState('');

  // Settings: Privacy
  const [showWhatsappPublicly, setShowWhatsappPublicly] = useState(
    store.showWhatsappPublicly !== false
  );
  const [allowCustomerReports, setAllowCustomerReports] = useState(
    store.allowCustomerReports !== false
  );
  const [savingSafety, setSavingSafety] = useState(false);
  const [safetySaved, setSafetySaved] = useState(false);
  const [safetyError, setSafetyError] = useState('');

  // Settings: Support
  const [reportReason, setReportReason] = useState(OWNER_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    setAccountDraft(account);
  }, [account]);

  useEffect(() => {
    setShowWhatsappPublicly(store.showWhatsappPublicly !== false);
    setAllowCustomerReports(store.allowCustomerReports !== false);
  }, [store.showWhatsappPublicly, store.allowCustomerReports]);

  useEffect(() => {
    setModalOpen(false);
    setEditingProduct(null);
    setConfirmDeleteId(null);
    setDeletingId(null);
    setSearchQuery('');
    setProductError('');
    setTestAlertNotice('');
    setTestAlertError('');
    setSafetySaved(false);
    setSafetyError('');
    setReportSent(false);
    setReportError('');
    setSettingsSaved(false);
    setSettingsError('');
    setIsEditingAccount(false);
    setAccountPhotoFailed(false);
  }, [store.id, user.uid, user.photoURL]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.variants.some((v) => v.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortMode === 'most-viewed') return b.views - a.views;
      if (sortMode === 'price-asc') return a.price - b.price;
      if (sortMode === 'price-desc') return b.price - a.price;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [products, searchQuery, sortMode]);

  const handleOpenAdd = () => {
    setProductError('');
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setProductError('');
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleSaveProduct = async (
    data: Omit<Product, 'id' | 'views' | 'createdAt'> & { id?: string }
  ) => {
    const { id, ...rest } = data;
    if (id) {
      await onUpdateProduct(id, rest);
    } else {
      await onAddProduct(rest);
    }
  };

  const handleDeleteProductClick = async (id: string) => {
    setProductError('');
    setDeletingId(id);
    try {
      await onDeleteProduct(id);
      setConfirmDeleteId(null);
    } catch (err) {
      let msg = 'Could not remove product.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setProductError(msg);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    if (!accountDraft.name.trim()) {
      setSettingsError('Enter your name.');
      return;
    }

    setSavingAccount(true);
    try {
      await onUpdateAccount({
        ...accountDraft,
        name: accountDraft.name.trim(),
      });
      setIsEditingAccount(false);
      setSettingsSaved(true);
      window.setTimeout(() => setSettingsSaved(false), 2500);
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save account details.'
      );
    } finally {
      setSavingAccount(false);
    }
  };

  const handleSendTestAlert = async () => {
    if (!store.id) return;
    setTestAlertError('');
    setTestAlertNotice('');
    setSendingTestAlert(true);
    try {
      await sendOwnerTestNotification(
        store.id,
        user.uid,
        store.name,
        store.email || account.email || user.email || ''
      );
      setTestAlertNotice('Test notice added below.');
    } catch (err) {
      setTestAlertError(
        err instanceof Error ? err.message : 'Could not add test notice.'
      );
    } finally {
      setSendingTestAlert(false);
    }
  };

  const handleSaveSafety = async (e: FormEvent) => {
    e.preventDefault();
    setSafetyError('');
    setSavingSafety(true);
    try {
      await onUpdateStore({
        ...store,
        showWhatsappPublicly,
        allowCustomerReports,
      });
      setSafetySaved(true);
      window.setTimeout(() => setSafetySaved(false), 2400);
    } catch (err) {
      let msg = 'Could not save privacy settings.';
      if (err instanceof Error) {
        const raw = err.message.trim();
        if (raw.startsWith('{')) {
          try {
            const parsed = JSON.parse(raw) as { error?: string };
            if (parsed.error?.toLowerCase().includes('permission')) {
              msg =
                'You do not have permission to save this change. Refresh the page and confirm you are signed in as the store owner.';
            } else if (parsed.error) {
              msg = parsed.error;
            }
          } catch {
            msg = raw || msg;
          }
        } else if (raw) {
          msg = raw;
        }
      }
      setSafetyError(msg);
    } finally {
      setSavingSafety(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError('');

    if (!reportDetails.trim()) {
      setReportError('Please describe your question or issue.');
      return;
    }

    setSubmittingReport(true);
    try {
      await submitSafetyReport({
        user,
        storeId: store.id,
        storeName: store.name,
        reason: reportReason,
        details: reportDetails.trim(),
        submittedBy: account.name || store.ownerName || 'Store Owner',
      });
      setReportDetails('');
      setReportSent(true);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Could not send message.'
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'My Store';
  const liveStoreUrl = getStorePublicUrl(store.handle);
  const googleProvider = user.providerData.find(
    (p) => p.providerId === 'google.com'
  );
  const signedInWithGoogle = Boolean(googleProvider);
  const accountName =
    googleProvider?.displayName?.trim() ||
    user.displayName?.trim() ||
    account.name?.trim() ||
    store.ownerName?.trim() ||
    'Store Owner';
  const accountEmail =
    googleProvider?.email?.trim() ||
    user.email?.trim() ||
    account.email?.trim() ||
    '';
  const accountPhotoUrl = googleProvider?.photoURL || user.photoURL || '';
  const accountInitials = (accountName || accountEmail || 'O')
    .trim()
    .slice(0, 2)
    .toUpperCase();
  const memberSince = user.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  const handleMobileShareStore = async () => {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: store.name || 'Tunza.shop Store',
          text: store.description || `View products from ${store.name}`,
          url: liveStoreUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(liveStoreUrl);
      } else {
        const helper = document.createElement('textarea');
        helper.value = liveStoreUrl;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setMobileShareCopied(true);
      window.setTimeout(() => setMobileShareCopied(false), 2200);
    } catch {
      setActiveTab('store');
    }
  };

  const inputClass =
    'w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[15px] bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31] focus:bg-white dark:focus:bg-[#111114] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors text-[#111111] dark:text-[#FAFAFA]';

  return (
    <div className="min-h-screen flex bg-[#F7F7F8] dark:bg-[#09090B] text-[#111111] dark:text-[#FAFAFA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] shrink-0 bg-white dark:bg-[#111113] border-r border-[#E5E5E7] dark:border-[#242429] sticky top-0 h-screen">
        <div className="h-[72px] px-6 flex items-center gap-3.5 border-b border-[#E5E5E5] dark:border-[#262626]">
          <StoreLogo
            name={store.name}
            logoText={store.logoText}
            logoUrl={store.logoUrl}
            size="md"
          />
          <div className="min-w-0">
            <span className="block text-base font-semibold tracking-[-0.015em] truncate">
              {store.name}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5" aria-label="Store owner navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                }}
                className={`w-full min-h-[46px] flex items-center justify-between gap-3 px-4 py-3 text-[15px] rounded-xl transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                    : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] stroke-[1.75] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'products' && products.length > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'opacity-80' : 'text-[#737373]'
                    }`}
                  >
                    {products.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E5E5] dark:border-[#262626] space-y-2.5">
          <a
            href={liveStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 text-sm font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
          >
            <span className="truncate">View storefront</span>
            <ExternalLink className="w-4 h-4 shrink-0 text-[#666666] dark:text-[#A3A3A3]" />
          </a>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#666666] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Header */}
        <header className="hidden lg:flex h-[68px] px-10 bg-white/95 dark:bg-[#111113]/95 backdrop-blur border-b border-[#E5E5E7] dark:border-[#242429] items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg font-semibold tracking-[-0.02em] truncate">
              {activeNavLabel}
            </span>
          </div>

          {activeTab !== 'products' && (
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={handleOpenAdd}
                className="min-h-[40px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add product</span>
              </button>
            </div>
          )}
        </header>

        {/* Mobile Top Bar & Underline Tabs (Shop Icon + Name | Share & Settings Icons | My Store & Products) */}
        <header className="lg:hidden sticky top-0 z-20 bg-[#F7F7F8]/95 dark:bg-[#09090B]/95 backdrop-blur-md">
          <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <StoreLogo
                name={store.name}
                logoText={store.logoText}
                logoUrl={store.logoUrl}
                size="sm"
                className="w-9 h-9 rounded-xl shrink-0"
              />
              <span className="text-[19px] font-semibold tracking-[-0.025em] text-[#111111] dark:text-[#FAFAFA] truncate">
                {store.name || 'My Shop'}
              </span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleMobileShareStore}
                aria-label="Share store"
                title={mobileShareCopied ? 'Link copied' : 'Share store'}
                className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                {mobileShareCopied ? (
                  <Check className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
                ) : (
                  <Share2 className="w-5 h-5 stroke-[1.75]" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveTab(activeTab === 'settings' ? 'store' : 'settings')
                }
                aria-label="Settings"
                title="Settings"
                aria-pressed={activeTab === 'settings'}
                className={`w-11 h-11 inline-flex items-center justify-center rounded-xl transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Settings className="w-5 h-5 stroke-[1.75]" />
              </button>
            </div>
          </div>

          <nav
            aria-label="Mobile dashboard navigation"
            className="grid grid-cols-2 border-b border-[#E5E5E7] dark:border-[#242429]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className={`min-h-[44px] flex items-center justify-center text-sm border-b-2 -mb-px transition-colors whitespace-nowrap ${
                activeTab === 'store'
                  ? 'border-[#111111] dark:border-[#FAFAFA] text-[#111111] dark:text-[#FAFAFA] font-semibold'
                  : 'border-transparent text-[#71717A] dark:text-[#A1A1AA] font-medium hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              My Store
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`min-h-[44px] flex items-center justify-center text-sm border-b-2 -mb-px transition-colors whitespace-nowrap ${
                activeTab === 'products'
                  ? 'border-[#111111] dark:border-[#FAFAFA] text-[#111111] dark:text-[#FAFAFA] font-semibold'
                  : 'border-transparent text-[#71717A] dark:text-[#A1A1AA] font-medium hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              Products
            </button>
          </nav>
        </header>

        <main className="flex-1 px-4 py-5 sm:p-8 lg:p-10 max-w-6xl w-full mx-auto space-y-6 sm:space-y-8 pb-24 lg:pb-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              {/* MY STORE (Main Screen) */}
              {activeTab === 'store' && (
                <MyStoreSection
                  store={store}
                  visitorsCount={visitorsCount}
                  productsCount={products.length}
                  onOpenProducts={() => setActiveTab('products')}
                  onUpdateStore={onUpdateStore}
                />
              )}

              {/* PRODUCTS (Inventory Page) */}
              {activeTab === 'products' && (
                <div className="space-y-5">
                  {productError && (
                    <div className="px-5 py-3.5 text-sm bg-white dark:bg-[#131316] border border-[#111111] dark:border-[#FAFAFA] rounded-2xl">
                      {productError}
                    </div>
                  )}

                  {/* Inventory Page Header */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#111111] dark:text-[#FAFAFA]">
                        Products
                      </h1>
                      <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
                        {products.length.toLocaleString('en-US')}{' '}
                        {products.length === 1 ? 'item' : 'items'} in catalog
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="min-h-[42px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4 stroke-[2]" />
                      <span>Add product</span>
                    </button>
                  </div>

                  {products.length === 0 ? (
                    <ProductsEmptyState
                      onAddProduct={handleOpenAdd}
                      hasActiveFilters={false}
                      onResetFilters={() => setSearchQuery('')}
                    />
                  ) : (
                    <section className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden">
                      {/* Search & Sort Toolbar */}
                      <div className="p-4 sm:px-6 sm:py-4 border-b border-[#E5E5E7] dark:border-[#242429] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="relative flex-1 sm:max-w-sm">
                          <Search className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search products..."
                            className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31] focus:bg-white dark:focus:bg-[#111114] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Clear search"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] sm:hidden tabular-nums">
                            {filteredProducts.length.toLocaleString('en-US')}{' '}
                            shown
                          </span>
                          <select
                            id="product-sort-select"
                            aria-label="Sort products"
                            value={sortMode}
                            onChange={(e) =>
                              setSortMode(e.target.value as ProductSortMode)
                            }
                            className="min-h-[42px] px-3.5 py-2 text-sm font-medium bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31] rounded-xl text-[#111111] dark:text-[#FAFAFA] focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA] transition-colors"
                          >
                            <option value="newest">Newest</option>
                            <option value="most-viewed">Most viewed</option>
                            <option value="price-asc">Price: low to high</option>
                            <option value="price-desc">Price: high to low</option>
                          </select>
                        </div>
                      </div>

                      {filteredProducts.length === 0 ? (
                        <div className="px-6 py-14 text-center space-y-3">
                          <p className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                            No matching products
                          </p>
                          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                            No items matched "{searchQuery}".
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="min-h-[40px] inline-flex items-center px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2B2B31] rounded-xl hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors"
                          >
                            Clear search
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Desktop Inventory Table Header */}
                          <div className="hidden md:grid md:grid-cols-12 items-center gap-4 px-6 py-3 border-b border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                            <div className="col-span-5">Product</div>
                            <div className="col-span-3">Options</div>
                            <div className="col-span-1 text-right">Views</div>
                            <div className="col-span-2 text-right">Price</div>
                            <div className="col-span-1 text-right">Actions</div>
                          </div>

                          {/* Inventory Rows */}
                          <div className="divide-y divide-[#E5E5E7]/80 dark:divide-[#242429]">
                            {filteredProducts.map((product) => {
                              const isConfirming = confirmDeleteId === product.id;
                              const isDeleting = deletingId === product.id;
                              const optionList = product.variants.filter(
                                (v) => v && v.toLowerCase() !== 'standard'
                              );
                              const optionsText =
                                optionList.length > 0
                                  ? optionList.join(', ')
                                  : 'Standard';

                              return (
                                <div
                                  key={product.id}
                                  className="px-4 sm:px-6 py-3.5 hover:bg-[#FAFAFB]/80 dark:hover:bg-[#17171B]/60 transition-colors"
                                >
                                  {/* Desktop Table Row */}
                                  <div className="hidden md:grid md:grid-cols-12 md:items-center gap-4">
                                    <div className="col-span-5 flex items-center gap-3.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEdit(product)}
                                        aria-label={`Edit ${product.name}`}
                                        className="w-12 h-12 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#242429] overflow-hidden shrink-0"
                                      >
                                        <ProductImage
                                          src={product.image}
                                          alt={product.name}
                                          className="w-full h-full object-cover"
                                        />
                                      </button>
                                      <div className="min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEdit(product)}
                                          className="text-left text-[15px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#FAFAFA] truncate block max-w-full hover:underline underline-offset-4"
                                        >
                                          {product.name}
                                        </button>
                                        <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] truncate mt-0.5">
                                          {product.description || 'No description'}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="col-span-3 text-sm text-[#71717A] dark:text-[#A1A1AA] truncate">
                                      {optionsText}
                                    </div>

                                    <div className="col-span-1 text-right text-sm text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                                      {product.views.toLocaleString('en-US')}
                                    </div>

                                    <div className="col-span-2 text-right text-[15px] font-semibold tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                                      {formatPrice(product.price, store.currency)}
                                    </div>

                                    <div className="col-span-1 flex items-center justify-end gap-1">
                                      {isConfirming ? (
                                        <>
                                          <button
                                            type="button"
                                            disabled={isDeleting}
                                            onClick={() =>
                                              handleDeleteProductClick(product.id)
                                            }
                                            className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-lg"
                                          >
                                            {isDeleting ? '...' : 'Remove'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isDeleting}
                                            onClick={() =>
                                              setConfirmDeleteId(null)
                                            }
                                            className="min-h-[32px] px-2 py-1 text-xs text-[#71717A]"
                                          >
                                            Cancel
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleOpenEdit(product)
                                            }
                                            aria-label={`Edit ${product.name}`}
                                            title="Edit product"
                                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#E5E5E7] dark:border-[#2A2A30] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors"
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmDeleteId(product.id)
                                            }
                                            aria-label={`Delete ${product.name}`}
                                            title="Delete product"
                                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] dark:text-[#A1A1AA] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1517] transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  {/* Mobile Compact Inventory Row */}
                                  <div className="md:hidden flex items-start gap-3.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(product)}
                                      aria-label={`Edit ${product.name}`}
                                      className="w-16 h-16 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#242429] overflow-hidden shrink-0"
                                    >
                                      <ProductImage
                                        src={product.image}
                                        alt={product.name}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>

                                    <div className="flex-1 min-w-0 space-y-1.5">
                                      <div className="flex items-start justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleOpenEdit(product)
                                          }
                                          className="text-left text-[15px] font-semibold tracking-[-0.015em] text-[#111111] dark:text-[#FAFAFA] truncate"
                                        >
                                          {product.name}
                                        </button>
                                        <span className="text-sm font-semibold tabular-nums text-[#111111] dark:text-[#FAFAFA] shrink-0">
                                          {formatPrice(
                                            product.price,
                                            store.currency
                                          )}
                                        </span>
                                      </div>

                                      <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] truncate tabular-nums">
                                        {optionsText}
                                        <span aria-hidden="true"> · </span>
                                        {product.views.toLocaleString('en-US')}{' '}
                                        {product.views === 1 ? 'view' : 'views'}
                                      </p>

                                      <div className="flex items-center justify-end gap-1.5 pt-1">
                                        {isConfirming ? (
                                          <>
                                            <button
                                              type="button"
                                              disabled={isDeleting}
                                              onClick={() =>
                                                setConfirmDeleteId(null)
                                              }
                                              className="min-h-[32px] px-2.5 py-1 text-xs font-medium border border-[#E5E5E7] dark:border-[#2B2B31] rounded-lg"
                                            >
                                              Cancel
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isDeleting}
                                              onClick={() =>
                                                handleDeleteProductClick(
                                                  product.id
                                                )
                                              }
                                              className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-lg"
                                            >
                                              {isDeleting && (
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                              )}
                                              <span>Remove</span>
                                            </button>
                                          </>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleOpenEdit(product)
                                              }
                                              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium border border-[#E5E5E7] dark:border-[#2B2B31] rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21]"
                                            >
                                              <Pencil className="w-3 h-3" />
                                              <span>Edit</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setConfirmDeleteId(product.id)
                                              }
                                              aria-label={`Delete ${product.name}`}
                                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] dark:text-[#A1A1AA] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Inventory Footer Summary */}
                          <div className="px-4 sm:px-6 py-3 bg-[#FAFAFB] dark:bg-[#101013] border-t border-[#E5E5E7] dark:border-[#242429] flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                            <span>
                              Showing{' '}
                              {filteredProducts.length.toLocaleString('en-US')}{' '}
                              of {products.length.toLocaleString('en-US')}{' '}
                              {products.length === 1 ? 'product' : 'products'}
                            </span>
                            <span>
                              {store.published
                                ? 'Live on storefront'
                                : 'Storefront draft'}
                            </span>
                          </div>
                        </>
                      )}
                    </section>
                  )}
                </div>
              )}

              {/* SETTINGS (Small Left Sidebar + Content Panel) */}
              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 md:grid-cols-[216px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
                  {/* Small Settings Sidebar */}
                  <aside className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl p-2 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_10px_28px_rgba(0,0,0,0.035)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_14px_36px_rgba(0,0,0,0.3)] md:sticky md:top-24">
                    <nav
                      className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-1 gap-1"
                      aria-label="Settings sections"
                    >
                      {SETTINGS_SUB_TABS.map((tab) => {
                        const Icon = tab.icon;
                        const active = settingsSubTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSettingsSubTab(tab.id)}
                            className={`min-h-[42px] w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm rounded-xl transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                                : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F4F4F5] dark:hover:bg-[#1B1B1F]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="truncate">{tab.label}</span>
                            </span>
                            {tab.id === 'alerts' && notifications.length > 0 && (
                              <span
                                className={`text-xs font-mono tabular-nums ${
                                  active
                                    ? 'opacity-80'
                                    : 'text-[#71717A] dark:text-[#A1A1AA]'
                                }`}
                              >
                                {notifications.length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </nav>
                  </aside>

                  <div className="min-w-0 space-y-6">
                  {/* 1. Account */}
                  {settingsSubTab === 'account' && (
                    <div className="space-y-6">
                      <section className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden">
                        <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-4">
                          <div>
                            <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                              {signedInWithGoogle ? 'Google Account' : 'Account'}
                            </h2>
                            <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                              {signedInWithGoogle
                                ? 'Profile information synced from your Google Account.'
                                : 'Your signed-in account details for this store.'}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {settingsSaved && (
                              <span className="text-sm font-medium text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5">
                                <Check className="w-4 h-4" />
                                <span>Saved</span>
                              </span>
                            )}

                            {signedInWithGoogle ? (
                              user.emailVerified && (
                                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#15803D] dark:text-[#4ADE80]">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Verified</span>
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSettingsError('');
                                  setAccountDraft(account);
                                  setIsEditingAccount((prev) => !prev);
                                }}
                                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>{isEditingAccount ? 'Cancel' : 'Edit'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Google / Owner Profile Summary */}
                        <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7]/80 dark:border-[#242429] bg-[#FAFAFB]/80 dark:bg-[#101013] flex items-center gap-4 sm:gap-5">
                          {accountPhotoUrl && !accountPhotoFailed ? (
                            <img
                              src={accountPhotoUrl}
                              alt={accountName}
                              referrerPolicy="no-referrer"
                              onError={() => setAccountPhotoFailed(true)}
                              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#111111] dark:bg-[#FAFAFA] text-white dark:text-[#111111] font-semibold text-base sm:text-lg flex items-center justify-center shrink-0">
                              {accountInitials}
                            </div>
                          )}

                          <div className="min-w-0 space-y-0.5">
                            <p className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#FAFAFA] truncate">
                              {accountName}
                            </p>
                            <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] truncate">
                              {accountEmail || 'No email available'}
                            </p>
                            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] pt-0.5">
                              {signedInWithGoogle && (
                                <svg
                                  className="w-3.5 h-3.5 shrink-0"
                                  viewBox="0 0 24 24"
                                  aria-hidden="true"
                                >
                                  <path
                                    fill="#4285F4"
                                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                                  />
                                  <path
                                    fill="#34A853"
                                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                                  />
                                  <path
                                    fill="#FBBC05"
                                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                                  />
                                  <path
                                    fill="#EA4335"
                                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                                  />
                                </svg>
                              )}
                              <span>
                                {signedInWithGoogle
                                  ? 'Signed in with Google'
                                  : 'Signed in with Email & Password'}
                              </span>
                            </p>
                          </div>
                        </div>

                        {!signedInWithGoogle && isEditingAccount ? (
                          <form onSubmit={handleSaveSettings}>
                            <div className="p-6 sm:p-8 space-y-5">
                              {settingsError && (
                                <div className="px-4 py-3 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                                  {settingsError}
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <div>
                                  <label
                                    htmlFor="settings-owner-name"
                                    className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                                  >
                                    Full name
                                  </label>
                                  <input
                                    id="settings-owner-name"
                                    type="text"
                                    value={accountDraft.name}
                                    onChange={(e) =>
                                      setAccountDraft({
                                        ...accountDraft,
                                        name: e.target.value,
                                      })
                                    }
                                    placeholder="Your full name"
                                    className={inputClass}
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor="settings-owner-email"
                                    className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                                  >
                                    Email address
                                  </label>
                                  <input
                                    id="settings-owner-email"
                                    type="email"
                                    value={accountDraft.email}
                                    disabled
                                    className={`${inputClass} opacity-65 cursor-not-allowed`}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="px-6 sm:px-8 py-4 border-t border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] flex items-center justify-end gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setAccountDraft(account);
                                  setSettingsError('');
                                  setIsEditingAccount(false);
                                }}
                                className="min-h-[42px] px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingAccount}
                                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-60"
                              >
                                {savingAccount && (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                )}
                                <span>
                                  {savingAccount ? 'Saving...' : 'Save changes'}
                                </span>
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="px-6 sm:px-8 py-2 divide-y divide-[#E5E5E7]/80 dark:divide-[#242429]">
                              <div className="py-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                  <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                                    <UserCheck className="w-4 h-4" />
                                  </span>
                                  <span>Full name</span>
                                </div>
                                <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA] truncate">
                                  {accountName}
                                </span>
                              </div>

                              <div className="py-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                  <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                                    <Mail className="w-4 h-4" />
                                  </span>
                                  <span>Email address</span>
                                </div>
                                <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA] truncate">
                                  {accountEmail || 'Not set'}
                                </span>
                              </div>

                              <div className="py-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                  <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                                    <ShieldCheck className="w-4 h-4" />
                                  </span>
                                  <span>Sign-in method</span>
                                </div>
                                <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA]">
                                  {signedInWithGoogle ? 'Google' : 'Email & Password'}
                                </span>
                              </div>

                              <div className="py-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                  <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                                    <CheckCircle2 className="w-4 h-4" />
                                  </span>
                                  <span>Email status</span>
                                </div>
                                <span
                                  className={`text-sm sm:text-[15px] font-medium text-right ${
                                    user.emailVerified
                                      ? 'text-[#15803D] dark:text-[#4ADE80]'
                                      : 'text-[#71717A] dark:text-[#A1A1AA]'
                                  }`}
                                >
                                  {user.emailVerified ? 'Verified' : 'Unverified'}
                                </span>
                              </div>

                              {memberSince && (
                                <div className="py-4 flex items-center justify-between gap-4">
                                  <div className="flex items-center gap-3.5 text-sm text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                    <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0">
                                      <Calendar className="w-4 h-4" />
                                    </span>
                                    <span>Member since</span>
                                  </div>
                                  <span className="text-sm sm:text-[15px] font-medium text-right text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                                    {memberSince}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="px-6 sm:px-8 py-4 border-t border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA]">
                                {signedInWithGoogle
                                  ? 'Name, profile photo, and security are managed through Google.'
                                  : 'You sign in with your email address and password.'}
                              </span>

                              {signedInWithGoogle && (
                                <a
                                  href="https://myaccount.google.com/"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-4 whitespace-nowrap"
                                >
                                  <span>Manage Google Account</span>
                                  <ExternalLink className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA]" />
                                </a>
                              )}
                            </div>
                          </>
                        )}
                      </section>

                      {/* Session Card */}
                      <section className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] p-6 sm:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="text-base font-semibold tracking-[-0.015em]">
                            Sign out
                          </h3>
                          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                            End your current session on this browser.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onSignOut}
                          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors shrink-0 self-start sm:self-auto"
                        >
                          <LogOut className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                          <span>Sign out</span>
                        </button>
                      </section>
                    </div>
                  )}

                  {/* 2. Notifications */}
                  {settingsSubTab === 'alerts' && (
                    <section className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden">
                      <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                            Notifications
                          </h2>
                          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                            Store updates and replies from support appear here.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={sendingTestAlert}
                          onClick={handleSendTestAlert}
                          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors disabled:opacity-60 whitespace-nowrap self-start sm:self-auto"
                        >
                          {sendingTestAlert && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          <span>Send test notice</span>
                        </button>
                      </div>

                      <div className="p-6 sm:p-8 space-y-5">
                        {testAlertNotice && (
                          <div className="px-4 py-3 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7] dark:border-[#2B2B31] rounded-xl flex items-center gap-2">
                            <Check className="w-4 h-4 shrink-0" />
                            <span>{testAlertNotice}</span>
                          </div>
                        )}

                        {testAlertError && (
                          <div className="px-4 py-3 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                            {testAlertError}
                          </div>
                        )}

                        {notifications.length === 0 ? (
                          <div className="py-12 flex flex-col items-center text-center">
                            <div className="w-12 h-12 rounded-2xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center mb-4 text-[#71717A] dark:text-[#A1A1AA]">
                              <Bell className="w-5 h-5" />
                            </div>
                            <p className="text-base font-medium text-[#111111] dark:text-[#FAFAFA]">
                              No notifications yet
                            </p>
                            <p className="mt-1 text-sm text-[#71717A] dark:text-[#A1A1AA] max-w-sm">
                              Store activity updates and replies from Tunza.shop support will appear here.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-[#E5E5E7]/80 dark:divide-[#242429]">
                            {notifications.map((notif) => (
                              <div
                                key={notif.id}
                                className="py-4 first:pt-0 last:pb-0 flex items-start gap-4"
                              >
                                <div className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0 text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                                  <Bell className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm sm:text-[15px] font-semibold truncate text-[#111111] dark:text-[#FAFAFA]">
                                      {notif.subject}
                                    </p>
                                    <span className="text-xs font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                                      {notif.createdAt
                                        ? notif.createdAt.slice(0, 10)
                                        : ''}
                                    </span>
                                  </div>
                                  {notif.body && (
                                    <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
                                      {notif.body}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  {/* 3. Privacy */}
                  {settingsSubTab === 'safety' && (
                    <form
                      onSubmit={handleSaveSafety}
                      className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden"
                    >
                      <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-4">
                        <div>
                          <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                            Storefront privacy
                          </h2>
                          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                            Control what contact information and options are shown to visitors.
                          </p>
                        </div>
                        {safetySaved && (
                          <span className="text-sm font-medium text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5 shrink-0">
                            <Check className="w-4 h-4" />
                            <span>Saved</span>
                          </span>
                        )}
                      </div>

                      <div className="p-6 sm:p-8 space-y-6">
                        {safetyError && (
                          <div className="px-4 py-3 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                            {safetyError}
                          </div>
                        )}

                        <div className="divide-y divide-[#E5E5E7]/80 dark:divide-[#242429]">
                          <div className="pb-5 flex items-start justify-between gap-6">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0 text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                                <MessageCircle className="w-4 h-4" />
                              </span>
                              <div>
                                <p className="text-sm sm:text-[15px] font-semibold text-[#111111] dark:text-[#FAFAFA]">
                                  Show WhatsApp number publicly
                                </p>
                                <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                                  Display your phone digits in the storefront footer, or keep digits hidden while WhatsApp order buttons stay active.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={showWhatsappPublicly}
                              aria-label="Show WhatsApp number publicly"
                              onClick={() =>
                                setShowWhatsappPublicly((prev) => !prev)
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors mt-0.5 ${
                                showWhatsappPublicly
                                  ? 'bg-[#111111] dark:bg-[#FAFAFA]'
                                  : 'bg-[#E4E4E7] dark:bg-[#27272D]'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white dark:bg-[#111114] shadow-xs transition-transform ${
                                  showWhatsappPublicly
                                    ? 'translate-x-5'
                                    : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="pt-5 flex items-start justify-between gap-6">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <span className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center shrink-0 text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                                <Flag className="w-4 h-4" />
                              </span>
                              <div>
                                <p className="text-sm sm:text-[15px] font-semibold text-[#111111] dark:text-[#FAFAFA]">
                                  Allow customer reports
                                </p>
                                <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                                  Include a quiet report link on your storefront so visitors can flag broken links or suspicious activity.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={allowCustomerReports}
                              aria-label="Allow customer reports"
                              onClick={() =>
                                setAllowCustomerReports((prev) => !prev)
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors mt-0.5 ${
                                allowCustomerReports
                                  ? 'bg-[#111111] dark:bg-[#FAFAFA]'
                                  : 'bg-[#E4E4E7] dark:bg-[#27272D]'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white dark:bg-[#111114] shadow-xs transition-transform ${
                                  allowCustomerReports
                                    ? 'translate-x-5'
                                    : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="px-6 sm:px-8 py-4 border-t border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] flex items-center justify-end">
                        <button
                          type="submit"
                          disabled={savingSafety}
                          className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-60"
                        >
                          {savingSafety && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          <span>
                            {savingSafety ? 'Saving...' : 'Save privacy settings'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 4. Support */}
                  {settingsSubTab === 'report' && (
                    <section className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden">
                      {reportSent ? (
                        <div className="p-6 sm:p-8">
                          <ReportSentConfirmation
                            title="Message sent"
                            description="Thank you. Our team received your note and will reply soon."
                            actionLabel="Send another message"
                            onAction={() => {
                              setReportError('');
                              setReportSent(false);
                            }}
                          />
                        </div>
                      ) : (
                        <form onSubmit={handleSubmitReport}>
                          <div className="px-6 sm:px-8 py-5 sm:py-6 border-b border-[#E5E5E7] dark:border-[#242429]">
                            <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em]">
                              Contact support
                            </h2>
                            <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                              Send a question, technical issue, or report to the Tunza.shop team.
                            </p>
                          </div>

                          <div className="p-6 sm:p-8 space-y-5">
                            {reportError && (
                              <div className="px-4 py-3 text-sm bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                                {reportError}
                              </div>
                            )}

                            <div>
                              <label
                                htmlFor="settings-support-topic"
                                className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                              >
                                Topic
                              </label>
                              <select
                                id="settings-support-topic"
                                value={reportReason}
                                onChange={(e) => setReportReason(e.target.value)}
                                className={inputClass}
                              >
                                {OWNER_REPORT_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="settings-support-details"
                                className="block text-sm font-medium text-[#71717A] dark:text-[#A1A1AA] mb-1.5"
                              >
                                Details
                              </label>
                              <textarea
                                id="settings-support-details"
                                rows={4}
                                value={reportDetails}
                                onChange={(e) => setReportDetails(e.target.value)}
                                placeholder="Describe what you need help with..."
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div className="px-6 sm:px-8 py-4 border-t border-[#E5E5E7] dark:border-[#242429] bg-[#FAFAFB] dark:bg-[#101013] flex items-center justify-end">
                            <button
                              type="submit"
                              disabled={submittingReport}
                              className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity disabled:opacity-60"
                            >
                              {submittingReport && (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              )}
                              <span>
                                {submittingReport ? 'Sending...' : 'Send message'}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </section>
                  )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Link Copied Notice */}
      <AnimatePresence>
        {mobileShareCopied && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18 }}
            className="lg:hidden fixed bottom-24 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA] text-white dark:text-[#111111] text-xs font-medium shadow-lg whitespace-nowrap"
          >
            Store link copied
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Floating Add Product Button */}
      {activeTab === 'store' && (
        <button
          type="button"
          onClick={handleOpenAdd}
          aria-label="Add product"
          title="Add product"
          className="lg:hidden fixed bottom-5 right-5 z-30 w-14 h-14 rounded-full bg-[#18181B] dark:bg-[#FAFAFA] text-white dark:text-[#111111] shadow-[0_8px_24px_rgba(0,0,0,0.22)] flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="w-6 h-6 stroke-[2]" />
        </button>
      )}

      <ProductFormModal
        isOpen={modalOpen}
        editingProduct={editingProduct}
        storeId={store.id}
        storeName={store.name}
        ownerUid={store.ownerUid || user.uid}
        currency={store.currency}
        customCategories={store.customCategories ?? []}
        existingProducts={products}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveProduct}
      />
    </div>
  );
}
