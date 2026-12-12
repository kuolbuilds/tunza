import { createHash } from 'node:crypto';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';

const DATABASE_ID = 'ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed';
const SESSION_WINDOW_MS = 30 * 60 * 1000;
const SESSION_TTL_MS = 48 * 60 * 60 * 1000;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_TOKEN_RE = /^[a-zA-Z0-9_-]{12,64}$/;

const adminApp = getApps().length > 0 ? getApp() : initializeApp();
const db = getFirestore(adminApp, DATABASE_ID);

function todayUtcIsoDate(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function buildDedupeKey(
  visitorToken: string,
  dateId: string,
  eventType: 'visit' | 'product_view',
  productId: string
): string {
  return createHash('sha256')
    .update(`${visitorToken}:${dateId}:${eventType}:${productId}`)
    .digest('hex')
    .slice(0, 40);
}

export const trackStoreAnalytics = onRequest(
  {
    region: 'us-central1',
    cors: true,
    maxInstances: 20,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const body =
      typeof req.body === 'object' && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};

    const storeId = String(body.storeId ?? '').trim();
    const eventType = String(body.eventType ?? '').trim();
    const productId = String(body.productId ?? '').trim();
    const visitorToken = String(body.visitorToken ?? '').trim();

    if (!VALID_ID_RE.test(storeId)) {
      res.status(400).json({ error: 'Invalid storeId' });
      return;
    }

    if (eventType !== 'visit' && eventType !== 'product_view') {
      res.status(400).json({ error: 'Invalid eventType' });
      return;
    }

    if (eventType === 'product_view' && !VALID_ID_RE.test(productId)) {
      res.status(400).json({ error: 'Invalid productId' });
      return;
    }

    if (!VALID_TOKEN_RE.test(visitorToken)) {
      res.status(400).json({ error: 'Invalid visitorToken' });
      return;
    }

    const nowMs = Date.now();
    const dateId = todayUtcIsoDate(nowMs);
    const dedupeKey = buildDedupeKey(
      visitorToken,
      dateId,
      eventType,
      eventType === 'product_view' ? productId : ''
    );

    try {
      const result = await db.runTransaction(async (tx) => {
        const storeRef = db.doc(`stores/${storeId}`);
        const storeSnap = await tx.get(storeRef);

        if (!storeSnap.exists) {
          return { status: 404 as const, payload: { error: 'Store not found' } };
        }

        const published = storeSnap.get('published') === true;
        const status = String(storeSnap.get('status') ?? '');
        const ownerUid = String(storeSnap.get('ownerUid') ?? '');

        if (!published || status !== 'Active' || !VALID_ID_RE.test(ownerUid)) {
          return {
            status: 403 as const,
            payload: { error: 'Storefront is not active for analytics' },
          };
        }

        const sessionRef = db.doc(
          `stores/${storeId}/analyticsSessions/${dedupeKey}`
        );
        const sessionSnap = await tx.get(sessionRef);
        if (sessionSnap.exists) {
          const lastMs = Number(sessionSnap.get('lastTrackedAtMs') ?? 0);
          if (nowMs - lastMs < SESSION_WINDOW_MS) {
            return {
              status: 200 as const,
              payload: { ok: true, counted: false, deduplicated: true },
            };
          }
        }

        if (eventType === 'product_view') {
          const productRef = db.doc(`stores/${storeId}/products/${productId}`);
          const productSnap = await tx.get(productRef);
          if (!productSnap.exists || productSnap.get('storePublished') !== true) {
            return {
              status: 404 as const,
              payload: { error: 'Product not found' },
            };
          }
          tx.update(productRef, {
            views: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          tx.update(storeRef, {
            visitorsCount: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        const dailyStatRef = db.doc(`stores/${storeId}/dailyStats/${dateId}`);
        const dailySnap = await tx.get(dailyStatRef);
        if (dailySnap.exists) {
          tx.update(dailyStatRef, {
            ...(eventType === 'visit'
              ? { visitors: FieldValue.increment(1) }
              : { views: FieldValue.increment(1) }),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          tx.set(dailyStatRef, {
            date: dateId,
            storeId,
            ownerUid,
            visitors: eventType === 'visit' ? 1 : 0,
            views: eventType === 'product_view' ? 1 : 0,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        tx.set(sessionRef, {
          eventType,
          lastTrackedAtMs: nowMs,
          expireAt: Timestamp.fromMillis(nowMs + SESSION_TTL_MS),
        });

        return {
          status: 200 as const,
          payload: { ok: true, counted: true, deduplicated: false, dateId },
        };
      });

      res.status(result.status).json(result.payload);
    } catch (err) {
      console.error('trackStoreAnalytics failed:', err);
      res.status(500).json({ error: 'Unable to record analytics event' });
    }
  }
);

export {
  billingSeedPlans,
  billingStartTrial,
  billingInitiateCheckout,
  billingVerifyPayment,
  billingManageSubscription,
  billingManageStaff,
  billingAdminAction,
  flutterwaveWebhook,
  billingLifecycleCron,
} from './billing/endpoints.js';

export { verifyStoreCustomDomain } from './domains.js';


