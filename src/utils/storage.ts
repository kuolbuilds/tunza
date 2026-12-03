import { OnboardingDraft } from '../types/tunza';

const DRAFT_STORAGE_KEY = 'tunza_mvp_onboarding_draft_v3';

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

export function extractStoreHandleFromLocation(): string | null {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams(window.location.search);
  const queryStore = params.get('store');
  if (queryStore) return slugifyStoreName(queryStore);

  const host = window.location.hostname.toLowerCase();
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
  return `${safe}.tunza.shop`;
}

export function getStorePublicUrl(handle: string): string {
  const safe = slugifyStoreName(handle) || 'your-store';
  if (typeof window === 'undefined') return `https://${safe}.tunza.shop`;

  const host = window.location.hostname.toLowerCase();
  if (host === 'tunza.shop' || host.endsWith('.tunza.shop')) {
    return `https://${safe}.tunza.shop`;
  }
  return `${window.location.origin}/?store=${encodeURIComponent(safe)}`;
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
