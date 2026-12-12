import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { signInWithPopup } from 'firebase/auth';
import {
  Search,
  ArrowLeft,
  MessageCircle,
  MapPin,
  Flag,
  X,
  Loader2,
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
}

const VISITOR_REPORT_REASONS = [
  'Unresponsive contact number',
  'Misleading product listing',
  'Suspected scam or impersonation',
  'Inappropriate content',
  'Other',
];

function getYiqBrightness(hexColor: string): number {
  const clean = hexColor.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 255;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function getContrastInk(hexColor: string): string {
  return getYiqBrightness(hexColor) >= 145 ? '#111111' : '#FFFFFF';
}

export function StorefrontExperience({
  store,
  products,
  activeTemplate,
  onProductView,
}: StorefrontExperienceProps) {
  const [searchQuery, setSearchQuery] = useState('');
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
  }, [store.handle]);

  const showWhatsappNumber = store.showWhatsappPublicly !== false;
  const allowReports = store.allowCustomerReports !== false;

  // Custom Appearance Theme
  const bgColor = store.backgroundColor || '#FFFFFF';
  const textColor = store.textColor || '#111111';
  const accentColor = store.accentColor || '#111111';
  const accentInk = getContrastInk(accentColor);
  const isDarkSurface = getYiqBrightness(bgColor) < 128;

  const surfaceBg = isDarkSurface ? 'rgba(255,255,255,0.06)' : '#F5F5F7';
  const cardBg = isDarkSurface ? 'rgba(255,255,255,0.04)' : '#FFFFFF';
  const mutedText = isDarkSurface ? 'rgba(255,255,255,0.66)' : '#737373';
  const borderColor = isDarkSurface ? 'rgba(255,255,255,0.14)' : 'rgba(17,17,17,0.1)';

  const fontClass =
    store.fontFamily === 'serif'
      ? 'font-serif'
      : store.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const list = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, searchQuery, sortBy]);

  const openProductDetail = (product: Product) => {
    setSelectedProduct(product);
    setSelectedVariant(product.variants[0] ?? 'Standard');
    onProductView?.(product.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const publicWhatsapp = showWhatsappNumber ? store.whatsapp : '';

  const getProductInquiryHref = (product: Product, variant: string) => {
    return formatWhatsAppLink(
      publicWhatsapp,
      `Hello ${store.name}, I would like to inquire about ${product.name} (${variant}) listed at ${formatPrice(
        product.price,
        store.currency
      )}. Is it currently available?`
    );
  };

  const generalWhatsAppHref = formatWhatsAppLink(
    publicWhatsapp,
    `Hello ${store.name}, I have an inquiry about your store inventory.`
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

  // PRODUCT DETAIL PAGE
  const renderProductDetail = (product: Product) => {
    const activeVariant = selectedVariant || product.variants[0] || 'Standard';
    const inquiryHref = getProductInquiryHref(product, activeVariant);
    return (
      <motion.div
        key={`detail-${product.id}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 pb-24 md:py-14">
          <button
            type="button"
            onClick={() => setSelectedProduct(null)}
            style={{ color: mutedText }}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm hover:opacity-75 transition-opacity mb-5 sm:mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {store.name}</span>
          </button>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 lg:gap-14 items-start">
            <div className="md:col-span-7">
              <div
                style={{ backgroundColor: surfaceBg, borderColor }}
                className="rounded-2xl overflow-hidden border apple-card"
              >
                <ProductImage
                  src={product.image}
                  alt={product.name}
                  className="w-full aspect-[4/3]"
                />
              </div>
            </div>

            <div className="md:col-span-5 md:sticky md:top-20 space-y-5 sm:space-y-6">
              <div style={{ borderColor }} className="space-y-2 border-b pb-5 sm:pb-6">
                <h1
                  className={`text-2xl sm:text-3xl font-semibold tracking-[-0.025em] ${
                    activeTemplate === 'boutique' ? 'font-serif font-medium' : ''
                  }`}
                >
                  {product.name}
                </h1>
                <div className="text-lg font-mono tabular-nums pt-1">
                  {formatPrice(product.price, store.currency)}
                </div>
              </div>

              <p style={{ color: mutedText }} className="text-sm leading-relaxed">
                {product.description}
              </p>

              <div className="space-y-2.5">
                <span style={{ color: mutedText }} className="block text-xs font-medium">
                  Available options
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
                        className="min-h-[42px] px-4 py-2 text-xs font-medium rounded-xl border transition-colors"
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hidden md:block pt-2">
                <a
                  href={inquiryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: accentColor, color: accentInk }}
                  className="w-full min-h-[48px] py-3.5 px-5 text-sm font-medium rounded-full hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Inquire on WhatsApp</span>
                </a>
              </div>

              <div
                style={{ borderColor, color: mutedText }}
                className="pt-4 border-t text-xs space-y-1.5"
              >
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{store.address || store.location}</span>
                </p>
                {store.operatingHours && <p>{store.operatingHours}</p>}
                {showWhatsappNumber && <p className="font-mono">{store.whatsapp}</p>}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Sticky Inquiry Bar */}
        <div
          style={{ backgroundColor: bgColor, borderColor }}
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t px-4 py-3 pb-safe flex items-center justify-between gap-3 backdrop-blur-sm"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">{product.name}</p>
            <div className="text-sm font-mono tabular-nums font-semibold">
              {formatPrice(product.price, store.currency)}
            </div>
          </div>
          <a
            href={inquiryHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{ backgroundColor: accentColor, color: accentInk }}
            className="min-h-[44px] px-5 py-2.5 text-xs font-medium rounded-full inline-flex items-center justify-center gap-1.5 shrink-0 hover:opacity-90 transition-opacity"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Inquire</span>
          </a>
        </div>
      </motion.div>
    );
  };

  const renderEmptyCatalog = () => (
    <div className="py-20 text-center space-y-2">
      <p className="text-sm font-medium">No products available</p>
      <p style={{ color: mutedText }} className="text-xs">
        {searchQuery
          ? `No items matched "${searchQuery}".`
          : 'This store has not added any products yet.'}
      </p>
    </div>
  );

  const facebookHref = sanitizeSocialUrl(store.socialFacebook, 'facebook');
  const instagramHref = sanitizeSocialUrl(store.socialInstagram, 'instagram');
  const tiktokHref = sanitizeSocialUrl(store.socialTiktok, 'tiktok');
  const socialLinks = [
    facebookHref ? { label: 'Facebook', href: facebookHref } : null,
    instagramHref ? { label: 'Instagram', href: instagramHref } : null,
    tiktokHref ? { label: 'TikTok', href: tiktokHref } : null,
  ].filter((item): item is { label: string; href: string } => Boolean(item));

  const renderStoreFooter = () => (
    <footer
      style={{ backgroundColor: bgColor, borderColor }}
      className={`border-t mt-16 ${selectedProduct ? 'hidden md:block' : ''}`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <StoreLogo
              name={store.name}
              logoText={store.logoText}
              logoUrl={store.logoUrl}
              size="xs"
            />
            <span className="text-sm font-semibold tracking-[-0.015em]">
              {store.name}
            </span>
          </div>
          <p style={{ color: mutedText }} className="text-xs">
            {store.address || store.location}
            {store.operatingHours ? ` · ${store.operatingHours}` : ''}
            {showWhatsappNumber && store.whatsapp ? ` · ${store.whatsapp}` : ''}
          </p>
          {socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: mutedText }}
                  className="text-xs underline underline-offset-4 hover:opacity-80 transition-opacity"
                >
                  {social.label}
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
              style={{ color: mutedText }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs hover:opacity-80 transition-opacity"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report store</span>
            </button>
          )}

          <a
            href={generalWhatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{ borderColor, color: textColor }}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-full hover:opacity-80 transition-opacity"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Inquire on WhatsApp</span>
          </a>
        </div>
      </div>
    </footer>
  );

  return (
    <div
      style={{ backgroundColor: bgColor, color: textColor }}
      className={`min-h-screen flex flex-col ${fontClass}`}
    >
      {/* TEMPLATE 1: MINIMAL */}
      {activeTemplate === 'minimal' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: bgColor, borderColor }}
            className="border-b sticky top-0 z-20"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
              <div
                style={{ color: mutedText }}
                className="w-28 hidden sm:block text-xs truncate"
              >
                {store.location}
              </div>

              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 min-w-0 min-h-[44px]"
              >
                <StoreLogo
                  name={store.name}
                  logoText={store.logoText}
                  logoUrl={store.logoUrl}
                  size="sm"
                />
                <span className="text-[15px] font-semibold tracking-[-0.02em] truncate">
                  {store.name}
                </span>
              </button>

              <div className="flex items-center justify-end sm:w-28 shrink-0">
                <a
                  href={generalWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: accentColor }}
                  className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-75 transition-opacity whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </header>

          {selectedProduct ? (
            renderProductDetail(selectedProduct)
          ) : (
            <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-16 space-y-10 sm:space-y-12">
              <div className="max-w-xl mx-auto text-center space-y-5">
                <p style={{ color: mutedText }} className="text-sm sm:text-base leading-relaxed">
                  {store.description}
                </p>
                <div className="relative max-w-sm mx-auto">
                  <Search
                    style={{ color: mutedText }}
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search inventory..."
                    style={{
                      backgroundColor: surfaceBg,
                      color: textColor,
                      borderColor,
                    }}
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-base sm:text-sm border rounded-full focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                renderEmptyCatalog()
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-8 sm:gap-x-8 sm:gap-y-14">
                  {filteredProducts.map((product) => (
                    <article key={product.id} className="group">
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="w-full text-left block"
                      >
                        <div
                          style={{ backgroundColor: surfaceBg }}
                          className="overflow-hidden rounded-2xl mb-2.5 sm:mb-3.5"
                        >
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                            className="w-full aspect-[4/3] group-hover:scale-[1.02] transition-transform duration-300 ease-apple"
                          />
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 px-0.5">
                          <h2 className="text-sm sm:text-[15px] font-medium tracking-[-0.015em] truncate">
                            {product.name}
                          </h2>
                          <span
                            style={{ color: mutedText }}
                            className="text-xs font-mono tabular-nums shrink-0"
                          >
                            {formatPrice(product.price, store.currency)}
                          </span>
                        </div>
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {/* TEMPLATE 2: MODERN COMMERCE */}
      {activeTemplate === 'modern' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: bgColor, borderColor }}
            className="border-b sticky top-0 z-20"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 min-w-0 min-h-[44px]"
              >
                <StoreLogo
                  name={store.name}
                  logoText={store.logoText}
                  logoUrl={store.logoUrl}
                  size="sm"
                />
                <span className="text-[15px] font-semibold tracking-[-0.02em] truncate">
                  {store.name}
                </span>
              </button>

              <div className="hidden md:flex items-center flex-1 max-w-md relative">
                <Search
                  style={{ color: mutedText }}
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search inventory..."
                  style={{
                    backgroundColor: surfaceBg,
                    color: textColor,
                    borderColor,
                  }}
                  className="w-full pl-10 pr-4 py-2 text-sm border rounded-full focus:outline-none transition-colors"
                />
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <a
                  href={generalWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: accentColor, color: accentInk }}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-full hover:opacity-90 transition-opacity"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Inquire</span>
                </a>
              </div>
            </div>
          </header>

          {selectedProduct ? (
            renderProductDetail(selectedProduct)
          ) : (
            <main className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
              <section
                style={{ backgroundColor: cardBg, borderColor }}
                className="grid grid-cols-1 lg:grid-cols-12 border rounded-2xl apple-card overflow-hidden items-stretch"
              >
                <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <p style={{ color: mutedText }} className="text-xs">
                      {store.location}
                    </p>
                    <h1 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em]">
                      {store.name}
                    </h1>
                    <p style={{ color: mutedText }} className="text-sm leading-relaxed">
                      {store.description}
                    </p>
                  </div>
                  <a
                    href="#modern-catalog"
                    style={{ backgroundColor: accentColor, color: accentInk }}
                    className="min-h-[42px] inline-flex items-center self-start px-5 py-2.5 text-xs font-medium rounded-full hover:opacity-90 transition-opacity"
                  >
                    Browse inventory
                  </a>
                </div>
                <div className="lg:col-span-7 min-h-[200px] sm:min-h-[240px]">
                  <ProductImage
                    src={HERO_IMAGE}
                    alt={store.name}
                    className="w-full h-full aspect-[16/9] lg:aspect-auto"
                  />
                </div>
              </section>

              <div id="modern-catalog" className="space-y-4">
                <div className="md:hidden relative">
                  <Search
                    style={{ color: mutedText }}
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search inventory..."
                    style={{
                      backgroundColor: cardBg,
                      color: textColor,
                      borderColor,
                    }}
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-base border rounded-full focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end">
                  <span style={{ color: mutedText }} className="text-xs tabular-nums">
                    {filteredProducts.length} items
                  </span>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                renderEmptyCatalog()
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-6">
                  {filteredProducts.map((product) => (
                    <article
                      key={product.id}
                      style={{ backgroundColor: cardBg, borderColor }}
                      className="group border rounded-2xl apple-card overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="text-left block w-full"
                      >
                        <div
                          style={{ backgroundColor: surfaceBg }}
                          className="overflow-hidden"
                        >
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                            className="w-full aspect-[4/3] group-hover:scale-[1.02] transition-transform duration-300 ease-apple"
                          />
                        </div>
                        <div className="p-3.5 sm:p-5 space-y-1">
                          <h2 className="text-sm sm:text-[15px] font-medium tracking-[-0.015em] truncate">
                            {product.name}
                          </h2>
                          <div className="text-xs sm:text-sm font-mono tabular-nums pt-0.5">
                            {formatPrice(product.price, store.currency)}
                          </div>
                        </div>
                      </button>
                      <div className="px-3.5 pb-3.5 sm:px-5 sm:pb-5">
                        <a
                          href={getProductInquiryHref(
                            product,
                            product.variants[0] ?? 'Standard'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ borderColor, color: textColor }}
                          className="w-full min-h-[40px] py-2 text-xs font-medium border rounded-full hover:opacity-80 transition-opacity inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Inquire</span>
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {/* TEMPLATE 3: BOUTIQUE */}
      {activeTemplate === 'boutique' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: bgColor, borderColor }}
            className="border-b sticky top-0 z-20"
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="font-serif text-lg sm:text-xl font-medium tracking-tight truncate min-h-[44px]"
              >
                {store.name}
              </button>

              <a
                href={generalWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: accentColor }}
                className="min-h-[44px] px-2 text-xs font-medium uppercase tracking-wider hover:opacity-70 transition-opacity inline-flex items-center gap-1.5 shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Inquire</span>
              </a>
            </div>
          </header>

          {selectedProduct ? (
            renderProductDetail(selectedProduct)
          ) : (
            <main className="max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-14 space-y-10 sm:space-y-14">
              <section
                style={{ borderColor }}
                className="relative rounded-2xl overflow-hidden border apple-card"
              >
                <ProductImage
                  src={HERO_IMAGE}
                  alt={store.name}
                  className="w-full aspect-[16/9] max-h-[420px]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-5 sm:p-10 text-white">
                  <p className="text-xs text-white/80">{store.location}</p>
                  <h1 className="font-serif text-2xl sm:text-4xl font-medium mt-1">
                    {store.name}
                  </h1>
                  <p className="text-xs sm:text-sm text-white/80 max-w-md mt-1.5 line-clamp-2">
                    {store.description}
                  </p>
                </div>
              </section>

              <div
                style={{ borderColor }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4"
              >
                <span style={{ color: mutedText }} className="text-xs tabular-nums">
                  {filteredProducts.length} items
                </span>
                <div className="relative w-full sm:w-56">
                  <Search
                    style={{ color: mutedText }}
                    className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter..."
                    style={{
                      backgroundColor: surfaceBg,
                      color: textColor,
                      borderColor,
                    }}
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 text-base sm:text-xs border rounded-full focus:outline-none"
                  />
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                renderEmptyCatalog()
              ) : (
                <div className="grid grid-cols-2 gap-x-3.5 gap-y-8 sm:gap-x-10 sm:gap-y-14">
                  {filteredProducts.map((product) => (
                    <article key={product.id} className="group">
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="w-full text-left block"
                      >
                        <div
                          style={{ backgroundColor: surfaceBg, borderColor }}
                          className="overflow-hidden rounded-2xl border mb-2.5 sm:mb-3.5"
                        >
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                            className="w-full aspect-[4/3] group-hover:scale-[1.02] transition-transform duration-300 ease-apple"
                          />
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                          <h3 className="font-serif text-sm sm:text-lg font-medium truncate">
                            {product.name}
                          </h3>
                          <span className="text-xs font-mono tabular-nums shrink-0">
                            {formatPrice(product.price, store.currency)}
                          </span>
                        </div>
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {/* TEMPLATE 4: MARKET */}
      {activeTemplate === 'market' && (
        <div className="flex-1">
          <header
            style={{ backgroundColor: bgColor, borderColor }}
            className="border-b sticky top-0 z-20"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex items-center gap-2.5 shrink-0 min-h-[40px]"
              >
                <StoreLogo
                  name={store.name}
                  logoText={store.logoText}
                  logoUrl={store.logoUrl}
                  size="sm"
                />
                <span className="text-sm font-semibold tracking-[-0.015em]">
                  {store.name}
                </span>
              </button>

              <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:max-w-lg relative">
                <Search
                  style={{ color: mutedText }}
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${store.name}...`}
                  style={{
                    backgroundColor: surfaceBg,
                    color: textColor,
                    borderColor,
                  }}
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 text-base sm:text-sm border rounded-full focus:outline-none transition-colors"
                />
              </div>

              <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
                <a
                  href={generalWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: accentColor, color: accentInk }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full hover:opacity-90 transition-opacity"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </header>

          {selectedProduct ? (
            renderProductDetail(selectedProduct)
          ) : (
            <main className="max-w-7xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-5">
              <div
                style={{ backgroundColor: cardBg, borderColor }}
                className="border rounded-2xl apple-card p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <span style={{ color: mutedText }} className="text-xs px-1 tabular-nums">
                  All inventory ({filteredProducts.length})
                </span>

                <select
                  aria-label="Sort products"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as 'default' | 'price-asc' | 'price-desc'
                    )
                  }
                  style={{ backgroundColor: surfaceBg, color: textColor }}
                  className="min-h-[38px] px-3 py-1.5 text-sm sm:text-xs border border-transparent rounded-xl focus:outline-none"
                >
                  <option value="default">Default</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>

              {filteredProducts.length === 0 ? (
                renderEmptyCatalog()
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
                  {filteredProducts.map((product) => (
                    <article
                      key={product.id}
                      style={{ backgroundColor: cardBg, borderColor }}
                      className="group border rounded-2xl apple-card overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="text-left block w-full"
                      >
                        <div
                          style={{ backgroundColor: surfaceBg }}
                          className="overflow-hidden"
                        >
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                            className="w-full aspect-[4/3] group-hover:scale-[1.02] transition-transform duration-300 ease-apple"
                          />
                        </div>
                        <div className="p-3 sm:p-3.5 space-y-1">
                          <h2 className="text-xs sm:text-sm font-medium tracking-[-0.01em] truncate">
                            {product.name}
                          </h2>
                          <div className="text-xs sm:text-sm font-mono tabular-nums font-medium">
                            {formatPrice(product.price, store.currency)}
                          </div>
                        </div>
                      </button>
                      <div className="px-3 pb-3 sm:px-3.5 sm:pb-3.5 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => openProductDetail(product)}
                          style={{ borderColor, color: textColor }}
                          className="min-h-[38px] py-2 text-[11px] font-medium border rounded-full hover:opacity-80 transition-opacity"
                        >
                          Details
                        </button>
                        <a
                          href={getProductInquiryHref(
                            product,
                            product.variants[0] ?? 'Standard'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ backgroundColor: accentColor, color: accentInk }}
                          className="min-h-[38px] py-2 text-[11px] font-medium rounded-full hover:opacity-90 inline-flex items-center justify-center gap-1 transition-opacity"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Inquire</span>
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {renderStoreFooter()}

      {/* Storefront Safety Report Modal (Mobile slide-up sheet) */}
      <AnimatePresence>
        {reportModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            onClick={() => setReportModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] border-t sm:border border-[#E5E5E5] dark:border-[#262626] rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[90dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between shrink-0">
              <h2 className="text-sm font-semibold">Report {store.name}</h2>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report dialog"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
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
                className="p-5 sm:p-6 space-y-4 overflow-y-auto pb-safe"
              >
                {reportError && (
                  <div className="px-3.5 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                    {reportError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#737373] mb-1.5">
                    Reason
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl focus:outline-none"
                  >
                    {VISITOR_REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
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
                    placeholder="Share what happened..."
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#737373] mb-1.5">
                    Your name or phone (optional)
                  </label>
                  <input
                    type="text"
                    value={reporterContact}
                    onChange={(e) => setReporterContact(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl focus:outline-none"
                  />
                </div>

                {!auth.currentUser && (
                  <p className="text-[11px] text-[#737373] leading-relaxed">
                    Submitting will prompt a quick Google verification so moderation reports remain authentic.
                  </p>
                )}

                <div className="pt-1 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="min-h-[44px] px-4 py-2 text-xs text-[#737373]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reportSubmitting}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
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
