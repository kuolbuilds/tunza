import { useEffect, useState, FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { User } from 'firebase/auth';
import {
  LayoutGrid,
  Package,
  Store,
  Settings,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  Menu,
  X,
  Check,
  LogOut,
  ShieldCheck,
  Flag,
  Loader2,
  UserCheck,
  Bell,
  Tags,
  CreditCard,
} from 'lucide-react';
import {
  BillingCountryCode,
  BillingCustomerRecord,
  BillingInterval,
  BillingInvoiceRecord,
  BillingPaymentRecord,
  BillingPlan,
  OwnerAccount,
  PaywallReason,
  PlanId,
  Product,
  StoreMemberRecord,
  StoreNotificationRecord,
  StoreProfile,
  StoreSubscriptionRecord,
  TrialEligibilityRecord,
  VisitorSeries,
} from '../../types/tunza';
import {
  EMPTY_VISITOR_SERIES,
  formatPrice,
  getStoreCategories,
} from '../../data/mockData';
import {
  DEFAULT_PLANS,
  resolveStoreEntitlements,
} from '../../lib/billingConfig';
import {
  sendOwnerTestNotification,
  submitSafetyReport,
} from '../../lib/tunzaFirestore';
import { getStorePublicUrl } from '../../utils/storage';
import { ProductImage } from '../common/ProductImage';
import { StoreLogo } from '../common/StoreLogo';
import { ProductsEmptyState } from './ProductsEmptyState';
import { ProductFormModal } from './ProductFormModal';
import { VisitorChart } from './VisitorChart';
import { MyStoreSection, StoreSubTab } from './MyStoreSection';
import { BillingSection } from './BillingSection';
import { ReportSentConfirmation } from '../common/ReportSentConfirmation';

export type OwnerTab = 'overview' | 'products' | 'store' | 'billing' | 'settings';
type SettingsSubTab = 'account' | 'alerts' | 'safety' | 'report';

const SETTINGS_SUB_TABS: {
  id: SettingsSubTab;
  label: string;
  icon: typeof UserCheck;
}[] = [
  { id: 'account', label: 'Account', icon: UserCheck },
  { id: 'alerts', label: 'Alert log', icon: Bell },
  { id: 'safety', label: 'Safety & privacy', icon: ShieldCheck },
  { id: 'report', label: 'Report issue', icon: Flag },
];

interface OwnerDashboardProps {
  user: User;
  store: StoreProfile;
  account: OwnerAccount;
  products: Product[];
  visitorsCount: number;
  visitorSeries?: VisitorSeries;
  notifications: StoreNotificationRecord[];
  plansList?: BillingPlan[];
  plansMap?: Record<PlanId, BillingPlan>;
  subscription?: StoreSubscriptionRecord | null;
  trialEligibility?: TrialEligibilityRecord | null;
  billingCustomer?: BillingCustomerRecord | null;
  payments?: BillingPaymentRecord[];
  invoices?: BillingInvoiceRecord[];
  members?: StoreMemberRecord[];
  initialTab?: OwnerTab;
  verifyStatusNotice?: {
    type: 'success' | 'pending' | 'error';
    message: string;
  } | null;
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
  onOpenPaywall?: (reason?: PaywallReason) => void;
  onOpenCheckout?: (opts: {
    planId: Exclude<PlanId, 'free'>;
    interval: BillingInterval;
    country: BillingCountryCode;
  }) => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: OwnerTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'store', label: 'My Store', icon: Store },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const OWNER_REPORT_REASONS = [
  'Suspicious activity or impersonation',
  'Harassment or spam messages',
  'Technical bug or store display issue',
  'Domain or URL help',
  'Other',
];

export function OwnerDashboard({
  user,
  store,
  account,
  products,
  visitorsCount,
  visitorSeries = EMPTY_VISITOR_SERIES,
  notifications,
  plansList,
  plansMap,
  subscription = null,
  trialEligibility = null,
  billingCustomer = null,
  payments = [],
  invoices = [],
  members = [],
  initialTab = 'overview',
  verifyStatusNotice = null,
  onUpdateStore,
  onUpdateAccount,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onOpenPaywall,
  onOpenCheckout,
  onSignOut,
}: OwnerDashboardProps) {
  const [activeTab, setActiveTab] = useState<OwnerTab>(initialTab);
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('profile');
  const [settingsSubTab, setSettingsSubTab] =
    useState<SettingsSubTab>('account');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productError, setProductError] = useState('');
  const [quotaReachedNotice, setQuotaReachedNotice] = useState(false);

  // Settings: Account
  const [accountDraft, setAccountDraft] = useState<OwnerAccount>(account);
  const [savingAccount, setSavingAccount] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  // Settings: Alerts Log
  const [sendingTestAlert, setSendingTestAlert] = useState(false);
  const [testAlertNotice, setTestAlertNotice] = useState('');
  const [testAlertError, setTestAlertError] = useState('');

  // Settings: Safety & Privacy
  const [showWhatsappPublicly, setShowWhatsappPublicly] = useState(
    store.showWhatsappPublicly !== false
  );
  const [allowCustomerReports, setAllowCustomerReports] = useState(
    store.allowCustomerReports !== false
  );
  const [savingSafety, setSavingSafety] = useState(false);
  const [safetySaved, setSafetySaved] = useState(false);
  const [safetyError, setSafetyError] = useState('');

  // Settings: Safety & Support Report
  const [reportReason, setReportReason] = useState(OWNER_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState('');

  const effectivePlansMap = plansMap || DEFAULT_PLANS;
  const effectivePlansList =
    plansList && plansList.length > 0
      ? plansList
      : (['free', 'starter', 'growth', 'business'] as PlanId[]).map(
          (id) => effectivePlansMap[id]
        );
  const { effectivePlanId, entitlements } = resolveStoreEntitlements(
    subscription,
    effectivePlansMap
  );

  useEffect(() => {
    if (initialTab === 'billing') {
      setActiveTab('billing');
    }
  }, [initialTab]);

  useEffect(() => {
    setAccountDraft(account);
  }, [account]);

  useEffect(() => {
    setShowWhatsappPublicly(store.showWhatsappPublicly !== false);
    setAllowCustomerReports(store.allowCustomerReports !== false);
  }, [store.showWhatsappPublicly, store.allowCustomerReports]);

  const productCategories = getStoreCategories(store.customCategories, products);
  const filterCategories =
    productCategories.length > 0 ? ['All', ...productCategories] : [];

  useEffect(() => {
    setModalOpen(false);
    setEditingProduct(null);
    setSearchQuery('');
    setCategoryFilter('All');
    setProductError('');
    setQuotaReachedNotice(false);
    setTestAlertNotice('');
    setTestAlertError('');
    setSafetySaved(false);
    setSafetyError('');
    setReportSent(false);
    setReportError('');
    setSettingsSaved(false);
    setSettingsError('');
  }, [store.id, user.uid]);

  useEffect(() => {
    if (categoryFilter !== 'All' && !productCategories.includes(categoryFilter)) {
      setCategoryFilter('All');
    }
  }, [categoryFilter, productCategories]);

  const lowStockProducts = products.filter((p) => p.stock <= 5);
  const totalViews = products.reduce((sum, p) => sum + p.views, 0);
  const popularProducts = [...products].sort((a, b) => b.views - a.views).slice(0, 4);
  const recentProducts = [...products]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'All' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const handleOpenAdd = () => {
    if (products.length >= entitlements.maxProducts) {
      if (onOpenPaywall) {
        onOpenPaywall('product-limit');
        return;
      }
      setQuotaReachedNotice(true);
      setActiveTab('products');
      return;
    }
    setQuotaReachedNotice(false);
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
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
    try {
      await onDeleteProduct(id);
    } catch (err) {
      let msg = 'Could not delete product.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setProductError(msg);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    if (!accountDraft.name.trim()) {
      setSettingsError('Enter your account name.');
      return;
    }

    setSavingAccount(true);
    try {
      await onUpdateAccount({
        ...accountDraft,
        name: accountDraft.name.trim(),
      });
      setSettingsSaved(true);
      window.setTimeout(() => setSettingsSaved(false), 2500);
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Failed to update account.'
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
      setTestAlertNotice('Test alert added to your real-time alert log.');
    } catch (err) {
      setTestAlertError(
        err instanceof Error ? err.message : 'Could not record test alert.'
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
      setSafetyError(
        err instanceof Error ? err.message : 'Could not update privacy settings.'
      );
    } finally {
      setSavingSafety(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError('');

    if (!reportDetails.trim()) {
      setReportError('Please describe the issue or safety concern.');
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
        err instanceof Error ? err.message : 'Could not submit report.'
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';
  const liveStoreUrl = getStorePublicUrl(store.handle);

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors';

  return (
    <div className="min-h-screen flex bg-[#F5F5F7] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white dark:bg-[#111111] border-r border-[#E5E5E5]/80 dark:border-[#262626]">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-[#E5E5E5]/80 dark:border-[#262626]">
          <StoreLogo
            name={store.name}
            logoText={store.logoText}
            logoUrl={store.logoUrl}
            size="md"
          />
          <div className="min-w-0">
            <span className="block text-[15px] font-semibold tracking-[-0.015em] truncate">
              {store.name}
            </span>
            {store.id && (
              <span className="block text-[11px] font-mono text-[#737373] truncate">
                {store.id}
              </span>
            )}
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Shop owner navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'store') setStoreSubTab('profile');
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                    : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                }`}
              >
                <Icon className="w-4 h-4 stroke-[1.75] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] space-y-2">
          <a
            href={liveStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
          >
            <span className="truncate">View storefront</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
          </a>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-xl transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer (quick account & storefront actions) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/35"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[82vw] bg-white dark:bg-[#111111] border-r border-[#E5E5E5] dark:border-[#262626] flex flex-col h-full"
            >
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#262626]">
              <div className="flex items-center gap-2.5 min-w-0">
                <StoreLogo
                  name={store.name}
                  logoText={store.logoText}
                  logoUrl={store.logoUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <span className="block text-sm font-semibold tracking-[-0.015em] truncate">
                    {store.name}
                  </span>
                  {store.id && (
                    <span className="block text-[11px] font-mono text-[#737373] truncate">
                      {store.id}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'store') setStoreSubTab('profile');
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-colors ${
                      active
                        ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                        : 'text-[#737373] dark:text-[#A3A3A3] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[1.75]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#E5E5E5] dark:border-[#262626] space-y-2 pb-safe">
              <a
                href={liveStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-xl"
              >
                <span>View storefront</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#737373]" />
              </a>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-xs text-[#737373]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white/95 dark:bg-[#111111]/95 backdrop-blur border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-[40px] min-h-[40px] -ml-1.5 inline-flex items-center justify-center rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold tracking-[-0.02em] truncate">
              {activeNavLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={liveStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open live store"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">View store</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#737373]" />
            </a>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add product</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6 pb-24 lg:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-6">
                  <p className="text-xs font-medium text-[#737373]">Products</p>
                  <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                    {products.length}
                    <span className="text-sm font-normal text-[#737373]">
                      {' '}/ {entitlements.maxProducts}
                    </span>
                  </p>
                  {lowStockProducts.length > 0 && (
                    <p className="text-[11px] text-[#737373] mt-1 tabular-nums">
                      {lowStockProducts.length} low stock
                    </p>
                  )}
                </div>

                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-6">
                  <p className="text-xs font-medium text-[#737373]">Visitors</p>
                  <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                    {visitorsCount.toLocaleString('en-US')}
                  </p>
                </div>

                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-6">
                  <p className="text-xs font-medium text-[#737373]">Product views</p>
                  <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                    {totalViews.toLocaleString('en-US')}
                  </p>
                </div>

                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-4 sm:p-6">
                  <p className="text-xs font-medium text-[#737373]">Plan tier</p>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('billing')}
                      className="text-xl sm:text-2xl font-semibold tracking-[-0.03em] capitalize hover:opacity-75 text-left"
                    >
                      {effectivePlanId}
                    </button>
                    {effectivePlanId === 'free' && onOpenPaywall && (
                      <button
                        type="button"
                        onClick={() => onOpenPaywall('general')}
                        className="text-xs font-medium underline underline-offset-4 hover:opacity-70"
                      >
                        Upgrade
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <VisitorChart
                series7d={visitorSeries.series7d}
                series30d={visitorSeries.series30d}
                canView30d={entitlements.analyticsDays >= 30}
                onUpgrade={() =>
                  onOpenPaywall ? onOpenPaywall('analytics') : setActiveTab('billing')
                }
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
                  <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                      Popular products
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('products')}
                      className="text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] py-1"
                    >
                      View all
                    </button>
                  </div>
                  {popularProducts.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-[#737373]">
                      No products yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
                      {popularProducts.map((item) => (
                        <div
                          key={item.id}
                          className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <ProductImage
                              src={item.image}
                              alt={item.name}
                              className="w-11 h-11 rounded-xl border border-[#E5E5E5]/80 dark:border-[#262626] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{item.name}</p>
                              <p className="text-xs text-[#737373] tabular-nums mt-0.5">
                                {formatPrice(item.price, store.currency)}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#737373] shrink-0">
                            {item.views.toLocaleString('en-US')} views
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
                  <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                      Recent products
                    </h2>
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] py-1"
                    >
                      Add new
                    </button>
                  </div>
                  {recentProducts.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-[#737373]">
                      No products yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
                      {recentProducts.map((item) => (
                        <div
                          key={item.id}
                          className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <ProductImage
                              src={item.image}
                              alt={item.name}
                              className="w-11 h-11 rounded-xl border border-[#E5E5E5]/80 dark:border-[#262626] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{item.name}</p>
                              <p className="text-xs text-[#737373] mt-0.5">
                                {item.stock <= 5
                                  ? `${item.stock} left · Low stock`
                                  : `${item.stock} in stock`}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="min-h-[36px] text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] px-3.5 py-1.5 rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] shrink-0"
                          >
                            Edit
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* PRODUCTS */}
          {activeTab === 'products' && (
            <div className="space-y-4 sm:space-y-5">
              {quotaReachedNotice && (
                <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <span>
                    Product limit reached ({products.length} / {entitlements.maxProducts} on{' '}
                    <span className="capitalize font-medium">{effectivePlanId}</span> plan). Existing products stay safe; upgrade to add more.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPaywall
                        ? onOpenPaywall('product-limit')
                        : setActiveTab('billing')
                    }
                    className="px-4 py-1.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full"
                  >
                    Upgrade plan
                  </button>
                </div>
              )}
              {productError && (
                <div className="px-4 py-2.5 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                  {productError}
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search products..."
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-base sm:text-sm bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA]"
                    />
                  </div>

                  {filterCategories.length > 0 && (
                    <div className="inline-flex items-center p-1 bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl overflow-x-auto no-scrollbar max-w-full">
                      {filterCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`min-h-[34px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            categoryFilter === cat
                              ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                              : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setStoreSubTab('categories');
                      setActiveTab('store');
                    }}
                    className="self-start sm:self-auto min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
                  >
                    <Tags className="w-3.5 h-3.5" />
                    <span>Manage categories</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="hidden sm:inline-flex min-h-[44px] items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add product</span>
                </button>
              </div>

              <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
                {filteredProducts.length === 0 ? (
                  <ProductsEmptyState
                    onAddProduct={handleOpenAdd}
                    hasActiveFilters={products.length > 0}
                    onResetFilters={() => {
                      setSearchQuery('');
                      setCategoryFilter('All');
                    }}
                  />
                ) : (
                  <>
                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
                      {filteredProducts.map((product) => (
                        <div
                          key={product.id}
                          className="p-4 flex items-center gap-3.5"
                        >
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                            className="w-14 h-14 rounded-xl border border-[#E5E5E5]/80 dark:border-[#262626] shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">
                              {product.name}
                            </p>
                            <p className="text-xs text-[#737373] truncate mt-0.5">
                              {product.category}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2.5 text-xs">
                              <span className="font-mono tabular-nums font-medium">
                                {formatPrice(product.price, store.currency)}
                              </span>
                              <span className="text-[#737373]">·</span>
                              <span
                                className={
                                  product.stock <= 5
                                    ? 'font-medium'
                                    : 'text-[#737373] dark:text-[#A3A3A3]'
                                }
                              >
                                {product.stock} {product.stock <= 5 ? 'left' : 'in stock'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(product)}
                              aria-label={`Edit ${product.name}`}
                              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProductClick(product.id)}
                              aria-label={`Delete ${product.name}`}
                              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-xl hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181A]">
                            <th className="py-3.5 px-6 text-xs font-medium text-[#737373]">
                              Product
                            </th>
                            <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                              Category
                            </th>
                            <th className="py-3.5 px-4 text-xs font-medium text-[#737373] text-right">
                              Price
                            </th>
                            <th className="py-3.5 px-4 text-xs font-medium text-[#737373] text-right">
                              Stock
                            </th>
                            <th className="py-3.5 px-6 text-xs font-medium text-[#737373] text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
                          {filteredProducts.map((product) => (
                            <tr
                              key={product.id}
                              className="hover:bg-[#F5F5F7]/50 dark:hover:bg-[#1C1C1E]/50 transition-colors"
                            >
                              <td className="py-3.5 px-6">
                                <div className="flex items-center gap-3.5 min-w-[200px]">
                                  <ProductImage
                                    src={product.image}
                                    alt={product.name}
                                    className="w-11 h-11 rounded-xl border border-[#E5E5E5]/80 dark:border-[#262626] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium truncate">
                                      {product.name}
                                    </p>
                                    <p className="text-xs text-[#737373] truncate mt-0.5">
                                      {product.variants.join(' · ')}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-sm text-[#737373] whitespace-nowrap">
                                {product.category}
                              </td>
                              <td className="py-3.5 px-4 text-sm font-mono tabular-nums text-right whitespace-nowrap">
                                {formatPrice(product.price, store.currency)}
                              </td>
                              <td className="py-3.5 px-4 text-sm tabular-nums text-right whitespace-nowrap">
                                <span
                                  className={
                                    product.stock <= 5
                                      ? 'font-medium'
                                      : 'text-[#737373] dark:text-[#A3A3A3]'
                                  }
                                >
                                  {product.stock} {product.stock <= 5 ? '· Low' : ''}
                                </span>
                              </td>
                              <td className="py-3.5 px-6 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(product)}
                                    aria-label={`Edit ${product.name}`}
                                    className="p-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-lg hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProductClick(product.id)}
                                    aria-label={`Delete ${product.name}`}
                                    className="p-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-lg hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* MY STORE */}
          {activeTab === 'store' && (
            <MyStoreSection
              store={store}
              products={products}
              initialSubTab={storeSubTab}
              entitlements={entitlements}
              members={members}
              onOpenBilling={() => setActiveTab('billing')}
              onOpenPaywall={onOpenPaywall}
              onUpdateStore={onUpdateStore}
            />
          )}

          {/* BILLING */}
          {activeTab === 'billing' && (
            <BillingSection
              store={store}
              productsCount={products.length}
              plansList={effectivePlansList}
              subscription={subscription}
              effectivePlanId={effectivePlanId}
              entitlements={entitlements}
              trialEligibility={trialEligibility}
              billingCustomer={billingCustomer}
              payments={payments}
              invoices={invoices}
              verifyStatusNotice={verifyStatusNotice}
              onOpenCheckout={(opts) => {
                if (onOpenCheckout) {
                  onOpenCheckout(opts);
                } else if (onOpenPaywall) {
                  onOpenPaywall('general');
                }
              }}
            />
          )}

          {/* SETTINGS */}
          {activeTab === 'settings' && (
            <div className="flex flex-col md:flex-row gap-5 items-start">
              {/* Mobile Strip */}
              <nav
                className="w-full md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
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

              {/* Right Content Panel */}
              <div className="flex-1 min-w-0 w-full">
                {/* 1. Account & Alert Preferences */}
                {settingsSubTab === 'account' && (
                  <form
                    onSubmit={handleSaveSettings}
                    className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                          Account & preferences
                        </h2>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Manage your profile and inventory alert preferences.
                        </p>
                      </div>
                      {settingsSaved && (
                        <span className="text-xs font-medium inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Saved
                        </span>
                      )}
                    </div>

                    {settingsError && (
                      <div className="px-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                        {settingsError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Owner name
                        </label>
                        <input
                          type="text"
                          value={accountDraft.name}
                          onChange={(e) =>
                            setAccountDraft({ ...accountDraft, name: e.target.value })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Google account email
                        </label>
                        <input
                          type="email"
                          value={accountDraft.email}
                          disabled
                          className={`${inputClass} opacity-70 cursor-not-allowed`}
                        />
                      </div>
                    </div>

                    <p className="text-xs text-[#737373] bg-[#F5F5F7] dark:bg-[#1C1C1E] px-4 py-3 rounded-xl">
                      Signed in with Google. Your password and 2-step security are managed directly through your Google Account.
                    </p>

                    <div className="pt-3 space-y-3 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                      <label className="flex items-center justify-between text-sm cursor-pointer min-h-[36px]">
                        <span>Low-stock alerts</span>
                        <input
                          type="checkbox"
                          checked={accountDraft.lowStockAlerts}
                          onChange={(e) =>
                            setAccountDraft({
                              ...accountDraft,
                              lowStockAlerts: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#111111] dark:accent-[#FAFAFA]"
                        />
                      </label>
                      <label className="flex items-center justify-between text-sm cursor-pointer min-h-[36px]">
                        <span>Weekly traffic summary</span>
                        <input
                          type="checkbox"
                          checked={accountDraft.weeklySummary}
                          onChange={(e) =>
                            setAccountDraft({
                              ...accountDraft,
                              weeklySummary: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#111111] dark:accent-[#FAFAFA]"
                        />
                      </label>
                    </div>

                    <div className="pt-1 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingAccount}
                        className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
                      >
                        {savingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Save account</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* 2. Real-time Alert Log */}
                {settingsSubTab === 'alerts' && (
                  <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                          Store alerts & moderation replies
                        </h2>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Low-stock alerts and admin report updates for{' '}
                          <span className="font-mono">
                            {store.email || account.email}
                          </span>{' '}
                          sync here in real time.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={sendingTestAlert}
                        onClick={handleSendTestAlert}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60 whitespace-nowrap self-start sm:self-auto"
                      >
                        {sendingTestAlert && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Record test alert</span>
                      </button>
                    </div>

                    {testAlertNotice && (
                      <div className="px-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{testAlertNotice}</span>
                      </div>
                    )}

                    {testAlertError && (
                      <div className="px-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                        {testAlertError}
                      </div>
                    )}

                    <div className="border-t border-[#E5E5E5]/80 dark:border-[#262626] pt-4 space-y-3">
                      <h3 className="text-xs font-medium text-[#737373]">
                        Recent notifications ({notifications.length})
                      </h3>

                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#737373] py-6 text-center">
                          No alerts recorded yet. Low-stock products and report replies will appear here automatically.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#262626]">
                          {notifications.map((notif) => (
                            <div key={notif.id} className="py-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-medium truncate">
                                  {notif.subject}
                                </p>
                                <span className="text-[11px] font-mono text-[#737373] shrink-0">
                                  {notif.type.replace('_', ' ')}
                                </span>
                              </div>
                              {notif.body && (
                                <p className="text-xs text-[#737373] leading-relaxed">
                                  {notif.body}
                                </p>
                              )}
                              <p className="text-[11px] text-[#737373] font-mono">
                                {notif.recipientEmail} ·{' '}
                                {notif.createdAt ? notif.createdAt.slice(0, 10) : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. Storefront Safety & Privacy Controls */}
                {settingsSubTab === 'safety' && (
                  <form
                    onSubmit={handleSaveSafety}
                    className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-[#737373]" />
                        <div>
                          <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                            Safety & storefront privacy
                          </h2>
                          <p className="text-xs text-[#737373] mt-0.5">
                            Control how visitors contact and verify your storefront.
                          </p>
                        </div>
                      </div>
                      {safetySaved && (
                        <span className="text-xs font-medium inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Saved
                        </span>
                      )}
                    </div>

                    {safetyError && (
                      <div className="px-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                        {safetyError}
                      </div>
                    )}

                    <div className="space-y-4 pt-2 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                      <label className="flex items-start justify-between gap-4 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium">
                            Show WhatsApp number publicly
                          </p>
                          <p className="text-xs text-[#737373] mt-0.5 leading-relaxed">
                            Display your phone digits in footers and QR cards, or hide raw digits while keeping inquiry buttons active.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={showWhatsappPublicly}
                          onChange={(e) => setShowWhatsappPublicly(e.target.checked)}
                          className="w-4 h-4 mt-1 shrink-0 accent-[#111111] dark:accent-[#FAFAFA]"
                        />
                      </label>

                      <label className="flex items-start justify-between gap-4 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium">
                            Enable visitor safety reporting
                          </p>
                          <p className="text-xs text-[#737373] mt-0.5 leading-relaxed">
                            Show a subtle report link in your storefront footer so buyers can flag broken links or impersonation.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={allowCustomerReports}
                          onChange={(e) => setAllowCustomerReports(e.target.checked)}
                          className="w-4 h-4 mt-1 shrink-0 accent-[#111111] dark:accent-[#FAFAFA]"
                        />
                      </label>
                    </div>

                    <div className="pt-1 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingSafety}
                        className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
                      >
                        {savingSafety && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Save privacy settings</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* 4. Report a Safety Issue or Support Request */}
                {settingsSubTab === 'report' && (
                  <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 sm:p-6">
                    {reportSent ? (
                      <ReportSentConfirmation
                        title="Your report has been sent"
                        description="Thank you. Our moderation and support team has received your report and will review it shortly."
                        actionLabel="Send another report"
                        onAction={() => {
                          setReportError('');
                          setReportSent(false);
                        }}
                      />
                    ) : (
                      <form onSubmit={handleSubmitReport} className="space-y-4">
                        <div className="flex items-center gap-2.5">
                          <Flag className="w-4 h-4 text-[#737373]" />
                          <div>
                            <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                              Report an issue or safety concern
                            </h2>
                            <p className="text-xs text-[#737373] mt-0.5">
                              Send a report directly to platform moderation and support.
                            </p>
                          </div>
                        </div>

                        {reportError && (
                          <div className="px-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                            {reportError}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-[#737373] mb-1.5">
                            Category
                          </label>
                          <select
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
                          <label className="block text-xs font-medium text-[#737373] mb-1.5">
                            Details
                          </label>
                          <textarea
                            rows={3}
                            value={reportDetails}
                            onChange={(e) => setReportDetails(e.target.value)}
                            placeholder="Describe what happened so our team can review it quickly..."
                            className={inputClass}
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={submittingReport}
                            className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium border border-[#111111] dark:border-[#FAFAFA] rounded-full hover:bg-[#111111] hover:text-white dark:hover:bg-[#FAFAFA] dark:hover:text-[#111111] transition-colors disabled:opacity-60"
                          >
                            {submittingReport && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>Submit report</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111111]/95 backdrop-blur border-t border-[#E5E5E5]/80 dark:border-[#262626] pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'store') setStoreSubTab('profile');
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                  active
                    ? 'text-[#111111] dark:text-[#FAFAFA] font-semibold'
                    : 'text-[#737373] dark:text-[#A3A3A3]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'stroke-[2]' : 'stroke-[1.6]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ProductFormModal
        isOpen={modalOpen}
        editingProduct={editingProduct}
        storeId={store.id}
        storeName={store.name}
        ownerUid={store.ownerUid || user.uid}
        currency={store.currency}
        customCategories={store.customCategories ?? []}
        existingProducts={products}
        allowPromoFeatures={entitlements.promoFeatures}
        onOpenBilling={() => setActiveTab('billing')}
        onOpenPaywall={onOpenPaywall}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveProduct}
      />
    </div>
  );
}
