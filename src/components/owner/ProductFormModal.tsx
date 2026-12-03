import { useState, useEffect, FormEvent, ChangeEvent, DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ImagePlus, Loader2, Trash2, Upload, X } from 'lucide-react';
import { PaywallReason, Product } from '../../types/tunza';
import { getStoreCategories } from '../../data/mockData';
import { ProductQuotaExceededError } from '../../lib/tunzaFirestore';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import { ProductImage } from '../common/ProductImage';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  storeId?: string;
  storeName?: string;
  ownerUid?: string;
  currency: string;
  customCategories?: string[];
  existingProducts?: Product[];
  allowPromoFeatures?: boolean;
  onOpenBilling?: () => void;
  onOpenPaywall?: (reason: PaywallReason) => void;
  onClose: () => void;
  onSave: (
    data: Omit<Product, 'id' | 'views' | 'createdAt'> & { id?: string }
  ) => Promise<void> | void;
}

function formatReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        authInfo?: { userId?: string | null };
      };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          if (!parsed.authInfo?.userId) {
            return 'Your sign-in session expired. Please sign in again to save products.';
          }
          return 'Could not save this product to your store due to a permission check. Please refresh the page and sign in as the store owner.';
        }
        return parsed.error;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw || fallback;
}

export function ProductFormModal({
  isOpen,
  editingProduct,
  storeId,
  storeName,
  ownerUid,
  currency,
  customCategories = [],
  existingProducts = [],
  allowPromoFeatures = false,
  onOpenBilling,
  onOpenPaywall,
  onClose,
  onSave,
}: ProductFormModalProps) {
  const categoryOptions = getStoreCategories(customCategories, existingProducts);
  const hasExistingCategories = categoryOptions.length > 0;

  const [image, setImage] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(categoryOptions[0] || '__custom__');
  const [customCategoryMode, setCustomCategoryMode] = useState(!hasExistingCategories);
  const [customCategoryText, setCustomCategoryText] = useState('');
  const [price, setPrice] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [promoBadge, setPromoBadge] = useState('');
  const [stock, setStock] = useState('10');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(true);
  const [variantsText, setVariantsText] = useState('Standard');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setUploadingImage(false);
      setIsDragging(false);
      setSaving(false);
      return;
    }

    if (editingProduct) {
      setImage(editingProduct.image || '');
      setName(editingProduct.name);
      const prodCat = editingProduct.category || '';
      if (prodCat && categoryOptions.includes(prodCat)) {
        setCategory(prodCat);
        setCustomCategoryMode(false);
        setCustomCategoryText('');
      } else {
        setCategory('__custom__');
        setCustomCategoryMode(true);
        setCustomCategoryText(prodCat);
      }
      setPrice(String(editingProduct.price));
      setPromoPrice(
        editingProduct.promoPrice && editingProduct.promoPrice > 0
          ? String(editingProduct.promoPrice)
          : ''
      );
      setPromoBadge(editingProduct.promoBadge || '');
      setStock(String(editingProduct.stock));
      setDescription(editingProduct.description);
      setFeatured(editingProduct.featured);
      setVariantsText(editingProduct.variants.join(', '));
      setError('');
    } else {
      setImage('');
      setName('');
      if (categoryOptions.length > 0) {
        setCategory(categoryOptions[0]);
        setCustomCategoryMode(false);
      } else {
        setCategory('__custom__');
        setCustomCategoryMode(true);
      }
      setCustomCategoryText('');
      setPrice('');
      setPromoPrice('');
      setPromoBadge('');
      setStock('10');
      setDescription('');
      setFeatured(true);
      setVariantsText('Standard');
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProduct, isOpen, storeId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingImage) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, saving, uploadingImage]);

  const processImageFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!storeId || !ownerUid) {
      setError('Store session is not ready for image upload.');
      return;
    }

    setUploadingImage(true);
    setError('');
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid,
        storeId,
        folder: 'products',
        filePrefix: editingProduct?.id || 'product',
      });
      setImage(uploaded.url);
    } catch (err) {
      setError(formatReadableError(err, 'Could not upload product image.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processImageFile(file);
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploadingImage) return;
    const file = e.dataTransfer.files?.[0];
    await processImageFile(file);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploadingImage && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (uploadingImage) return;

    const parsedPrice = Number(price);
    const parsedStock = Number(stock);
    const finalCategory = customCategoryMode
      ? customCategoryText.trim()
      : category.trim();

    if (!storeId || !ownerUid) {
      setError('Your store session is not ready. Please refresh and try again.');
      return;
    }
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!finalCategory || finalCategory === '__custom__') {
      setError('Enter or select a category for this product.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Enter a valid price greater than 0.');
      return;
    }
    const parsedPromo = promoPrice.trim() ? Number(promoPrice.trim()) : 0;
    if (allowPromoFeatures && promoPrice.trim()) {
      if (!Number.isFinite(parsedPromo) || parsedPromo <= 0 || parsedPromo >= parsedPrice) {
        setError('Promo sale price must be greater than 0 and lower than the regular price.');
        return;
      }
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setError('Enter a valid stock quantity.');
      return;
    }

    const variants = variantsText
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    setSaving(true);
    setError('');
    try {
      await onSave({
        id: editingProduct?.id,
        name: name.trim(),
        category: finalCategory,
        price: Math.round(parsedPrice),
        promoPrice: allowPromoFeatures ? Math.round(parsedPromo) : editingProduct?.promoPrice ?? 0,
        promoBadge: allowPromoFeatures
          ? promoBadge.trim().slice(0, 32)
          : editingProduct?.promoBadge ?? '',
        stock: Math.round(parsedStock),
        description: description.trim() || `${name.trim()} available now.`,
        image,
        featured,
        variants: variants.length > 0 ? variants : ['Standard'],
      });
      onClose();
    } catch (err) {
      if (err instanceof ProductQuotaExceededError) {
        if (onOpenPaywall) {
          onClose();
          onOpenPaywall('product-limit');
          return;
        }
        if (onOpenBilling) {
          onClose();
          onOpenBilling();
          return;
        }
      }
      setError(formatReadableError(err, 'Could not save product.'));
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none transition-colors text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#8E8E93]';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          onClick={() => {
            if (!saving && !uploadingImage) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Window Header */}
            <div className="shrink-0 flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626]">
              <div className="min-w-0">
                <h2
                  id="product-modal-title"
                  className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#FAFAFA] truncate"
                >
                  {editingProduct ? 'Edit product' : 'Add product'}
                </h2>
                <p className="text-xs text-[#737373] truncate mt-0.5">
                  {storeName ? `${storeName} · ` : ''}
                  {storeId ? `${storeId} · ` : ''}
                  Listed in {currency}
                </p>
              </div>
              <button
                type="button"
                disabled={saving || uploadingImage}
                onClick={onClose}
                aria-label="Close window"
                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:text-[#A3A3A3] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Rectangular Two-Column Workspace */}
            <form
              onSubmit={handleSubmit}
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-5">
                {error && (
                  <div className="px-4 py-3 text-xs font-medium text-[#111111] dark:text-[#FAFAFA] bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-start">
                  {/* Left Pane: Media & Storefront Options */}
                  <div className="md:col-span-5 space-y-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-medium text-[#737373]">
                          Product photo
                        </label>
                        {image && (
                          <button
                            type="button"
                            disabled={uploadingImage}
                            onClick={() => setImage('')}
                            className="inline-flex items-center gap-1 text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      {image ? (
                        <div className="space-y-3">
                          <div
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            className={`relative aspect-square w-full rounded-2xl overflow-hidden border transition-colors bg-[#F5F5F7] dark:bg-[#1C1C1E] ${
                              isDragging
                                ? 'border-[#111111] dark:border-[#FAFAFA] ring-2 ring-[#111111]/15'
                                : 'border-[#E5E5E5]/90 dark:border-[#262626]'
                            }`}
                          >
                            <ProductImage
                              src={image}
                              alt={name || 'Product photo'}
                              className="w-full h-full"
                            />
                            {uploadingImage && (
                              <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white">
                                <Loader2 className="w-5 h-5 animate-spin" />
                                <span className="text-xs font-medium">Uploading photo...</span>
                              </div>
                            )}
                          </div>

                          <label className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#F5F5F7] dark:bg-[#1C1C1E] hover:bg-[#EAEAEF] dark:hover:bg-[#262629] text-[#111111] dark:text-[#FAFAFA] rounded-full cursor-pointer transition-colors">
                            {uploadingImage ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{uploadingImage ? 'Uploading...' : 'Replace photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingImage}
                              onChange={handleImageUpload}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      ) : (
                        <label
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={`aspect-[4/3] md:aspect-square w-full flex flex-col items-center justify-center gap-3 px-6 py-8 rounded-2xl border border-dashed cursor-pointer transition-colors ${
                            isDragging
                              ? 'border-[#111111] dark:border-[#FAFAFA] bg-[#EAEAEF] dark:bg-[#262629]'
                              : 'border-[#D4D4D4] dark:border-[#3A3A3C] bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]/70 hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                          }`}
                        >
                          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#141416] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center">
                            {uploadingImage ? (
                              <Loader2 className="w-5 h-5 animate-spin text-[#111111] dark:text-[#FAFAFA]" />
                            ) : (
                              <ImagePlus className="w-5 h-5 text-[#111111] dark:text-[#FAFAFA]" />
                            )}
                          </div>
                          <div className="text-center space-y-1">
                            <p className="text-xs font-medium text-[#111111] dark:text-[#FAFAFA]">
                              {uploadingImage
                                ? 'Optimizing & uploading photo...'
                                : 'Drop photo here or click to upload'}
                            </p>
                            <p className="text-[11px] text-[#737373]">
                              PNG, JPG, or WebP up to 12 MB
                            </p>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingImage}
                            onChange={handleImageUpload}
                            className="sr-only"
                          />
                        </label>
                      )}
                    </div>

                    <div className="pt-4 border-t border-[#E5E5E5]/70 dark:border-[#262626]">
                      <label className="flex items-start justify-between gap-3 cursor-pointer">
                        <div>
                          <span className="block text-sm font-medium text-[#111111] dark:text-[#FAFAFA]">
                            Feature on storefront
                          </span>
                          <span className="block text-xs text-[#737373] mt-0.5">
                            Highlight this item in featured sections on your shop page.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={featured}
                          onChange={(e) => setFeatured(e.target.checked)}
                          className="w-4 h-4 mt-0.5 shrink-0 accent-[#111111] dark:accent-[#FAFAFA] rounded"
                        />
                      </label>
                    </div>

                    <div className="pt-4 border-t border-[#E5E5E5]/70 dark:border-[#262626]">
                      {allowPromoFeatures ? (
                        <div className="space-y-3">
                          <p className="text-xs font-medium text-[#737373]">
                            Promotional pricing
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#737373] mb-1">
                                Sale price ({currency})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="100"
                                value={promoPrice}
                                onChange={(e) => setPromoPrice(e.target.value)}
                                placeholder="Optional"
                                className={`${inputClass} tabular-nums`}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#737373] mb-1">
                                Promo badge
                              </label>
                              <input
                                type="text"
                                maxLength={32}
                                value={promoBadge}
                                onChange={(e) => setPromoBadge(e.target.value)}
                                placeholder="e.g. -15%"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="text-[#737373]">
                            Promo prices & badges unlock on Growth and Business.
                          </span>
                          {(onOpenPaywall || onOpenBilling) && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                if (onOpenPaywall) {
                                  onOpenPaywall('promos');
                                } else {
                                  onOpenBilling?.();
                                }
                              }}
                              className="font-medium underline underline-offset-4 shrink-0 text-[#111111] dark:text-[#FAFAFA]"
                            >
                              Upgrade
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Pane: Structured Product Fields */}
                  <div className="md:col-span-7 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Product name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Classic Cotton Hoodie"
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Category
                        </label>
                        {hasExistingCategories ? (
                          <select
                            value={customCategoryMode ? '__custom__' : category}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setCustomCategoryMode(true);
                                setCategory('__custom__');
                              } else {
                                setCustomCategoryMode(false);
                                setCategory(val);
                              }
                            }}
                            className={inputClass}
                          >
                            {categoryOptions.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                            <option value="__custom__">+ New category...</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={customCategoryText}
                            onChange={(e) => setCustomCategoryText(e.target.value)}
                            placeholder="e.g. Apparel"
                            className={inputClass}
                          />
                        )}
                      </div>

                      {hasExistingCategories && customCategoryMode ? (
                        <div>
                          <label className="block text-xs font-medium text-[#737373] mb-1.5">
                            New category name
                          </label>
                          <input
                            type="text"
                            value={customCategoryText}
                            onChange={(e) => setCustomCategoryText(e.target.value)}
                            placeholder="e.g. Outerwear"
                            className={inputClass}
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-medium text-[#737373] mb-1.5">
                            Options (comma separated)
                          </label>
                          <input
                            type="text"
                            value={variantsText}
                            onChange={(e) => setVariantsText(e.target.value)}
                            placeholder="S, M, L or Standard"
                            className={inputClass}
                          />
                        </div>
                      )}
                    </div>

                    {hasExistingCategories && customCategoryMode && (
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Options (comma separated)
                        </label>
                        <input
                          type="text"
                          value={variantsText}
                          onChange={(e) => setVariantsText(e.target.value)}
                          placeholder="S, M, L or Standard"
                          className={inputClass}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Price ({currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          placeholder="0"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#737373] mb-1.5">
                          Stock quantity
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={stock}
                          onChange={(e) => setStock(e.target.value)}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#737373] mb-1.5">
                        Description
                      </label>
                      <textarea
                        rows={6}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe materials, sizing, condition, warranty, or key details buyers ask on WhatsApp..."
                        className={`${inputClass} min-h-[140px] resize-y leading-relaxed`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Window Footer */}
              <div className="shrink-0 px-5 sm:px-7 py-4 bg-[#FAFAFA] dark:bg-[#111111] border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-3">
                <p className="hidden sm:block text-xs text-[#737373]">
                  Saved exclusively to {storeName || 'your store'}
                </p>
                <div className="flex items-center justify-end gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onClose}
                    className="min-h-[42px] px-5 py-2 text-xs font-medium text-[#737373] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || uploadingImage}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-6 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 transition-opacity disabled:opacity-60"
                  >
                    {(saving || uploadingImage) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {uploadingImage
                        ? 'Uploading photo...'
                        : editingProduct
                          ? 'Save changes'
                          : 'Add product'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
