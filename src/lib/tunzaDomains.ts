import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

export type CustomDomainCheckStatus =
  | 'verified'
  | 'pending_verification'
  | 'not_configured';

export interface CustomDomainCheckResult {
  status: CustomDomainCheckStatus;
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

export const DEFAULT_CUSTOM_DOMAIN_CNAME_TARGET = 'cname.tunza.shop';

export async function verifyStoreCustomDomainRemote(input: {
  storeId: string;
  domain: string;
  verificationToken?: string;
}): Promise<CustomDomainCheckResult> {
  const fn = httpsCallable<
    { storeId: string; domain: string },
    CustomDomainCheckResult
  >(functions, 'verifyStoreCustomDomain');

  try {
    const res = await fn({
      storeId: input.storeId,
      domain: input.domain,
    });
    return res.data;
  } catch (err) {
    const errObj = err as { code?: string; message?: string };
    const code = String(errObj?.code ?? '').toLowerCase();
    const message = String(errObj?.message ?? '');

    if (
      code.includes('unimplemented') ||
      code.includes('unavailable') ||
      (code.includes('not-found') && !message.toLowerCase().includes('store')) ||
      message.toLowerCase().includes('failed to fetch') ||
      message.toLowerCase().includes('network error') ||
      message.toLowerCase().includes('cors') ||
      code === 'functions/internal'
    ) {
      return {
        status: 'not_configured',
        verified: false,
        edgeRoutingConfigured: false,
        domain: input.domain,
        cnameTarget: DEFAULT_CUSTOM_DOMAIN_CNAME_TARGET,
        txtHost: `_tunza-verify.${input.domain}`,
        txtValue: input.verificationToken || '',
        cnameMatched: false,
        txtMatched: false,
        observedCname: [],
        checkedAtMs: Date.now(),
        message:
          'Custom domain verification and edge routing are not configured on the backend yet. Deploy Cloud Functions and point your hosting edge router before verifying.',
      };
    }

    throw err;
  }
}
