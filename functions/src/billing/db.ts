import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

export const DATABASE_ID = 'ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed';
export const ADMIN_BOOTSTRAPPED_EMAIL = 'kbd.btw1@gmail.com';

export const adminApp = getApps().length > 0 ? getApp() : initializeApp();
export const db = getFirestore(adminApp, DATABASE_ID);
export const adminAuth = getAuth(adminApp);

export interface AuthIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export function requireAuth(auth: { uid: string; token: Record<string, unknown> } | undefined): AuthIdentity {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const email = typeof auth.token?.email === 'string' ? auth.token.email.trim().toLowerCase() : '';
  const emailVerified = auth.token?.email_verified === true;
  return { uid: auth.uid, email, emailVerified };
}

export async function assertAdmin(
  auth: { uid: string; token: Record<string, unknown> } | undefined
): Promise<AuthIdentity> {
  const identity = requireAuth(auth);
  if (!identity.emailVerified) {
    throw new HttpsError('permission-denied', 'Verified email required for admin billing operations.');
  }
  if (identity.email === ADMIN_BOOTSTRAPPED_EMAIL) {
    return identity;
  }
  const adminSnap = await db.doc(`admins/${identity.uid}`).get();
  if (!adminSnap.exists) {
    throw new HttpsError('permission-denied', 'Administrator privileges are required.');
  }
  return identity;
}

export async function enforceRateLimit(
  bucketId: string,
  maxHits: number,
  windowMs: number
): Promise<void> {
  const safeId = bucketId.replace(/[^a-zA-Z0-9_:-]/g, '_').slice(0, 120);
  const ref = db.doc(`rateLimits/${safeId}`);
  const nowMs = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.set(ref, {
        hits: 1,
        windowStartMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    const windowStartMs = Number(snap.get('windowStartMs') ?? 0);
    const hits = Number(snap.get('hits') ?? 0);

    if (nowMs - windowStartMs >= windowMs) {
      tx.set(ref, {
        hits: 1,
        windowStartMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    if (hits >= maxHits) {
      throw new HttpsError(
        'resource-exhausted',
        'Too many billing requests in a short time. Please wait a moment and try again.'
      );
    }

    tx.update(ref, {
      hits: hits + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

export function safeId(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(value)) {
    throw new HttpsError('invalid-argument', 'Invalid resource identifier.');
  }
  return value;
}
