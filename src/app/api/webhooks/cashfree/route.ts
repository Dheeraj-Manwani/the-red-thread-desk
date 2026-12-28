import type { NextRequest } from "next/server";
import { validCashfreeSignature, type CashfreeWebhook } from "@/lib/cashfree";
import { saveAndProcess } from "@/lib/webhooks";

export const maxDuration = 60;

/** Cashfree webhook: payment link paid / expired / cancelled. Signed with CASHFREE_SECRET_KEY. */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  const headers = request.headers;
  if (!validCashfreeSignature(raw, headers.get("x-webhook-timestamp"), headers.get("x-webhook-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let body: CashfreeWebhook;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  if (body.type !== "PAYMENT_LINK_EVENT" || !body.data) return new Response("OK");

  // No event ID is sent. The same news can arrive twice (retries, dashboard webhook and the link's own notify_url).
  const { link_id, link_status, order } = body.data;
  const dedupeKey = `cf:${link_id}:${link_status}:${order?.transaction_id ?? ""}`;
  await saveAndProcess("cashfree", [{ dedupeKey, stored: { kind: "cashfree", event: body } }]);
  return new Response("OK");
}
