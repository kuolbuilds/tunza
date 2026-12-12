import { resolve4, resolveCname, resolveTxt } from 'node:dns/promises';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, enforceRateLimit, requireAuth, safeId } from './billing/db.js';

const FUNCTION_OPTIONS = {
  region: 'us-central1',
  cors: true,
};

const VALID_DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export type DomainVerificationResultStatus =
  | 'verified'
  | 'pending_verification'
  | 'not_configured';

export interface VerifyCustomDomainResponse {
  status: DomainVerificationResultStatus;
  verified: boolean;
  edgeRoutingConfigured: boolean;
  domain: string;
  cnameTarget: string;
  txtHost: string;
  txtValue: string;
  cnameMatched: boolean;
  txtMatched: boolean;
  observedCname: string[];
  checkedAtMs: number;
  message: string;
}

function normalizeDomain(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

function isValidCustomDomain(domain: string): boolean {
  if (!domain || domain.length > 120 || !VALID_DOMAIN_RE.test(domain)) {
    return false;
  }
  if (
    domain === 'tunza.shop' ||
    domain.endsWith('.tunza.shop') ||
    domain === 'localhost' ||
    domain.endsWith('.localhost')
  ) {
    return false;
  }
  const tld = domain.split('.').pop() ?? '';
  return /^[a-z]{2,24}$/.test(tld);
}

export const verifyStoreCustomDomain = onCall(FUNCTION_OPTIONS, async (request) => {
  const identity = requireAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const storeId = safeId(data.storeId);

  await enforceRateLimit(`domain_verify:${identity.uid}`, 12, 60_000);

  const storeRef = db.doc(`stores/${storeId}`);
  const storeSnap = await storeRef.get();
  if (!storeSnap.exists) {
    throw new HttpsError('not-found', 'Store not found.');
  }

  if (String(storeSnap.get('ownerUid') ?? '') !== identity.uid) {
    throw new HttpsError('permission-denied', 'Only the store owner can verify a custom domain.');
  }

  if (String(storeSnap.get('status') ?? '') === 'Suspended') {
    throw new HttpsError('failed-precondition', 'Suspended stores cannot verify custom domains.');
  }

  const nowMs = Date.now();

  const requestedDomain = normalizeDomain(data.domain ?? storeSnap.get('customDomain'));
  if (!isValidCustomDomain(requestedDomain)) {
    throw new HttpsError('invalid-argument', 'Enter a valid custom domain hostname.');
  }

  const existingMappingRef = db.doc(`customDomains/${requestedDomain}`);
  const existingMappingSnap = await existingMappingRef.get();
  if (
    existingMappingSnap.exists &&
    String(existingMappingSnap.get('storeId') ?? '') !== storeId
  ) {
    throw new HttpsError(
      'already-exists',
      'This domain is already connected to another store.'
    );
  }

  const verificationToken = String(storeSnap.get('customDomainVerificationToken') ?? '').trim();
  if (!verificationToken || verificationToken.length < 12) {
    throw new HttpsError(
      'failed-precondition',
      'Save your domain configuration first to generate a verification token.'
    );
  }

  const cnameTarget = (process.env.CUSTOM_DOMAIN_CNAME_TARGET || 'cname.tunza.shop')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  const txtHost = `_tunza-verify.${requestedDomain}`;
  const edgeRoutingConfigured = process.env.CUSTOM_DOMAIN_EDGE_READY === 'true';

  let observedCname: string[] = [];
  let cnameMatched = false;
  let txtMatched = false;
  let lookupNotes: string[] = [];

  try {
    const cnames = await resolveCname(requestedDomain);
    observedCname = cnames.map((c) => c.trim().toLowerCase().replace(/\.+$/, ''));
    cnameMatched = observedCname.includes(cnameTarget);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    // Check flattened CNAME A records only if edge target resolves to matching IPs
    if (code === 'ENODATA' || code === 'ENOTFOUND') {
      try {
        const [domainIps, targetIps] = await Promise.all([
          resolve4(requestedDomain),
          resolve4(cnameTarget),
        ]);
        const targetSet = new Set(targetIps);
        if (domainIps.some((ip) => targetSet.has(ip))) {
          cnameMatched = true;
        }
      } catch {
        // Ignore fallback miss; keep cnameMatched false
      }
    }
    if (!cnameMatched) {
      lookupNotes.push(`CNAME record for ${requestedDomain} does not point to ${cnameTarget} yet.`);
    }
  }

  try {
    const txtRecords = await resolveTxt(txtHost);
    const flattened = txtRecords.map((chunks) => chunks.join('').trim());
    txtMatched = flattened.includes(verificationToken);
    if (!txtMatched) {
      lookupNotes.push(`TXT record at ${txtHost} was found, but the verification token did not match.`);
    }
  } catch {
    lookupNotes.push(`TXT record at ${txtHost} was not found.`);
  }

  const dnsVerified = cnameMatched && txtMatched;

  if (!dnsVerified) {
    const message =
      lookupNotes[0] ||
      'DNS records have not propagated yet. Confirm both records below and check again.';

    if (
      existingMappingSnap.exists &&
      String(existingMappingSnap.get('storeId') ?? '') === storeId
    ) {
      await existingMappingRef.delete();
    }

    await storeRef.update({
      customDomain: requestedDomain,
      customDomainStatus: 'pending_verification',
      customDomainLastCheckedAtMs: nowMs,
      customDomainVerificationError: message.slice(0, 240),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const response: VerifyCustomDomainResponse = {
      status: 'pending_verification',
      verified: false,
      edgeRoutingConfigured,
      domain: requestedDomain,
      cnameTarget,
      txtHost,
      txtValue: verificationToken,
      cnameMatched,
      txtMatched,
      observedCname,
      checkedAtMs: nowMs,
      message,
    };
    return response;
  }

  if (!edgeRoutingConfigured) {
    const message =
      'DNS records matched, but custom domain edge hosting is not configured on the server yet.';

    await storeRef.update({
      customDomain: requestedDomain,
      customDomainStatus: 'pending_verification',
      customDomainLastCheckedAtMs: nowMs,
      customDomainVerificationError: message.slice(0, 240),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const response: VerifyCustomDomainResponse = {
      status: 'not_configured',
      verified: false,
      edgeRoutingConfigured: false,
      domain: requestedDomain,
      cnameTarget,
      txtHost,
      txtValue: verificationToken,
      cnameMatched: true,
      txtMatched: true,
      observedCname,
      checkedAtMs: nowMs,
      message,
    };
    return response;
  }

  const batch = db.batch();
  batch.set(existingMappingRef, {
    domain: requestedDomain,
    storeId,
    ownerUid: identity.uid,
    verified: true,
    verifiedAtMs: nowMs,
    createdAt: existingMappingSnap.exists
      ? existingMappingSnap.get('createdAt') || FieldValue.serverTimestamp()
      : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.update(storeRef, {
    customDomain: requestedDomain,
    customDomainStatus: 'verified',
    customDomainLastCheckedAtMs: nowMs,
    customDomainVerificationError: '',
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  const response: VerifyCustomDomainResponse = {
    status: 'verified',
    verified: true,
    edgeRoutingConfigured: true,
    domain: requestedDomain,
    cnameTarget,
    txtHost,
    txtValue: verificationToken,
    cnameMatched: true,
    txtMatched: true,
    observedCname,
    checkedAtMs: nowMs,
    message: `${requestedDomain} is verified and connected to your store.`,
  };
  return response;
});
