const SESSION_TOKEN_KEY = 'tunza_visitor_session_v1';
const DEDUPE_MAP_KEY = 'tunza_analytics_dedupe_v1';
export const ANALYTICS_SESSION_WINDOW_MS = 30 * 60 * 1000;

function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateVisitorSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSessionToken();
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, created);
    return created;
  } catch {
    return generateSessionToken();
  }
}

export function shouldRecordEventInSessionWindow(
  eventKey: string,
  nowMs = Date.now(),
  windowMs = ANALYTICS_SESSION_WINDOW_MS
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(DEDUPE_MAP_KEY);
    const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
    const prevMs = Number(parsed[eventKey] ?? 0);
    if (prevMs > 0 && nowMs - prevMs < windowMs) {
      return false;
    }
    const cleaned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (nowMs - Number(ts) < windowMs * 2) {
        cleaned[k] = Number(ts);
      }
    }
    cleaned[eventKey] = nowMs;
    window.sessionStorage.setItem(DEDUPE_MAP_KEY, JSON.stringify(cleaned));
    return true;
  } catch {
    return true;
  }
}

const PLACEHOLDER_ENDPOINT_RE =
  /^(?:MY_|YOUR_|PLACEHOLDER|TODO)|example\.com/i;

export function resolveAnalyticsEndpoint(): string {
  const configured = String(import.meta.env?.VITE_ANALYTICS_ENDPOINT ?? '').trim();
  if (!configured || PLACEHOLDER_ENDPOINT_RE.test(configured)) {
    return '';
  }

  if (configured.startsWith('/')) {
    return configured.length > 1 && !configured.startsWith('//')
      ? configured
      : '';
  }

  try {
    const parsed = new URL(configured);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function isAnalyticsConfigured(): boolean {
  return resolveAnalyticsEndpoint().length > 0;
}

async function sendAnalyticsEvent(payload: {
  storeId: string;
  eventType: 'visit' | 'product_view';
  productId?: string;
}): Promise<void> {
  const endpoint = resolveAnalyticsEndpoint();
  if (!endpoint) return;

  const visitorToken = getOrCreateVisitorSessionToken();
  if (!visitorToken) return;

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        storeId: payload.storeId,
        eventType: payload.eventType,
        ...(payload.productId ? { productId: payload.productId } : {}),
        visitorToken,
      }),
      keepalive: true,
    });
  } catch {
    // Non-critical analytics beacon: never interrupt storefront browsing
  }
}

export async function trackPublicStoreVisit(storeId: string): Promise<void> {
  if (!storeId || !isAnalyticsConfigured()) return;
  const dedupeKey = `visit:${storeId}`;
  if (!shouldRecordEventInSessionWindow(dedupeKey)) return;
  await sendAnalyticsEvent({ storeId, eventType: 'visit' });
}

export async function trackPublicProductView(
  storeId: string,
  productId: string
): Promise<void> {
  if (
    !storeId ||
    !productId ||
    productId.startsWith('showcase-') ||
    !isAnalyticsConfigured()
  ) {
    return;
  }
  const dedupeKey = `view:${storeId}:${productId}`;
  if (!shouldRecordEventInSessionWindow(dedupeKey)) return;
  await sendAnalyticsEvent({
    storeId,
    eventType: 'product_view',
    productId,
  });
}
