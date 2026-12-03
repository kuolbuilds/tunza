import { motion } from 'motion/react';
import {
  ArrowLeft,
  Compass,
  HelpCircle,
} from 'lucide-react';
import { InfoPageId } from '../../types/tunza';
import { BrandWordmark } from './BrandWordmark';

interface NotFoundPageProps {
  attemptedPath?: string;
  onGoHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenInfo: (page: InfoPageId) => void;
}

export function NotFoundPage({
  attemptedPath,
  onGoHome,
  onOpenAuth,
  onOpenInfo,
}: NotFoundPageProps) {

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[44px] inline-flex items-center text-[15px]"
        >
          <BrandWordmark />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </button>
      </header>

      <motion.main
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-lg w-full mx-auto my-auto py-12 space-y-6"
      >
        <div className="inline-flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] dark:bg-[#161618] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center">
            <Compass className="w-5 h-5 stroke-[1.75]" />
          </div>
          <span className="text-xs font-mono tracking-wider uppercase text-[#737373]">
            Error 404
          </span>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em]">
            Page not found.
          </h1>
          <p className="text-sm sm:text-base text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
            The page or storefront address you requested could not be found. It may have moved, changed URL, or never existed.
          </p>
          {attemptedPath && attemptedPath !== '/404' && (
            <p className="text-xs font-mono text-[#737373] bg-[#F5F5F7] dark:bg-[#161618] px-3 py-2 rounded-xl inline-block break-all">
              {attemptedPath}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="min-h-[46px] inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
          >
            Create your store
          </button>
        </div>

        <div className="pt-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex flex-wrap items-center gap-5 text-xs text-[#737373]">
          <button
            type="button"
            onClick={() => onOpenInfo('help')}
            className="inline-flex items-center gap-1.5 hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Help & Support</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('terms')}
            className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
          >
            Terms of Service
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('privacy')}
            className="hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
          >
            Privacy Policy
          </button>
        </div>
      </motion.main>

      <footer className="max-w-4xl w-full mx-auto text-xs text-[#737373]">
        © 2026 Tunza.shop
      </footer>
    </div>
  );
}
