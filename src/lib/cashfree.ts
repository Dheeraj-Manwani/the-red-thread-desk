import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/** Cashfree Payment Links. Docs: cashfree.com/docs/api-reference/payments/latest/payment-links */
const BASE = {
  sandbox: "https://sandbox.cashfree.com/pg",
  production: "https://api.cashfree.com/pg",
};
const API_VERSION = "2026-01-01";

export class CashfreeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "CashfreeError";
  }
}

export function cashfreeConfigured() {
  const e = env();
  return Boolean(e.CASHFREE_APP_ID && e.CASHFREE_SECRET_KEY);
}

export type PaymentLink = { link_id: string; link_url: string; link_status: string };

/** Cashfree's examples write times in India's offset rather than "Z". */
const indiaTime = (ms: number) => new Date(ms + 5.5 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, "+05:30");

export async function createPaymentLink(input: {
  amountInr: number;
  description: string;
  /** Becomes Cashfree's link_id: letters, digits, - and _ only, at most 50, never reused. */
  linkId: string;
  customer: { phone: string; name?: string; email?: string };
  expiresInDays?: number;
  notes?: Record<string, string>;
}): Promise<PaymentLink> {
  const { CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV, APP_URL } = env();
  if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) throw new Error("Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY.");
  if (!Number.isInteger(input.amountInr) || input.amountInr < 1) throw new Error("Amount must be at least ₹1.");

  const { phone, name, email } = input.customer;
  const appUrl = APP_URL.replace(/\/$/, "");
  const body = {
    link_id: input.linkId.slice(0, 50),
    link_amount: input.amountInr, // rupees
    link_currency: "INR",
    link_purpose: input.description.slice(0, 500),
    customer_details: { customer_phone: phone, ...(name ? { customer_name: name } : {}), ...(email ? { customer_email: email } : {}) },
    // We send the link in the DM ourselves.
    link_notify: { send_sms: false, send_email: false },
    link_auto_reminders: false,
    link_expiry_time: indiaTime(Date.now() + (input.expiresInDays ?? 7) * 86_400_000),
    link_notes: input.notes,
    // Cashfree only calls https addresses; the same events also come from the dashboard webhook.
    ...(appUrl.startsWith("https://") ? { link_meta: { notify_url: `${appUrl}/api/webhooks/cashfree` } } : {}),
  };
  const res = await fetch(`${BASE[CASHFREE_ENV]}/links`, {
    method: "POST",
    headers: {
      "x-client-id": CASHFREE_APP_ID,
      "x-client-secret": CASHFREE_SECRET_KEY,
      "x-api-version": API_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as PaymentLink & { message?: string };
  if (!res.ok || !json.link_url) throw new CashfreeError(json.message ?? `Cashfree ${res.status}`, res.status);
  return json;
}

/** x-webhook-signature = base64 HMAC-SHA256 of (x-webhook-timestamp + raw body), keyed with the secret key. */
export function validCashfreeSignature(raw: string, timestamp: string | null, signature: string | null) {
  const secret = env().CASHFREE_SECRET_KEY;
  if (!secret || !timestamp || !signature) return false;
  const expected = createHmac("sha256", secret).update(timestamp + raw).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The parts of a PAYMENT_LINK_EVENT webhook we use. */
export type CashfreeWebhook = {
  type: string;
  data?: {
    link_id?: string;
    /** PAID, PARTIALLY_PAID, EXPIRED or CANCELLED */
    link_status?: string;
    /** null when the link expired or was cancelled */
    order?: { transaction_id?: number | string; transaction_status?: string } | null;
  };
};
