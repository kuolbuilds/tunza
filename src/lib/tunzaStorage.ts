import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, storage } from './firebase';
import { Product, StoreProfile } from '../types/tunza';
import {
  compressImageToBlob,
  compressImageToDataUrl,
  isLegacyBase64Image,
} from '../utils/image';

export interface UploadedImageResult {
  url: string;
  storagePath: string;
  contentType: string;
  byteSize: number;
}

export interface LegacyImageBackupItem {
  kind: 'logo' | 'product';
  storeId: string;
  productId?: string;
  name: string;
  originalDataUrl: string;
}

export interface ImageMigrationProgress {
  total: number;
  completed: number;
  migrated: number;
  failed: number;
  errors: string[];
}

function safeIdSegment(val: string): string {
  const clean = String(val ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) throw new Error('Invalid storage path identifier.');
  return clean.slice(0, 120);
}

function buildUniqueImageFilename(prefix: string, ext: 'webp' | 'jpg'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${safeIdSegment(prefix)}-${Date.now()}-${rand}.${ext}`;
}

export async function verifyImageUrlLoads(
  url: string,
  timeoutMs = 12000
): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (typeof Image === 'undefined') return true;

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => finish(false);
    img.src = url;
  });
}

function uploadBlobWithTimeout(
  storagePath: string,
  blob: Blob,
  contentType: string,
  initialTimeoutMs = 4000,
  stallTimeoutMs = 8000
): Promise<string> {
  const storageRef = ref(storage, storagePath);
  const task = uploadBytesResumable(storageRef, blob, {
    contentType,
    cacheControl: 'public,max-age=31536000',
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastBytes = 0;

    const cleanup = () => {
      window.clearTimeout(timer);
    };

    const resetStallTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        reject(new Error('Cloud storage upload timed out.'));
      }, stallTimeoutMs);
    };

    let timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        task.cancel();
      } catch {
        // Ignore cancel error
      }
      reject(new Error('Cloud storage upload timed out.'));
    }, initialTimeoutMs);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > lastBytes) {
          lastBytes = snapshot.bytesTransferred;
          resetStallTimer();
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      },
      async () => {
        if (settled) return;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          settled = true;
          cleanup();
          resolve(url);
        } catch (err) {
          settled = true;
          cleanup();
          reject(err);
        }
      }
    );
  });
}

export async function uploadStoreImageToStorage(params: {
  source: File | string;
  ownerUid: string;
  storeId: string;
  folder: 'logo' | 'products';
  filePrefix?: string;
  maxWidth?: number;
  maxBytes?: number;
  allowDataUrlFallback?: boolean;
}): Promise<UploadedImageResult> {
  const ownerSeg = safeIdSegment(auth.currentUser?.uid || params.ownerUid);
  const storeSeg = safeIdSegment(params.storeId);

  const compressed = await compressImageToBlob(params.source, {
    maxWidth: params.maxWidth ?? (params.folder === 'logo' ? 480 : 1080),
    maxBytes: params.maxBytes ?? (params.folder === 'logo' ? 250 * 1024 : 600 * 1024),
  });

  const fileName = buildUniqueImageFilename(
    params.filePrefix || (params.folder === 'logo' ? 'logo' : 'item'),
    compressed.ext
  );
  const storagePath = `stores/${ownerSeg}/${storeSeg}/${params.folder}/${fileName}`;

  try {
    if (!auth.currentUser) {
      throw new Error('Firebase authentication session is not active.');
    }
    const url = await uploadBlobWithTimeout(
      storagePath,
      compressed.blob,
      compressed.contentType,
      4000,
      8000
    );

    return {
      url,
      storagePath,
      contentType: compressed.contentType,
      byteSize: compressed.blob.size,
    };
  } catch (storageErr) {
    if (params.allowDataUrlFallback === false) {
      throw storageErr;
    }
    // Fallback cleanly to a compact inline Data URL so product & logo uploads work even if
    // Firebase Storage bucket/CORS/rules are unavailable in the preview environment.
    console.warn(
      'Firebase Storage upload unavailable, saving optimized inline image instead:',
      storageErr instanceof Error ? storageErr.message : storageErr
    );
    const inline = await compressImageToDataUrl(params.source, {
      maxWidth: params.folder === 'logo' ? 420 : 800,
      maxChars: params.folder === 'logo' ? 240000 : 320000,
    });
    return {
      url: inline.dataUrl,
      storagePath: `inline/${ownerSeg}/${storeSeg}/${params.folder}/${fileName}`,
      contentType: inline.contentType,
      byteSize: inline.byteSize,
    };
  }
}

export function collectLegacyBase64Images(
  store: StoreProfile,
  products: Product[]
): LegacyImageBackupItem[] {
  const storeId = store.id?.trim();
  if (!storeId) return [];

  const items: LegacyImageBackupItem[] = [];
  if (isLegacyBase64Image(store.logoUrl)) {
    items.push({
      kind: 'logo',
      storeId,
      name: `${store.name} (Logo)`,
      originalDataUrl: store.logoUrl,
    });
  }
  for (const product of products) {
    if (isLegacyBase64Image(product.image)) {
      items.push({
        kind: 'product',
        storeId,
        productId: product.id,
        name: product.name,
        originalDataUrl: product.image,
      });
    }
  }
  return items;
}

export function createLegacyImageBackupJson(
  store: StoreProfile,
  products: Product[]
): string {
  const items = collectLegacyBase64Images(store, products);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      storeId: store.id ?? '',
      storeName: store.name,
      itemCount: items.length,
      items,
    },
    null,
    2
  );
}

/**
 * Safely migrates legacy Base64 images to Firebase Storage one item at a time.
 * Every upload is verified loadable via getDownloadURL() BEFORE Firestore is updated.
 * Failed uploads leave the original Base64 value intact in Firestore.
 */
export async function migrateLegacyImagesToStorage(
  store: StoreProfile,
  products: Product[],
  ownerUid: string,
  onProgress?: (progress: ImageMigrationProgress) => void
): Promise<ImageMigrationProgress> {
  const items = collectLegacyBase64Images(store, products);
  const progress: ImageMigrationProgress = {
    total: items.length,
    completed: 0,
    migrated: 0,
    failed: 0,
    errors: [],
  };
  onProgress?.({ ...progress });

  for (const item of items) {
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: item.originalDataUrl,
        ownerUid,
        storeId: item.storeId,
        folder: item.kind === 'logo' ? 'logo' : 'products',
        filePrefix: item.productId || 'logo',
        allowDataUrlFallback: false,
      });

      const verified = await verifyImageUrlLoads(uploaded.url);
      if (!verified) {
        throw new Error(`Uploaded image URL could not be verified for ${item.name}.`);
      }

      if (item.kind === 'logo') {
        await updateDoc(doc(db, 'stores', item.storeId), {
          logoUrl: uploaded.url,
          updatedAt: serverTimestamp(),
        });
      } else if (item.productId) {
        await updateDoc(
          doc(db, 'stores', item.storeId, 'products', item.productId),
          {
            image: uploaded.url,
            updatedAt: serverTimestamp(),
          }
        );
      }

      progress.migrated += 1;
    } catch (err) {
      progress.failed += 1;
      progress.errors.push(
        `${item.name}: ${err instanceof Error ? err.message : 'Upload failed'}`
      );
    } finally {
      progress.completed += 1;
      onProgress?.({ ...progress, errors: [...progress.errors] });
    }
  }

  return progress;
}
