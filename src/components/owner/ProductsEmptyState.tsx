import { Package, Plus } from 'lucide-react';

interface ProductsEmptyStateProps {
  onAddProduct: () => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
}

export function ProductsEmptyState({
  onAddProduct,
  hasActiveFilters = false,
  onResetFilters,
}: ProductsEmptyStateProps) {
  const containerClass =
    'flex flex-col items-center justify-center px-6 py-20 sm:py-24 text-center bg-white dark:bg-[#131316] border border-[#E5E5E7] dark:border-[#242429] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_rgba(0,0,0,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28),0_16px_40px_rgba(0,0,0,0.35)]';

  if (hasActiveFilters) {
    return (
      <div className={containerClass}>
        <div className="w-12 h-12 rounded-2xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center mb-5">
          <Package className="w-5 h-5 text-[#71717A] dark:text-[#A1A1AA] stroke-[1.75]" />
        </div>
        <h3 className="text-lg font-semibold tracking-[-0.015em] text-[#111111] dark:text-[#FAFAFA]">
          No matching products
        </h3>
        <p className="mt-2 text-sm text-[#71717A] dark:text-[#A1A1AA] max-w-sm">
          Try a different search word to find items in your catalog.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-6 min-h-[42px] px-5 py-2 text-sm font-medium border border-[#E5E5E7] dark:border-[#2A2A30] rounded-xl text-[#111111] dark:text-[#FAFAFA] hover:bg-[#F4F4F5] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap"
          >
            Clear search
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={containerClass} data-testid="products-empty-state">
      <div className="w-14 h-14 rounded-2xl bg-[#F4F4F5] dark:bg-[#1B1B1F] flex items-center justify-center mb-5">
        <Package className="w-6 h-6 text-[#111111] dark:text-[#FAFAFA] stroke-[1.6]" />
      </div>
      <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#FAFAFA]">
        No products added yet
      </h3>
      <p className="mt-2 text-sm sm:text-[15px] text-[#71717A] dark:text-[#A1A1AA] max-w-md leading-relaxed">
        Add your first product with a photo, price, and description so customers can view it and message you on WhatsApp.
      </p>
      <button
        type="button"
        onClick={onAddProduct}
        className="mt-7 min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] dark:focus-visible:outline-[#FAFAFA]"
      >
        <Plus className="w-4 h-4 stroke-[1.75]" />
        <span>Add first product</span>
      </button>
    </div>
  );
}
