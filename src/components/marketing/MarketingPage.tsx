import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  Menu,
  MessageCircle,
  Palette,
  QrCode,
  ShieldCheck,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import { InfoPageId } from '../../types/tunza';
import { STORE_TEMPLATES } from '../../data/mockData';
import { BrandWordmark } from '../common/BrandWordmark';
import { AppWorkflowShowcase } from './AppWorkflowShowcase';

interface MarketingPageProps {
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenInfo: (page: InfoPageId) => void;
  onOpenPricing: () => void;
}

const FEATURES = [
  {
    index: '01',
    icon: Store,
    title: 'Your own storefront link',
    description:
      'Publish an uncluttered catalog under your own memorable .tunza.shop link with search-ready titles, brand accents, and clean store metadata.',
    span: 'md:col-span-2 lg:col-span-7',
    highlight: 'Custom .tunza.shop URL · Instant Live / Draft toggle',
  },
  {
    index: '02',
    icon: MessageCircle,
    title: 'Zero-fee WhatsApp inquiries',
    description:
      'Customers pick their size, color, or edition and tap straight into your WhatsApp chat with item details pre-filled.',
    span: 'md:col-span-1 lg:col-span-5',
    highlight: '0% platform commission',
  },
  {
    index: '03',
    icon: Smartphone,
    title: 'Crafted for mobile buyers',
    description:
      'Fast two-column product grids, instant search, category filters, and crisp product sheets engineered for phones.',
    span: 'md:col-span-1 lg:col-span-5',
    highlight: 'Sub-second catalog browsing',
  },
  {
    index: '04',
    icon: Palette,
    title: 'Four curated layouts',
    description:
      'Switch anytime between Minimal, Modern Commerce, Boutique, and Market with matched typography and accent colors.',
    span: 'md:col-span-2 lg:col-span-7',
    highlight: '4 templates · Live theme preview',
  },
  {
    index: '05',
    icon: QrCode,
    title: 'Printable QR business card',
    description:
      'Generate a crisp monochrome QR card ready for counter displays, packaging inserts, and customer receipts.',
    span: 'md:col-span-1 lg:col-span-6',
    highlight: 'High-contrast print export',
  },
  {
    index: '06',
    icon: ShieldCheck,
    title: 'Real-time cloud inventory',
    description:
      'Update stock counts and prices in seconds from your phone with automatic low-stock alerts and visitor traffic insights.',
    span: 'md:col-span-1 lg:col-span-6',
    highlight: 'Instant Firestore sync',
  },
];

const METRICS = [
  { value: '< 2 min', label: 'Guided store launch' },
  { value: '0%', label: 'Platform order fees' },
  { value: '4 layouts', label: 'Switch templates anytime' },
  { value: 'Real-time', label: 'Cloud inventory sync' },
];

const FAQS = [
  {
    q: 'Does Tunza.shop charge a commission on my sales?',
    a: 'No. Customers inquire and complete payment directly with you on WhatsApp or in person, with 0% transaction fees from Tunza.shop.',
  },
  {
    q: 'Can I manage my products from my phone?',
    a: 'Yes. The Owner Dashboard is mobile-first so you can add product photos, update prices, adjust stock, and switch templates straight from your phone.',
  },
  {
    q: 'What does my storefront include for customers?',
    a: 'Every storefront includes category filters, instant search, option selection (sizes, colors, or editions), stock counts, and pre-filled WhatsApp inquiry buttons.',
  },
  {
    q: 'Can I pause or hide my store while updating stock?',
    a: 'Yes. You can switch your store between Live and Draft mode with one tap inside My Store without losing any of your products.',
  },
];

export function MarketingPage({
  onOpenAuth,
  onOpenInfo,
  onOpenPricing,
}: MarketingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const openHowItWorksCard = () => {
    setMobileMenuOpen(false);
    setHowItWorksOpen(true);
  };

  useEffect(() => {
    if (!howItWorksOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHowItWorksOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [howItWorksOpen]);

  return (
    <div className="min-h-screen bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 h-16 lg:h-[72px] flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-[16px] whitespace-nowrap shrink-0 inline-flex items-center min-h-[44px]"
          >
            <BrandWordmark />
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-[14px] text-[#737373] dark:text-[#A3A3A3]"
            aria-label="Primary"
          >
            <button
              type="button"
              onClick={openHowItWorksCard}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              How it works
            </button>
            <a
              href="#features"
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Features
            </a>
            <button
              type="button"
              onClick={onOpenPricing}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Pricing
            </button>
            <a
              href="#faq"
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenInfo('help')}
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Help
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex min-h-[44px] items-center text-[14px] font-medium text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 px-3"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-5 py-2 text-[13px] sm:text-[14px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Start free trial
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#262626]"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="md:hidden overflow-hidden border-t border-[#E5E5E5]/80 dark:border-[#262626] bg-white dark:bg-[#0A0A0A]"
            >
              <div className="px-5 py-4 space-y-1 text-[15px]">
                <button
                  type="button"
                  onClick={openHowItWorksCard}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  How it works
                </button>
                <a
                  href="#features"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Features
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenPricing();
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Pricing
                </button>
                <a
                  href="#faq"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  FAQ
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenInfo('help');
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Help &amp; Policies
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full min-h-[44px] text-left px-2 font-medium border-t border-[#E5E5E5]/70 dark:border-[#262626] mt-2 pt-2"
                >
                  Log in
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 pt-14 sm:pt-24 lg:pt-28 pb-16 sm:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl mx-auto text-center space-y-6 sm:space-y-7"
          >
            <p className="text-[13px] sm:text-sm font-medium text-[#737373] dark:text-[#A3A3A3]">
              Minimalist commerce <span aria-hidden="true">·</span> 7-day free trial
            </p>
            <h1 className="text-[clamp(2.35rem,4.8vw,4rem)] leading-[1.06] font-semibold tracking-[-0.035em] [text-wrap:balance]">
              Your business deserves its own online store.
            </h1>
            <p className="text-base sm:text-lg lg:text-[19px] leading-[1.6] font-normal text-[#737373] dark:text-[#A3A3A3] max-w-[580px] mx-auto">
              <BrandWordmark className="font-medium" /> gives independent businesses a clean storefront, real-time inventory management, and direct WhatsApp inquiries in minutes.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5 pt-2 sm:pt-3">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
              >
                <span>Start free trial</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={openHowItWorksCard}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap shrink-0"
              >
                <span>See how it works</span>
              </button>
            </div>
          </motion.div>

          {/* Metrics Proof Strip */}
          <div className="mt-16 sm:mt-20 pt-10 sm:pt-12 border-t border-[#E5E5E5]/80 dark:border-[#262626] grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8 sm:gap-10">
            {METRICS.map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ delay: idx * 0.06, duration: 0.35 }}
                className="space-y-1.5"
              >
                <p className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                  {item.value}
                </p>
                <p className="text-[13px] sm:text-sm text-[#737373] dark:text-[#A3A3A3]">
                  {item.label}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Capabilities Bento Section */}
        <section
          id="features"
          className="bg-[#F5F5F7]/70 dark:bg-[#111111] border-t border-[#E5E5E5]/70 dark:border-[#262626]"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 sm:mb-14"
            >
              <div className="max-w-xl space-y-3">
                <p className="text-[13px] font-medium text-[#737373] dark:text-[#A3A3A3]">
                  Capabilities
                </p>
                <h2 className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] [text-wrap:balance]">
                  Built to sell cleanly on every screen.
                </h2>
              </div>
              <p className="text-[15px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] max-w-md">
                Everything independent merchants need to organize products, customize their storefront, and turn mobile visitors into WhatsApp conversations.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 lg:gap-6">
              {FEATURES.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <motion.article
                    key={feat.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      delay: idx * 0.05,
                      duration: 0.35,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`${feat.span} bg-white dark:bg-[#141416] border border-[#E5E5E5]/85 dark:border-[#262626] rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6 transition-colors hover:border-[#D4D4D8] dark:hover:border-[#3F3F46]`}
                  >
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-xs font-mono tabular-nums text-[#737373] dark:text-[#A3A3A3]">
                          {feat.index}.
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-[#F5F5F7] dark:bg-[#222225] flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 stroke-[1.6] text-[#111111] dark:text-[#FAFAFA]" />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <h3 className="text-lg sm:text-[19px] font-semibold tracking-[-0.02em] leading-snug">
                          {feat.title}
                        </h3>
                        <p className="text-[14px] sm:text-[15px] leading-[1.65] text-[#737373] dark:text-[#A3A3A3]">
                          {feat.description}
                        </p>
                      </div>
                    </div>

                    <p className="pt-4 border-t border-[#E5E5E5]/70 dark:border-[#262626] text-xs text-[#737373] dark:text-[#A3A3A3]">
                      {feat.highlight}
                    </p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section
          id="faq"
          className="bg-white dark:bg-[#0A0A0A] border-t border-[#E5E5E5]/70 dark:border-[#262626]"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
              <p className="text-[13px] font-medium text-[#737373] dark:text-[#A3A3A3]">
                Questions
              </p>
              <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] leading-[1.12] [text-wrap:balance]">
                Common questions, clear answers.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] max-w-sm">
                Everything you need to know about launching your catalog, pricing, and taking orders on WhatsApp.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-medium text-[#111111] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-70 transition-opacity whitespace-nowrap"
                >
                  <span>Compare plans</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInfo('help')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
                >
                  <span>Open Help &amp; Support</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#E5E5E5] dark:divide-[#262626] bg-white dark:bg-[#141416] border border-[#E5E5E5]/85 dark:border-[#262626] rounded-2xl overflow-hidden">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full min-h-[60px] px-6 sm:px-7 py-5 flex items-center justify-between gap-6 text-left text-[15px] sm:text-base font-medium hover:bg-[#F5F5F7]/50 dark:hover:bg-[#1A1A1D] transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#737373] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden"
                        >
                          <p className="px-6 sm:px-7 pb-6 text-[14px] sm:text-[15px] text-[#737373] dark:text-[#A3A3A3] leading-[1.65]">
                            {item.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="bg-[#F5F5F7]/70 dark:bg-[#111111] border-t border-[#E5E5E5]/70 dark:border-[#262626]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-xl space-y-2.5">
              <h2 className="text-[clamp(1.65rem,3vw,2.35rem)] font-semibold tracking-[-0.03em] leading-[1.15]">
                Open your store today.
              </h2>
              <p className="text-[15px] sm:text-base leading-relaxed text-[#737373] dark:text-[#A3A3A3]">
                Claim your custom .tunza.shop link and start sharing inventory in minutes.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={onOpenPricing}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 text-[15px] font-medium bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap shrink-0"
              >
                <span>See pricing</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
              >
                <span>Start free trial</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Complete SaaS Footer */}
      <footer className="bg-white dark:bg-[#0A0A0A] border-t border-[#E5E5E5]/80 dark:border-[#262626]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="space-y-3 sm:col-span-2 lg:col-span-5">
              <a href="#top" className="text-[16px] inline-block">
                <BrandWordmark />
              </a>
              <p className="text-[13px] sm:text-[14px] leading-relaxed text-[#737373] dark:text-[#A3A3A3] max-w-sm">
                Minimalist online inventory storefronts and WhatsApp inquiries for independent businesses.
              </p>
            </div>

            <div className="space-y-3.5 lg:col-span-2">
              <h3 className="text-[13px] font-medium text-[#111111] dark:text-[#FAFAFA]">
                Platform
              </h3>
              <ul className="space-y-2.5 text-[13px] text-[#737373] dark:text-[#A3A3A3]">
                <li>
                  <button
                    type="button"
                    onClick={openHowItWorksCard}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    How it works
                  </button>
                </li>
                <li>
                  <a
                    href="#features"
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors inline-block py-0.5"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Pricing
                  </button>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors inline-block py-0.5"
                  >
                    FAQ
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenInfo('help')}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Help &amp; Support
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3.5 lg:col-span-2">
              <h3 className="text-[13px] font-medium text-[#111111] dark:text-[#FAFAFA]">
                Templates
              </h3>
              <ul className="space-y-2.5 text-[13px] text-[#737373] dark:text-[#A3A3A3]">
                {STORE_TEMPLATES.map((tpl) => (
                  <li key={tpl.id}>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                    >
                      {tpl.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3.5 lg:col-span-3">
              <h3 className="text-[13px] font-medium text-[#111111] dark:text-[#FAFAFA]">
                Legal &amp; Safety
              </h3>
              <ul className="space-y-2.5 text-[13px] text-[#737373] dark:text-[#A3A3A3]">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenInfo('terms')}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenInfo('privacy')}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenInfo('cookies')}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Cookie Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenInfo('acceptable-use')}
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors text-left py-0.5"
                  >
                    Acceptable Use Policy
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-14 pt-7 border-t border-[#E5E5E5]/70 dark:border-[#262626] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[13px] text-[#737373] dark:text-[#A3A3A3]">
            <p>
              © 2026 <BrandWordmark className="font-medium" />. All rights reserved.
            </p>
            <p>Independent commerce, simplified.</p>
          </div>
        </div>
      </footer>

      {/* How It Works Modal Card */}
      <AnimatePresence>
        {howItWorksOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-black/50 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-it-works-card-title"
            onClick={() => setHowItWorksOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-white dark:bg-[#141416] border-t sm:border border-[#E5E5E5] dark:border-[#262626] rounded-t-2xl sm:rounded-2xl apple-card overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-[#737373]">
                    How it works
                  </p>
                  <h2
                    id="how-it-works-card-title"
                    className="text-base sm:text-lg font-semibold tracking-[-0.02em] truncate"
                  >
                    From setup to your first WhatsApp inquiry
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHowItWorksOpen(false)}
                  aria-label="Close how it works card"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-7 overflow-y-auto flex-1">
                <AppWorkflowShowcase />
              </div>

              <div className="px-5 sm:px-7 py-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 pb-safe">
                <p className="text-xs text-[#737373]">
                  Select any step to inspect how Tunza.shop works.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setHowItWorksOpen(false)}
                    className="min-h-[44px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHowItWorksOpen(false);
                      onOpenAuth('signup');
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap"
                  >
                    <span>Start free trial</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
