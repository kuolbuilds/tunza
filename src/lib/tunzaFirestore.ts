import { User } from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AdminReport,
  AdminStore,
  AdminStoreProductSummary,
  AdminUser,
  OwnerAccount,
  Product,
  StoreFontFamily,
  StoreNotificationRecord,
  StoreProfile,
  StoreTemplateId,
  VisitorPoint,
  VisitorSeries,
} from '../types/tunza';
import { EMPTY_VISITOR_SERIES } from '../data/mockData';
import {
  checkSlugAvailability,
  normalizeCustomDomainHost,
  slugifyStoreName,
} from '../utils/storage';
import { deriveLogoText } from '../utils/image';
import { formatDurationFromHours, isEffectivelySuspended } from '../utils/suspension';

const VALID_CURRENCIES = new Set(['UGX', 'KES', 'TZS', 'RWF', 'SSP', 'USD']);
const VALID_TEMPLATES = new Set<StoreTemplateId>([
  'minimal',
  'modern',
  'boutique',
  'market',
]);
const VALID_FONTS = new Set<StoreFontFamily>(['sans', 'serif', 'mono']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function clampStr(value: string | undefined | null, maxBytes: number): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || maxBytes <= 0) return '';
  if (!utf8Encoder || trimmed.length * 4 <= maxBytes) {
    return trimmed.slice(0, maxBytes);
  }
  let out = '';
  let bytes = 0;
  for (const ch of trimmed) {
    const chBytes = utf8Encoder.encode(ch).length;
    if (bytes + chBytes > maxBytes) break;
    out += ch;
    bytes += chBytes;
  }
  return out;
}

function sanitizeHexColor(value: string | undefined, fallback: string): string {
  const clean = String(value ?? '').trim().toUpperCase();
  return HEX_COLOR_RE.test(clean) ? clean : fallback;
}

function sanitizeCategories(categories: string[] | undefined): string[] {
  if (!Array.isArray(categories)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of categories) {
    const clean = clampStr(item, 40);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
      if (out.length >= 30) break;
    }
  }
  return out;
}

function sanitizeVariants(variants: string[] | undefined): string[] {
  if (!Array.isArray(variants)) return ['Standard'];
  const out = variants
    .map((v) => clampStr(v, 60))
    .filter(Boolean)
    .slice(0, 20);
  return out.length > 0 ? out : ['Standard'];
}

function formatTimestampIso(val: unknown): string {
  if (!val) return todayIsoDate();
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string') return val.slice(0, 10);
  return todayIsoDate();
}

function mapDocToStore(data: Record<string, unknown>, id: string): StoreProfile {
  const templateRaw = String(data.template ?? 'minimal') as StoreTemplateId;
  const fontRaw = String(data.fontFamily ?? 'sans') as StoreFontFamily;
  return {
    id,
    ownerUid: String(data.ownerUid ?? ''),
    ownerName: String(data.ownerName ?? ''),
    name: String(data.name ?? ''),
    handle: String(data.handle ?? ''),
    logoText: String(data.logoText ?? 'TS'),
    logoUrl: String(data.logoUrl ?? ''),
    businessCategory: String(data.businessCategory ?? 'General Retail'),
    description: String(data.description ?? ''),
    whatsapp: String(data.whatsapp ?? ''),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    country: String(data.country ?? 'Uganda'),
    city: String(data.city ?? ''),
    address: String(data.address ?? ''),
    location: String(data.location ?? ''),
    currency: VALID_CURRENCIES.has(String(data.currency))
      ? String(data.currency)
      : 'UGX',
    operatingHours: String(data.operatingHours ?? ''),
    socialFacebook: String(data.socialFacebook ?? ''),
    socialInstagram: String(data.socialInstagram ?? ''),
    socialTiktok: String(data.socialTiktok ?? ''),
    published: data.published !== false,
    status: (data.status as StoreProfile['status']) ?? 'Active',
    suspendedUntilMs: Number(data.suspendedUntilMs ?? 0),
    suspensionDurationLabel: String(data.suspensionDurationLabel ?? ''),
    suspendedReason: String(data.suspendedReason ?? ''),
    suspendedAt: String(data.suspendedAt ?? ''),
    template: VALID_TEMPLATES.has(templateRaw) ? templateRaw : 'minimal',
    seoTitle: String(data.seoTitle ?? ''),
    seoDescription: String(data.seoDescription ?? ''),
    showWhatsappPublicly: data.showWhatsappPublicly !== false,
    allowCustomerReports: data.allowCustomerReports !== false,
    customCategories: Array.isArray(data.customCategories)
      ? data.customCategories.map((c) => String(c))
      : [],
    customDomain: String(data.customDomain ?? ''),
    customDomainStatus:
      data.customDomainStatus === 'pending_verification' ||
      data.customDomainStatus === 'verified'
        ? data.customDomainStatus
        : 'none',
    customDomainVerificationToken: String(data.customDomainVerificationToken ?? ''),
    customDomainLastCheckedAtMs: Number(data.customDomainLastCheckedAtMs ?? 0),
    customDomainVerificationError: String(data.customDomainVerificationError ?? ''),
    accentColor: sanitizeHexColor(String(data.accentColor ?? ''), '#111111'),
    backgroundColor: sanitizeHexColor(
      String(data.backgroundColor ?? ''),
      '#FFFFFF'
    ),
    textColor: sanitizeHexColor(String(data.textColor ?? ''), '#111111'),
    fontFamily: VALID_FONTS.has(fontRaw) ? fontRaw : 'sans',
    visitorsCount: Number(data.visitorsCount ?? 0),
    productsCount: Number(data.productsCount ?? 0),
    createdDate: String(data.createdDate ?? formatTimestampIso(data.createdAt)),
  };
}

function mergePrivateIntoStore(
  publicStore: StoreProfile,
  privData: Record<string, unknown> | null
): StoreProfile {
  if (!privData) return publicStore;
  const privWhatsapp = String(privData.whatsapp ?? '');
  return {
    ...publicStore,
    ownerName: String(privData.ownerName ?? publicStore.ownerName ?? ''),
    whatsapp: privWhatsapp || publicStore.whatsapp,
    phone: String(privData.phone ?? publicStore.phone ?? ''),
    email: String(privData.email ?? publicStore.email ?? ''),
    suspendedReason: String(
      privData.suspendedReason ?? publicStore.suspendedReason ?? ''
    ),
    suspendedAt: String(privData.suspendedAt ?? publicStore.suspendedAt ?? ''),
  };
}

function hasLegacyPublicPrivateFields(raw: Record<string, unknown>): boolean {
  return (
    'ownerName' in raw ||
    'phone' in raw ||
    'email' in raw ||
    'suspendedReason' in raw ||
    'suspendedAt' in raw ||
    (raw.showWhatsappPublicly === false && Boolean(raw.whatsapp))
  );
}

async function migrateStorePrivateInfoIfNeeded(
  storeId: string,
  ownerUid: string,
  rawPublicData: Record<string, unknown>
): Promise<void> {
  const privateRef = doc(db, 'stores', storeId, 'private', 'info');
  const privSnap = await getDoc(privateRef);
  const legacyHasPrivate = hasLegacyPublicPrivateFields(rawPublicData);

  if (!privSnap.exists()) {
    await setDoc(privateRef, {
      storeId,
      ownerUid,
      ownerName: clampStr(String(rawPublicData.ownerName ?? ''), 100),
      whatsapp: clampStr(String(rawPublicData.whatsapp ?? ''), 32),
      phone: clampStr(
        String(rawPublicData.phone ?? rawPublicData.whatsapp ?? ''),
        32
      ),
      email: clampStr(String(rawPublicData.email ?? ''), 160),
      suspendedReason: clampStr(String(rawPublicData.suspendedReason ?? ''), 300),
      suspendedAt: clampStr(String(rawPublicData.suspendedAt ?? ''), 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Verify private/info exists before scrubbing legacy public fields
  if (
    legacyHasPrivate &&
    String(rawPublicData.status ?? 'Active') !== 'Suspended'
  ) {
    const verifySnap = privSnap.exists() ? privSnap : await getDoc(privateRef);
    if (!verifySnap.exists()) return;
    await updateDoc(doc(db, 'stores', storeId), {
      ...(rawPublicData.showWhatsappPublicly === false ? { whatsapp: '' } : {}),
      ownerName: deleteField(),
      phone: deleteField(),
      email: deleteField(),
      suspendedReason: deleteField(),
      suspendedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });
  }
}

function mapDocToProduct(data: Record<string, unknown>, id: string): Product {
  return {
    id,
    storeId: String(data.storeId ?? ''),
    ownerUid: String(data.ownerUid ?? ''),
    storePublished: data.storePublished !== false,
    name: String(data.name ?? ''),
    category: String(data.category ?? ''),
    price: Number(data.price ?? 0),
    ...(typeof data.promoPrice === 'number' && data.promoPrice > 0
      ? { promoPrice: Number(data.promoPrice) }
      : {}),
    ...(data.promoBadge ? { promoBadge: String(data.promoBadge) } : {}),
    stock: Number(data.stock ?? 0),
    views: Number(data.views ?? 0),
    featured: Boolean(data.featured),
    image: String(data.image ?? ''),
    description: String(data.description ?? ''),
    variants: Array.isArray(data.variants)
      ? data.variants.map((v) => String(v))
      : ['Standard'],
    createdAt: String(data.createdDate ?? formatTimestampIso(data.createdAt)),
  };
}

function mapDocToAccount(data: Record<string, unknown>, uid: string): OwnerAccount {
  return {
    id: uid,
    uid,
    name: String(data.name ?? ''),
    email: String(data.email ?? ''),
    photoUrl: String(data.photoUrl ?? ''),
    provider: 'google',
    hasStore: Boolean(data.hasStore),
    storeId: String(data.storeId ?? ''),
    storeName: String(data.storeName ?? ''),
    lowStockAlerts: data.lowStockAlerts !== false,
    weeklySummary: data.weeklySummary !== false,
    status: (data.status as OwnerAccount['status']) ?? 'Active',
    suspendedUntilMs: Number(data.suspendedUntilMs ?? 0),
    suspensionDurationLabel: String(data.suspensionDurationLabel ?? ''),
    suspendedReason: String(data.suspendedReason ?? ''),
    suspendedAt: String(data.suspendedAt ?? ''),
  };
}

function utcDayFromOffset(now: Date, daysAgo: number): Date {
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysAgo
    )
  );
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function buildVisitorSeriesFromDailyStats(
  stats: Array<{ date: string; visitors: number; views: number }>
): VisitorSeries {
  const byDate = new Map<string, { visitors: number; views: number }>();
  for (const row of stats) {
    byDate.set(row.date, {
      visitors: Number(row.visitors || 0),
      views: Number(row.views || 0),
    });
  }

  const now = new Date();
  const series7d: VisitorPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = utcDayFromOffset(now, offset);
    const iso = d.toISOString().slice(0, 10);
    const val = byDate.get(iso) ?? { visitors: 0, views: 0 };
    series7d.push({
      label: offset === 0 ? 'Today' : SHORT_DAYS[d.getUTCDay()],
      visitors: val.visitors,
      views: val.views,
    });
  }

  // 30-day aggregation across 5 balanced 6-day windows (days 29..0 inclusive)
  const series30d: VisitorPoint[] = [0, 1, 2, 3, 4].map((bucketIdx) => {
    let visitors = 0;
    let views = 0;
    const startDaysAgo = 29 - bucketIdx * 6;
    const endDaysAgo = startDaysAgo - 5;
    for (let i = 0; i < 6; i++) {
      const d = utcDayFromOffset(now, startDaysAgo - i);
      const iso = d.toISOString().slice(0, 10);
      const val = byDate.get(iso);
      if (val) {
        visitors += val.visitors;
        views += val.views;
      }
    }
    const startDate = utcDayFromOffset(now, startDaysAgo);
    const label =
      bucketIdx === 4
        ? 'Last 6d'
        : `${SHORT_MONTHS[startDate.getUTCMonth()]} ${startDate.getUTCDate()}`;
    void endDaysAgo;
    return {
      label,
      visitors,
      views,
    };
  });

  return { series7d, series30d };
}

const ensureUserProfileInFlight = new Map<string, Promise<OwnerAccount>>();

export async function ensureUserProfile(
  user: User,
  preferredName?: string
): Promise<OwnerAccount> {
  const existingTask = ensureUserProfileInFlight.get(user.uid);
  if (existingTask) {
    return existingTask;
  }

  const provider: 'google' | 'password' = user.providerData.some(
    (p) => p.providerId === 'google.com'
  )
    ? 'google'
    : 'password';

  const task = (async (): Promise<OwnerAccount> => {
    const userPath = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    try {
      return await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const today = todayIsoDate();
        const trimmedPreferred = clampStr(preferredName || '', 100);

        if (!snap.exists()) {
          const cleanName =
            trimmedPreferred ||
            clampStr(
              user.displayName || user.email?.split('@')[0] || 'Store Owner',
              100
            ) ||
            'Store Owner';
          const cleanEmail = clampStr(user.email || '', 160);
          const cleanPhoto = clampStr(user.photoURL || '', 500);

          tx.set(ref, {
            uid: user.uid,
            name: cleanName,
            email: cleanEmail,
            photoUrl: cleanPhoto,
            hasStore: false,
            storeId: '',
            storeName: '',
            lowStockAlerts: true,
            weeklySummary: true,
            status: 'Active',
            lastSeen: today,
            joinedAt: today,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          return {
            id: user.uid,
            uid: user.uid,
            name: cleanName,
            email: cleanEmail,
            photoUrl: cleanPhoto,
            provider,
            hasStore: false,
            storeId: '',
            storeName: '',
            lowStockAlerts: true,
            weeklySummary: true,
            status: 'Active',
          };
        }

        const existing = snap.data();
        const patch: Record<string, unknown> = {};
        if (existing.lastSeen !== today) {
          patch.lastSeen = today;
        }
        if (trimmedPreferred && existing.name !== trimmedPreferred) {
          patch.name = trimmedPreferred;
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = serverTimestamp();
          tx.update(ref, patch);
        }
        return {
          ...mapDocToAccount(existing, user.uid),
          ...(trimmedPreferred ? { name: trimmedPreferred } : {}),
          provider,
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    } finally {
      ensureUserProfileInFlight.delete(user.uid);
    }
  })();

  ensureUserProfileInFlight.set(user.uid, task);
  return task;
}

export function subscribeToUserProfile(
  uid: string,
  onData: (account: OwnerAccount | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToAccount(snap.data(), snap.id));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToOwnerStore(
  uid: string,
  onData: (store: StoreProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'stores'), where('ownerUid', '==', uid), limit(1));
  let unsubPrivate: Unsubscribe | null = null;
  let currentStoreId = '';
  let latestPublicStore: StoreProfile | null = null;
  let latestPrivateData: Record<string, unknown> | null = null;
  const migrationAttempted = new Set<string>();

  const emitMerged = () => {
    if (!latestPublicStore) {
      onData(null);
      return;
    }
    onData(mergePrivateIntoStore(latestPublicStore, latestPrivateData));
  };

  const unsubStore = onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        unsubPrivate?.();
        unsubPrivate = null;
        currentStoreId = '';
        latestPublicStore = null;
        latestPrivateData = null;
        onData(null);
        return;
      }

      const docSnap = snap.docs[0];
      const rawData = docSnap.data();
      latestPublicStore = mapDocToStore(rawData, docSnap.id);

      if (docSnap.id !== currentStoreId) {
        unsubPrivate?.();
        currentStoreId = docSnap.id;
        latestPrivateData = null;

        unsubPrivate = onSnapshot(
          doc(db, 'stores', docSnap.id, 'private', 'info'),
          (privSnap) => {
            latestPrivateData = privSnap.exists() ? privSnap.data() : null;
            emitMerged();
          },
          () => {
            // Fall back to public doc values if private doc not yet readable/migrated
            emitMerged();
          }
        );
      }

      emitMerged();

      if (!migrationAttempted.has(docSnap.id)) {
        migrationAttempted.add(docSnap.id);
        void migrateStorePrivateInfoIfNeeded(docSnap.id, uid, rawData).catch(() => {
          // Non-fatal: will retry on next load or save
        });
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'stores');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubPrivate?.();
    unsubStore();
  };
}

export function subscribeToStoreProducts(
  storeId: string,
  options: { ownerUid?: string; publicOnly?: boolean },
  onData: (products: Product[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'stores', storeId, 'products');
  const q = options.ownerUid
    ? query(colRef, where('ownerUid', '==', options.ownerUid))
    : options.publicOnly
      ? query(colRef, where('storePublished', '==', true))
      : colRef;

  const path = `stores/${storeId}/products`;
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .filter((d) => {
          const data = d.data();
          if (data.storeId && String(data.storeId) !== storeId) return false;
          if (options.ownerUid && String(data.ownerUid ?? '') !== options.ownerUid) {
            return false;
          }
          return true;
        })
        .map((d) => mapDocToProduct(d.data(), d.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToStoreDailyStats(
  storeId: string,
  ownerUid: string,
  onData: (series: VisitorSeries) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'stores', storeId, 'dailyStats'),
    where('ownerUid', '==', ownerUid)
  );
  const path = `stores/${storeId}/dailyStats`;
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          date: String(data.date ?? d.id),
          visitors: Number(data.visitors ?? 0),
          views: Number(data.views ?? 0),
        };
      });
      onData(buildVisitorSeriesFromDailyStats(rows));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToStoreNotifications(
  storeId: string,
  ownerUid: string,
  onData: (logs: StoreNotificationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'stores', storeId, 'notifications'),
    where('ownerUid', '==', ownerUid)
  );
  const path = `stores/${storeId}/notifications`;
  return onSnapshot(
    q,
    (snap) => {
      const logs = snap.docs
        .map((d) => {
          const data = d.data();
          const createdTs =
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString();
          return {
            id: d.id,
            storeId: String(data.storeId ?? storeId),
            ownerUid: String(data.ownerUid ?? ownerUid),
            recipientEmail: String(data.recipientEmail ?? ''),
            subject: String(data.subject ?? ''),
            body: String(data.body ?? ''),
            type: (data.type as StoreNotificationRecord['type']) ?? 'test',
            status: (data.status as StoreNotificationRecord['status']) ?? 'Logged',
            createdAt: createdTs,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(logs);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function checkHandleAvailableRemote(
  rawHandle: string,
  currentOwnHandle?: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const local = checkSlugAvailability(rawHandle, currentOwnHandle);
  if (!local.available) return local;

  if (
    currentOwnHandle &&
    local.normalized === slugifyStoreName(currentOwnHandle)
  ) {
    return { available: true, normalized: local.normalized };
  }

  const handlePath = `handles/${local.normalized}`;
  try {
    const snap = await getDoc(doc(db, 'handles', local.normalized));
    if (!snap.exists()) {
      return { available: true, normalized: local.normalized };
    }
    return {
      available: false,
      normalized: local.normalized,
      reason: 'This store URL is already taken.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, handlePath);
  }
}

export interface CreateStoreInput {
  storeId?: string;
  name: string;
  handle: string;
  logoUrl?: string;
  businessCategory: string;
  description: string;
  whatsapp: string;
  phone: string;
  email: string;
  country: string;
  location: string;
  currency: string;
  template: StoreTemplateId;
}

export async function createStoreAtomic(
  user: User,
  input: CreateStoreInput
): Promise<StoreProfile> {
  const name = clampStr(input.name, 120);
  const handleCheck = await checkHandleAvailableRemote(input.handle);
  if (!handleCheck.available) {
    throw new Error(handleCheck.reason || 'Store URL is unavailable.');
  }
  const handle = handleCheck.normalized;
  const candidateStoreId = clampStr(input.storeId, 128);
  const storeId =
    candidateStoreId && /^[a-zA-Z0-9_-]{4,128}$/.test(candidateStoreId)
      ? candidateStoreId
      : makeId('store');
  const logoText = clampStr(deriveLogoText(name), 4) || 'TS';
  const businessCategory = clampStr(input.businessCategory || 'General Retail', 80);
  const location = clampStr(input.location || input.country || 'Kampala', 160);
  const whatsapp = clampStr(input.whatsapp, 32);
  const phone = clampStr(input.phone || whatsapp, 32);
  const email = clampStr(input.email || user.email || '', 160);
  const description = clampStr(
    input.description || `${name} — ${businessCategory} in ${location}.`,
    600
  );
  const currency = VALID_CURRENCIES.has(input.currency) ? input.currency : 'UGX';
  const template: StoreTemplateId = VALID_TEMPLATES.has(input.template)
    ? input.template
    : 'minimal';
  const logoUrl = clampStr(input.logoUrl, 400000);
  const ownerName = clampStr(user.displayName || 'Store Owner', 100);
  const seoTitle = clampStr(`${name} — ${businessCategory}`, 160);
  const seoDescription = clampStr(description, 320);
  const createdDate = todayIsoDate();

  const batch = writeBatch(db);
  batch.set(doc(db, 'handles', handle), {
    handle,
    storeId,
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'stores', storeId), {
    id: storeId,
    ownerUid: user.uid,
    name,
    handle,
    logoText,
    logoUrl,
    businessCategory,
    description,
    whatsapp,
    country: clampStr(input.country || 'Uganda', 80),
    location,
    currency,
    published: true,
    status: 'Active',
    template,
    seoTitle,
    seoDescription,
    showWhatsappPublicly: true,
    allowCustomerReports: true,
    customCategories: [],
    accentColor: '#111111',
    backgroundColor: '#FFFFFF',
    textColor: '#111111',
    fontFamily: 'sans',
    visitorsCount: 0,
    productsCount: 0,
    createdDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'stores', storeId, 'private', 'info'), {
    storeId,
    ownerUid: user.uid,
    ownerName,
    whatsapp,
    phone,
    email,
    suspendedReason: '',
    suspendedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', user.uid), {
    hasStore: true,
    storeId,
    storeName: name,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stores/${storeId}`);
  }

  return {
    id: storeId,
    ownerUid: user.uid,
    ownerName,
    name,
    handle,
    logoText,
    logoUrl,
    businessCategory,
    description,
    whatsapp,
    phone,
    email,
    country: input.country || 'Uganda',
    location,
    currency,
    published: true,
    status: 'Active',
    template,
    seoTitle,
    seoDescription,
    showWhatsappPublicly: true,
    allowCustomerReports: true,
    customCategories: [],
    accentColor: '#111111',
    backgroundColor: '#FFFFFF',
    textColor: '#111111',
    fontFamily: 'sans',
    visitorsCount: 0,
    productsCount: 0,
    createdDate,
  };
}

export async function updateStoreAtomic(
  storeId: string,
  ownerUid: string,
  prevStore: StoreProfile,
  nextStore: StoreProfile,
  currentProducts: Product[]
): Promise<void> {
  const signedInUid = auth.currentUser?.uid || '';
  if (!signedInUid) {
    throw new Error('Your sign-in session expired. Please sign in again to save changes.');
  }
  const effectiveOwnerUid = signedInUid || ownerUid;

  const storeRef = doc(db, 'stores', storeId);
  let liveStoreData: Record<string, unknown> | null = null;
  try {
    const liveStoreSnap = await getDocPreferServer(storeRef);
    if (!liveStoreSnap.exists()) {
      throw new Error('Store record could not be found. Please refresh and try again.');
    }
    liveStoreData = liveStoreSnap.data();
  } catch (readErr) {
    if (
      readErr instanceof Error &&
      readErr.message.includes('could not be found')
    ) {
      throw readErr;
    }
    handleFirestoreError(readErr, OperationType.GET, `stores/${storeId}`);
  }

  const liveOwnerUid = String(liveStoreData?.ownerUid ?? '');
  if (!liveOwnerUid || liveOwnerUid !== signedInUid) {
    throw new Error(
      'You are signed in with a different account than the store owner. Please sign in as the store owner and try again.'
    );
  }
  if (String(liveStoreData?.status ?? 'Active') === 'Suspended') {
    throw new Error('This store is currently suspended and cannot be updated.');
  }

  const liveHandleRaw = String(liveStoreData?.handle ?? prevStore.handle ?? '');
  const rawLiveHandle = liveHandleRaw.trim();
  const prevHandle = slugifyStoreName(rawLiveHandle || prevStore.handle);
  const nextHandleCheck = await checkHandleAvailableRemote(
    nextStore.handle,
    prevHandle
  );
  if (!nextHandleCheck.available) {
    throw new Error(nextHandleCheck.reason || 'Store URL is unavailable.');
  }
  const nextHandle = nextHandleCheck.normalized;

  const cleanName = clampStr(nextStore.name, 120);
  if (!cleanName) throw new Error('Store name is required.');
  const cleanCountry = clampStr(nextStore.country || 'Uganda', 80);
  const cleanCity = clampStr(nextStore.city, 80);
  const cleanAddress = clampStr(nextStore.address, 200);
  const derivedLocation =
    nextStore.location?.trim() ||
    (cleanCity
      ? cleanCity.toLowerCase().includes(cleanCountry.toLowerCase())
        ? cleanCity
        : `${cleanCity}, ${cleanCountry}`
      : prevStore.location || cleanCountry);
  const cleanLocation = clampStr(derivedLocation, 160);
  if (!cleanLocation) throw new Error('Store location is required.');
  const cleanWhatsapp = clampStr(nextStore.whatsapp, 32);
  if (cleanWhatsapp.length < 5) {
    throw new Error('Enter a valid WhatsApp number.');
  }

  const prevCustomDomain = normalizeCustomDomainHost(
    String(liveStoreData?.customDomain ?? prevStore.customDomain ?? '')
  );
  const hasCustomDomainUpdate = nextStore.customDomain !== undefined;
  const nextCustomDomain = hasCustomDomainUpdate
    ? clampStr(normalizeCustomDomainHost(nextStore.customDomain ?? ''), 120)
    : prevCustomDomain;

  const handleChanged = nextHandle !== liveHandleRaw;
  const batch = handleChanged ? writeBatch(db) : null;

  if (batch) {
    const handlesToCheck = Array.from(
      new Set([rawLiveHandle, prevHandle].filter((h) => /^[a-z0-9-]{3,48}$/.test(h)))
    );
    for (const oldHandle of handlesToCheck) {
      if (oldHandle === nextHandle) continue;
      const prevHandleSnap = await getDocPreferServer(doc(db, 'handles', oldHandle));
      if (
        prevHandleSnap.exists() &&
        (String(prevHandleSnap.data().ownerUid ?? '') === effectiveOwnerUid ||
          String(prevHandleSnap.data().storeId ?? '') === storeId)
      ) {
        batch.delete(doc(db, 'handles', oldHandle));
      }
    }

    const nextHandleSnap = await getDocPreferServer(doc(db, 'handles', nextHandle));
    if (nextHandleSnap.exists()) {
      const existingHandleData = nextHandleSnap.data();
      if (String(existingHandleData.storeId ?? '') !== storeId) {
        throw new Error('This store URL is already taken.');
      }
      if (
        String(existingHandleData.ownerUid ?? '') !== effectiveOwnerUid ||
        String(existingHandleData.handle ?? '') !== nextHandle
      ) {
        batch.set(doc(db, 'handles', nextHandle), {
          handle: nextHandle,
          storeId,
          ownerUid: effectiveOwnerUid,
          createdAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(doc(db, 'handles', nextHandle), {
        handle: nextHandle,
        storeId,
        ownerUid: effectiveOwnerUid,
        createdAt: serverTimestamp(),
      });
    }
  }

  const template: StoreTemplateId = VALID_TEMPLATES.has(nextStore.template)
    ? nextStore.template
    : 'minimal';
  const fontFamily: StoreFontFamily =
    nextStore.fontFamily && VALID_FONTS.has(nextStore.fontFamily)
      ? nextStore.fontFamily
      : 'sans';

  const showWhatsappPublicly = nextStore.showWhatsappPublicly !== false;
  const cleanPhone = clampStr(nextStore.phone || cleanWhatsapp, 32);
  const cleanEmail = clampStr(nextStore.email, 160);
  const cleanOwnerName = clampStr(
    nextStore.ownerName || prevStore.ownerName || '',
    100
  );

  const liveDomainStatus = String(
    liveStoreData?.customDomainStatus ?? prevStore.customDomainStatus ?? 'none'
  );
  const keepVerifiedCustomDomain =
    Boolean(nextCustomDomain) &&
    nextCustomDomain === prevCustomDomain &&
    liveDomainStatus === 'verified' &&
    nextStore.customDomainStatus === 'verified';

  const sanitizedLiveCheckedMs = Math.max(
    0,
    Math.round(Number(liveStoreData?.customDomainLastCheckedAtMs ?? 0) || 0)
  );
  const sanitizedFallbackCustomDomainFields: Record<string, unknown> = {};
  if (!hasCustomDomainUpdate && liveStoreData) {
    if (
      'customDomain' in liveStoreData &&
      typeof liveStoreData.customDomain !== 'string'
    ) {
      sanitizedFallbackCustomDomainFields.customDomain = '';
    }
    if (
      'customDomainStatus' in liveStoreData &&
      liveStoreData.customDomainStatus !== 'none' &&
      liveStoreData.customDomainStatus !== 'pending_verification' &&
      liveStoreData.customDomainStatus !== 'verified'
    ) {
      sanitizedFallbackCustomDomainFields.customDomainStatus = 'none';
    }
    if (
      'customDomainVerificationToken' in liveStoreData &&
      typeof liveStoreData.customDomainVerificationToken !== 'string'
    ) {
      sanitizedFallbackCustomDomainFields.customDomainVerificationToken = '';
    }
    if (
      'customDomainLastCheckedAtMs' in liveStoreData &&
      (typeof liveStoreData.customDomainLastCheckedAtMs !== 'number' ||
        !Number.isInteger(liveStoreData.customDomainLastCheckedAtMs) ||
        liveStoreData.customDomainLastCheckedAtMs < 0)
    ) {
      sanitizedFallbackCustomDomainFields.customDomainLastCheckedAtMs =
        sanitizedLiveCheckedMs;
    }
    if (
      'customDomainVerificationError' in liveStoreData &&
      typeof liveStoreData.customDomainVerificationError !== 'string'
    ) {
      sanitizedFallbackCustomDomainFields.customDomainVerificationError = '';
    }
  }

  const nextCustomDomainFields = hasCustomDomainUpdate
    ? nextCustomDomain
      ? {
          customDomain: keepVerifiedCustomDomain
            ? String(liveStoreData?.customDomain ?? nextCustomDomain)
            : nextCustomDomain,
          customDomainStatus: keepVerifiedCustomDomain
            ? ('verified' as const)
            : ('pending_verification' as const),
          customDomainVerificationToken: clampStr(
            nextStore.customDomainVerificationToken ||
              prevStore.customDomainVerificationToken ||
              '',
            64
          ),
          customDomainLastCheckedAtMs: keepVerifiedCustomDomain
            ? Math.max(
                0,
                Math.round(
                  Number(
                    liveStoreData?.customDomainLastCheckedAtMs ??
                      prevStore.customDomainLastCheckedAtMs ??
                      0
                  ) || 0
                )
              )
            : Math.max(
                0,
                Math.round(Number(nextStore.customDomainLastCheckedAtMs ?? 0) || 0)
              ),
          customDomainVerificationError: keepVerifiedCustomDomain
            ? ''
            : clampStr(nextStore.customDomainVerificationError, 240),
        }
      : {
          customDomain: '',
          customDomainStatus: 'none' as const,
          customDomainVerificationToken: '',
          customDomainLastCheckedAtMs: 0,
          customDomainVerificationError: '',
        }
    : sanitizedFallbackCustomDomainFields;

  const storeUpdatePayload: Record<string, unknown> = {
    name: cleanName,
    ...(handleChanged ? { handle: nextHandle } : {}),
    logoText: clampStr(nextStore.logoText || deriveLogoText(cleanName), 4) || 'TS',
    logoUrl: clampStr(nextStore.logoUrl, 400000),
    businessCategory: clampStr(nextStore.businessCategory || 'General Retail', 80),
    description: clampStr(nextStore.description, 600),
    whatsapp: showWhatsappPublicly ? cleanWhatsapp : '',
    country: cleanCountry,
    city: cleanCity,
    address: cleanAddress,
    location: cleanLocation,
    currency: VALID_CURRENCIES.has(nextStore.currency)
      ? nextStore.currency
      : 'UGX',
    operatingHours: clampStr(nextStore.operatingHours, 120),
    socialFacebook: clampStr(nextStore.socialFacebook, 200),
    socialInstagram: clampStr(nextStore.socialInstagram, 200),
    socialTiktok: clampStr(nextStore.socialTiktok, 200),
    published: Boolean(nextStore.published),
    template,
    seoTitle: clampStr(
      nextStore.seoTitle || `${cleanName} — ${nextStore.businessCategory}`,
      160
    ),
    seoDescription: clampStr(nextStore.seoDescription || nextStore.description, 320),
    showWhatsappPublicly,
    allowCustomerReports: nextStore.allowCustomerReports !== false,
    customCategories: sanitizeCategories(nextStore.customCategories),
    ...nextCustomDomainFields,
    accentColor: sanitizeHexColor(nextStore.accentColor, '#111111'),
    backgroundColor: sanitizeHexColor(nextStore.backgroundColor, '#FFFFFF'),
    textColor: sanitizeHexColor(nextStore.textColor, '#111111'),
    fontFamily,
    ownerName: deleteField(),
    phone: deleteField(),
    email: deleteField(),
    suspendedReason: deleteField(),
    suspendedAt: deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (batch) {
      batch.update(storeRef, storeUpdatePayload);
      await batch.commit();
    } else {
      await updateDoc(storeRef, storeUpdatePayload);
    }
  } catch (err) {
    console.warn('Store update rejected by Firestore:', {
      handleChanged,
      payloadKeys: Object.keys(storeUpdatePayload),
    });
    handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}`);
  }

  const privateRef = doc(db, 'stores', storeId, 'private', 'info');
  try {
    const privateSnap = await getDocPreferServer(privateRef);
    if (privateSnap.exists()) {
      await updateDoc(privateRef, {
        ownerName: cleanOwnerName,
        whatsapp: cleanWhatsapp,
        phone: cleanPhone,
        email: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(privateRef, {
        storeId,
        ownerUid: effectiveOwnerUid,
        ownerName: cleanOwnerName,
        whatsapp: cleanWhatsapp,
        phone: cleanPhone,
        email: cleanEmail,
        suspendedReason: clampStr(prevStore.suspendedReason, 300),
        suspendedAt: clampStr(prevStore.suspendedAt, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (privErr) {
    handleFirestoreError(
      privErr,
      OperationType.UPDATE,
      `stores/${storeId}/private/info`
    );
  }

  if (hasCustomDomainUpdate && prevCustomDomain && nextCustomDomain !== prevCustomDomain) {
    try {
      const prevDomainRef = doc(db, 'customDomains', prevCustomDomain);
      const prevDomainSnap = await getDocPreferServer(prevDomainRef);
      if (
        prevDomainSnap.exists() &&
        String(prevDomainSnap.data().ownerUid ?? '') === effectiveOwnerUid
      ) {
        const cleanupBatch = writeBatch(db);
        cleanupBatch.delete(prevDomainRef);
        await cleanupBatch.commit();
      }
    } catch {
      // Non-critical stale customDomains cleanup
    }
  }

  if (cleanName !== prevStore.name) {
    try {
      const userSnap = await getDoc(doc(db, 'users', ownerUid));
      if (userSnap.exists()) {
        await updateDoc(doc(db, 'users', ownerUid), {
          storeName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-critical user denormalized storeName sync
    }
  }

  const nextPublished = Boolean(nextStore.published);
  if (nextPublished !== Boolean(prevStore.published) && currentProducts.length > 0) {
    try {
      for (let i = 0; i < currentProducts.length; i += 400) {
        const chunk = currentProducts.slice(i, i + 400);
        const prodBatch = writeBatch(db);
        for (const prod of chunk) {
          prodBatch.update(doc(db, 'stores', storeId, 'products', prod.id), {
            storePublished: nextPublished,
            updatedAt: serverTimestamp(),
          });
        }
        await prodBatch.commit();
      }
    } catch {
      // Non-critical denormalized storePublished sync
    }
  }
}

export class ProductQuotaExceededError extends Error {
  readonly maxProducts: number;
  constructor(maxProducts: number, message?: string) {
    super(
      message ||
        `Product limit reached (${maxProducts} max on your current plan). Upgrade to add more products.`
    );
    this.name = 'ProductQuotaExceededError';
    this.maxProducts = maxProducts;
  }
}

async function getDocPreferServer(
  ref: DocumentReference
): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'unavailable' || code === 'failed-precondition') {
      return getDoc(ref);
    }
    throw err;
  }
}

export async function addProductAtomic(
  storeId: string,
  ownerUid: string,
  storePublished: boolean,
  existingCategories: string[],
  currentProductsCount: number,
  ownerEmail: string,
  lowStockAlerts: boolean,
  input: Omit<Product, 'id' | 'views' | 'createdAt'>
): Promise<void> {
  const signedInUid = auth.currentUser?.uid || '';
  if (!signedInUid) {
    throw new Error('Your sign-in session expired. Please sign in again and retry.');
  }
  const effectiveOwnerUid = signedInUid || ownerUid;
  if (!storeId.trim() || !effectiveOwnerUid.trim()) {
    throw new Error('Your store session is not ready yet. Please refresh and try again.');
  }
  const productId = makeId('prod');
  const cleanName = clampStr(input.name, 140);
  if (!cleanName) throw new Error('Product name is required.');
  const cleanCategory = clampStr(input.category || 'General', 60) || 'General';
  const price = Math.max(1, Math.min(1000000000, Math.round(Number(input.price) || 1)));
  const stock = 1;
  const image = clampStr(input.image, 500000);
  const description = clampStr(input.description || `${cleanName} available now.`, 1200);
  const variants = sanitizeVariants(input.variants);

  const storeRef = doc(db, 'stores', storeId);
  const productRef = doc(db, 'stores', storeId, 'products', productId);

  // Read authoritative server state first so stale productsCount is
  // reconciled cleanly before running the atomic transaction.
  let storeSnap: DocumentSnapshot;
  try {
    storeSnap = await getDocPreferServer(storeRef);
  } catch (readErr) {
    handleFirestoreError(readErr, OperationType.GET, `stores/${storeId}`);
  }

  if (!storeSnap.exists()) {
    throw new Error('Store record could not be found. Please refresh and try again.');
  }

  const storeData = storeSnap.data();
  if (String(storeData.status ?? 'Active') === 'Suspended') {
    throw new Error('This store is currently suspended and cannot add new products.');
  }

  const rawCount = storeData.productsCount;
  const hasValidIntCounter =
    typeof rawCount === 'number' && Number.isInteger(rawCount) && rawCount >= 0;
  const resolvedOwnerUid = String(storeData.ownerUid ?? '') || effectiveOwnerUid;

  const productPayload = {
    id: productId,
    storeId,
    ownerUid: resolvedOwnerUid,
    storePublished: Boolean(storePublished),
    name: cleanName,
    category: cleanCategory,
    price,
    stock,
    views: 0,
    featured: false,
    image,
    description,
    variants,
    createdDate: todayIsoDate(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let createdViaFallback = false;
  try {
    await runTransaction(db, async (tx) => {
      const liveStoreSnap = await tx.get(storeRef);
      if (!liveStoreSnap.exists()) {
        throw new Error('Store record could not be found. Please refresh and try again.');
      }

      const liveData = liveStoreSnap.data();
      if (String(liveData.status ?? 'Active') === 'Suspended') {
        throw new Error('This store is currently suspended and cannot add new products.');
      }

      const liveOwnerUid = String(liveData.ownerUid ?? '') || effectiveOwnerUid;
      const liveRawCount = liveData.productsCount;
      const baseCount =
        typeof liveRawCount === 'number' &&
        Number.isInteger(liveRawCount) &&
        liveRawCount >= 0
          ? liveRawCount
          : 0;

      tx.set(productRef, {
        ...productPayload,
        ownerUid: liveOwnerUid,
      });

      tx.update(storeRef, {
        productsCount: baseCount + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('suspended') || err.message.includes('could not be found'))
    ) {
      throw err;
    }

    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const errMsg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const isPermErr =
      errCode === 'permission-denied' || errMsg.includes('permission');

    if (isPermErr) {
      try {
        await setDoc(productRef, productPayload);
        createdViaFallback = true;
      } catch (fallbackErr) {
        handleFirestoreError(
          fallbackErr,
          OperationType.CREATE,
          `stores/${storeId}/products/${productId}`
        );
      }
    } else {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `stores/${storeId}/products/${productId}`
      );
    }
  }

  if (createdViaFallback) {
    const baseCount = hasValidIntCounter ? Number(rawCount) : currentProductsCount;
    void updateDoc(storeRef, {
      productsCount: baseCount + 1,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Non-critical store counter sync after product creation succeeded
    });
  }
}

export async function updateProductAtomic(
  storeId: string,
  _ownerUid: string,
  productId: string,
  storePublished: boolean,
  _existingCategories: string[],
  _ownerEmail: string,
  _lowStockAlerts: boolean,
  input: Omit<Product, 'id' | 'views' | 'createdAt'>
): Promise<void> {
  const signedInUid = auth.currentUser?.uid || '';
  if (!signedInUid) {
    throw new Error('Your sign-in session expired. Please sign in again and retry.');
  }
  const cleanName = clampStr(input.name, 140);
  if (!cleanName) throw new Error('Product name is required.');
  const cleanCategory = clampStr(input.category || 'General', 60) || 'General';
  const price = Math.max(1, Math.min(1000000000, Math.round(Number(input.price) || 1)));
  const stock = 1;
  const image = clampStr(input.image, 500000);
  const description = clampStr(input.description || `${cleanName} available now.`, 1200);
  const variants = sanitizeVariants(input.variants);

  const productRef = doc(db, 'stores', storeId, 'products', productId);

  try {
    await updateDoc(productRef, {
      name: cleanName,
      category: cleanCategory,
      price,
      promoPrice: 0,
      promoBadge: '',
      stock,
      featured: false,
      image,
      description,
      variants,
      storePublished,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `stores/${storeId}/products/${productId}`
    );
  }
}

export async function deleteProductAtomic(
  storeId: string,
  productId: string,
  currentProductsCount: number
): Promise<void> {
  if (!storeId.trim() || !productId.trim()) return;
  try {
    await runTransaction(db, async (tx) => {
      const storeRef = doc(db, 'stores', storeId);
      const productRef = doc(db, 'stores', storeId, 'products', productId);
      const storeSnap = await tx.get(storeRef);
      const existingCount = storeSnap.exists()
        ? Number(storeSnap.get('productsCount') ?? currentProductsCount)
        : currentProductsCount;
      tx.delete(productRef);
      if (storeSnap.exists()) {
        tx.update(storeRef, {
          productsCount: Math.max(0, existingCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `stores/${storeId}/products/${productId}`
    );
  }
}

export async function updateOwnerAccountPreferences(
  uid: string,
  patch: Pick<OwnerAccount, 'name' | 'lowStockAlerts' | 'weeklySummary'>
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = clampStr(patch.name, 100);
  if (!cleanName) throw new Error('Account name is required.');

  try {
    await updateDoc(doc(db, 'users', uid), {
      name: cleanName,
      lowStockAlerts: Boolean(patch.lowStockAlerts),
      weeklySummary: Boolean(patch.weeklySummary),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendOwnerTestNotification(
  storeId: string,
  ownerUid: string,
  storeName: string,
  recipientEmail: string
): Promise<void> {
  const notifId = makeId('notif');
  const path = `stores/${storeId}/notifications/${notifId}`;
  try {
    await setDoc(doc(db, 'stores', storeId, 'notifications', notifId), {
      id: notifId,
      storeId,
      ownerUid,
      recipientEmail: clampStr(recipientEmail, 160),
      subject: clampStr(`Test alert for ${storeName}`, 160),
      body: clampStr(
        `Real-time alert log verified for ${storeName}. Low-stock notices and admin updates appear here automatically.`,
        1000
      ),
      type: 'test',
      status: 'Logged',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitSafetyReport(input: {
  user: User;
  storeId?: string;
  storeName: string;
  reason: string;
  details: string;
  submittedBy?: string;
}): Promise<void> {
  const reportId = makeId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      ...(input.storeId ? { storeId: clampStr(input.storeId, 128) } : {}),
      storeName: clampStr(input.storeName, 120),
      reason: clampStr(input.reason, 120),
      details: clampStr(input.details, 1500),
      submittedBy: clampStr(
        input.submittedBy || input.user.displayName || 'Tunza User',
        120
      ),
      reporterUid: input.user.uid,
      reporterEmail: clampStr(input.user.email || '', 160),
      date: todayIsoDate(),
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeToPublicStoreByHandle(
  rawHandle: string,
  callbacks: {
    onStore: (store: StoreProfile) => void;
    onProducts: (products: Product[]) => void;
    onError: (message: string) => void;
  }
): () => void {
  const handle = slugifyStoreName(rawHandle);
  let unsubStore: Unsubscribe | null = null;
  let unsubProducts: Unsubscribe | null = null;
  let cancelled = false;

  getDoc(doc(db, 'handles', handle))
    .then((handleSnap) => {
      if (cancelled) return;
      if (!handleSnap.exists()) {
        callbacks.onError('We could not find a Tunza.shop storefront at this address.');
        return;
      }
      const storeId = String(handleSnap.data().storeId ?? '');
      if (!storeId) {
        callbacks.onError('This storefront is unavailable.');
        return;
      }

      unsubStore = onSnapshot(
        doc(db, 'stores', storeId),
        (storeSnap) => {
          if (!storeSnap.exists()) {
            callbacks.onError('This storefront is unavailable.');
            return;
          }
          const mapped = mapDocToStore(storeSnap.data(), storeSnap.id);
          if (!mapped.published) {
            callbacks.onError('This storefront is currently in draft mode.');
            return;
          }
          if (isEffectivelySuspended(mapped.status, mapped.suspendedUntilMs)) {
            callbacks.onProducts([]);
            callbacks.onStore(mapped);
            return;
          }
          callbacks.onStore(mapped);
        },
        (err) => {
          callbacks.onError(
            err.message.includes('permission')
              ? 'This storefront is currently private or unavailable.'
              : 'Unable to load storefront.'
          );
        }
      );

      unsubProducts = subscribeToStoreProducts(
        storeId,
        { publicOnly: true },
        callbacks.onProducts,
        () => {
          // Handled via store listener
        }
      );
    })
    .catch(() => {
      if (!cancelled) {
        callbacks.onError('Unable to load storefront right now.');
      }
    });

  return () => {
    cancelled = true;
    unsubStore?.();
    unsubProducts?.();
  };
}

export function subscribeToPublicStoreByCustomDomain(
  rawDomain: string,
  callbacks: {
    onStore: (store: StoreProfile) => void;
    onProducts: (products: Product[]) => void;
    onError: (message: string) => void;
  }
): () => void {
  const domain = normalizeCustomDomainHost(rawDomain);
  let unsubStore: Unsubscribe | null = null;
  let unsubProducts: Unsubscribe | null = null;
  let cancelled = false;

  if (!domain) {
    callbacks.onError('This custom domain is not valid.');
    return () => {};
  }

  getDoc(doc(db, 'customDomains', domain))
    .then((domainSnap) => {
      if (cancelled) return;
      if (!domainSnap.exists() || domainSnap.data().verified !== true) {
        callbacks.onError('We could not find a verified Tunza.shop storefront at this domain.');
        return;
      }
      const storeId = String(domainSnap.data().storeId ?? '');
      if (!storeId) {
        callbacks.onError('This storefront is unavailable.');
        return;
      }

      unsubStore = onSnapshot(
        doc(db, 'stores', storeId),
        (storeSnap) => {
          if (!storeSnap.exists()) {
            callbacks.onError('This storefront is unavailable.');
            return;
          }
          const mapped = mapDocToStore(storeSnap.data(), storeSnap.id);
          const mappedDomain = normalizeCustomDomainHost(mapped.customDomain ?? '');
          if (mapped.customDomainStatus !== 'verified' || mappedDomain !== domain) {
            callbacks.onError('This custom domain is not actively verified for this store.');
            return;
          }
          if (!mapped.published) {
            callbacks.onError('This storefront is currently in draft mode.');
            return;
          }
          if (isEffectivelySuspended(mapped.status, mapped.suspendedUntilMs)) {
            callbacks.onProducts([]);
            callbacks.onStore(mapped);
            return;
          }
          callbacks.onStore(mapped);
        },
        (err) => {
          callbacks.onError(
            err.message.includes('permission')
              ? 'This storefront is currently private or unavailable.'
              : 'Unable to load storefront.'
          );
        }
      );

      unsubProducts = subscribeToStoreProducts(
        storeId,
        { publicOnly: true },
        callbacks.onProducts,
        () => {
          // Handled via store listener
        }
      );
    })
    .catch(() => {
      if (!cancelled) {
        callbacks.onError('Unable to load custom domain storefront right now.');
      }
    });

  return () => {
    cancelled = true;
    unsubStore?.();
    unsubProducts?.();
  };
}

// Analytics tracking is handled via src/lib/analytics.ts -> Cloud Function trackStoreAnalytics.

// --- Admin Subscriptions & Moderation ---

export function subscribeToAdminOverview(
  callbacks: {
    onStores: (stores: AdminStore[]) => void;
    onUsers: (users: AdminUser[]) => void;
    onReports: (reports: AdminReport[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  let disposed = false;

  const unsubStores = onSnapshot(
    collection(db, 'stores'),
    (snap) => {
      void (async () => {
        const list: AdminStore[] = await Promise.all(
          snap.docs.map(async (d) => {
            const data = d.data();
            let privData: Record<string, unknown> | null = null;
            try {
              const privSnap = await getDoc(
                doc(db, 'stores', d.id, 'private', 'info')
              );
              if (privSnap.exists()) {
                privData = privSnap.data();
              }
            } catch {
              // Fall back to legacy fields if private/info does not exist
            }

            return {
              id: d.id,
              ownerUid: String(data.ownerUid ?? ''),
              name: String(data.name ?? ''),
              handle: String(data.handle ?? ''),
              owner: String(privData?.ownerName ?? data.ownerName ?? 'Merchant'),
              ownerEmail: String(privData?.email ?? data.email ?? ''),
              location: String(data.location ?? ''),
              whatsapp: String(privData?.whatsapp ?? data.whatsapp ?? ''),
              currency: String(data.currency ?? 'UGX'),
              description: String(data.description ?? ''),
              template: (data.template as StoreTemplateId) ?? 'minimal',
              productsCount: Number(data.productsCount ?? 0),
              monthlyVisitors: Number(data.visitorsCount ?? 0),
              status: (data.status as AdminStore['status']) ?? 'Active',
              suspendedUntilMs: Number(data.suspendedUntilMs ?? 0),
              suspensionDurationLabel: String(
                data.suspensionDurationLabel ?? ''
              ),
              suspendedReason: String(
                privData?.suspendedReason ?? data.suspendedReason ?? ''
              ),
              suspendedAt: String(
                privData?.suspendedAt ?? data.suspendedAt ?? ''
              ),
              createdAt: String(
                data.createdDate ?? formatTimestampIso(data.createdAt)
              ),
            };
          })
        );
        if (!disposed) {
          callbacks.onStores(list);
        }
      })();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'stores');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubUsers = onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list: AdminUser[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          email: String(data.email ?? ''),
          role: 'Owner',
          storeId: String(data.storeId ?? ''),
          storeName: String(data.storeName || 'No store yet'),
          status: (data.status as AdminUser['status']) ?? 'Active',
          suspendedUntilMs: Number(data.suspendedUntilMs ?? 0),
          suspensionDurationLabel: String(data.suspensionDurationLabel ?? ''),
          suspendedReason: String(data.suspendedReason ?? ''),
          suspendedAt: String(data.suspendedAt ?? ''),
          lastSeen: String(data.lastSeen ?? formatTimestampIso(data.updatedAt)),
          joinedAt: String(data.joinedAt ?? formatTimestampIso(data.createdAt)),
        };
      });
      callbacks.onUsers(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubReports = onSnapshot(
    collection(db, 'reports'),
    (snap) => {
      const list: AdminReport[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            storeId: data.storeId ? String(data.storeId) : undefined,
            storeName: String(data.storeName ?? ''),
            reason: String(data.reason ?? ''),
            details: String(data.details ?? ''),
            submittedBy: String(data.submittedBy ?? ''),
            reporterUid: data.reporterUid ? String(data.reporterUid) : undefined,
            reporterEmail: data.reporterEmail ? String(data.reporterEmail) : undefined,
            adminResponse: data.adminResponse ? String(data.adminResponse) : undefined,
            respondedAt: data.respondedAt ? String(data.respondedAt) : undefined,
            date: String(data.date ?? formatTimestampIso(data.createdAt)),
            status: (data.status as AdminReport['status']) ?? 'Open',
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      callbacks.onReports(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'reports');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    disposed = true;
    unsubStores();
    unsubUsers();
    unsubReports();
  };
}

export async function fetchAdminStoreInventory(
  storeId: string
): Promise<AdminStoreProductSummary[]> {
  const path = `stores/${storeId}/products`;
  try {
    const snap = await getDocs(collection(db, 'stores', storeId, 'products'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        category: String(data.category ?? ''),
        price: Number(data.price ?? 0),
        stock: Number(data.stock ?? 0),
        views: Number(data.views ?? 0),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAdminStoreBackupData(
  storeId: string
): Promise<{ store: StoreProfile; products: Product[] }> {
  const storePath = `stores/${storeId}`;
  try {
    const [storeSnap, privSnap, prodSnap] = await Promise.all([
      getDoc(doc(db, 'stores', storeId)),
      getDoc(doc(db, 'stores', storeId, 'private', 'info')),
      getDocs(collection(db, 'stores', storeId, 'products')),
    ]);

    if (!storeSnap.exists()) {
      throw new Error('Store record could not be found.');
    }

    const baseStore = mapDocToStore(storeSnap.data(), storeSnap.id);
    const fullStore = mergePrivateIntoStore(
      baseStore,
      privSnap.exists() ? privSnap.data() : null
    );
    const products = prodSnap.docs.map((d) => mapDocToProduct(d.data(), d.id));
    return { store: fullStore, products };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, storePath);
  }
}

export async function updateAdminStoreSuspension(
  storeId: string,
  nextStatus: 'Active' | 'Suspended',
  options?: { durationHours?: number; reason?: string }
): Promise<'Active' | 'Suspended'> {
  const path = `stores/${storeId}`;
  const hours = Math.max(0, Math.round(Number(options?.durationHours ?? 0)));
  const isSuspending = nextStatus === 'Suspended';
  const suspendedUntilMs =
    isSuspending && hours > 0 ? Date.now() + hours * 60 * 60 * 1000 : 0;
  const suspensionDurationLabel = isSuspending
    ? clampStr(formatDurationFromHours(hours), 60)
    : '';
  const suspendedReason = isSuspending ? clampStr(options?.reason, 300) : '';
  const suspendedAt = isSuspending ? new Date().toISOString().slice(0, 19) : '';

  try {
    const storeRef = doc(db, 'stores', storeId);
    const privateRef = doc(db, 'stores', storeId, 'private', 'info');
    const [storeSnap, privSnap] = await Promise.all([
      getDoc(storeRef),
      getDoc(privateRef),
    ]);

    const batch = writeBatch(db);
    batch.update(storeRef, {
      status: nextStatus,
      suspendedUntilMs,
      suspensionDurationLabel,
      suspendedReason: deleteField(),
      suspendedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    if (privSnap.exists()) {
      batch.update(privateRef, {
        suspendedReason,
        suspendedAt,
        updatedAt: serverTimestamp(),
      });
    } else if (storeSnap.exists()) {
      const s = storeSnap.data();
      const targetOwnerUid = String(s.ownerUid ?? '').trim();
      if (targetOwnerUid && /^[a-zA-Z0-9_-]{1,128}$/.test(targetOwnerUid)) {
        batch.set(privateRef, {
          storeId,
          ownerUid: targetOwnerUid,
          ownerName: clampStr(String(s.ownerName ?? ''), 100),
          whatsapp: clampStr(String(s.whatsapp ?? ''), 32),
          phone: clampStr(String(s.phone ?? s.whatsapp ?? ''), 32),
          email: clampStr(String(s.email ?? ''), 160),
          suspendedReason,
          suspendedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateAdminUserSuspension(
  userId: string,
  nextStatus: 'Active' | 'Suspended',
  options?: { durationHours?: number; reason?: string }
): Promise<'Active' | 'Suspended'> {
  const path = `users/${userId}`;
  const hours = Math.max(0, Math.round(Number(options?.durationHours ?? 0)));
  const isSuspending = nextStatus === 'Suspended';
  const suspendedUntilMs =
    isSuspending && hours > 0 ? Date.now() + hours * 60 * 60 * 1000 : 0;
  const suspensionDurationLabel = isSuspending
    ? clampStr(formatDurationFromHours(hours), 60)
    : '';
  const suspendedReason = isSuspending ? clampStr(options?.reason, 300) : '';
  const suspendedAt = isSuspending ? new Date().toISOString().slice(0, 19) : '';

  try {
    await updateDoc(doc(db, 'users', userId), {
      status: nextStatus,
      suspendedUntilMs,
      suspensionDurationLabel,
      suspendedReason,
      suspendedAt,
      updatedAt: serverTimestamp(),
    });
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function autoRestoreExpiredUserIfNeeded(
  uid: string,
  account: OwnerAccount
): Promise<void> {
  if (
    account.status === 'Suspended' &&
    account.suspendedUntilMs &&
    account.suspendedUntilMs > 0 &&
    Date.now() >= account.suspendedUntilMs
  ) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        status: 'Active',
        suspendedUntilMs: 0,
        suspensionDurationLabel: '',
        suspendedReason: '',
        suspendedAt: '',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if server clock hasn't reached suspendedUntilMs yet
    }
  }
}

export async function autoRestoreExpiredStoreIfNeeded(
  storeId: string,
  store: StoreProfile
): Promise<void> {
  if (
    store.status === 'Suspended' &&
    store.suspendedUntilMs &&
    store.suspendedUntilMs > 0 &&
    Date.now() >= store.suspendedUntilMs
  ) {
    try {
      const storeRef = doc(db, 'stores', storeId);
      const privateRef = doc(db, 'stores', storeId, 'private', 'info');
      const privSnap = await getDoc(privateRef).catch(() => null);
      const batch = writeBatch(db);
      batch.update(storeRef, {
        status: 'Active',
        suspendedUntilMs: 0,
        suspensionDurationLabel: '',
        suspendedReason: deleteField(),
        suspendedAt: deleteField(),
        updatedAt: serverTimestamp(),
      });
      if (privSnap && privSnap.exists()) {
        batch.update(privateRef, {
          suspendedReason: '',
          suspendedAt: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch {
      // Ignore if server clock hasn't reached suspendedUntilMs yet
    }
  }
}

export async function updateAdminReport(
  report: AdminReport,
  status: 'Open' | 'Resolved' | 'Dismissed',
  adminResponse = ''
): Promise<void> {
  const cleanReply = clampStr(adminResponse, 1500);
  const nowIso = new Date().toISOString().slice(0, 19);
  const batch = writeBatch(db);

  batch.update(doc(db, 'reports', report.id), {
    status,
    ...(cleanReply ? { adminResponse: cleanReply, respondedAt: nowIso } : {}),
    updatedAt: serverTimestamp(),
  });

  if (report.storeId && cleanReply) {
    const [storeSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'stores', report.storeId)),
      getDoc(doc(db, 'stores', report.storeId, 'private', 'info')).catch(
        () => null
      ),
    ]);
    if (storeSnap.exists()) {
      const storeData = storeSnap.data();
      const privData = privSnap && privSnap.exists() ? privSnap.data() : null;
      const notifId = makeId('notif');
      batch.set(
        doc(db, 'stores', report.storeId, 'notifications', notifId),
        {
          id: notifId,
          storeId: report.storeId,
          ownerUid: String(storeData.ownerUid ?? ''),
          recipientEmail: clampStr(
            String(
              privData?.email ||
                storeData.email ||
                report.reporterEmail ||
                'admin@tunza.shop'
            ),
            160
          ),
          subject: clampStr(`Report update: ${report.storeName}`, 160),
          body: clampStr(`Status: ${status}. ${cleanReply}`, 1000),
          type: 'report_response',
          status: 'Logged',
          createdAt: serverTimestamp(),
        }
      );
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
  }
}
