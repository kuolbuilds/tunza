import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Store,
  Package,
  SlidersHorizontal,
  User as UserIcon,
  HelpCircle,
  LogOut,
  ChevronUp,
  Menu,
  X,
  CheckCircle2,
  Palette,
} from 'lucide-react';
import {
  OwnerAccount,
  Product,
  StoreNotificationRecord,
  StoreProfile,
} from '../../types/tunza';
import { sanitizeSafeImageSrc } from '../../utils/image';
import { StoreLogo } from '../common/StoreLogo';
import { MyStoreView } from './MyStoreView';
import { ProductsView } from './ProductsView';
import { ProductEditorView } from './ProductEditorView';
import { SettingsSectionId, SettingsView } from './SettingsView';
import { HelpSupportView } from './HelpSupportView';
import { StorefrontStudioView } from './StorefrontStudioView';

export type OwnerTab =
  | 'mystore'
  | 'products'
  | 'add-product'
  | 'edit-product'
  | 'storefront'
  | 'settings'
  | 'help-support';

interface OwnerDashboardProps {
  user: User;
  store: StoreProfile;
  account: OwnerAccount;
  products: Product[];
  visitorsCount: number;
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

const PRIMARY_NAV: { id: OwnerTab; label: string; icon: typeof Store }[] = [
  { id: 'mystore', label: 'My Store', icon: Store },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'storefront', label: 'Storefront', icon: Palette },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

const SCREEN_TITLES: Record<OwnerTab, string> = {
  mystore: 'My Store',
  products: 'Products',
  'add-product': 'Add Product',
  'edit-product': 'Edit Product',
  storefront: 'Storefront',
  settings: 'Settings',
  'help-support': 'Help & Support',
};

export function OwnerDashboard({
  user,
  store,
  account,
  products,
  visitorsCount,
  notifications,
  onUpdateStore,
  onUpdateAccount,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onSignOut,
}: OwnerDashboardProps) {
  const [activeScreen, setActiveScreen] = useState<OwnerTab>('mystore');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSectionId>('link-status');
  const [settingsFocusNonce, setSettingsFocusNonce] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [productsBanner, setProductsBanner] = useState('');

  const accountDropdownRef = useRef<HTMLDivElement | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const ownerName =
    account.name || user.displayName || user.email?.split('@')[0] || 'Store Owner';
  const ownerEmail = account.email || user.email || '';
  const safeAvatar = sanitizeSafeImageSrc(account.photoUrl || user.photoURL);
  const ownerInitials = useMemo(
    () =>
      ownerName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') || 'O',
    [ownerName]
  );

  const editingProduct = useMemo(
    () =>
      editingProductId
        ? products.find((p) => p.id === editingProductId) ?? null
        : null,
    [editingProductId, products]
  );

  useEffect(() => {
    setAvatarFailed(false);
  }, [safeAvatar]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!mobileDrawerOpen && !accountMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen, accountMenuOpen]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeScreen === 'edit-product' && editingProductId && !editingProduct) {
      setActiveScreen('products');
      setEditingProductId(null);
    }
  }, [activeScreen, editingProduct, editingProductId]);

  const navigateTo = (
    screen: OwnerTab,
    targetSettingsSection?: SettingsSectionId
  ) => {
    setActiveScreen(screen);
    setMobileDrawerOpen(false);
    setAccountMenuOpen(false);
    if (screen !== 'edit-product') {
      setEditingProductId(null);
    }
    if (screen === 'settings') {
      const nextSection = targetSettingsSection ?? 'link-status';
      setSettingsSection(nextSection);
      setSettingsFocusNonce((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showProductsBanner = (message: string) => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    setProductsBanner(message);
    if (message) {
      bannerTimerRef.current = window.setTimeout(() => {
        setProductsBanner('');
        bannerTimerRef.current = null;
      }, 4000);
    }
  };

  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    showProductsBanner('');
    navigateTo('add-product');
  };

  const handleOpenEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    showProductsBanner('');
    navigateTo('edit-product');
  };

  const handleSaveProduct = async (
    data: Omit<Product, 'id' | 'views' | 'createdAt'>,
    productId?: string
  ) => {
    if (productId) {
      await onUpdateProduct(productId, data);
      showProductsBanner(`Updated "${data.name}".`);
    } else {
      await onAddProduct(data);
      showProductsBanner(`Added "${data.name}" to your products.`);
    }
    navigateTo('products');
  };

  const handleDeleteFromEditor = async (productId: string) => {
    const targetName = editingProduct?.name || 'Product';
    await onDeleteProduct(productId);
    showProductsBanner(`Deleted "${targetName}".`);
    navigateTo('products');
  };

  const isNavItemActive = (navId: OwnerTab) => {
    if (navId === 'products') {
      return (
        activeScreen === 'products' ||
        activeScreen === 'add-product' ||
        activeScreen === 'edit-product'
      );
    }
    return activeScreen === navId;
  };

  const renderSidebarBody = (layoutScope: 'desktop' | 'mobile') => (
    <div className="flex flex-col h-full bg-white text-[#1D1D1F] select-none">
      {/* Store Brand Header */}
      <div className="h-[68px] px-4 flex items-center justify-between gap-2 border-b border-black/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('mystore')}
          className="flex items-center gap-3 min-w-0 text-left focus:outline-none group"
        >
          <StoreLogo
            name={store.name || 'Store'}
            logoText={store.logoText || 'T'}
            logoUrl={store.logoUrl}
            size="md"
            className="!w-9 !h-9 !rounded-xl !border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-transform group-hover:scale-[1.03] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[14px] font-semibold tracking-[-0.02em] text-[#1D1D1F] truncate">
              {store.name || 'Tunza.store'}
            </p>
            <p className="text-[11px] font-medium text-[#86868B] truncate">
              Tunza.store
            </p>
          </div>
        </button>

        {layoutScope === 'mobile' && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary Navigation */}
      <nav
        aria-label="Dashboard navigation"
        className="flex-1 overflow-y-auto px-3 py-5"
      >
        <ul className="space-y-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.id);
            return (
              <li key={item.id} className="relative">
                <button
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full min-h-[42px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-[14px] transition-colors text-left ${
                    active
                      ? 'font-semibold text-[#1D1D1F]'
                      : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]/70'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`${layoutScope}-active-nav`}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#F2F2F7] -z-0"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors ${
                      active ? 'text-[#1D1D1F] stroke-[2]' : 'text-[#86868B] stroke-[1.75]'
                    }`}
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Help & Support + Owner Profile Dropdown */}
      <div
        ref={layoutScope === 'desktop' ? accountDropdownRef : undefined}
        className="p-3 border-t border-black/[0.06] relative shrink-0 space-y-1"
      >
        <button
          type="button"
          onClick={() => navigateTo('help-support')}
          aria-current={isNavItemActive('help-support') ? 'page' : undefined}
          className={`relative w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-3 text-[14px] transition-colors text-left ${
            isNavItemActive('help-support')
              ? 'font-semibold text-[#1D1D1F] bg-[#F2F2F7]'
              : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]/70'
          }`}
        >
          <HelpCircle
            className={`w-[18px] h-[18px] shrink-0 ${
              isNavItemActive('help-support')
                ? 'text-[#1D1D1F] stroke-[2]'
                : 'text-[#86868B] stroke-[1.75]'
            }`}
          />
          <span className="truncate">Help & Support</span>
        </button>

        <AnimatePresence>
          {accountMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-3 right-3 bottom-full mb-2 bg-white/95 backdrop-blur-xl border border-black/[0.08] rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] py-1.5 z-30"
            >
              <button
                type="button"
                onClick={() => navigateTo('settings', 'account')}
                className="w-full px-3.5 py-2.5 text-[13px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] flex items-center gap-2.5 text-left transition-colors"
              >
                <UserIcon className="w-4 h-4 text-[#6E6E73]" />
                <span>Account & Security</span>
              </button>
              <div className="my-1 border-t border-black/[0.06]" />
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onSignOut();
                }}
                className="w-full px-3.5 py-2.5 text-[13px] font-medium text-red-600 hover:bg-red-50/80 flex items-center gap-2.5 text-left transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setAccountMenuOpen((prev) => !prev)}
          aria-expanded={accountMenuOpen}
          className="w-full p-2.5 rounded-xl hover:bg-[#F5F5F7] transition-colors flex items-center gap-3 text-left"
        >
          {safeAvatar && !avatarFailed ? (
            <img
              src={safeAvatar}
              alt={ownerName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-full object-cover border border-black/[0.08] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#1D1D1F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {ownerInitials}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[#1D1D1F] truncate">
              {ownerName}
            </p>
            {ownerEmail && (
              <p className="text-[11px] text-[#86868B] truncate">{ownerEmail}</p>
            )}
          </div>

          <ChevronUp
            className={`w-4 h-4 text-[#86868B] shrink-0 transition-transform duration-200 ${
              accountMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>
    </div>
  );

  return (
    <div className="font-inter min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Fixed Desktop White Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[256px] z-30 border-r border-black/[0.07] bg-white">
        {renderSidebarBody('desktop')}
      </aside>

      {/* Mobile / Tablet Frosted White Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/85 backdrop-blur-xl text-[#1D1D1F] border-b border-black/[0.07] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('mystore')}
          className="flex items-center gap-2.5 min-w-0"
        >
          <StoreLogo
            name={store.name || 'Store'}
            logoText={store.logoText || 'T'}
            logoUrl={store.logoUrl}
            size="sm"
            className="!border-black/[0.08] shrink-0"
          />
          <span className="text-sm font-semibold tracking-[-0.02em] text-[#1D1D1F] truncate">
            {store.name || 'Tunza.store'}
          </span>
        </button>

        <span className="text-xs font-medium text-[#6E6E73] truncate">
          {SCREEN_TITLES[activeScreen]}
        </span>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open navigation menu"
          className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-full text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
        >
          <Menu className="w-5 h-5 stroke-[1.75]" />
        </button>
      </header>

      {/* Mobile / Tablet Slide-Over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[4px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-[276px] max-w-[85vw] h-full shadow-[0_24px_60px_rgba(0,0,0,0.16)] z-10 bg-white"
            >
              {renderSidebarBody('mobile')}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="lg:pl-[256px] min-h-screen">
        <div
          className={`mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-10 transition-all ${
            activeScreen === 'storefront' ? 'max-w-[1400px]' : 'max-w-[1080px]'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeScreen}-${editingProductId || ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeScreen === 'mystore' && (
                <MyStoreView
                  user={user}
                  store={store}
                  products={products}
                  visitorsCount={visitorsCount}
                  notifications={notifications}
                  onUpdateStore={onUpdateStore}
                  onCustomizeStorefront={() => navigateTo('storefront')}
                />
              )}

              {activeScreen === 'storefront' && (
                <StorefrontStudioView
                  store={store}
                  products={products}
                  onUpdateStore={onUpdateStore}
                />
              )}

              {activeScreen === 'products' && (
                <div className="space-y-5">
                  <AnimatePresence>
                    {productsBanner && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-sm text-emerald-700"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{productsBanner}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <ProductsView
                    products={products}
                    currency={store.currency}
                    onAddProduct={handleOpenAddProduct}
                    onEditProduct={handleOpenEditProduct}
                    onDeleteProduct={onDeleteProduct}
                  />
                </div>
              )}

              {activeScreen === 'add-product' && (
                <ProductEditorView
                  mode="add"
                  product={null}
                  storeId={store.id || ''}
                  ownerUid={user.uid}
                  currency={store.currency}
                  existingCategories={store.customCategories ?? []}
                  onCancel={() => navigateTo('products')}
                  onSave={handleSaveProduct}
                />
              )}

              {activeScreen === 'edit-product' && editingProduct && (
                <ProductEditorView
                  mode="edit"
                  product={editingProduct}
                  storeId={store.id || ''}
                  ownerUid={user.uid}
                  currency={store.currency}
                  existingCategories={store.customCategories ?? []}
                  onCancel={() => navigateTo('products')}
                  onSave={handleSaveProduct}
                  onDelete={handleDeleteFromEditor}
                />
              )}

              {activeScreen === 'settings' && (
                <SettingsView
                  user={user}
                  store={store}
                  account={account}
                  initialSection={settingsSection}
                  focusNonce={settingsFocusNonce}
                  onUpdateStore={onUpdateStore}
                  onUpdateAccount={onUpdateAccount}
                  onSignOut={onSignOut}
                />
              )}

              {activeScreen === 'help-support' && (
                <HelpSupportView
                  user={user}
                  store={store}
                  ownerName={ownerName}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
