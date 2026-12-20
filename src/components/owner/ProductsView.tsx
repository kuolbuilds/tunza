import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Product } from '../../types/tunza';
import { formatPrice } from '../../data/mockData';
import { ProductImage } from '../common/ProductImage';
import { ProductsEmptyState } from './ProductsEmptyState';

type SortOption = 'newest' | 'oldest' | 'price-asc' | 'price-desc';
type ViewMode = 'table' | 'cards';

interface ProductsViewProps {
  products: Product[];
  currency: string;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => Promise<void> | void;
}

function getProductDateMs(p: Product): number {
  const iso = p.createdAtIso || p.createdAt;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDateAdded(raw: string): string {
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return raw || '—';
  return new Date(parsed).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ProductsView({
  products,
  currency,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
}: ProductsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId && !deleteTarget) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        openMenuId &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
        if (!deleting) {
          setDeleteTarget(null);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId, deleteTarget, deleting]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((product) => {
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return getProductDateMs(a) - getProductDateMs(b);
      }
      if (sortBy === 'price-asc') {
        return a.price - b.price;
      }
      if (sortBy === 'price-desc') {
        return b.price - a.price;
      }
      return getProductDateMs(b) - getProductDateMs(a);
    });
  }, [products, searchQuery, sortBy]);

  const hasActiveSearch = Boolean(searchQuery.trim());

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDeleteProduct(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Could not delete this product. Please try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
              Products
            </h1>
            {products.length > 0 && (
              <span className="text-sm font-medium text-[#86868B] tabular-nums">
                {products.length}
              </span>
            )}
          </div>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Search, organize, and manage what you offer.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddProduct}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2]" />
          <span>Add Product</span>
        </button>
      </div>

      {deleteError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/70 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1">{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError('')}
            aria-label="Dismiss error"
            className="text-red-700 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search, Sort & Animated View Switcher */}
      {products.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
              className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm text-[#1D1D1F] placeholder:text-[#86868B] bg-white border border-black/[0.06] rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:outline-none focus:border-[#1D1D1F]/25 focus:ring-4 focus:ring-black/[0.04] transition-all"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-[#1D1D1F] bg-white border border-black/[0.06] rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:outline-none focus:border-[#1D1D1F]/25"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <div
              className="hidden md:inline-flex items-center p-1 bg-[#E8E8ED]/80 rounded-full"
              role="group"
              aria-label="Switch product view"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                title="Table view"
                aria-label="Table view"
                className={`relative w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                  viewMode === 'table'
                    ? 'text-[#1D1D1F]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {viewMode === 'table' && (
                  <motion.span
                    layoutId="products-view-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                  />
                )}
                <List className="relative z-10 w-4 h-4 stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                title="Card view"
                aria-label="Card view"
                className={`relative w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                  viewMode === 'cards'
                    ? 'text-[#1D1D1F]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {viewMode === 'cards' && (
                  <motion.span
                    layoutId="products-view-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                  />
                )}
                <LayoutGrid className="relative z-10 w-4 h-4 stroke-[1.75]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product List or Empty State */}
      {filteredProducts.length === 0 ? (
        <ProductsEmptyState
          onAddProduct={onAddProduct}
          hasActiveFilters={hasActiveSearch && products.length > 0}
          onResetFilters={() => setSearchQuery('')}
        />
      ) : (
        <div ref={menuContainerRef}>
          <AnimatePresence mode="wait">
            {viewMode === 'table' ? (
              <motion.div
                key="table-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {/* Desktop Table */}
                <div className="hidden md:block bg-white border border-black/[0.06] rounded-3xl shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)] overflow-visible">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#86868B]">
                        <th className="py-3.5 pl-6 pr-3">Product</th>
                        <th className="py-3.5 px-3">Category</th>
                        <th className="py-3.5 px-3">Price</th>
                        <th className="py-3.5 px-3">Added</th>
                        <th className="py-3.5 pl-3 pr-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {filteredProducts.map((product) => {
                        const menuOpen = openMenuId === product.id;

                        return (
                          <tr
                            key={product.id}
                            className="hover:bg-[#F5F5F7]/60 transition-colors"
                          >
                            <td className="py-3.5 pl-6 pr-3">
                              <div className="flex items-center gap-3.5 min-w-0">
                                <ProductImage
                                  src={product.image}
                                  alt={product.name}
                                  className="w-11 h-11 rounded-xl border border-black/[0.06] shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() => onEditProduct(product)}
                                  className="text-sm font-medium text-[#1D1D1F] hover:underline text-left truncate block max-w-[300px]"
                                >
                                  {product.name}
                                </button>
                              </div>
                            </td>

                            <td className="py-3.5 px-3 text-sm text-[#6E6E73] whitespace-nowrap">
                              {product.category || 'General'}
                            </td>

                            <td className="py-3.5 px-3 text-sm font-semibold text-[#1D1D1F] tabular-nums whitespace-nowrap">
                              {formatPrice(product.price, currency)}
                            </td>

                            <td className="py-3.5 px-3 text-xs text-[#86868B] tabular-nums whitespace-nowrap">
                              {formatDateAdded(product.createdAt)}
                            </td>

                            <td className="py-3.5 pl-3 pr-6 text-right relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId((prev) =>
                                    prev === product.id ? null : product.id
                                  )
                                }
                                aria-label={`Actions for ${product.name}`}
                                aria-expanded={menuOpen}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              <AnimatePresence>
                                {menuOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                                    transition={{ duration: 0.14 }}
                                    className="absolute right-6 top-12 z-20 w-36 bg-white/95 backdrop-blur-xl border border-black/[0.08] rounded-2xl shadow-[0_12px_32px_rgba(0,0,0,0.12)] py-1.5 text-left"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onEditProduct(product);
                                      }}
                                      className="w-full px-3.5 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] flex items-center gap-2 transition-colors"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setDeleteTarget(product);
                                      }}
                                      className="w-full px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards when Table mode selected on desktop */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
                  {filteredProducts.map((product) => (
                    <div
                      key={product.id}
                      className="bg-white border border-black/[0.06] rounded-3xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)] flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => onEditProduct(product)}
                        className="block w-full aspect-[4/3] bg-[#F5F5F7] overflow-hidden text-left"
                      >
                        <ProductImage
                          src={product.image}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-[#1D1D1F] truncate">
                            {product.name}
                          </h3>
                          <p className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                            {formatPrice(product.price, currency)}
                          </p>
                          <p className="text-xs text-[#86868B] truncate">
                            {product.category || 'General'} · {formatDateAdded(product.createdAt)}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-black/[0.05] flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditProduct(product)}
                            className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            className="w-9 h-9 inline-flex items-center justify-center text-red-600 bg-[#F5F5F7] rounded-full hover:bg-red-50 transition-colors"
                            aria-label={`Delete ${product.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="cards-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {filteredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="group bg-white border border-black/[0.06] rounded-3xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.04),0_16px_36px_rgba(0,0,0,0.06)] transition-shadow flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => onEditProduct(product)}
                      className="block w-full aspect-[4/3] bg-[#F5F5F7] overflow-hidden text-left"
                    >
                      <ProductImage
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] truncate">
                          {product.name}
                        </h3>
                        <p className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                          {formatPrice(product.price, currency)}
                        </p>
                        <p className="text-xs text-[#86868B] truncate">
                          {product.category || 'General'} · {formatDateAdded(product.createdAt)}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-black/[0.05] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(product)}
                          className="w-9 h-9 inline-flex items-center justify-center text-red-600 bg-[#F5F5F7] rounded-full hover:bg-red-50 transition-colors"
                          aria-label={`Delete ${product.name}`}
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-product-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[6px]"
              onClick={() => {
                if (!deleting) setDeleteTarget(null);
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-md bg-white border border-black/[0.08] rounded-3xl p-6 shadow-[0_24px_64px_rgba(0,0,0,0.16)]"
            >
              <h2
                id="delete-product-title"
                className="text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]"
              >
                Delete product?
              </h2>
              <p className="mt-2 text-sm text-[#6E6E73] leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-medium text-[#1D1D1F]">
                  {deleteTarget.name}
                </span>
                ? This removes it permanently from your storefront.
              </p>
              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[40px] px-5 py-2 text-sm font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[40px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors disabled:opacity-60"
                >
                  {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
