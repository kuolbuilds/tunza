const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i;
const SAFE_LOCAL_ASSET_RE = /^\/(?:src\/)?assets\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp)$/i;
const SAFE_HTTP_RE = /^https?:\/\/[^\s<>'"]+$/i;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/png',
  'image/x-png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|bmp|heic|heif)$/i;

export const MAX_SOURCE_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB source cap (compressed before upload)
export const MAX_STORAGE_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB compressed upload cap
export const MAX_INLINE_IMAGE_CHARS = 340000; // Safe margin below 500k Firestore string cap

export interface CompressedImageResult {
  blob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  ext: 'webp' | 'jpg';
  width: number;
  height: number;
}

export function sanitizeSafeImageSrc(src: string | undefined | null): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (
    SAFE_LOCAL_ASSET_RE.test(trimmed) ||
    SAFE_DATA_IMAGE_RE.test(trimmed) ||
    SAFE_HTTP_RE.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function isLegacyBase64Image(src: string | undefined | null): src is string {
  if (!src) return false;
  return SAFE_DATA_IMAGE_RE.test(src.trim());
}

export function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase().trim();
  if (mime === 'image/svg+xml') return false;
  if (mime.startsWith('image/')) {
    return ALLOWED_UPLOAD_MIME_TYPES.has(mime) || mime !== 'image/svg+xml';
  }
  // Fallback to file extension when mobile/OS file pickers omit file.type
  return ALLOWED_IMAGE_EXT_RE.test(file.name || '');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'This image format could not be decoded. Please choose a JPG, PNG, or WebP photo.'
        )
      );
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not encode image data.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeToCanvas(
  source: File | string,
  maxWidth: number
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  let dataUrl: string;
  if (typeof source === 'string') {
    if (!isLegacyBase64Image(source)) {
      throw new Error('Source is not a valid Base64 image.');
    }
    dataUrl = source.trim();
  } else {
    if (!isSupportedImageFile(source)) {
      throw new Error('Please upload a PNG, JPG, or WebP image.');
    }
    if (source.size <= 0 || source.size > MAX_SOURCE_IMAGE_BYTES) {
      throw new Error('Image must be smaller than 12 MB.');
    }
    dataUrl = await readFileAsDataUrl(source);
  }

  const img = await loadImageElement(dataUrl);
  const scale = Math.min(1, maxWidth / Math.max(1, img.width));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }
  // Fill subtle white backdrop in case source PNG/WebP has transparency and JPEG fallback is used
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height };
}

export async function compressImageToBlob(
  source: File | string,
  options?: {
    maxWidth?: number;
    maxBytes?: number;
    initialQuality?: number;
  }
): Promise<CompressedImageResult> {
  const maxWidth = options?.maxWidth ?? 1080;
  const maxBytes = Math.min(
    options?.maxBytes ?? 600 * 1024,
    MAX_STORAGE_IMAGE_BYTES
  );
  const initialQuality = options?.initialQuality ?? 0.84;

  const { canvas, width, height } = await decodeToCanvas(source, maxWidth);

  // Prefer WebP compression, fall back cleanly to JPEG if browser cannot encode WebP
  for (const target of [
    { mime: 'image/webp' as const, ext: 'webp' as const },
    { mime: 'image/jpeg' as const, ext: 'jpg' as const },
  ]) {
    let quality = initialQuality;
    let blob = await canvasToBlobAsync(canvas, target.mime, quality);
    if (!blob || blob.size === 0 || (blob.type && blob.type !== target.mime)) {
      continue;
    }

    while (blob.size > maxBytes && quality > 0.35) {
      quality = Math.max(0.35, quality - 0.12);
      const next = await canvasToBlobAsync(canvas, target.mime, quality);
      if (!next || next.size === 0) break;
      blob = next;
    }

    if (blob.size <= MAX_STORAGE_IMAGE_BYTES) {
      return {
        blob,
        contentType: target.mime,
        ext: target.ext,
        width,
        height,
      };
    }
  }

  throw new Error('Image is still too large after compression. Choose a smaller photo.');
}

export async function compressImageToDataUrl(
  source: File | string,
  options?: {
    maxWidth?: number;
    maxChars?: number;
  }
): Promise<{ dataUrl: string; contentType: 'image/webp' | 'image/jpeg'; byteSize: number }> {
  const maxWidth = options?.maxWidth ?? 800;
  const maxChars = Math.min(options?.maxChars ?? 320000, MAX_INLINE_IMAGE_CHARS);

  // Try progressive resolutions so even ultra-detailed photos fit cleanly within Firestore limits
  for (const widthCap of [maxWidth, Math.min(maxWidth, 640), 480]) {
    const { canvas } = await decodeToCanvas(source, widthCap);
    for (const mime of ['image/webp', 'image/jpeg'] as const) {
      let quality = 0.82;
      while (quality >= 0.34) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (
          dataUrl.startsWith(`data:${mime};base64,`) &&
          dataUrl.length <= maxChars
        ) {
          return {
            dataUrl,
            contentType: mime,
            byteSize: Math.round((dataUrl.length * 3) / 4),
          };
        }
        quality -= 0.12;
      }
    }
  }

  // Final guaranteed compact JPEG fallback
  const { canvas } = await decodeToCanvas(source, 420);
  const blob = await canvasToBlobAsync(canvas, 'image/jpeg', 0.55);
  if (blob) {
    const dataUrl = await blobToDataUrl(blob);
    if (SAFE_DATA_IMAGE_RE.test(dataUrl) && dataUrl.length <= MAX_INLINE_IMAGE_CHARS) {
      return {
        dataUrl,
        contentType: 'image/jpeg',
        byteSize: blob.size,
      };
    }
  }

  throw new Error('Image is too large to optimize. Please choose a smaller photo.');
}

export function resizeImageFile(
  file: File,
  maxWidth = 720,
  maxChars = 340000
): Promise<string> {
  return compressImageToDataUrl(file, { maxWidth, maxChars }).then((r) => r.dataUrl);
}

export function deriveLogoText(name: string): string {
  const clean = name.trim();
  if (!clean) return 'TS';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}
