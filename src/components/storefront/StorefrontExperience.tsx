import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { signInWithPopup } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Flag,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import { submitSafetyReport } from '../../lib/tunzaFirestore';
import {
  Product,
  StoreProfile,
  StoreTemplateId,
} from '../../types/tunza';
import {
  HERO_IMAGE,
  formatPrice,
} from '../../data/mockData';
import { formatWhatsAppLink, sanitizeSocialUrl } from '../../utils/storage';
import { ProductImage } from '../common/ProductImage';
import { StoreLogo } from '../common/StoreLogo';
import { ReportSentConfirmation } from '../common/ReportSentConfirmation';

interface StorefrontExperienceProps {
  store: StoreProfile;
  products: Product[];
  activeTemplate: StoreTemplateId;
  onProductView?: (productId: string) => void;
  previewMode?: boolean;
}

const VISITOR_REPORT_REASONS = [
  'Unresponsive contact number',
  'Misleading product listing',
  'Suspected scam or impersonation',
  'Inappropriate content',
  'Other',
];

function parseHexRgb(hexColor: string): [number, number, number] {
  const clean = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [255, 255, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getYiqBrightness(hexColor: string): number {
  const [r, g, b] = parseHexRgb(hexColor);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function getContrastInk(hexColor: string): string {
  return getYiqBrightness(hexColor) >= 150 ? '#111111' : '#FFFFFF';
}

function rgbaFromHex(hexColor: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hexColor);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveHeroHeadline(store: StoreProfile): string {
  const custom = store.seoTitle?.trim() || '';
  const defaultAuto = `${store.name} — ${store.businessCategory}`.trim();
  if (custom && custom.toLowerCase() !== defaultAuto.toLowerCase()) {
    return custom;
  }
  return store.name || 'Your Store';
}

export function StorefrontExperience({
  store,
  products,
  activeTemplate,
  onProductView,
  previewMode = false,
}: StorefrontExperienceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');

  // Customer Safety Report Modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState(VISITOR_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    setSelectedProduct(null);
    setSearchQuery('');
    setSelectedCategory('All');
  }, [store.handle]);

  useEffect(() => {
    if (!reportModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setReportModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [reportModalOpen]);

  const showWhatsappNumber = store.showWhatsappPublicly !== false;
  const allowReports = store.allowCustomerReports !== false && !previewMode;

  // Derived theme tokens honoring user customizations with WCAG-aware contrast
  const bgColor = store.backgroundColor || '#FFFFFF';
  const textColor = store.textColor || '#1D1D1F';
  const accentColor = store.accentColor || '#1D1D1F';
  const accentInk = getContrastInk(accentColor);
  const isDarkSurface = getYiqBrightness(bgColor) < 128;

  const surfaceBg = isDarkSurface
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(17, 17, 17, 0.04)';
  const cardBg = isDarkSurface
    ? 'rgba(255, 255, 255, 0.045)'
    : '#FFFFFF';
  const headerBg = rgbaFromHex(bgColor, isDarkSurface ? 0.82 : 0.84);
  const mutedText = rgbaFromHex(textColor, isDarkSurface ? 0.65 : 0.6);
  const subtleText = rgbaFromHex(textColor, isDarkSurface ? 0.5 : 0.48);
  const borderColor = isDarkSurface
    ? 'rgba(255, 255, 255, 0.1)'
    : 'rgba(17, 17, 17, 0.06)';
  const cardShadowClass = isDarkSurface
    ? 'shadow-[0_12px_32px_rgba(0,0,0,0.34),0_2px_8px_rgba(0,0,0,0.22)] hover:shadow-[0_22px_48px_rgba(0,0,0,0.46),0_6px_14px_rgba(0,0,0,0.28)]'
    : 'shadow-[0_10px_30px_rgba(0,0,0,0.06),0_2px_6px_rgba(0,0,0,0.03)] hover:shadow-[0_20px_44px_rgba(0,0,0,0.10),0_4px_12px_rgba(0,0,0,0.04)]';
  const heroShadowClass = isDarkSurface
    ? 'shadow-[0_18px_48px_rgba(0,0,0,0.38),0_4px_12px_rgba(0,0,0,0.24)]'
    : 'shadow-[0_14px_40px_rgba(0,0,0,0.07),0_2px_8px_rgba(0,0,0,0.03)]';

  const fontClass =
    store.fontFamily === 'serif'
      ? 'font-serif'
      : store.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const heroHeadline = resolveHeroHeadline(store);
  const heroImageSrc = useMemo(() => {
    const featuredWithImg = products.find((p) => p.featured && p.image?.trim());
    if (featuredWithImg?.image) return featuredWithImg.image;
    const anyWithImg = products.find((p) => p.image?.trim());
    if (anyWithImg?.image) return anyWithImg.image;
    return HERO_IMAGE;
  }, [products]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const product of products) {
      const cat = product.category?.trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    }
    return list;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat =
        selectedCategory === 'All' ||
        p.category?.trim().toLowerCase() === selectedCategory.toLowerCase();
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, searchQuery, selectedCategory, sortBy]);

  const openProductDetail = (product: Product) => {
    setSelectedProduct(product);
    setSelectedVariant(product.variants[0] ?? 'Standard');
    if (!previewMode) {
      onProductView?.(product.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const publicWhatsapp = showWhatsappNumber ? store.whatsapp : '';

  const getProductInquiryHref = (product: Product, variant: string) =>
    formatWhatsAppLink(
      publicWhatsapp,
      `Hello ${store.name}, I would like to inquire about ${product.name} (${variant}) listed at ${formatPrice(
        product.price,
        store.currency
      )}. Is it currently available?`
    );

  const generalWhatsAppHref = formatWhatsAppLink(
    publicWhatsapp,
    `Hello ${store.name}, I have an inquiry about your storefront.`
  );

  const handleSubmitPublicReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError('');
    if (!reportDetails.trim()) {
      setReportError('Please provide brief details about the issue.');
      return;
    }

    setReportSubmitting(true);
    try {
      let user = auth.currentUser;
      if (!user) {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        user = cred.user;
      }

      await submitSafetyReport({
        user,
        storeId: store.id,
        storeName: store.name,
        reason: reportReason,
        details: reportDetails.trim(),
        submittedBy:
          reporterContact.trim() || user.displayName || 'Storefront visitor',
      });

      setReportSubmitted(true);
      setReportDetails('');
      setReporterContact('');
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Unable to send report.'
      );
    } finally {
      setReportSubmitting(false);
    }
  };

  const facebookHref = sanitizeSocialUrl(store.socialFacebook, 'facebook');
  const instagramHref = sanitizeSocialUrl(store.socialInstagram, 'instagram');
  const tiktokHref = sanitizeSocialUrl(store.socialTiktok, 'tiktok');
  const socialLinks = [
    instagramHref ? { label: 'Instagram', href: instagramHref } : null,
    tiktokHref ? { label: 'TikTok', href: tiktokHref } : null,
    facebookHref ? { label: 'Facebook', href: facebookHref } : null,
  ].filter((item): item is { label: string; href: string } => Boolean(item));

  const renderCategoryTabs = (layoutKey: string, align: 'center' | 'start' = 'start') => {
    if (categories.length <= 1) return null;
    const items = ['All', ...categories];
    return (
      <div
        className={`flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 ${
          align === 'center' ? 'justify-start sm:justify-center' : 'justify-start'
        }`}
      >
        <div
          style={{ backgroundColor: surfaceBg }}
          className="inline-flex items-center gap-0.5 p-1 rounded-full shrink-0"
        >
          {items.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{ color: active ? accentInk : mutedText }}
                className="relative px-3.5 py-1.5 text-[12px] font-medium rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {active && (
                  <motion.span
                    layoutId={`${layoutKey}-cat-pill`}
                    transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                    style={{ backgroundColor: accentColor }}
                    className="absolute inset-0 rounded-full -z-0"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderEmptyCatalog = () => (
    <div
      style={{ backgroundColor: surfaceBg, borderColor }}
      className="py-20 px-6 text-center rounded-3xl border space-y-2"
    >
      <p className="text-[15px] font-semibold tracking-[-0.015em]">
        {searchQuery || selectedCategory !== 'All'
          ? 'No matching items'
          : 'No items listed yet'}
      </p>
      <p style={{ color: mutedText }} className="text-[13px] max-w-sm mx-auto leading-relaxed">
        {searchQuery
          ? `Nothing matched "${searchQuery}". Try clearing your search.`
          : selectedCategory !== 'All'
            ? `No items in ${selectedCategory} right now.`
            : 'Add products or services from your dashboard to display them here.'}
      </p>
      {(searchQuery || selectedCategory !== 'All') && (
        <button
          type="button"
          onClick={() => {
            setSearchQuery('');
            setSelectedCategory('All');
          }}
          style={{ backgroundColor: accentColor, color: accentInk }}
          className="mt-3 inline-flex items-center px-4 py-2 text-[12px] font-medium rounded-full hover:opacity-90 transition-opacity cursor-pointer"
        >
          Reset filters
        </button>
      )}
    </div>
  );

  const renderProductDetail = (product: Product) => {
    const isOutOfStock = product.stock <= 0;
    const activeVariant = selectedVariant || product.variants[0] || 'Standard';
    const inquiryHref = getProductInquiryHref(product, activeVariant);

    return (
      <motion.div
        key={`detail-${product.id}`}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <div
          className={`max-w-5xl mx-auto px-5 sm:px-8 pt-6 ${
            previewMode ? 'pb-12' : 'pb-28 md:py-14'
          }`}
        >
          <button
            type="button"
            onClick={() => setSelectedProduct(null)}
            style={{ color: mutedText }}
            className="min-h-[40px] inline-flex items-center gap-2 text-[13px] font-medium hover:opacity-75 transition-opacity mb-6 sm:mb-8 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.8]" />
            <span>Back to {store.name}</span>
          </button>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-14 items-start">
            <div className="md:col-span-7">
              <div
                style={{ backgroundColor: cardBg, borderColor }}
                className={`rounded-3xl overflow-hidden border ${heroShadowClass}`}
              >
                <ProductImage
                  src={product.image}
                  alt={product.name}
                  className="w-full aspect-[4/3]"
                />
              </div>
            </div>

            <div className="md:col-span-5 md:sticky md:top-24 space-y-6">
              <div style={{ borderColor }} className="space-y-2 border-b pb-6">
                <p style={{ color: subtleText }} className="text-[12px] font-medium">
                  {product.category || store.businessCategory}
                  {isOutOfStock ? ' · Unavailable' : ' · Available'}
                </p>
                <h1
                  className={`text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-balance ${
                    activeTemplate === 'boutique' ? 'font-serif font-medium' : ''
                  }`}
                >
                  {product.name}
                </h1>
                <p className="text-[19px] font-semibold tabular-nums pt-1">
                  {formatPrice(product.price, store.currency)}
                </p>
              </div>

              {product.description && (
                <p
                  style={{ color: mutedText }}
                  className="text-[14px] leading-[1.65]"
                >
                  {product.description}
                </p>
              )}

              {product.variants.length > 0 && (
                <div className="space-y-2.5">
                  <span style={{ color: subtleText }} className="block text-[12px] font-medium">
                    Options
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const active = activeVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          style={
                            active
                              ? {
                                  backgroundColor: accentColor,
                                  color: accentInk,
                                  borderColor: accentColor,
                                }
                              : {
                                  backgroundColor: cardBg,
                                  color: textColor,
                                  borderColor,
                                }
                          }
                          className="min-h-[40px] px-4 py-2 text-[13px] font-medium rounded-full border transition-all cursor-pointer"
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className={`${previewMode ? 'block' : 'hidden md:block'} pt-1`}>
                {isOutOfStock ? (
                  <button
                    type="button"
                    disabled
                    style={{ backgroundColor: surfaceBg, color: mutedText, borderColor }}
                    className="w-full min-h-[48px] py-3.5 px-6 text-[14px] font-medium rounded-full border cursor-not-allowed inline-flex items-center justify-center"
                  >
                    Currently unavailable
                  </button>
                ) : (
                  <a
                    href={inquiryHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ backgroundColor: accentColor, color: accentInk }}
                    className="w-full min-h-[48px] py-3.5 px-6 text-[14px] font-medium rounded-full hover:opacity-90 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4 stroke-[1.9]" />
                    <span>Inquire on WhatsApp</span>
                  </a>
                )}
              </div>

              <div
                style={{ borderColor, color: mutedText }}
                className="pt-5 border-t text-[12px] space-y-2"
              >
                {(store.address || store.location) && (
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>{store.address || store.location}</span>
                  </p>
                )}
                {store.operatingHours && (
                  <p className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>{store.operatingHours}</span>
                  </p>
                )}
                {showWhatsappNumber && store.whatsapp && (
                  <p className="tabular-nums opacity-80">{store.whatsapp}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Sticky Inquiry Bar (disabled in preview container) */}
        {!previewMode && (
          <div
            style={{ backgroundColor: headerBg, borderColor }}
            className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t px-4 py-3 pb-safe flex items-center justify-between gap-3 backdrop-blur-xl"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium truncate">{product.name}</p>
              <p className="text-[14px] tabular-nums font-semibold">
                {formatPrice(product.price, store.currency)}
              </p>
            </div>
            {isOutOfStock ? (
              <button
                type="button"
                disabled
                style={{ backgroundColor: surfaceBg, color: mutedText, borderColor }}
                className="min-h-[42px] px-5 py-2 text-[12px] font-medium rounded-full border cursor-not-allowed shrink-0"
              >
                Unavailable
              </button>
            ) : (
              <a
                href={inquiryHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor, color: accentInk }}
                className="min-h-[42px] px-5 py-2 text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 shrink-0 hover:opacity-90 transition-opacity"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Inquire</span>
              </a>
            )}
          </div>
        )}
      </motion.div>
    );
  };

  const renderStoreFooter = () => (
    <footer
      style={{ backgroundColor: bgColor, borderColor }}
      className={`border-t mt-20 ${selectedProduct && !previewMode ? 'hidden md:block' : ''}`}
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <StoreLogo
              name={store.name || 'Store'}
              logoText={store.logoText || 'TS'}
              logoUrl={store.logoUrl}
              size="xs"
            />
            <span className="text-[14px] font-semibold tracking-[-0.02em]">
              {store.name || 'Your Store'}
            </span>
          </div>
          <p style={{ color: mutedText }} className="text-[12px] leading-relaxed">
            {[
              store.address || store.location,
              store.operatingHours,
              showWhatsappNumber ? store.whatsapp : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 pt-1">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: mutedText }}
                  className="text-[12px] font-medium hover:opacity-100 opacity-85 inline-flex items-center gap-0.5 transition-opacity"
                >
                  <span>{social.label}</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {allowReports && (
            <button
              type="button"
              onClick={() => {
                setReportSubmitted(false);
                setReportError('');
                setReportModalOpen(true);
              }}
              style={{ color: subtleText }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium hover:opacity-80 transition-opacity cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          )}

          <a
            href={generalWhatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{ backgroundColor: accentColor, color: accentInk }}
            className="min-h-[40px] inline-flex items-center gap-2 px-5 py-2 text-[13px] font-medium rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 stroke-[2]" />
            <span>Contact on WhatsApp</span>
          </a>
        </div>
      </div>

      <div
        style={{ borderColor, color: subtleText }}
        className="border-t px-5 sm:px-8 py-4 text-center text-[11px]"
      >
        Powered by Tunza.store
      </div>
    </footer>
  );

  const stickyPos = previewMode ? 'relative' : 'sticky top-0';

  return (
    <div
      style={{ backgroundColor: bgColor, color: textColor }}
      className={`${previewMode ? 'min-h-[600px]' : 'min-h-screen'} flex flex-col transition-colors duration-300 ${fontClass}`}
    >
      {/* TEMPLATE 1: MINIMAL (Quiet Apple-inspired Gallery) */}
      {activeTemplate === 'minimal' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: headerBg, borderColor }}
            className={`${stickyPos} z-20 border-b backdrop-blur-xl`}
          >
            <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
              >
                <StoreLogo
                  name={store.name || 'Store'}
                  logoText={store.logoText || 'TS'}
                  logoUrl={store.logoUrl}
                  size="sm"
                  className="!rounded-xl !border-black/[0.08] shrink-0"
                />
                <span className="text-[15px] font-semibold tracking-[-0.02em] truncate">
                  {store.name || 'Your Store'}
                </span>
              </button>

              <a
                href={generalWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor, color: accentInk }}
                className="min-h-[38px] px-4 py-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 stroke-[2]" />
                <span>Inquire</span>
              </a>
            </div>
          </header>

          <AnimatePresence mode="wait">
            {selectedProduct ? (
              renderProductDetail(selectedProduct)
            ) : (
              <motion.main
                key="minimal-grid"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-8 space-y-12 sm:space-y-16"
              >
                {/* Hero */}
                <section className="max-w-2xl mx-auto text-center space-y-5">
                  <p style={{ color: subtleText }} className="text-[13px] font-medium">
                    {[store.businessCategory, store.location]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                    {heroHeadline}
                  </h1>
                  {store.description && (
                    <p
                      style={{ color: mutedText }}
                      className="text-[15px] sm:text-[17px] leading-[1.6] max-w-xl mx-auto"
                    >
                      {store.description}
                    </p>
                  )}

                  <div className="pt-2 max-w-sm mx-auto relative">
                    <Search
                      style={{ color: subtleText }}
                      className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search offerings..."
                      style={{ backgroundColor: surfaceBg, color: textColor }}
                      className="w-full min-h-[44px] pl-11 pr-4 py-2.5 text-[14px] rounded-full border border-transparent focus:outline-none transition-colors"
                    />
                  </div>

                  {renderCategoryTabs('minimal', 'center')}
                </section>

                {/* Product Grid */}
                {filteredProducts.length === 0 ? (
                  renderEmptyCatalog()
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                    {filteredProducts.map((product) => (
                      <article
                        key={product.id}
                        style={{ backgroundColor: cardBg, borderColor }}
                        className={`group rounded-3xl border overflow-hidden transition-all duration-300 ease-apple hover:-translate-y-1 ${cardShadowClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetail(product)}
                          className="w-full text-left block cursor-pointer"
                        >
                          <div
                            style={{ backgroundColor: surfaceBg }}
                            className="overflow-hidden"
                          >
                            <ProductImage
                              src={product.image}
                              alt={product.name}
                              className="w-full aspect-[4/3] group-hover:scale-[1.03] transition-transform duration-500 ease-apple"
                            />
                          </div>
                          <div className="p-5 space-y-1">
                            <p style={{ color: subtleText }} className="text-[12px]">
                              {product.category || store.businessCategory}
                              {product.stock <= 0 ? ' · Unavailable' : ''}
                            </p>
                            <div className="flex items-baseline justify-between gap-3">
                              <h2 className="text-[16px] font-semibold tracking-[-0.015em] truncate">
                                {product.name}
                              </h2>
                              <span
                                style={{ color: textColor }}
                                className="text-[14px] font-semibold tabular-nums shrink-0 opacity-90"
                              >
                                {formatPrice(product.price, store.currency)}
                              </span>
                            </div>
                          </div>
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </motion.main>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* TEMPLATE 2: MODERN (Split Hero + Crisp Commerce Cards) */}
      {activeTemplate === 'modern' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: headerBg, borderColor }}
            className={`${stickyPos} z-20 border-b backdrop-blur-xl`}
          >
            <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 min-w-0 shrink-0 cursor-pointer"
              >
                <StoreLogo
                  name={store.name || 'Store'}
                  logoText={store.logoText || 'TS'}
                  logoUrl={store.logoUrl}
                  size="sm"
                  className="!rounded-xl !border-black/[0.08] shrink-0"
                />
                <span className="text-[15px] font-semibold tracking-[-0.02em] truncate">
                  {store.name || 'Your Store'}
                </span>
              </button>

              <div className="hidden md:flex items-center flex-1 max-w-md relative">
                <Search
                  style={{ color: subtleText }}
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search catalog..."
                  style={{ backgroundColor: surfaceBg, color: textColor }}
                  className="w-full min-h-[38px] pl-10 pr-4 py-1.5 text-[13px] rounded-full focus:outline-none transition-colors"
                />
              </div>

              <a
                href={generalWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor, color: accentInk }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 stroke-[2]" />
                <span>Inquire</span>
              </a>
            </div>
          </header>

          <AnimatePresence mode="wait">
            {selectedProduct ? (
              renderProductDetail(selectedProduct)
            ) : (
              <motion.main
                key="modern-grid"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-8 space-y-10 sm:space-y-12"
              >
                {/* Split Showcase Hero */}
                <section
                  style={{ backgroundColor: cardBg, borderColor }}
                  className={`grid grid-cols-1 lg:grid-cols-12 rounded-[28px] border overflow-hidden items-stretch ${heroShadowClass}`}
                >
                  <div className="lg:col-span-6 p-7 sm:p-12 flex flex-col justify-between gap-8">
                    <div className="space-y-4">
                      <p style={{ color: subtleText }} className="text-[12px] font-medium">
                        {[store.businessCategory, store.location]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <h1 className="text-[clamp(2rem,4vw,3.25rem)] font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                        {heroHeadline}
                      </h1>
                      {store.description && (
                        <p
                          style={{ color: mutedText }}
                          className="text-[15px] leading-[1.6] max-w-md"
                        >
                          {store.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href="#modern-catalog"
                        style={{ backgroundColor: accentColor, color: accentInk }}
                        className="min-h-[44px] inline-flex items-center px-6 py-2.5 text-[13px] font-medium rounded-full hover:opacity-90 transition-opacity"
                      >
                        Browse catalog
                      </a>
                      <a
                        href={generalWhatsAppHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: textColor, borderColor }}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 text-[13px] font-medium rounded-full border hover:opacity-75 transition-opacity"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Message us</span>
                      </a>
                    </div>
                  </div>
                  <div className="lg:col-span-6 min-h-[240px] lg:min-h-[380px] overflow-hidden">
                    <ProductImage
                      src={heroImageSrc}
                      alt={store.name}
                      className="w-full h-full aspect-[16/10] lg:aspect-auto"
                    />
                  </div>
                </section>

                {/* Filter bar */}
                <div
                  id="modern-catalog"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="md:hidden relative w-full">
                    <Search
                      style={{ color: subtleText }}
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search catalog..."
                      style={{ backgroundColor: surfaceBg, color: textColor }}
                      className="w-full min-h-[42px] pl-10 pr-4 py-2 text-[14px] rounded-full focus:outline-none"
                    />
                  </div>

                  {renderCategoryTabs('modern')}

                  <span
                    style={{ color: subtleText }}
                    className="text-[12px] font-medium tabular-nums shrink-0"
                  >
                    {filteredProducts.length}{' '}
                    {filteredProducts.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {filteredProducts.length === 0 ? (
                  renderEmptyCatalog()
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredProducts.map((product) => (
                      <article
                        key={product.id}
                        style={{ backgroundColor: cardBg, borderColor }}
                        className={`group rounded-3xl border overflow-hidden flex flex-col justify-between transition-all duration-300 ease-apple hover:-translate-y-1 ${cardShadowClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetail(product)}
                          className="text-left block w-full cursor-pointer"
                        >
                          <div
                            style={{ backgroundColor: surfaceBg }}
                            className="overflow-hidden"
                          >
                            <ProductImage
                              src={product.image}
                              alt={product.name}
                              className="w-full aspect-[4/3] group-hover:scale-[1.03] transition-transform duration-500 ease-apple"
                            />
                          </div>
                          <div className="p-5 pb-3 space-y-1">
                            <p style={{ color: subtleText }} className="text-[12px]">
                              {product.category || store.businessCategory}
                            </p>
                            <h2 className="text-[16px] font-semibold tracking-[-0.015em] truncate">
                              {product.name}
                            </h2>
                            <p className="text-[15px] font-medium tabular-nums pt-0.5">
                              {formatPrice(product.price, store.currency)}
                            </p>
                          </div>
                        </button>
                        <div className="px-5 pb-5 pt-2">
                          {product.stock <= 0 ? (
                            <button
                              type="button"
                              disabled
                              style={{ color: mutedText, backgroundColor: surfaceBg }}
                              className="w-full min-h-[40px] py-2 text-[12px] font-medium rounded-full cursor-not-allowed"
                            >
                              Unavailable
                            </button>
                          ) : (
                            <a
                              href={getProductInquiryHref(
                                product,
                                product.variants[0] ?? 'Standard'
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ backgroundColor: surfaceBg, color: textColor }}
                              className="w-full min-h-[40px] py-2 text-[12px] font-medium rounded-full hover:opacity-80 transition-opacity inline-flex items-center justify-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Inquire</span>
                            </a>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </motion.main>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* TEMPLATE 3: BOUTIQUE (Editorial Serif Luxury) */}
      {activeTemplate === 'boutique' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: headerBg, borderColor }}
            className={`${stickyPos} z-20 border-b backdrop-blur-xl`}
          >
            <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] truncate cursor-pointer"
              >
                {store.name || 'Your Store'}
              </button>

              <a
                href={generalWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: textColor, borderColor }}
                className="min-h-[38px] px-4 py-1.5 text-[12px] font-medium rounded-full border hover:opacity-75 transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Inquire</span>
              </a>
            </div>
          </header>

          <AnimatePresence mode="wait">
            {selectedProduct ? (
              renderProductDetail(selectedProduct)
            ) : (
              <motion.main
                key="boutique-grid"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-8 space-y-12 sm:space-y-16"
              >
                {/* Full-bleed Framed Editorial Hero */}
                <section
                  style={{ borderColor }}
                  className={`relative rounded-[28px] overflow-hidden border ${heroShadowClass}`}
                >
                  <ProductImage
                    src={heroImageSrc}
                    alt={store.name}
                    className="w-full aspect-[16/9] max-h-[460px]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6 sm:p-12 text-white">
                    <p className="text-[12px] font-medium text-white/80">
                      {[store.businessCategory, store.location]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <h1 className="font-serif text-[clamp(2rem,4.5vw,3.5rem)] font-medium leading-[1.08] mt-2 text-balance">
                      {heroHeadline}
                    </h1>
                    {store.description && (
                      <p className="text-[14px] sm:text-[15px] text-white/82 max-w-lg mt-2.5 leading-relaxed line-clamp-2">
                        {store.description}
                      </p>
                    )}
                  </div>
                </section>

                {/* Minimal Hairline Toolbar */}
                <div
                  style={{ borderColor }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5"
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <span
                      style={{ color: subtleText }}
                      className="text-[12px] tabular-nums"
                    >
                      {filteredProducts.length} curated{' '}
                      {filteredProducts.length === 1 ? 'piece' : 'pieces'}
                    </span>
                    {renderCategoryTabs('boutique')}
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search
                      style={{ color: subtleText }}
                      className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter collection..."
                      style={{ backgroundColor: surfaceBg, color: textColor }}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-[13px] rounded-full focus:outline-none"
                    />
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  renderEmptyCatalog()
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                    {filteredProducts.map((product) => (
                      <article
                        key={product.id}
                        style={{ backgroundColor: cardBg, borderColor }}
                        className={`group rounded-3xl border overflow-hidden transition-all duration-300 ease-apple hover:-translate-y-1 ${cardShadowClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetail(product)}
                          className="w-full text-left block cursor-pointer"
                        >
                          <div
                            style={{ backgroundColor: surfaceBg }}
                            className="overflow-hidden"
                          >
                            <ProductImage
                              src={product.image}
                              alt={product.name}
                              className="w-full aspect-[4/3] group-hover:scale-[1.03] transition-transform duration-500 ease-apple"
                            />
                          </div>
                          <div className="p-5 sm:p-6 flex items-baseline justify-between gap-4">
                            <div className="min-w-0">
                              <p style={{ color: subtleText }} className="text-[12px]">
                                {product.category || store.businessCategory}
                                {product.stock <= 0 ? ' · Unavailable' : ''}
                              </p>
                              <h3 className="font-serif text-[20px] font-medium truncate mt-0.5">
                                {product.name}
                              </h3>
                            </div>
                            <span className="text-[14px] font-medium tabular-nums shrink-0 opacity-90">
                              {formatPrice(product.price, store.currency)}
                            </span>
                          </div>
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </motion.main>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* TEMPLATE 4: MARKET (Search-First, Clean High-Density Catalog) */}
      {activeTemplate === 'market' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: headerBg, borderColor }}
            className={`${stickyPos} z-20 border-b backdrop-blur-xl`}
          >
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 shrink-0 cursor-pointer"
              >
                <StoreLogo
                  name={store.name || 'Store'}
                  logoText={store.logoText || 'TS'}
                  logoUrl={store.logoUrl}
                  size="sm"
                  className="!rounded-xl !border-black/[0.08]"
                />
                <span className="text-[15px] font-semibold tracking-[-0.02em]">
                  {store.name || 'Your Store'}
                </span>
              </button>

              <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:max-w-lg relative">
                <Search
                  style={{ color: subtleText }}
                  className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${store.name || 'store'}...`}
                  style={{ backgroundColor: surfaceBg, color: textColor }}
                  className="w-full min-h-[40px] pl-11 pr-4 py-2 text-[14px] rounded-full focus:outline-none transition-colors"
                />
              </div>

              <a
                href={generalWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor, color: accentInk }}
                className="order-2 sm:order-3 min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 stroke-[2]" />
                <span>WhatsApp</span>
              </a>
            </div>
          </header>

          <AnimatePresence mode="wait">
            {selectedProduct ? (
              renderProductDetail(selectedProduct)
            ) : (
              <motion.main
                key="market-grid"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="max-w-7xl mx-auto px-5 sm:px-8 pt-8 pb-8 space-y-6"
              >
                {/* Compact Store Banner */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2">
                  <div className="space-y-1">
                    <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.03em] leading-tight">
                      {heroHeadline}
                    </h1>
                    {store.description && (
                      <p
                        style={{ color: mutedText }}
                        className="text-[14px] max-w-2xl leading-relaxed"
                      >
                        {store.description}
                      </p>
                    )}
                  </div>
                  <select
                    aria-label="Sort offerings"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as 'default' | 'price-asc' | 'price-desc'
                      )
                    }
                    style={{ backgroundColor: surfaceBg, color: textColor }}
                    className="min-h-[38px] px-4 py-1.5 text-[13px] font-medium rounded-full focus:outline-none shrink-0 self-start sm:self-auto"
                  >
                    <option value="default">Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </div>

                {renderCategoryTabs('market')}

                {filteredProducts.length === 0 ? (
                  renderEmptyCatalog()
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                    {filteredProducts.map((product) => (
                      <article
                        key={product.id}
                        style={{ backgroundColor: cardBg, borderColor }}
                        className={`group rounded-3xl border overflow-hidden flex flex-col justify-between transition-all duration-300 ease-apple hover:-translate-y-1 ${cardShadowClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetail(product)}
                          className="text-left block w-full cursor-pointer"
                        >
                          <div
                            style={{ backgroundColor: surfaceBg }}
                            className="overflow-hidden"
                          >
                            <ProductImage
                              src={product.image}
                              alt={product.name}
                              className="w-full aspect-[4/3] group-hover:scale-[1.03] transition-transform duration-500 ease-apple"
                            />
                          </div>
                          <div className="p-4 pb-2 space-y-0.5">
                            <p style={{ color: subtleText }} className="text-[11px]">
                              {product.category || store.businessCategory}
                            </p>
                            <h2 className="text-[14px] font-semibold tracking-[-0.015em] truncate">
                              {product.name}
                            </h2>
                            <p className="text-[14px] font-medium tabular-nums pt-0.5">
                              {formatPrice(product.price, store.currency)}
                            </p>
                          </div>
                        </button>
                        <div className="p-4 pt-2 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openProductDetail(product)}
                            style={{ backgroundColor: surfaceBg, color: textColor }}
                            className="min-h-[36px] py-1.5 text-[12px] font-medium rounded-full hover:opacity-80 transition-opacity cursor-pointer"
                          >
                            Details
                          </button>
                          {product.stock <= 0 ? (
                            <button
                              type="button"
                              disabled
                              style={{ color: mutedText, backgroundColor: surfaceBg }}
                              className="min-h-[36px] py-1.5 text-[12px] font-medium rounded-full cursor-not-allowed opacity-60"
                            >
                              Unavailable
                            </button>
                          ) : (
                            <a
                              href={getProductInquiryHref(
                                product,
                                product.variants[0] ?? 'Standard'
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ backgroundColor: accentColor, color: accentInk }}
                              className="min-h-[36px] py-1.5 text-[12px] font-medium rounded-full hover:opacity-90 inline-flex items-center justify-center gap-1 transition-opacity"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Inquire</span>
                            </a>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </motion.main>
            )}
          </AnimatePresence>
        </div>
      )}

      {renderStoreFooter()}

      {/* Storefront Safety Report Modal */}
      <AnimatePresence>
        {reportModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/40 backdrop-blur-[4px]"
            role="dialog"
            aria-modal="true"
            onClick={() => setReportModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md bg-white text-[#1D1D1F] border border-black/[0.08] rounded-t-3xl sm:rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.18)] overflow-hidden max-h-[90dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between shrink-0">
                <h2 className="text-[15px] font-semibold">Report {store.name}</h2>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  aria-label="Close report dialog"
                  className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {reportSubmitted ? (
                <div className="p-6 pb-safe">
                  <ReportSentConfirmation
                    title="Your report has been sent"
                    description="Thank you. The Tunza moderation team will review this report shortly."
                    actionLabel="Done"
                    onAction={() => setReportModalOpen(false)}
                    fullWidthAction
                  />
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitPublicReport}
                  className="p-6 space-y-4 overflow-y-auto pb-safe"
                >
                  {reportError && (
                    <div className="px-3.5 py-2.5 text-[12px] bg-red-50 border border-red-200/70 text-red-700 rounded-2xl">
                      {reportError}
                    </div>
                  )}

                  <div>
                    <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                      Reason
                    </label>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full min-h-[44px] px-4 py-2.5 text-[14px] bg-[#F5F5F7] rounded-2xl focus:outline-none"
                    >
                      {VISITOR_REPORT_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                      Details
                    </label>
                    <textarea
                      rows={3}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Share what happened..."
                      className="w-full px-4 py-3 text-[14px] bg-[#F5F5F7] rounded-2xl focus:outline-none resize-y"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                      Your name or phone (optional)
                    </label>
                    <input
                      type="text"
                      value={reporterContact}
                      onChange={(e) => setReporterContact(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[44px] px-4 py-2.5 text-[14px] bg-[#F5F5F7] rounded-2xl focus:outline-none"
                    />
                  </div>

                  {!auth.currentUser && (
                    <p className="text-[11px] text-[#86868B] leading-relaxed">
                      Submitting will prompt a quick Google sign-in so reports stay authentic.
                    </p>
                  )}

                  <div className="pt-1 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(false)}
                      className="min-h-[42px] px-5 py-2 text-[13px] font-medium text-[#6E6E73] bg-[#F5F5F7] rounded-full hover:bg-[#E8E8ED] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={reportSubmitting}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      {reportSubmitting && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>
                        {auth.currentUser ? 'Submit report' : 'Verify & submit'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
