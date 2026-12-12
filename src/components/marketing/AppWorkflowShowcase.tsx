import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Globe,
  MessageCircle,
  Package,
  Pause,
  Play,
  QrCode,
  Sparkles,
  Store,
} from 'lucide-react';
import {
  EXAMPLE_SHOWCASE_PRODUCTS,
  EXAMPLE_SHOWCASE_STORE,
  formatPrice,
} from '../../data/mockData';
import { getStoreDisplayPath } from '../../utils/storage';
import { ProductImage } from '../common/ProductImage';
import { StoreLogo } from '../common/StoreLogo';

interface WorkflowStep {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  icon: typeof Store;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'create',
    step: '01',
    title: 'Claim your store link',
    subtitle: 'Set your shop name, WhatsApp number, and publish under your own .tunza.shop URL.',
    icon: Globe,
  },
  {
    id: 'inventory',
    step: '02',
    title: 'Add your inventory',
    subtitle: 'Upload product photos, set prices and variants, and track stock in real time.',
    icon: Package,
  },
  {
    id: 'share',
    step: '03',
    title: 'Share link & QR card',
    subtitle: 'Download your printable QR business card or copy your store link for Instagram & bio.',
    icon: QrCode,
  },
  {
    id: 'inquire',
    step: '04',
    title: 'Receive WhatsApp inquiries',
    subtitle: 'Customers browse your catalog, pick a size or option, and message you directly.',
    icon: MessageCircle,
  },
];

const QR_PATTERN = [
  1, 1, 1, 0, 1, 0, 1, 1, 1,
  1, 0, 1, 1, 0, 1, 1, 0, 1,
  1, 1, 1, 0, 1, 0, 1, 1, 1,
  0, 1, 0, 1, 1, 1, 0, 1, 0,
  1, 0, 1, 1, 0, 1, 1, 0, 1,
  0, 1, 0, 1, 1, 0, 0, 1, 0,
  1, 1, 1, 0, 1, 1, 1, 0, 1,
  1, 0, 1, 1, 0, 0, 0, 1, 1,
  1, 1, 1, 0, 1, 0, 1, 0, 1,
];

const STAGE_DURATION_MS = 4600;

export function AppWorkflowShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [typedSlugLen, setTypedSlugLen] = useState(0);
  const [copiedPulse, setCopiedPulse] = useState(false);

  const fullHandle = EXAMPLE_SHOWCASE_STORE.handle;

  // Auto-advance interactive stages
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, STAGE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Coded typing animation for Stage 01
  useEffect(() => {
    if (activeIndex !== 0) {
      setTypedSlugLen(fullHandle.length);
      return;
    }
    setTypedSlugLen(2);
    const interval = window.setInterval(() => {
      setTypedSlugLen((prev) => {
        if (prev >= fullHandle.length) {
          window.clearInterval(interval);
          return fullHandle.length;
        }
        return prev + 1;
      });
    }, 85);
    return () => window.clearInterval(interval);
  }, [activeIndex, fullHandle]);

  // Simulated copy pulse in Stage 03
  useEffect(() => {
    if (activeIndex !== 2) {
      setCopiedPulse(false);
      return;
    }
    const timer = window.setTimeout(() => setCopiedPulse(true), 1200);
    return () => window.clearTimeout(timer);
  }, [activeIndex]);

  const activeStep = WORKFLOW_STEPS[activeIndex];
  const displaySlug = fullHandle.slice(0, typedSlugLen) || 'ko';
  const featuredProduct = EXAMPLE_SHOWCASE_PRODUCTS[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Step Controller Column */}
      <div className="lg:col-span-5 space-y-3">
        <div className="flex items-center justify-between gap-3 pb-1">
          <span className="text-xs font-mono text-[#737373] dark:text-[#A3A3A3]">
            Workflow overview
          </span>
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3 h-3" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span>Play</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-2.5">
          {WORKFLOW_STEPS.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setIsPlaying(false);
                }}
                className={`relative w-full text-left rounded-2xl p-4 sm:p-5 border transition-colors overflow-hidden ${
                  active
                    ? 'bg-[#F5F5F7] dark:bg-[#161618] border-[#111111] dark:border-[#FAFAFA]'
                    : 'bg-white dark:bg-[#111111] border-[#E5E5E5]/80 dark:border-[#262626] hover:border-[#737373]/60'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                        : 'bg-[#F5F5F7] dark:bg-[#1C1C1E] text-[#737373]'
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[1.75]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#737373]">
                        {item.step}
                      </span>
                      <h3 className="text-sm sm:text-[15px] font-semibold tracking-[-0.015em]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[#737373] dark:text-[#A3A3A3]">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                {active && isPlaying && (
                  <motion.div
                    key={`progress-${activeIndex}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      duration: STAGE_DURATION_MS / 1000,
                      ease: 'linear',
                    }}
                    style={{ transformOrigin: 'left' }}
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#111111] dark:bg-[#FAFAFA]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Coded Animated App Stage */}
      <div className="lg:col-span-7">
        <div className="bg-[#F4F4F6] dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-3xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_16px_40px_rgba(0,0,0,0.05)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.3),0_20px_48px_rgba(0,0,0,0.4)]">
          {/* Simulated Browser Header */}
          <div className="px-4 sm:px-5 py-3.5 bg-white/90 dark:bg-[#18181C] border-b border-[#E5E5E7] dark:border-[#242429] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#737373] truncate">
              <Store className="w-3.5 h-3.5 shrink-0 text-[#111111] dark:text-[#FAFAFA]" />
              <span className="truncate">
                {activeIndex === 0
                  ? `${displaySlug}.tunza.shop`
                  : getStoreDisplayPath(fullHandle)}
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#737373] shrink-0">
              Step {activeStep.step} / 04
            </span>
          </div>

          {/* Stage Canvas */}
          <div className="p-5 sm:p-7 min-h-[340px] sm:min-h-[370px] flex items-center justify-center">
            <AnimatePresence mode="wait">
              {/* STAGE 1: CREATE & CLAIM URL */}
              {activeIndex === 0 && (
                <motion.div
                  key="stage-create"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-md bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#2C2C2E] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <StoreLogo
                        name={EXAMPLE_SHOWCASE_STORE.name}
                        logoText={EXAMPLE_SHOWCASE_STORE.logoText}
                        size="md"
                      />
                      <div>
                        <p className="text-sm font-semibold">
                          {EXAMPLE_SHOWCASE_STORE.name}
                        </p>
                        <p className="text-xs text-[#737373]">
                          {EXAMPLE_SHOWCASE_STORE.location}
                        </p>
                      </div>
                    </div>
                    <motion.span
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.55 }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]"
                    >
                      <Check className="w-3 h-3" />
                      <span>Live</span>
                    </motion.span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[#737373]">
                      Storefront address
                    </span>
                    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] font-mono text-xs">
                      <span className="truncate">
                        <span className="text-[#111111] dark:text-[#FAFAFA] font-medium">
                          {displaySlug}
                        </span>
                        <span className="text-[#737373]">.tunza.shop</span>
                      </span>
                      <motion.span
                        animate={{ opacity: [1, 0, 1] }}
                        transition={{ duration: 0.9, repeat: Infinity }}
                        className="inline-block w-0.5 h-3.5 bg-[#111111] dark:bg-[#FAFAFA] ml-1 shrink-0"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { label: 'WhatsApp', value: 'Connected' },
                      { label: 'Template', value: 'Minimal' },
                    ].map((cell, i) => (
                      <motion.div
                        key={cell.label}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.35 + i * 0.15 }}
                        className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#141416] space-y-0.5"
                      >
                        <p className="text-[11px] text-[#737373]">{cell.label}</p>
                        <p className="text-xs font-medium">{cell.value}</p>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* STAGE 2: ADD INVENTORY */}
              {activeIndex === 1 && (
                <motion.div
                  key="stage-inventory"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-md bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#2C2C2E] rounded-2xl overflow-hidden shadow-xs"
                >
                  <div className="px-4 py-3 border-b border-[#E5E5E5]/80 dark:border-[#2C2C2E] flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      Catalog inventory
                    </span>
                    <span className="text-[11px] font-mono text-[#737373]">
                      4 products synced
                    </span>
                  </div>
                  <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#2C2C2E]">
                    {EXAMPLE_SHOWCASE_PRODUCTS.slice(0, 3).map((prod, idx) => (
                      <motion.div
                        key={prod.id}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          delay: 0.12 * idx,
                          duration: 0.32,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductImage
                            src={prod.image}
                            alt={prod.name}
                            className="w-11 h-11 rounded-xl border border-[#E5E5E5]/80 dark:border-[#2C2C2E] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium truncate">
                              {prod.name}
                            </p>
                            <p className="text-[11px] text-[#737373] dark:text-[#A1A1AA]">
                              Options: {prod.variants.slice(0, 3).join(', ')}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-medium shrink-0">
                          {formatPrice(prod.price, EXAMPLE_SHOWCASE_STORE.currency)}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* STAGE 3: SHARE & QR CARD */}
              {activeIndex === 2 && (
                <motion.div
                  key="stage-share"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-sm bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#2C2C2E] rounded-2xl p-6 text-center space-y-5 shadow-xs"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">
                      {EXAMPLE_SHOWCASE_STORE.name}
                    </p>
                    <p className="text-xs font-mono text-[#737373]">
                      {getStoreDisplayPath(fullHandle)}
                    </p>
                  </div>

                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.15, duration: 0.35 }}
                    className="w-36 h-36 mx-auto p-3.5 bg-white rounded-2xl border border-[#E5E5E5] grid grid-cols-9 gap-1"
                    aria-hidden="true"
                  >
                    {QR_PATTERN.map((cell, i) => (
                      <span
                        key={i}
                        className={`rounded-[1px] ${
                          cell ? 'bg-[#111111]' : 'bg-transparent'
                        }`}
                      />
                    ))}
                  </motion.div>

                  <motion.div
                    animate={copiedPulse ? { scale: [1, 0.97, 1] } : {}}
                    transition={{ duration: 0.25 }}
                    className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-medium inline-flex items-center justify-center gap-2 border transition-colors ${
                      copiedPulse
                        ? 'bg-[#111111] text-white border-[#111111] dark:bg-[#FAFAFA] dark:text-[#111111] dark:border-[#FAFAFA]'
                        : 'bg-[#F5F5F7] dark:bg-[#141416] border-[#E5E5E5] dark:border-[#2C2C2E]'
                    }`}
                  >
                    {copiedPulse ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Store link copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy store link</span>
                      </>
                    )}
                  </motion.div>
                </motion.div>
              )}

              {/* STAGE 4: CUSTOMER WHATSAPP INQUIRY */}
              {activeIndex === 3 && (
                <motion.div
                  key="stage-inquire"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-md space-y-3.5"
                >
                  <div className="bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#2C2C2E] rounded-2xl p-4 flex items-center gap-4 shadow-xs">
                    <ProductImage
                      src={featuredProduct.image}
                      alt={featuredProduct.name}
                      className="w-16 h-16 rounded-xl border border-[#E5E5E5]/80 dark:border-[#2C2C2E] shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold truncate">
                          {featuredProduct.name}
                        </p>
                        <span className="text-xs font-mono tabular-nums">
                          {formatPrice(
                            featuredProduct.price,
                            EXAMPLE_SHOWCASE_STORE.currency
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {featuredProduct.variants.map((v, i) => (
                          <span
                            key={v}
                            className={`px-2 py-0.5 text-[11px] rounded-md border ${
                              i === 1
                                ? 'bg-[#111111] text-white border-[#111111] dark:bg-[#FAFAFA] dark:text-[#111111] dark:border-[#FAFAFA]'
                                : 'border-[#E5E5E5] dark:border-[#2C2C2E] text-[#737373]'
                            }`}
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.45, duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] opacity-75">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Direct WhatsApp inquiry</span>
                      </span>
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-xs sm:text-[13px] leading-relaxed">
                      “Hello {EXAMPLE_SHOWCASE_STORE.name}, I would like to order{' '}
                      <span className="font-semibold">
                        {featuredProduct.name} (Size M)
                      </span>{' '}
                      listed at{' '}
                      {formatPrice(
                        featuredProduct.price,
                        EXAMPLE_SHOWCASE_STORE.currency
                      )}
                      . Is it available today?”
                    </p>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
