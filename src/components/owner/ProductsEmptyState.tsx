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
  if (hasActiveFilters) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 sm:py-20 text-center bg-white dark:bg-[#141416]">
        <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] dark:bg-[#1C1C1E] flex items-center justify-center mb-4">
          <Package className="w-5 h-5 text-[#737373] dark:text-[#A3A3A3] stroke-[1.6]" />
        </div>
        <h3 className="text-base font-semibold tracking-[-0.015em] text-[#111111] dark:text-[#FAFAFA]">
          No matching products
        </h3>
        <p className="mt-1.5 text-sm text-[#737373] dark:text-[#A3A3A3] max-w-sm">
          Try a different search term or category filter.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 min-h-[44px] px-5 py-2.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#111111] dark:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
          >
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col items-center justify-center px-6 py-20 sm:py-24 text-center bg-white dark:bg-[#141416]"
      data-testid="products-empty-state"
    >
      <div className="w-14 h-14 rounded-2xl bg-[#F5F5F7] dark:bg-[#1C1C1E] flex items-center justify-center mb-5">
        <Package className="w-6 h-6 text-[#111111] dark:text-[#FAFAFA] stroke-[1.5]" />
      </div>
      <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#FAFAFA]">
        No products yet
      </h3>
      <p className="mt-1.5 text-sm text-[#737373] dark:text-[#A3A3A3] max-w-sm leading-relaxed">
        Add your first product with pricing, stock, and a photo to publish it to your store.
      </p>
      <button
        type="button"
        onClick={onAddProduct}
        className="mt-6 min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] dark:focus-visible:outline-[#FAFAFA]"
      >
        <Plus className="w-4 h-4 stroke-[1.75]" />
        <span>Add your first product</span>
      </button>
    </div>
  );
}
