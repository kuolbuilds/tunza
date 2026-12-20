import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Globe,
  Menu,
  MessageCircle,
  Package,
  QrCode,
  Store,
  X,
} from 'lucide-react';
import { InfoPageId } from '../../types/tunza';
import { BrandWordmark } from '../common/BrandWordmark';

interface MarketingPageProps {
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenInfo: (page: InfoPageId) => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    index: '01',
    icon: Globe,
    title: 'Choose your path',
    description:
      'Pick Creator, Freelancer, Digital Products, or Business and claim your .tunza.store link.',
  },
  {
    index: '02',
    icon: Package,
    title: 'Showcase what you offer',
    description:
      'Add products, digital downloads, or services with photos, pricing, and details.',
  },
  {
    index: '03',
    icon: QrCode,
    title: 'Share one clean link',
    description:
      'Put your storefront in your social bio, WhatsApp status, or portfolio.',
  },
  {
    index: '04',
    icon: MessageCircle,
    title: 'Get direct inquiries',
    description:
      'Clients and buyers reach you directly on WhatsApp with 0% platform fees.',
  },
];

const METRICS = [
  { value: '< 2 min', label: 'Guided storefront launch' },
  { value: '0%', label: 'Platform fees' },
  { value: 'All-in-one', label: 'Products, services & digital' },
];

const FAQS = [
  {
    q: 'Who is Tunza.store built for?',
    a: 'Creators, freelancers, service providers, digital product sellers, and independent businesses who want a clean link showing what they do or sell.',
  },
  {
    q: 'Does Tunza.store charge sales fees?',
    a: 'No. Buyers and clients message you directly on WhatsApp or in person with 0% platform fees.',
  },
  {
    q: 'Can I manage my storefront from my phone?',
    a: 'Yes. Add listings, update pricing, and edit your details straight from mobile or desktop.',
  },
  {
    q: 'Can I pause my storefront anytime?',
    a: 'Yes. Switch between Active and Inactive in one tap without losing your listings.',
  },
];

export function MarketingPage({
  onOpenAuth,
  onOpenInfo,
}: MarketingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [heroPhoneFailed, setHeroPhoneFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAFAFB] dark:bg-[#09090B] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E7]/90 dark:border-[#242429] bg-white/90 dark:bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 h-16 lg:h-[72px] flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-[17px] whitespace-nowrap shrink-0 inline-flex items-center min-h-[44px]"
          >
            <BrandWordmark />
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#71717A] dark:text-[#A1A1AA]"
            aria-label="Primary"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              How it works
            </a>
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

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex min-h-[40px] items-center text-[14px] font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 px-3"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-4 sm:px-5 py-2 text-[13px] sm:text-[14px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-88 transition-opacity whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
            >
              Get Started Free
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border border-[#E5E5E7] dark:border-[#242429] bg-white dark:bg-[#131316]"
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
              className="md:hidden overflow-hidden border-t border-[#E5E5E7]/80 dark:border-[#242429] bg-white dark:bg-[#09090B]"
            >
              <div className="px-5 py-4 space-y-1 text-[15px]">
                <a
                  href="#how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-2 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  How it works
                </a>
                <a
                  href="#faq"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-2 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  FAQ
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenInfo('help');
                  }}
                  className="w-full min-h-[44px] text-left px-2 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
                >
                  Help &amp; Policies
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full min-h-[44px] text-left px-2 font-medium border-t border-[#E5E5E7]/70 dark:border-[#242429] mt-2 pt-2"
                >
                  Log in
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section with Subtle Radial Shade & Storefront Showcase */}
        <section className="relative overflow-hidden border-b border-[#E5E5E7]/80 dark:border-[#242429]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(15,23,42,0.06),transparent_70%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(255,255,255,0.07),transparent_70%)]"
          />

          <div className="relative max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 pt-10 sm:pt-14 lg:pt-16 pb-14 sm:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-end">
              {/* Left Column: Clean Editorial Headline & Action */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-5 space-y-6 pb-4 lg:pb-20"
              >
                <h1 className="text-[clamp(2.45rem,4.4vw,3.85rem)] leading-[1.06] font-semibold tracking-[-0.035em] [text-wrap:balance]">
                  One clean place for what you{' '}
                  <span className="font-serif italic font-normal text-[#3F3F46] dark:text-[#D4D4D8]">
                    do or sell.
                  </span>
                </h1>

                <p className="text-base sm:text-[18px] leading-[1.6] text-[#52525B] dark:text-[#A1A1AA] max-w-[440px]">
                  <BrandWordmark className="font-semibold" /> helps creators, freelancers, digital sellers, and businesses launch a storefront in minutes.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-88 transition-opacity whitespace-nowrap shrink-0 shadow-[0_6px_20px_rgba(0,0,0,0.14)]"
                  >
                    <span>Get Started Free</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#how-it-works"
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-white dark:bg-[#131316] text-[#111111] dark:text-[#FAFAFA] border border-[#E5E5E7] dark:border-[#242429] rounded-full hover:bg-[#F4F4F5] dark:hover:bg-[#1B1B1F] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>How it works</span>
                  </a>
                </div>
              </motion.div>

              {/* Right Column: Enlarged Mobile Storefront Visual */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-7 relative flex justify-center lg:justify-end self-end"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 top-2 bottom-0 rounded-full bg-[radial-gradient(circle_at_50%_48%,rgba(17,17,17,0.06),transparent_70%)] dark:bg-[radial-gradient(circle_at_50%_48%,rgba(255,255,255,0.08),transparent_70%)]"
                />
                {!heroPhoneFailed ? (
                  <img
                    src="/assets/aistudio/b8c75e2c-4ae3-48a7-be36-a97819c07864_removalai_preview_13e99679.png"
                    alt="Hand holding a smartphone displaying a mobile Tunza.store storefront"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroPhoneFailed(true)}
                    className="relative z-10 block w-full max-w-[490px] sm:max-w-[580px] lg:max-w-[680px] h-auto object-contain object-bottom select-none drop-shadow-[0_20px_38px_rgba(0,0,0,0.14)] dark:drop-shadow-[0_24px_42px_rgba(0,0,0,0.5)]"
                  />
                ) : (
                  <div className="relative z-10 w-full max-w-[340px] h-[400px] rounded-t-3xl border border-b-0 border-[#E4E4E7] dark:border-[#27272A] bg-white/70 dark:bg-[#131316]/70 flex flex-col items-center justify-center gap-3 text-[#71717A] dark:text-[#A1A1AA]">
                    <Store className="w-8 h-8" />
                    <span className="text-sm font-medium">Tunza.store Mobile Storefront</span>
                  </div>
                )}
              </motion.div>
            </div>

            {/* Clean Outlined Metrics Strip */}
            <div className="relative z-20 border border-[#E4E4E7] dark:border-[#27272A] rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7] dark:divide-[#27272A]">
              {METRICS.map((item, idx) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 8 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ delay: idx * 0.05, duration: 0.35 }}
                  className="px-6 py-5 sm:py-6 space-y-1"
                >
                  <p className="text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                    {item.value}
                  </p>
                  <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA]">
                    {item.label}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Clean How It Works Cards */}
        <section
          id="how-it-works"
          className="bg-[#F4F4F6]/80 dark:bg-[#09090B] border-b border-[#E5E5E7]/80 dark:border-[#242429]"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4 }}
              className="max-w-xl space-y-2.5 mb-10 sm:mb-12"
            >
              <p className="text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                How it works
              </p>
              <h2 className="text-[clamp(1.75rem,3.2vw,2.65rem)] font-semibold tracking-[-0.03em] leading-[1.1] [text-wrap:balance]">
                From setup to orders in{' '}
                <span className="font-serif italic font-normal text-[#3F3F46] dark:text-[#D4D4D8]">
                  four steps.
                </span>
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
              {HOW_IT_WORKS_STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <motion.article
                    key={step.index}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      delay: idx * 0.05,
                      duration: 0.35,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] hover:border-[#D4D4D8] dark:hover:border-[#34343B] rounded-2xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_10px_28px_rgba(0,0,0,0.035)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_14px_36px_rgba(0,0,0,0.3)] space-y-4 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="w-10 h-10 rounded-xl bg-[#F4F4F5] dark:bg-[#1B1B1F] border border-[#E5E5E7]/80 dark:border-[#2B2B31] flex items-center justify-center text-[#111111] dark:text-[#FAFAFA]">
                        <Icon className="w-4 h-4 stroke-[1.75]" />
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                        {step.index}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-lg sm:text-[19px] font-semibold tracking-[-0.02em] leading-snug text-[#111111] dark:text-[#FAFAFA]">
                        {step.title}
                      </h3>
                      <p className="text-[14px] sm:text-[15px] leading-[1.65] text-[#52525B] dark:text-[#A1A1AA]">
                        {step.description}
                      </p>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section
          id="faq"
          className="bg-white dark:bg-[#0C0C0F] border-b border-[#E5E5E7]/80 dark:border-[#242429]"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-3.5">
              <p className="text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                FAQ
              </p>
              <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] leading-[1.12] [text-wrap:balance]">
                Common questions,{' '}
                <span className="font-serif italic font-normal text-[#3F3F46] dark:text-[#D4D4D8]">
                  clear answers.
                </span>
              </h2>
              <div className="pt-1 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onOpenInfo('help')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-medium text-[#111111] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-70 transition-opacity whitespace-nowrap"
                >
                  <span>Open Help &amp; Support</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#E5E5E7] dark:divide-[#242429] bg-[#FAFAFB] dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)] overflow-hidden">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q} className="bg-white dark:bg-[#131316]">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full min-h-[62px] px-6 sm:px-7 py-5 flex items-center justify-between gap-6 text-left text-[15px] sm:text-base font-medium hover:bg-[#FAFAFB] dark:hover:bg-[#18181C] transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#71717A] transition-transform duration-200 ${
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
                          <p className="px-6 sm:px-7 pb-6 text-[14px] sm:text-[15px] text-[#52525B] dark:text-[#A1A1AA] leading-[1.65]">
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

        {/* Elevated Final Call to Action */}
        <section className="bg-[#FAFAFB] dark:bg-[#09090B]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24">
            <div className="relative overflow-hidden rounded-3xl bg-[#111111] dark:bg-[#16161A] text-white border border-[#242429] p-8 sm:p-12 lg:p-14 shadow-[0_12px_40px_rgba(0,0,0,0.14)] flex flex-col md:flex-row md:items-center justify-between gap-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.12),transparent_60%)]"
              />
              <div className="relative max-w-xl space-y-2.5">
                <h2 className="text-[clamp(1.75rem,3vw,2.45rem)] font-semibold tracking-[-0.03em] leading-[1.15]">
                  Open your{' '}
                  <span className="font-serif italic font-normal text-[#E4E4E7]">
                    storefront
                  </span>{' '}
                  today.
                </h2>
                <p className="text-[15px] sm:text-base leading-relaxed text-[#A1A1AA]">
                  Claim your .tunza.store link in minutes.
                </p>
              </div>
              <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-white text-[#111111] rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <span>Get Started Free</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white dark:bg-[#09090B] border-t border-[#E5E5E7]/90 dark:border-[#242429]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="space-y-3 sm:col-span-2 lg:col-span-6">
              <a href="#top" className="text-[17px] inline-block">
                <BrandWordmark />
              </a>
              <p className="text-[13px] sm:text-[14px] leading-relaxed text-[#71717A] dark:text-[#A1A1AA] max-w-xs">
                Minimalist storefronts for creators, freelancers, digital products, and independent businesses.
              </p>
            </div>

            <div className="space-y-3.5 lg:col-span-3">
              <h3 className="text-[13px] font-semibold text-[#111111] dark:text-[#FAFAFA]">
                Platform
              </h3>
              <ul className="space-y-2.5 text-[13px] text-[#71717A] dark:text-[#A1A1AA]">
                <li>
                  <a
                    href="#how-it-works"
                    className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors inline-block py-0.5"
                  >
                    How it works
                  </a>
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

            <div className="space-y-3.5 lg:col-span-3">
              <h3 className="text-[13px] font-semibold text-[#111111] dark:text-[#FAFAFA]">
                Legal &amp; Safety
              </h3>
              <ul className="space-y-2.5 text-[13px] text-[#71717A] dark:text-[#A1A1AA]">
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

          <div className="mt-14 pt-7 border-t border-[#E5E5E7]/80 dark:border-[#242429] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[13px] text-[#71717A] dark:text-[#A1A1AA]">
            <p>
              © 2026 <BrandWordmark className="font-medium" />. All rights reserved.
            </p>
            <p className="font-serif italic">Built for creators and businesses.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
