import { OnboardingDraft } from '../types/tunza';

const DRAFT_STORAGE_KEY = 'tunza_mvp_onboarding_draft_v4';

const RESERVED_HANDLES = new Set([
  'admin',
  'login',
  'signup',
  'auth',
  'api',
  'app',
  'store',
  'settings',
  'dashboard',
  'tunza',
  'support',
  'help',
  'www',
  'mail',
]);

export function slugifyStoreName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function checkSlugAvailability(
  rawHandle: string,
  currentOwnHandle?: string
): { available: boolean; normalized: string; reason?: string } {
  const normalized = slugifyStoreName(rawHandle);
  if (!normalized || normalized.length < 3) {
    return {
      available: false,
      normalized,
      reason: 'Use at least 3 letters or numbers.',
    };
  }
  if (normalized.length > 48) {
    return {
      available: false,
      normalized,
      reason: 'Keep store URL under 48 characters.',
    };
  }
  if (RESERVED_HANDLES.has(normalized)) {
    return {
      available: false,
      normalized,
      reason: 'This store URL is reserved.',
    };
  }
  if (currentOwnHandle && normalized === slugifyStoreName(currentOwnHandle)) {
    return { available: true, normalized };
  }
  return { available: true, normalized };
}

export function normalizeCustomDomainHost(raw: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
  return cleaned;
}

export function validateCustomDomainHost(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = normalizeCustomDomainHost(raw);
  if (!normalized) {
    return { valid: false, normalized: '', reason: 'Enter a domain name such as www.example.com.' };
  }
  if (normalized.length > 120 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(normalized)) {
    return { valid: false, normalized, reason: 'Enter a valid domain hostname (e.g. www.example.com).' };
  }
  const tld = normalized.split('.').pop() ?? '';
  if (!/^[a-z]{2,24}$/.test(tld)) {
    return { valid: false, normalized, reason: 'Domain must end with a valid top-level domain (e.g. .com, .store).' };
  }
  if (
    normalized === 'tunza.store' ||
    normalized.endsWith('.tunza.store') ||
    normalized === 'tunza.shop' ||
    normalized.endsWith('.tunza.shop') ||
    normalized === 'localhost' ||
    normalized.endsWith('.localhost')
  ) {
    return {
      valid: false,
      normalized,
      reason: 'Use your own domain instead of a tunza.store or localhost address.',
    };
  }
  return { valid: true, normalized };
}

export function createDomainVerificationToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `tunza-verify-${hex}`;
}

export function extractCustomDomainFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname.toLowerCase();
  const port = window.location.port;
  if (
    !host ||
    port !== '' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
    host.includes(':') ||
    host === 'tunza.store' ||
    host === 'www.tunza.store' ||
    host === 'app.tunza.store' ||
    host.endsWith('.tunza.store') ||
    host === 'tunza.shop' ||
    host === 'www.tunza.shop' ||
    host === 'app.tunza.shop' ||
    host.endsWith('.tunza.shop') ||
    host.endsWith('.run.app') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.cloudfunctions.net') ||
    host.endsWith('.appspot.com') ||
    host.endsWith('.aistudio.google.com') ||
    host.endsWith('.googleusercontent.com') ||
    host.endsWith('.usercontent.goog') ||
    host.endsWith('.google.com') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.github.io') ||
    host.endsWith('.stackblitz.io') ||
    host.endsWith('.webcontainer.io') ||
    host.endsWith('.replit.dev') ||
    host.endsWith('.repl.co')
  ) {
    return null;
  }
  return host.includes('.') ? host : null;
}

export function extractStoreHandleFromLocation(): string | null {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams(window.location.search);
  const queryStore = params.get('store');
  if (queryStore) return slugifyStoreName(queryStore);

  const host = window.location.hostname.toLowerCase();
  if (host.endsWith('.tunza.store')) {
    const sub = host.slice(0, -'.tunza.store'.length);
    if (sub && !sub.includes('.') && sub !== 'www' && sub !== 'app') {
      return slugifyStoreName(sub);
    }
  }
  if (host.endsWith('.tunza.shop')) {
    const sub = host.slice(0, -'.tunza.shop'.length);
    if (sub && !sub.includes('.') && sub !== 'www' && sub !== 'app') {
      return slugifyStoreName(sub);
    }
  }
  return null;
}

export function getStoreDisplayPath(handle: string): string {
  const safe = slugifyStoreName(handle) || 'your-store';
  return `${safe}.tunza.store`;
}

export function getStorePublicUrl(handle: string): string {
  const safe = slugifyStoreName(handle) || 'your-store';
  if (typeof window === 'undefined') return `https://${safe}.tunza.store`;

  const host = window.location.hostname.toLowerCase();
  if (
    host === 'tunza.store' ||
    host.endsWith('.tunza.store') ||
    host === 'tunza.shop' ||
    host.endsWith('.tunza.shop')
  ) {
    return `https://${safe}.tunza.store`;
  }
  return `${window.location.origin}/?store=${encodeURIComponent(safe)}`;
}

export function sanitizeSocialUrl(
  raw: string | undefined,
  network: 'facebook' | 'instagram' | 'tiktok'
): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
    return '';
  }
  const handle = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
  if (!handle) return '';
  if (network === 'facebook') return `https://facebook.com/${handle}`;
  if (network === 'instagram') return `https://instagram.com/${handle}`;
  return `https://tiktok.com/@${handle}`;
}

export function formatWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  if (!digits || digits.length < 7) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${digits}?text=${encoded}`;
}

function getDraftStorageKey(uid?: string): string {
  return uid ? `${DRAFT_STORAGE_KEY}_${uid}` : DRAFT_STORAGE_KEY;
}

export function loadOnboardingDraft(uid?: string): OnboardingDraft | null {
  try {
    const raw = localStorage.getItem(getDraftStorageKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as OnboardingDraft;
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(draft: OnboardingDraft, uid?: string): void {
  try {
    localStorage.setItem(getDraftStorageKey(uid), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearOnboardingDraft(uid?: string): void {
  try {
    if (uid) {
      localStorage.removeItem(getDraftStorageKey(uid));
    }
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
