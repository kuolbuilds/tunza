import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  HelpCircle,
  Home,
  Store,
} from 'lucide-react';
import { InfoPageId } from '../../types/tunza';
import { BrandWordmark } from './BrandWordmark';

interface NotFoundPageProps {
  attemptedPath?: string;
  codeLabel?: string;
  title?: string;
  message?: string;
  onGoHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenInfo: (page: InfoPageId) => void;
}

export function NotFoundPage({
  attemptedPath,
  codeLabel = '404',
  title,
  message,
  onGoHome,
  onOpenAuth,
  onOpenInfo,
}: NotFoundPageProps) {
  const showPath =
    Boolean(attemptedPath) &&
    attemptedPath !== '/404' &&
    attemptedPath !== '/';

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0A0A0A] text-[#1D1D1F] dark:text-[#F5F5F7] flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[44px] inline-flex items-center text-[16px] hover:opacity-75 transition-opacity"
        >
          <BrandWordmark />
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="min-h-[44px] px-3 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7] transition-colors"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#F5F5F7] dark:bg-[#161618] rounded-full hover:bg-[#E5E5E7] dark:hover:bg-[#242428] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
        </div>
      </header>

      <motion.main
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl w-full mx-auto my-auto py-14 space-y-10"
      >
        <div className="space-y-4">
          <p className="text-[76px] sm:text-[108px] font-semibold tracking-[-0.05em] leading-[0.9] text-[#1D1D1F] dark:text-[#F5F5F7] select-none">
            {codeLabel}
          </p>
          <div className="space-y-3 pt-1">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight">
              {title ? (
                title
              ) : (
                <>
                  This page isn&rsquo;t{' '}
                  <span className="font-serif italic font-normal">available.</span>
                </>
              )}
            </h1>
            <p className="text-base sm:text-lg text-[#6E6E73] dark:text-[#A1A1AA] leading-relaxed max-w-xl">
              {message ||
                'The storefront or page you requested could not be found. Check the web address or return to Tunza.store.'}
            </p>
          </div>

          {showPath && (
            <div className="pt-1">
              <p className="inline-flex items-center max-w-full px-4 py-2.5 text-sm font-mono text-[#6E6E73] dark:text-[#A1A1AA] bg-[#F5F5F7] dark:bg-[#161618] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl break-all">
                {attemptedPath}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[50px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F] rounded-full hover:opacity-88 transition-opacity"
          >
            <Home className="w-4 h-4" />
            <span>Back to home</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="min-h-[50px] inline-flex items-center justify-center gap-2 px-7 py-3 text-[15px] font-medium border border-[#E5E5E7] dark:border-[#27272A] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
          >
            <Store className="w-4 h-4" />
            <span>Open my store</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="group p-5 text-left bg-[#F5F5F7]/75 dark:bg-[#141416] border border-[#E5E5E7]/80 dark:border-[#242429] rounded-2xl hover:border-[#1D1D1F]/25 dark:hover:border-white/25 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-[15px] font-semibold">Launch a store</p>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                Create your online catalog in minutes.
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#6E6E73] group-hover:text-[#1D1D1F] dark:group-hover:text-[#F5F5F7] shrink-0 mt-0.5 transition-colors" />
          </button>

          <button
            type="button"
            onClick={() => onOpenInfo('help')}
            className="group p-5 text-left bg-[#F5F5F7]/75 dark:bg-[#141416] border border-[#E5E5E7]/80 dark:border-[#242429] rounded-2xl hover:border-[#1D1D1F]/25 dark:hover:border-white/25 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-[15px] font-semibold inline-flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" />
                <span>Help & Support</span>
              </p>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                Get help finding a store or signing in.
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#6E6E73] group-hover:text-[#1D1D1F] dark:group-hover:text-[#F5F5F7] shrink-0 mt-0.5 transition-colors" />
          </button>
        </div>
      </motion.main>

      <footer className="max-w-5xl w-full mx-auto pt-4 border-t border-[#E5E5E7]/80 dark:border-[#242429] flex flex-wrap items-center justify-between gap-4 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
        <span>© 2026 Tunza.store</span>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onOpenInfo('terms')}
            className="hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
          >
            Terms
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('privacy')}
            className="hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
          >
            Privacy
          </button>
        </div>
      </footer>
    </div>
  );
}
