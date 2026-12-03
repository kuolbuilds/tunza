import { timingSafeEqual } from 'node:crypto';
import {
  BillingInterval,
  CountryCode,
  CurrencyCode,
  PaymentMethodId,
} from './types.js';

const FLW_BASE_URL = 'https://api.flutterwave.com/v3';

export interface FlutterwaveVerifiedTx {
  id: number;
  tx_ref: string;
  flw_ref: string;
  amount: number;
  charged_amount?: number;
  currency: string;
  status: string;
  payment_type?: string;
  processor_response?: string;
  created_at?: string;
  plan?: number | string | null;
  subscription_id?: number | string | null;
  card?: {
    first_6digits?: string;
    last_4digits?: string;
    issuer?: string;
    country?: string;
    type?: string;
    token?: string;
    expiry?: string;
  };
  customer?: {
    id?: number;
    name?: string;
    phone_number?: string;
    email?: string;
  };
  meta?: Record<string, unknown>;
}

function requireFlutterwaveSecret(): string {
  const secret = process.env.FLUTTERWAVE_SECRET_KEY?.trim() || '';
  if (!secret) {
    throw new Error(
      'FLUTTERWAVE_SECRET_KEY is not configured in Cloud Functions environment secrets.'
    );
  }
  return secret;
}

export function verifyFlutterwaveWebhookSignature(
  headerValue: string | string[] | undefined
): boolean {
  const expectedHash = process.env.FLUTTERWAVE_SECRET_HASH?.trim() || '';
  if (!expectedHash) {
    console.error('FLUTTERWAVE_SECRET_HASH is not set; rejecting webhook.');
    return false;
  }
  const incoming = Array.isArray(headerValue)
    ? String(headerValue[0] ?? '')
    : String(headerValue ?? '');
  if (!incoming) return false;

  const a = Buffer.from(incoming, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function mapMethodToFlutterwavePaymentOptions(
  country: CountryCode,
  method: PaymentMethodId
): string {
  if (method === 'card') return 'card';
  if (method === 'mpesa' || country === 'KE') return 'mpesa,card';
  if (country === 'UG') return 'mobilemoneyuganda';
  if (country === 'TZ') return 'mobilemoneytanzania';
  if (country === 'RW') return 'mobilemoneyrwanda';
  return 'card';
}

export async function createOrReuseFlutterwavePlan(params: {
  name: string;
  amount: number;
  currency: CurrencyCode;
  interval: BillingInterval;
}): Promise<string> {
  const secret = requireFlutterwaveSecret();
  const flwInterval = params.interval === 'yearly' ? 'yearly' : 'monthly';
  const response = await fetch(`${FLW_BASE_URL}/payment-plans`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amount,
      name: params.name,
      interval: flwInterval,
      currency: params.currency,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { id?: number | string };
  };

  if (!response.ok || payload.status !== 'success' || !payload.data?.id) {
    throw new Error(payload.message || 'Unable to create Flutterwave recurring plan.');
  }
  return String(payload.data.id);
}

export async function initiateFlutterwaveCheckout(params: {
  txRef: string;
  amount: number;
  currency: CurrencyCode;
  country: CountryCode;
  paymentMethod: PaymentMethodId;
  redirectUrl: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  title: string;
  description: string;
  paymentPlanId?: string;
  meta: Record<string, string>;
}): Promise<{ link: string }> {
  const secret = requireFlutterwaveSecret();
  const paymentOptions = mapMethodToFlutterwavePaymentOptions(
    params.country,
    params.paymentMethod
  );

  const body: Record<string, unknown> = {
    tx_ref: params.txRef,
    amount: params.amount,
    currency: params.currency,
    redirect_url: params.redirectUrl,
    payment_options: paymentOptions,
    customer: {
      email: params.customerEmail,
      name: params.customerName,
      ...(params.customerPhone ? { phonenumber: params.customerPhone } : {}),
    },
    customizations: {
      title: params.title,
      description: params.description,
    },
    meta: params.meta,
  };

  if (params.paymentPlanId) {
    body.payment_plan = params.paymentPlanId;
  }

  const response = await fetch(`${FLW_BASE_URL}/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { link?: string };
  };

  if (!response.ok || payload.status !== 'success' || !payload.data?.link) {
    throw new Error(
      payload.message || `Flutterwave checkout initialization failed (HTTP ${response.status}).`
    );
  }

  return { link: payload.data.link };
}

export async function verifyFlutterwaveTransaction(params: {
  transactionId?: string;
  txRef?: string;
}): Promise<FlutterwaveVerifiedTx> {
  const secret = requireFlutterwaveSecret();
  let url = '';
  if (params.transactionId && /^[0-9]+$/.test(params.transactionId)) {
    url = `${FLW_BASE_URL}/transactions/${encodeURIComponent(params.transactionId)}/verify`;
  } else if (params.txRef) {
    url = `${FLW_BASE_URL}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(params.txRef)}`;
  } else {
    throw new Error('Either transactionId or txRef is required to verify payment.');
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: FlutterwaveVerifiedTx;
  };

  if (!response.ok || payload.status !== 'success' || !payload.data) {
    throw new Error(
      payload.message || `Flutterwave transaction verification failed (HTTP ${response.status}).`
    );
  }

  return payload.data;
}

export async function cancelFlutterwaveSubscription(
  subscriptionId: string
): Promise<{ ok: boolean; message?: string }> {
  const secret = requireFlutterwaveSecret();
  const cleanId = encodeURIComponent(subscriptionId.trim());
  const response = await fetch(`${FLW_BASE_URL}/subscriptions/${cleanId}/cancel`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
  };

  if (!response.ok || payload.status !== 'success') {
    return {
      ok: false,
      message: payload.message || `Flutterwave cancel failed (HTTP ${response.status})`,
    };
  }
  return { ok: true, message: payload.message };
}

export async function refundFlutterwaveTransaction(params: {
  transactionId: string;
  amount?: number;
  comments?: string;
}): Promise<{ id?: string; status: string; amountRefunded?: number }> {
  const secret = requireFlutterwaveSecret();
  const cleanId = encodeURIComponent(params.transactionId.trim());
  const body: Record<string, unknown> = {};
  if (typeof params.amount === 'number' && params.amount > 0) {
    body.amount = params.amount;
  }
  if (params.comments) {
    body.comments = params.comments;
  }

  const response = await fetch(`${FLW_BASE_URL}/transactions/${cleanId}/refund`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { id?: number | string; status?: string; amount_refunded?: number };
  };

  if (!response.ok || payload.status !== 'success') {
    throw new Error(
      payload.message || `Flutterwave refund failed (HTTP ${response.status}).`
    );
  }

  return {
    id: payload.data?.id ? String(payload.data.id) : undefined,
    status: String(payload.data?.status ?? 'completed'),
    amountRefunded:
      typeof payload.data?.amount_refunded === 'number'
        ? payload.data.amount_refunded
        : params.amount,
  };
}
