import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { sanitizeSafeImageSrc } from '../../utils/image';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className = '' }: ProductImageProps) {
  const safeSrc = sanitizeSafeImageSrc(src);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [safeSrc]);

  if (hasError || !safeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F7F7F7] dark:bg-[#161616] text-[#737373] dark:text-[#A3A3A3] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-6 h-6 stroke-[1.5] mb-2" />
        <span className="text-xs px-3 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover bg-[#F7F7F7] dark:bg-[#161616] ${className}`}
    />
  );
}
