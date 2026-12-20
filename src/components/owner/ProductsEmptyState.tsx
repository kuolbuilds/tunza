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
    'flex flex-col items-center justify-center px-6 py-16 sm:py-20 text-center bg-white border border-black/[0.06] rounded-3xl shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)]';

  if (hasActiveFilters) {
    return (
      <div className={containerClass}>
        <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
          <Package className="w-5 h-5 text-[#6E6E73] stroke-[1.6]" />
        </div>
        <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
          No matching products
        </h3>
        <p className="mt-1.5 text-sm text-[#6E6E73] max-w-sm">
          Try a different search keyword to view your products.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 min-h-[40px] px-5 py-2 text-sm font-medium rounded-full text-[#1D1D1F] bg-[#F5F5F7] hover:bg-[#E8E8ED] transition-colors whitespace-nowrap"
          >
            Reset Search
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={containerClass} data-testid="products-empty-state">
      <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
        <Package className="w-5 h-5 text-[#1D1D1F] stroke-[1.6]" />
      </div>
      <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
        No products yet.
      </h3>
      <p className="mt-1.5 text-sm text-[#6E6E73] max-w-md leading-relaxed">
        Add your first product, digital download, or service to showcase it on your storefront.
      </p>
      <button
        type="button"
        onClick={onAddProduct}
        className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 transition-opacity whitespace-nowrap shrink-0"
      >
        <Plus className="w-4 h-4 stroke-[2]" />
        <span>Add Your First Product</span>
      </button>
    </div>
  );
}
