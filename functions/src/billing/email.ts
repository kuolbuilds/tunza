import { FieldValue } from 'firebase-admin/firestore';
import { db } from './db.js';

export type BillingEmailEventType =
  | 'trial_started'
  | 'trial_ending_soon'
  | 'payment_successful'
  | 'payment_failed'
  | 'subscription_activated'
  | 'renewal_reminder'
  | 'subscription_canceled'
  | 'subscription_expired'
  | 'invoice_receipt';

export interface SendBillingEmailInput {
  dedupeKey: string;
  eventType: BillingEmailEventType;
  storeId: string;
  storeName: string;
  ownerUid: string;
  recipientEmail: string;
  subject: string;
  headline: string;
  summary: string;
  details: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailHtml(input: SendBillingEmailInput): string {
  const rows = input.details
    .map(
      (row) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">${escapeHtml(row.label)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111111;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join('');

  const cta = input.ctaUrl
    ? `<div style="margin-top:24px;">
        <a href="${escapeHtml(input.ctaUrl)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:12px 20px;border-radius:10px;">
          ${escapeHtml(input.ctaLabel || 'Open Billing Dashboard')}
        </a>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:18px;padding:32px;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6b7280;">Tunza.shop Billing</div>
      <h1 style="margin:12px 0 8px;font-size:22px;line-height:1.25;color:#111111;">${escapeHtml(input.headline)}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4b5563;">${escapeHtml(input.summary)}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        ${rows}
      </table>
      ${cta}
      <p style="margin:28px 0 0;font-size:11px;line-height:1.5;color:#9ca3af;">
        Store: ${escapeHtml(input.storeName)} &middot; Tunza.shop East Africa Merchant Billing
      </p>
    </div>
  </body>
</html>`;
}

export async function sendBillingEmailIdempotent(
  input: SendBillingEmailInput
): Promise<{ sent: boolean; deduplicated: boolean; provider: 'resend' | 'logged' }> {
  const safeKey = input.dedupeKey.replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 128);
  const emailRef = db.doc(`emailEvents/${safeKey}`);

  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(emailRef);
    if (snap.exists) {
      return false;
    }
    tx.set(emailRef, {
      id: safeKey,
      eventType: input.eventType,
      storeId: input.storeId,
      ownerUid: input.ownerUid,
      recipientEmail: input.recipientEmail,
      status: 'claimed',
      createdAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

  if (!claimed) {
    return { sent: false, deduplicated: true, provider: 'logged' };
  }

  const cleanRecipient = input.recipientEmail.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'Tunza.shop Billing <billing@tunza.shop>';

  let deliveryStatus: 'Sent' | 'Logged' = 'Logged';
  let providerId = '';
  let errorMessage = '';

  if (resendKey && cleanRecipient.includes('@')) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': safeKey,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [cleanRecipient],
          subject: input.subject,
          html: renderEmailHtml(input),
          text: `${input.headline}\n\n${input.summary}\n\n${input.details
            .map((d) => `${d.label}: ${d.value}`)
            .join('\n')}`,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
      if (response.ok) {
        deliveryStatus = 'Sent';
        providerId = String(payload.id ?? '');
      } else {
        errorMessage = String(payload.message ?? `Resend HTTP ${response.status}`);
        console.error('Resend API delivery failed:', errorMessage);
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Resend request error';
      console.error('Resend fetch threw:', errorMessage);
    }
  }

  await emailRef.set(
    {
      status: deliveryStatus === 'Sent' ? 'sent' : 'logged',
      providerId,
      errorMessage,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  // Also log a store billing notification record (best-effort) so owner sees notice in-app
  if (input.storeId && input.ownerUid && cleanRecipient) {
    const notifId = `bill_${safeKey}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    await db
      .doc(`stores/${input.storeId}/notifications/${notifId}`)
      .set(
        {
          id: notifId,
          storeId: input.storeId,
          ownerUid: input.ownerUid,
          recipientEmail: cleanRecipient.slice(0, 160),
          subject: input.subject.slice(0, 160),
          body: `${input.headline}: ${input.summary}`.slice(0, 1000),
          type: 'billing',
          status: deliveryStatus,
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch((err) => console.warn('Could not mirror billing email to store notifications:', err));
  }

  return {
    sent: deliveryStatus === 'Sent',
    deduplicated: false,
    provider: deliveryStatus === 'Sent' ? 'resend' : 'logged',
  };
}
