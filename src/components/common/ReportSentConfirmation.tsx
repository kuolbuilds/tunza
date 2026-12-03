interface ReportSentConfirmationProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  fullWidthAction?: boolean;
}

export function ReportSentConfirmation({
  title = 'Your report has been sent',
  description = 'Thank you. Our team has received your report and will review it shortly.',
  actionLabel,
  onAction,
  fullWidthAction = false,
}: ReportSentConfirmationProps) {
  return (
    <div
      className="py-6 px-2 flex flex-col items-center text-center space-y-4"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center w-14 h-14">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-[#111111]/25 dark:border-[#FAFAFA]/25 animate-tunza-ring"
        />
        <div className="relative w-14 h-14 rounded-full bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] flex items-center justify-center animate-tunza-pop">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-6 h-6"
            aria-hidden="true"
          >
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              className="animate-tunza-check"
            />
          </svg>
        </div>
      </div>

      <div className="space-y-1.5 max-w-xs animate-tunza-fade-up">
        <p className="text-base font-semibold tracking-[-0.015em] text-[#111111] dark:text-[#FAFAFA]">
          {title}
        </p>
        <p className="text-xs text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
          {description}
        </p>
      </div>

      {actionLabel && onAction && (
        <div className={`pt-2 animate-tunza-fade-up ${fullWidthAction ? 'w-full' : ''}`}>
          <button
            type="button"
            onClick={onAction}
            className={`${
              fullWidthAction ? 'w-full' : 'px-5'
            } min-h-[44px] py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity`}
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
