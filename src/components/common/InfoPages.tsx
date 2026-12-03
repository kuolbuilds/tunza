import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Cookie,
  Copy,
  FileText,
  HelpCircle,
  Loader2,
  Mail,
  Send,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { submitSafetyReport } from '../../lib/tunzaFirestore';
import { InfoPageId } from '../../types/tunza';
import { BrandWordmark } from './BrandWordmark';

interface InfoPagesProps {
  activePage: InfoPageId;
  currentUser: User | null;
  onSelectPage: (page: InfoPageId) => void;
  onBack: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
}

const INFO_NAV: {
  id: InfoPageId;
  label: string;
  icon: typeof FileText;
  updated: string;
}[] = [
  {
    id: 'terms',
    label: 'Terms of Service',
    icon: FileText,
    updated: 'Updated Nov 2026',
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    icon: Shield,
    updated: 'Updated Nov 2026',
  },
  {
    id: 'cookies',
    label: 'Cookie & Storage Policy',
    icon: Cookie,
    updated: 'Updated Nov 2026',
  },
  {
    id: 'acceptable-use',
    label: 'Acceptable Use & Safety',
    icon: ShieldAlert,
    updated: 'Updated Nov 2026',
  },
  {
    id: 'help',
    label: 'Help & Support',
    icon: HelpCircle,
    updated: 'Support Desk',
  },
];

const HELP_FAQS = [
  {
    q: 'How do customers place orders on Tunza.shop?',
    a: 'Customers browse your live catalog, pick variants (size, color, or edition), and tap "Inquire on WhatsApp". Tunza.shop opens WhatsApp with the exact product name, variant, and price pre-filled so you confirm payment and delivery directly—with zero platform commissions.',
  },
  {
    q: 'How do I customize my store link, colors, and layout?',
    a: 'Open your Owner Dashboard, select My Store, and switch between Profile, Categories, URL & SEO, Location & Contact, Appearance, and Share & QR Card. Changes save directly to your live storefront.',
  },
  {
    q: 'What happens when an account or store is suspended?',
    a: 'If platform moderation issues a temporary or indefinite suspension, the owner dashboard and public storefront display a clear suspension notice showing the remaining duration and reason. Timed suspensions lift automatically when the timer ends, or you can contact support directly from the notice screen.',
  },
  {
    q: 'Can I preview my store before sharing it?',
    a: 'Yes. You can toggle between Live and Draft mode in My Store at any time, preview all 4 templates (Minimal, Modern Commerce, Boutique, and Market), and download your printable QR business card.',
  },
];

const SUPPORT_EMAIL = 'support@tunza.shop';

export function InfoPages({
  activePage,
  currentUser,
  onSelectPage,
  onBack,
  onOpenAuth,
}: InfoPagesProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [supportSubject, setSupportSubject] = useState('General support question');
  const [supportMessage, setSupportMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const currentMeta = INFO_NAV.find((n) => n.id === activePage) ?? INFO_NAV[0];

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSupportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    if (!supportMessage.trim()) {
      setSendError('Please enter your question or issue details.');
      return;
    }

    setSendError('');
    setSending(true);
    try {
      await submitSafetyReport({
        user: currentUser,
        storeName: currentUser.displayName || 'Tunza Support Inquiry',
        reason: supportSubject,
        details: supportMessage.trim(),
        submittedBy: currentUser.displayName || currentUser.email || 'Tunza User',
      });
      setSupportMessage('');
      setSent(true);
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : 'Could not send message right now. Please email support@tunza.shop.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col">
      <header className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-white/95 dark:bg-[#0A0A0A]/95 sticky top-0 z-30 backdrop-blur-xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center text-[15px]"
          >
            <BrandWordmark />
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Tunza.shop</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity"
            >
              Create store
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-14">
        <div className="flex flex-col md:flex-row gap-6 md:gap-10 items-start">
          {/* Mobile Horizontal Nav */}
          <nav
            className="w-full md:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            aria-label="Legal and help pages"
          >
            {INFO_NAV.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPage(item.id)}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full border whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111] dark:border-[#FAFAFA]'
                      : 'bg-white dark:bg-[#141416] border-[#E5E5E5] dark:border-[#262626] text-[#737373]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop Sticky Sidebar */}
          <aside className="hidden md:block w-60 shrink-0 sticky top-24">
            <nav
              className="bg-[#F5F5F7]/70 dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-2 space-y-1"
              aria-label="Legal and help pages"
            >
              {INFO_NAV.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPage(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] rounded-xl transition-colors text-left ${
                      active
                        ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                        : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-white dark:hover:bg-[#1C1C1E]'
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[1.75] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Content */}
          <div className="flex-1 min-w-0 w-full">
            <AnimatePresence mode="wait">
              <motion.article
                key={activePage}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-8"
              >
                <div className="pb-6 border-b border-[#E5E5E5]/80 dark:border-[#262626] space-y-2">
                  <p className="text-xs font-mono text-[#737373]">
                    {currentMeta.updated}
                  </p>
                  <h1 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em]">
                    {currentMeta.label}
                  </h1>
                </div>

                {activePage === 'terms' && (
                  <div className="space-y-6 text-sm leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        1. Platform Overview
                      </h2>
                      <p>
                        Tunza.shop provides independent businesses with hosted online product catalogs, shareable store URLs, QR business cards, and direct WhatsApp inquiry links. Tunza.shop does not act as a payment processor, escrow agent, or shipping carrier between buyers and merchants.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        2. Merchant Accounts & Storefronts
                      </h2>
                      <p>
                        Store owners are responsible for keeping inventory counts, pricing, product descriptions, and contact numbers accurate. Subdomain handles (such as <span className="font-mono text-xs">yourstore.tunza.shop</span>) must accurately represent your business and must not impersonate existing brands or public figures.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        3. Direct Buyer Inquiries & Transactions
                      </h2>
                      <p>
                        All orders, pricing negotiations, delivery terms, and payments take place directly between the buyer and merchant over WhatsApp or phone. Merchants must honor advertised prices and clearly communicate availability before accepting payment.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        4. Moderation, Suspensions & Appeals
                      </h2>
                      <p>
                        To protect buyers and merchants, Tunza.shop may temporarily or indefinitely suspend accounts or storefronts that violate our Acceptable Use & Safety Policy. Timed suspensions lift automatically once their period ends, and owners may submit an appeal via the Support button on the suspension notice or at{' '}
                        <span className="font-mono text-xs">{SUPPORT_EMAIL}</span>.
                      </p>
                    </section>
                  </div>
                )}

                {activePage === 'privacy' && (
                  <div className="space-y-6 text-sm leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        1. Information We Collect
                      </h2>
                      <p>
                        When you sign in with Google to create a Tunza.shop store, we store your name, verified email address, profile photo URL, and the storefront details you publish (business name, location, WhatsApp number, and product catalog).
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        2. How Information Is Used
                      </h2>
                      <p>
                        Public storefront fields (store name, logo, description, products, and WhatsApp contact settings you choose to display) are visible to visitors browsing your store link. Private account metadata (notification preferences and safety reports) is accessible only to you and authorized platform administrators.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        3. Third-Party Services & Zero Ad Tracking
                      </h2>
                      <p>
                        Tunza.shop uses Google Firebase Authentication and Cloud Firestore for secure sign-in and real-time inventory synchronization. We do not sell merchant or visitor data to advertisers or third-party data brokers.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        4. Your Controls & Data Requests
                      </h2>
                      <p>
                        Store owners can update store details, hide raw WhatsApp digits in public footers under Settings &rarr; Safety &amp; privacy, unpublish a store to Draft mode at any time, or contact{' '}
                        <span className="font-mono text-xs">{SUPPORT_EMAIL}</span> for account deletion requests.
                      </p>
                    </section>
                  </div>
                )}

                {activePage === 'cookies' && (
                  <div className="space-y-6 text-sm leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        1. Essential Session Storage Only
                      </h2>
                      <p>
                        Tunza.shop uses strictly necessary browser storage (IndexedDB, cookies, and localStorage) required to keep your Google authentication session active and preserve in-progress store onboarding steps before you publish.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        2. Preferences & Draft Persistence
                      </h2>
                      <p>
                        If you start setting up a storefront and reload the page, your draft fields remain saved locally in your browser until you publish or clear the draft. No cross-site behavioral advertising cookies are placed on your device.
                      </p>
                    </section>
                  </div>
                )}

                {activePage === 'acceptable-use' && (
                  <div className="space-y-6 text-sm leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        1. Prohibited Listings & Conduct
                      </h2>
                      <p>
                        Storefronts may not list illegal items, counterfeit branded goods, stolen property, hazardous weapons, fraudulent investment schemes, or deceptive pricing designed to mislead buyers.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        2. Impersonation & Abuse Reporting
                      </h2>
                      <p>
                        Visitors can flag suspicious storefronts directly from a store footer (when enabled) or through Help &amp; Support. Confirmed impersonation or fraud results in immediate store or account suspension.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-[#111111] dark:text-[#FAFAFA]">
                        3. Timed Suspensions & Appeals
                      </h2>
                      <p>
                        Temporary suspensions clearly display the remaining duration on both the owner dashboard and the public storefront notice. If you believe a suspension was applied in error, use the Contact Support button on the suspension notice to send an appeal.
                      </p>
                    </section>
                  </div>
                )}

                {activePage === 'help' && (
                  <div className="space-y-8">
                    <div className="space-y-3">
                      <h2 className="text-base font-semibold">
                        Frequently asked questions
                      </h2>
                      <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl overflow-hidden">
                        {HELP_FAQS.map((item, idx) => {
                          const isOpen = openFaq === idx;
                          return (
                            <div key={item.q} className="bg-white dark:bg-[#141416]">
                              <button
                                type="button"
                                onClick={() => setOpenFaq(isOpen ? null : idx)}
                                className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-left text-sm font-medium"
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
                                    <p className="px-5 pb-4 text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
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

                    <div className="border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-5 sm:p-6 space-y-4 bg-[#F5F5F7]/60 dark:bg-[#141416]">
                      <div>
                        <h2 className="text-base font-semibold">
                          Contact Tunza.shop Support
                        </h2>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Need help setting up your store, reporting an issue, or appealing a suspension?
                        </p>
                      </div>

                      {sent ? (
                        <div className="p-4 rounded-xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] flex items-start gap-2.5">
                          <Check className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-xs font-semibold">
                              Support ticket received
                            </p>
                            <p className="text-xs text-[#737373]">
                              Our team has received your request and will review it promptly.
                            </p>
                          </div>
                        </div>
                      ) : currentUser ? (
                        <form onSubmit={handleSupportSubmit} className="space-y-3">
                          {sendError && (
                            <div className="px-3.5 py-2.5 text-xs bg-white dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                              {sendError}
                            </div>
                          )}
                          <div>
                            <label className="block text-xs font-medium text-[#737373] mb-1.5">
                              Topic
                            </label>
                            <select
                              value={supportSubject}
                              onChange={(e) => setSupportSubject(e.target.value)}
                              className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111]"
                            >
                              <option value="General support question">
                                General support question
                              </option>
                              <option value="Store URL or setup help">
                                Store URL or setup help
                              </option>
                              <option value="Suspension appeal">
                                Suspension appeal
                              </option>
                              <option value="Report suspicious storefront">
                                Report suspicious storefront
                              </option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#737373] mb-1.5">
                              Message
                            </label>
                            <textarea
                              rows={3}
                              value={supportMessage}
                              onChange={(e) => setSupportMessage(e.target.value)}
                              placeholder="Tell us how we can help..."
                              className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={sending}
                            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
                          >
                            {sending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>Send message</span>
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenAuth('login')}
                            className="min-h-[42px] px-4 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85"
                          >
                            Sign in to submit ticket
                          </button>
                        </div>
                      )}

                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-[#262626] flex flex-wrap items-center gap-2.5">
                        <a
                          href={`mailto:${SUPPORT_EMAIL}`}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:border-[#111111] transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{SUPPORT_EMAIL}</span>
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#1C1C1E] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:border-[#111111] transition-colors"
                        >
                          {copiedEmail ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedEmail ? 'Copied' : 'Copy email'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.article>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
