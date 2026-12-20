import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Upload,
} from 'lucide-react';
import { Product } from '../../types/tunza';
import { BUSINESS_CATEGORIES } from '../../data/mockData';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import { sanitizeSafeImageSrc } from '../../utils/image';

interface ProductEditorViewProps {
  mode: 'add' | 'edit';
  product: Product | null;
  storeId: string;
  ownerUid: string;
  currency: string;
  existingCategories: string[];
  onCancel: () => void;
  onSave: (
    data: Omit<Product, 'id' | 'views' | 'createdAt'>,
    productId?: string
  ) => Promise<void> | void;
  onDelete?: (productId: string) => Promise<void> | void;
}

export function ProductEditorView({
  mode,
  product,
  storeId,
  ownerUid,
  currency,
  existingCategories,
  onCancel,
  onSave,
  onDelete,
}: ProductEditorViewProps) {
  const isEdit = mode === 'edit' && Boolean(product);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [image, setImage] = useState(product?.image ?? '');
  const [price, setPrice] = useState(
    product && product.price > 0 ? String(product.price) : ''
  );
  const [category, setCategory] = useState(product?.category ?? '');
  const [availability, setAvailability] = useState<'active' | 'out-of-stock'>(
    product && product.stock <= 0 ? 'out-of-stock' : 'active'
  );

  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setConfirmDeleteOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [confirmDeleteOpen, deleting]);

  const categorySuggestions = useMemo(() => {
    const merged = [...existingCategories, ...BUSINESS_CATEGORIES];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of merged) {
      const clean = item.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    return list;
  }, [existingCategories]);

  const safeImagePreview = useMemo(() => sanitizeSafeImageSrc(image), [image]);

  const handleImageFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    setError('');
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid,
        storeId,
        folder: 'products',
        filePrefix: product?.id || 'product',
      });
      setImage(uploaded.url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload image. Please choose a JPG, PNG, or WebP photo.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Product name is required.');
      return;
    }

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Enter a valid price greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: cleanName,
          description: description.trim(),
          image: image.trim(),
          price: Math.round(numericPrice),
          category: category.trim() || 'General',
          stock: availability === 'active' ? 1 : 0,
          featured: product?.featured ?? false,
          variants: product?.variants?.length ? product.variants : ['Standard'],
        },
        product?.id
      );
      setSuccessMessage(
        isEdit
          ? 'Product changes saved.'
          : 'Product added to your store.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save product. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!product || !onDelete) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(product.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not delete product. Please try again.'
      );
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Products</span>
        </button>

        <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#111111]">
          {isEdit ? 'Edit Product' : 'Add Product'}
        </h1>
        <p className="mt-1 text-sm text-[#737373]">
          {isEdit
            ? 'Update your product information, image, and availability.'
            : 'Add a new product to your store.'}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Core Details */}
          <div className="lg:col-span-2 bg-white border border-[#EAEAEA] rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
            <div>
              <label
                htmlFor="product-name"
                className="block text-xs font-medium text-[#111111] mb-1.5"
              >
                Product Name <span className="text-red-600">*</span>
              </label>
              <input
                id="product-name"
                type="text"
                required
                maxLength={140}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Linen Oversized Shirt"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#737373] bg-white border border-[#EAEAEA] rounded-xl focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="product-description"
                  className="block text-xs font-medium text-[#111111]"
                >
                  Product Description
                </label>
                <span className="text-[11px] text-[#737373] tabular-nums">
                  {description.length}/1200
                </span>
              </div>
              <textarea
                id="product-description"
                rows={4}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe materials, sizing, or what makes this item special..."
                className="w-full px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#737373] bg-white border border-[#EAEAEA] rounded-xl focus:outline-none focus:border-[#111111] resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="product-price"
                  className="block text-xs font-medium text-[#111111] mb-1.5"
                >
                  Price ({currency}) <span className="text-red-600">*</span>
                </label>
                <input
                  id="product-price"
                  type="number"
                  required
                  min={1}
                  max={1000000000}
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#737373] bg-white border border-[#EAEAEA] rounded-xl focus:outline-none focus:border-[#111111] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="product-category"
                  className="block text-xs font-medium text-[#111111] mb-1.5"
                >
                  Category
                </label>
                <input
                  id="product-category"
                  type="text"
                  maxLength={60}
                  list="product-category-suggestions"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Clothing, Electronics"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#737373] bg-white border border-[#EAEAEA] rounded-xl focus:outline-none focus:border-[#111111]"
                />
                <datalist id="product-category-suggestions">
                  {categorySuggestions.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#111111] mb-2">
                Availability
              </span>
              <div
                className="grid grid-cols-2 gap-2.5"
                role="radiogroup"
                aria-label="Product availability"
              >
                <button
                  type="button"
                  onClick={() => setAvailability('active')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors text-left flex items-center justify-between ${
                    availability === 'active'
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-[#F8F8F8] text-[#111111] border-[#EAEAEA] hover:bg-white'
                  }`}
                >
                  <span>Active</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      availability === 'active' ? 'bg-emerald-400' : 'bg-emerald-600'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setAvailability('out-of-stock')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors text-left flex items-center justify-between ${
                    availability === 'out-of-stock'
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-[#F8F8F8] text-[#111111] border-[#EAEAEA] hover:bg-white'
                  }`}
                >
                  <span>Out of Stock</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      availability === 'out-of-stock' ? 'bg-red-400' : 'bg-red-600'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Right: Product Images */}
          <div className="bg-white border border-[#EAEAEA] rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 flex flex-col">
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">
                Product Images
              </h2>
              <p className="mt-0.5 text-xs text-[#737373]">
                Upload a clear photo for your product card.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleImageFileChange}
              className="hidden"
            />

            {safeImagePreview ? (
              <div className="space-y-3">
                <div className="aspect-square w-full rounded-xl overflow-hidden border border-[#EAEAEA] bg-[#F8F8F8] relative">
                  <img
                    src={safeImagePreview}
                    alt={name || 'Product preview'}
                    className="w-full h-full object-cover"
                  />
                  {uploadingImage && (
                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center gap-2 text-xs font-medium text-[#111111]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Uploading...</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#EAEAEA] bg-white text-[#111111] rounded-xl hover:bg-[#F8F8F8] transition-colors disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Replace Image</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => setImage('')}
                    className="min-h-[40px] px-3 py-2 text-xs font-medium border border-[#EAEAEA] bg-white text-red-700 rounded-xl hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="aspect-square w-full rounded-xl border border-dashed border-[#D4D4D4] bg-[#F8F8F8] hover:bg-[#F0F0F0] transition-colors flex flex-col items-center justify-center p-6 text-center disabled:opacity-60"
              >
                {uploadingImage ? (
                  <>
                    <Loader2 className="w-6 h-6 text-[#111111] animate-spin mb-2" />
                    <span className="text-xs font-medium text-[#111111]">
                      Optimizing & uploading...
                    </span>
                  </>
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#EAEAEA] flex items-center justify-center mb-3">
                      <ImagePlus className="w-5 h-5 text-[#111111] stroke-[1.6]" />
                    </div>
                    <span className="text-sm font-medium text-[#111111]">
                      Upload Product Image
                    </span>
                    <span className="mt-1 text-xs text-[#737373]">
                      PNG, JPG, or WebP up to 12 MB
                    </span>
                  </>
                )}
              </button>
            )}

            <div className="pt-2 border-t border-[#EAEAEA]">
              <label
                htmlFor="product-image-url"
                className="block text-xs font-medium text-[#737373] mb-1.5"
              >
                Or paste an image URL
              </label>
              <input
                id="product-image-url"
                type="url"
                value={image.startsWith('data:') ? '' : image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[40px] px-3 py-2 text-xs text-[#111111] placeholder:text-[#737373] bg-[#F8F8F8] border border-[#EAEAEA] rounded-xl focus:outline-none focus:bg-white focus:border-[#111111]"
              />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <div>
            {isEdit && onDelete && (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => setConfirmDeleteOpen(true)}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-red-200 bg-red-50/70 text-red-700 rounded-xl hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Product</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={onCancel}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2.5 text-sm font-medium border border-[#EAEAEA] bg-white text-[#111111] rounded-xl hover:bg-[#F8F8F8] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || uploadingImage || deleting}
              className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#111111] text-white rounded-xl hover:bg-[#262626] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {saving
                  ? 'Saving...'
                  : isEdit
                  ? 'Save Changes'
                  : 'Save Product'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Delete Confirmation Modal (Edit Product) */}
      {confirmDeleteOpen && product && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-delete-product-title"
          onClick={() => {
            if (!deleting) setConfirmDeleteOpen(false);
          }}
        >
          <div
            className="w-full max-w-md bg-white border border-[#EAEAEA] rounded-2xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.16)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="edit-delete-product-title"
              className="text-lg font-semibold tracking-[-0.015em] text-[#111111]"
            >
              Delete product?
            </h2>
            <p className="mt-2 text-sm text-[#737373] leading-relaxed">
              Are you sure you want to delete{' '}
              <span className="font-medium text-[#111111]">{product.name}</span>?
              This permanently removes it from your store.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium border border-[#EAEAEA] bg-white text-[#111111] rounded-xl hover:bg-[#F8F8F8] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{deleting ? 'Deleting...' : 'Delete Product'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
