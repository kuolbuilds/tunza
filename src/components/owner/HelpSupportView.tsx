import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  Loader2,
  Package,
  Send,
  Store,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { StoreProfile } from '../../types/tunza';
import { submitSafetyReport } from '../../lib/tunzaFirestore';
import { ReportSentConfirmation } from '../common/ReportSentConfirmation';

interface HelpSupportViewProps {
  user: User;
  store: StoreProfile;
  ownerName: string;
}

const SUPPORT_TOPICS = [
  'Store setup or store link issue',
  'Adding or updating products',
  'Store visibility or settings question',
  'Account or sign-in issue',
  'Report abuse or technical bug',
];

const FAQS = [
  {
    q: 'How do customers view and order my products?',
    a: 'Share your public Tunza.store link anywhere (WhatsApp status, Instagram bio, or direct message). Customers browse your listed offerings and message you directly via WhatsApp.',
  },
  {
    q: 'Where do I edit my store details and location?',
    a: 'Open My Store and click the Edit icon on your store card. You can update your logo, name, description, WhatsApp number, location, and currency in one sheet.',
  },
  {
    q: 'How do I temporarily hide my store without deleting products?',
    a: 'Open Settings, go to Link & Visibility, switch your store visibility to Hidden, and save changes. Your products stay saved while visitors see your page is paused.',
  },
  {
    q: 'Can I change my store username or public link later?',
    a: 'Yes. Open Settings, update your handle under Link & Visibility, confirm it is available, and save changes.',
  },
];

export function HelpSupportView({
  user,
  store,
  ownerName,
}: HelpSupportViewProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [topic, setTopic] = useState(SUPPORT_TOPICS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmitSupport = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanDetails = details.trim();
    if (!cleanDetails) {
      setError('Please describe what you need help with.');
      return;
    }

    setSubmitting(true);
    try {
      await submitSafetyReport({
        user,
        storeId: store.id,
        storeName: store.name,
        reason: topic,
        details: cleanDetails,
        submittedBy: ownerName || user.displayName || store.name,
      });
      setDetails('');
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send your support message right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
          Help & Support
        </h1>
        <p className="mt-1 text-sm text-[#6E6E73]">
          Find quick answers and reach out anytime.
        </p>
      </div>

      {/* Guides Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="bg-white border border-black/[0.06] rounded-3xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-[#1D1D1F] stroke-[1.8]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
            Getting Started
          </h2>
          <p className="text-[13px] text-[#6E6E73] leading-relaxed">
            Set up your profile, upload your logo, add your first offerings, and share your Tunza.store link anywhere.
          </p>
        </section>

        <section className="bg-white border border-black/[0.06] rounded-3xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
            <Package className="w-4 h-4 text-[#1D1D1F] stroke-[1.8]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
            Managing Products
          </h2>
          <p className="text-[13px] text-[#6E6E73] leading-relaxed">
            Add items with clear photos, prices, and categories. Switch between table and card views anytime in Products.
          </p>
        </section>

        <section className="bg-white border border-black/[0.06] rounded-3xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
            <Store className="w-4 h-4 text-[#1D1D1F] stroke-[1.8]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
            Your Store & Link
          </h2>
          <p className="text-[13px] text-[#6E6E73] leading-relaxed">
            Edit your store details and location from My Store, and manage your public URL and visibility under Settings.
          </p>
        </section>
      </div>

      {/* Frequently Asked Questions */}
      <section className="bg-white border border-black/[0.06] rounded-3xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#1D1D1F] mb-3">
          Frequently Asked Questions
        </h2>

        <div className="divide-y divide-black/[0.06]">
          {FAQS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.q} className="py-3.5 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() =>
                    setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                  }
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                >
                  <span className="text-[14px] font-medium text-[#1D1D1F]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#86868B] shrink-0 transition-transform duration-200 ${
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
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="pt-2 pb-1 text-[13px] text-[#6E6E73] leading-relaxed pr-6">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact Support (Backed strictly by real Firestore reports submission) */}
      <section className="bg-white border border-black/[0.06] rounded-3xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Contact Support
          </h2>
          <p className="mt-0.5 text-[13px] text-[#6E6E73]">
            Submit a support request directly from your account.
          </p>
        </div>

        {submitted ? (
          <ReportSentConfirmation
            title="Support request sent"
            description="Your message has been logged for Tunza.store support."
            actionLabel="Send another message"
            onAction={() => setSubmitted(false)}
          />
        ) : (
          <form onSubmit={handleSubmitSupport} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50/80 border border-red-200/70 text-[13px] text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="support-topic"
                className="block text-[12px] font-medium text-[#1D1D1F] mb-1.5"
              >
                Topic
              </label>
              <select
                id="support-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[44px] px-4 py-2.5 text-[14px] text-[#1D1D1F] bg-[#F5F5F7] border border-transparent rounded-2xl focus:outline-none focus:bg-white focus:border-black/15 transition-colors"
              >
                {SUPPORT_TOPICS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="support-details"
                  className="block text-[12px] font-medium text-[#1D1D1F]"
                >
                  Message
                </label>
                <span className="text-[11px] text-[#86868B] tabular-nums">
                  {details.length}/1500
                </span>
              </div>
              <textarea
                id="support-details"
                rows={4}
                required
                maxLength={1500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe the issue or question..."
                className="w-full px-4 py-3 text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] bg-[#F5F5F7] border border-transparent rounded-2xl focus:outline-none focus:bg-white focus:border-black/15 transition-colors resize-y"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-[14px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 stroke-[1.75]" />
                )}
                <span>{submitting ? 'Sending...' : 'Send Request'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
