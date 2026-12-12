import { sanitizeSafeImageSrc } from '../../utils/image';

interface StoreLogoProps {
  name: string;
  logoText: string;
  logoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  inverted?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<StoreLogoProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px] rounded-md',
  sm: 'w-7 h-7 text-xs rounded-lg',
  md: 'w-8 h-8 text-xs rounded-lg',
  lg: 'w-11 h-11 text-sm rounded-xl',
};

export function StoreLogo({
  name,
  logoText,
  logoUrl,
  size = 'sm',
  inverted = false,
  className = '',
}: StoreLogoProps) {
  const sizeClass = SIZE_CLASSES[size];
  const safeLogoUrl = sanitizeSafeImageSrc(logoUrl);

  if (safeLogoUrl) {
    return (
      <img
        src={safeLogoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        className={`${sizeClass} object-cover border border-[#E5E5E5] dark:border-[#262626] bg-white shrink-0 ${className}`.trim()}
      />
    );
  }

  const colorClass = inverted
    ? 'bg-[#111111] text-white'
    : 'bg-[#111111] dark:bg-[#FAFAFA] text-white dark:text-[#111111]';

  return (
    <span
      className={`${sizeClass} ${colorClass} font-semibold flex items-center justify-center shrink-0 select-none ${className}`.trim()}
    >
      {logoText || 'TS'}
    </span>
  );
}
