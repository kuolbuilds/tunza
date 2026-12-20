import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Copy,
  LifeBuoy,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import { submitSafetyReport } from '../../lib/tunzaFirestore';
import { InfoPageId } from '../../types/tunza';
import {
  formatRemainingSuspensionTime,
  formatSuspensionEndTimestamp,
} from '../../utils/suspension';

interface SuspendedScreenProps {
  kind: 'account' | 'store' | 'public-store';
  storeId?: string;
  storeName?: string;
  durationLabel?: string;
  suspendedUntilMs?: number;
  reason?: string;
  currentUser?: User | null;
  onRefresh?: () => void;
  onSignOut?: () => void;
  onBackHome?: () => void;
  onOpenHelp?: (page?: InfoPageId) => void;
}

const SUPPORT_EMAIL = 'support@tunza.store';

export function SuspendedScreen({
  kind,
  storeId,
  storeName,
  durationLabel,
  suspendedUntilMs,
  reason,
  currentUser,
  onRefresh,
  onSignOut,
  onBackHome,
  onOpenHelp,
}: SuspendedScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportMessage, setSupportMessage] = useState('');
  const [sendingSupport, setSendingSupport] = useState(false);
  const [supportSent, setSupportSent] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const hasTimedEnd = Boolean(suspendedUntilMs && suspendedUntilMs > 0);
  const remainingText = formatRemainingSuspensionTime(suspendedUntilMs, nowMs);
  const endsAtText = formatSuspensionEndTimestamp(suspendedUntilMs);

  const cleanDuration =
    durationLabel && durationLabel !== 'Indefinite' ? durationLabel : '';

  const headline =
    kind === 'account'
      ? 'You are suspended'
      : kind === 'store'
        ? 'Your store is suspended'
        : 'This store is suspended';

  const durationSentence =
    kind === 'account'
      ? cleanDuration
        ? `Your account is suspended for ${cleanDuration}.`
        : 'Your account is suspended by platform administration.'
      : cleanDuration
        ? `${storeName ? `${storeName} is` : 'This store is'} suspended for ${cleanDuration}.`
        : `${storeName ? `${storeName} is` : 'This store is'} suspended by platform administration.`;

  const mailtoSubject = encodeURIComponent(
    `Tunza.store Suspension Support${storeName ? ` — ${storeName}` : ''}`
  );
  const mailtoBody = encodeURIComponent(
    `Hello Tunza.store Support,\n\nI would like assistance regarding a ${
      kind === 'account' ? 'suspended account' : 'suspended store'
    }${storeName ? ` (${storeName})` : ''}.\n${
      currentUser?.email ? `Account email: ${currentUser.email}\n` : ''
    }\nDetails:\n`
  );

  const handleCopySupportEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmitAppeal = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!supportMessage.trim()) {
      setSupportError('Please describe your question or appeal details.');
      return;
    }

    setSupportError('');
    setSendingSupport(true);
    try {
      await submitSafetyReport({
        user: currentUser,
        storeId: storeId || undefined,
        storeName: storeName || currentUser.displayName || 'Suspended Account',
        reason: 'Suspension support request',
        details: supportMessage.trim(),
        submittedBy: currentUser.displayName || currentUser.email || 'Tunza User',
      });
      setSupportMessage('');
      setSupportSent(true);
    } catch (err) {
      setSupportError(
        err instanceof Error
          ? err.message
          : 'Could not send support request right now. Please email support@tunza.store.'
      );
    } finally {
      setSendingSupport(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-white text-[#111111] flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 text-sm font-semibold tracking-[-0.02em] text-[#111111]">
          <Store className="w-4 h-4 text-[#111111] stroke-[2]" />
          <span>Tunza.store</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSupportOpen((prev) => !prev)}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-[#111111] hover:opacity-70 transition-opacity"
          >
            <LifeBuoy className="w-3.5 h-3.5 text-[#111111]" />
            <span>Support</span>
          </button>

          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-[#111111] hover:opacity-70 transition-opacity"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#111111]" />
              <span>Back</span>
            </button>
          )}
        </div>
      </header>

      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-lg w-full mx-auto my-auto py-10 space-y-6"
      >
        <div className="w-12 h-12 rounded-2xl border border-[#111111]/15 bg-[#FAFAFA] flex items-center justify-center">
          {kind === 'account' ? (
            <Ban className="w-6 h-6 text-[#111111] stroke-[1.9]" />
          ) : (
            <ShieldAlert className="w-6 h-6 text-[#111111] stroke-[1.9]" />
          )}
        </div>

        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#111111]">
            {headline}
          </h1>
          <p className="text-sm sm:text-base text-[#111111] leading-relaxed">
            {durationSentence}
          </p>
          {storeName && kind !== 'account' && (
            <p className="text-xs text-[#525252] font-mono">{storeName}</p>
          )}
        </div>

        <div className="border border-[#111111]/15 rounded-2xl p-4 sm:p-5 space-y-3 bg-white">
          <div className="flex items-start gap-3">
            <Clock className="w-4 h-4 text-[#111111] shrink-0 mt-0.5 stroke-[2]" />
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-medium text-[#111111]">
                {remainingText}
              </p>
              {hasTimedEnd && endsAtText ? (
                <p className="text-xs text-[#525252]">
                  Scheduled to lift on {endsAtText}
                </p>
              ) : (
                <p className="text-xs text-[#525252]">
                  Access will resume once reviewed and restored by an administrator.
                </p>
              )}
            </div>
          </div>

          {reason && reason.trim() && (
            <div className="pt-3 border-t border-[#E5E5E5] space-y-1">
              <p className="text-xs font-medium text-[#525252]">Admin note</p>
              <p className="text-sm text-[#111111] leading-relaxed">
                {reason}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setSupportOpen((prev) => !prev)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-white text-[#111111] border border-[#111111] rounded-full hover:bg-[#F5F5F7] transition-colors"
          >
            <LifeBuoy className="w-3.5 h-3.5 text-[#111111]" />
            <span>{supportOpen ? 'Hide support' : 'Contact support'}</span>
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-white text-[#111111] border border-[#111111]/25 rounded-full hover:bg-[#F5F5F7] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#111111]" />
              <span>Check status</span>
            </button>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#111111] text-white rounded-full hover:opacity-85 transition-opacity"
            >
              <LogOut className="w-3.5 h-3.5 text-white" />
              <span>Sign out</span>
            </button>
          )}

          {!onSignOut && onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#111111] text-white rounded-full hover:opacity-85 transition-opacity"
            >
              <Store className="w-3.5 h-3.5 text-white" />
              <span>Visit Tunza.store</span>
            </button>
          )}
        </div>

        <AnimatePresence>
          {supportOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="border border-[#111111] rounded-2xl p-4 sm:p-5 space-y-4 bg-white">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111]">
                      Tunza.store Support & Appeal
                    </h2>
                    <p className="text-xs text-[#525252] mt-0.5">
                      Reach our moderation and support team for help or to request a review.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSupportOpen(false)}
                    aria-label="Close support panel"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full text-[#111111] hover:bg-[#F5F5F7]"
                  >
                    <X className="w-4 h-4 text-[#111111]" />
                  </button>
                </div>

                {currentUser && (
                  supportSent ? (
                    <div className="p-3.5 border border-[#111111]/20 rounded-xl bg-[#FAFAFA] flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#111111] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[#111111]">
                          Support request submitted
                        </p>
                        <p className="text-xs text-[#525252]">
                          Your appeal has been logged for platform administrators to review.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitAppeal} className="space-y-3">
                      {supportError && (
                        <div className="px-3.5 py-2.5 text-xs border border-[#111111] rounded-xl text-[#111111] bg-[#FAFAFA]">
                          {supportError}
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-[#111111] mb-1.5">
                          Send a message to platform support
                        </label>
                        <textarea
                          rows={3}
                          maxLength={1200}
                          value={supportMessage}
                          onChange={(e) => setSupportMessage(e.target.value)}
                          placeholder="Explain your situation or ask for a status review..."
                          className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] text-[#111111] placeholder:text-[#737373] border border-[#111111]/15 focus:bg-white focus:border-[#111111] rounded-xl focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={sendingSupport}
                        className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-full hover:opacity-85 disabled:opacity-60"
                      >
                        {sendingSupport ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                        ) : (
                          <Send className="w-3.5 h-3.5 text-white" />
                        )}
                        <span>Submit support request</span>
                      </button>
                    </form>
                  )
                )}

                <div className="pt-3 border-t border-[#E5E5E5] flex flex-wrap items-center gap-2.5">
                  <a
                    href={`mailto:${SUPPORT_EMAIL}?subject=${mailtoSubject}&body=${mailtoBody}`}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#111111]/25 text-[#111111] rounded-full hover:bg-[#F5F5F7] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#111111]" />
                    <span>Email {SUPPORT_EMAIL}</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleCopySupportEmail}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#111111]/25 text-[#111111] rounded-full hover:bg-[#F5F5F7] transition-colors"
                  >
                    {copiedEmail ? (
                      <Check className="w-3.5 h-3.5 text-[#111111]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#111111]" />
                    )}
                    <span>{copiedEmail ? 'Email copied' : 'Copy email'}</span>
                  </button>

                  {onOpenHelp && (
                    <button
                      type="button"
                      onClick={() => onOpenHelp('acceptable-use')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111111] underline underline-offset-4 hover:opacity-70"
                    >
                      <span>Review policies</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.main>

      <footer className="max-w-3xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-[#525252]">
        <span>Tunza.store platform moderation</span>
        {onOpenHelp && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenHelp('terms')}
              className="text-[#111111] hover:underline underline-offset-4"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenHelp('privacy')}
              className="text-[#111111] hover:underline underline-offset-4"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenHelp('help')}
              className="text-[#111111] hover:underline underline-offset-4"
            >
              Help
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
