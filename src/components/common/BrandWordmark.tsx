interface BrandWordmarkProps {
  className?: string;
}

export function BrandWordmark({ className = '' }: BrandWordmarkProps) {
  return (
    <span className={`font-semibold tracking-[-0.02em] ${className}`}>
      <span className="text-[#111111] dark:text-[#FAFAFA]">Tunza</span>
      <span className="text-[#737373] dark:text-[#A3A3A3]">.store</span>
    </span>
  );
}
