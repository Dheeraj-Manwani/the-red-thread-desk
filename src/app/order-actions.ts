"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getClient } from "@/lib/channels";
import { db } from "@/lib/db";
import {
  addProof,
  deliverOrder,
  markDetailsComplete,
  sendFormLink,
  sendProof,
  setPersonEventDate,
} from "@/lib/fulfilment";
import { replyWindowOpen } from "@/lib/inbox";
import { attachPaymentLink, createQuote, orderLabel, withTypedPhone } from "@/lib/orders";
import { setSetting } from "@/lib/settings";
import { parseUploads } from "@/lib/storage";

/** Phase 12: quotes, the details form, proofs and delivery, from the order page. */

const page = (id: string, tab: string, extra = "") => `/orders/${id}?tab=${tab}${extra ? `&${extra}` : ""}`;

const dateOrNull = (raw: FormDataEntryValue | null) => {
  const v = String(raw ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
};

const quoteSchema = z.object({
  title: z.string().trim().min(1, "Say what the quote is for").max(80),
  amountInr: z.coerce.number().int().min(1, "Amount must be at least ₹1").max(10_00_000),
  scope: z.string().trim().max(1000),
  deliveryDays: z.union([z.literal(""), z.coerce.number().int().min(1).max(60)]),
});

/** From the inbox: a custom quote (Lead stage, no payment link yet). */
export async function createQuoteAction(form: FormData) {
  await requireAdmin();
  const contact = await db.contact.findUniqueOrThrow({ where: { id: String(form.get("contactId")) } });
  const q = quoteSchema.parse({
    title: form.get("title"),
    amountInr: form.get("amountInr"),
    scope: form.get("scope") ?? "",
    deliveryDays: "",
  });
  const order = await createQuote({
    contact,
    title: q.title,
    amountInr: q.amountInr,
    scope: q.scope,
    eventDate: dateOrNull(form.get("eventDate")),
  });
  redirect(page(order.id, "quote", "quoted=1"));
}

/** Edit the quote. The amount is locked while an unpaid link is out (the link is for the old amount). */
export async function saveQuote(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id } });
  if (order.paymentStatus === "PAID") redirect(page(id, "quote"));
  const linkOut = Boolean(order.paymentLinkId) && order.paymentStatus === "UNPAID";
  const q = quoteSchema.parse({
    title: form.get("title"),
    amountInr: linkOut ? order.amountInr : form.get("amountInr"),
    scope: form.get("scope") ?? "",
    deliveryDays: form.get("deliveryDays") ?? "",
  });
  const eventDate = dateOrNull(form.get("eventDate"));
  await db.order.update({
    where: { id },
    data: {
      title: q.title,
      amountInr: q.amountInr,
      scope: q.scope || null,
      deliveryDays: q.deliveryDays === "" ? null : q.deliveryDays,
      eventDate,
    },
  });
  if (eventDate) await setPersonEventDate(order.contactId, eventDate);
  redirect(page(id, "quote", "saved=1"));
}

/** Makes the Cashfree link for the quoted amount and sends it in the chat. */
export async function sendQuoteLink(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (order.paymentStatus === "PAID") redirect(page(id, "quote"));
  if (!replyWindowOpen(order.contact)) redirect(page(id, "quote", "error=window"));
  const withLink = await attachPaymentLink(order, await withTypedPhone(order.contact, form.get("phone")));
  const client = await getClient(order.channel);
  await client.sendMessage(
    order.contact.dmId ?? order.contact.externalId,
    [
      `Here's your secure payment link for ${withLink.title} (₹${withLink.amountInr.toLocaleString("en-IN")}):`,
      withLink.scope ? `Includes: ${withLink.scope}` : "",
      withLink.paymentLinkUrl ?? "",
      `Order ${orderLabel(withLink)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    undefined,
    "ADMIN",
  );
  redirect(page(id, "quote", "linkSent=1"));
}

export async function sendFormAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const result = await sendFormLink(id, { source: "ADMIN" });
  redirect(page(id, "details", result === "sent" ? "formSent=1" : "error=window"));
}

export async function detailsDoneAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  await markDetailsComplete(id);
  redirect(page(id, "details", "clock=1"));
}

/** A new proof version: an uploaded file or a pasted link, sent now or saved to send yourself. */
export async function addProofAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const file = parseUploads(form.get("file"))[0];
  const link = String(form.get("link") ?? "").trim();
  const url = file?.url ?? (/^https:\/\/\S+$/.test(link) ? link : "");
  if (!url) redirect(page(id, "proofs", "error=nofile"));
  const note = z.string().trim().max(500).parse(form.get("note") ?? "");
  const proof = await addProof(id, { url, note });
  if (form.get("send") !== "on") redirect(page(id, "proofs", `proof=saved`));
  const result = await sendProof(proof.id);
  redirect(page(id, "proofs", result === "sent" ? "proof=sent" : "error=window"));
}

export async function sendProofAction(form: FormData) {
  await requireAdmin();
  const proof = await db.proof.findUniqueOrThrow({ where: { id: String(form.get("proofId")) } });
  const result = await sendProof(proof.id);
  redirect(page(proof.orderId, "proofs", result === "sent" ? "proof=sent" : "error=window"));
}

/** Delivery: "send" sends the file and marks it delivered; "mark" only marks it (you sent it some other way). */
export async function deliverAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const file = parseUploads(form.get("file"))[0];
  const link = String(form.get("link") ?? "").trim();
  const url = file?.url ?? (/^https:\/\/\S+$/.test(link) ? link : null);
  const send = form.get("mode") === "send";
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (send && !url && !order.finalUrl) redirect(page(id, "delivery", "error=nofile"));
  if (send && !replyWindowOpen(order.contact)) redirect(page(id, "delivery", "error=window"));
  await deliverOrder(id, { url, size: file?.size, send });
  redirect(page(id, "delivery", send ? "delivered=sent" : "delivered=marked"));
}

export async function saveDeliveryDays(form: FormData) {
  await requireAdmin();
  const days = z.coerce.number().int().min(1, "At least 1 day").max(60).parse(form.get("deliveryDays"));
  await setSetting("deliveryDays", days);
  redirect("/settings?saved=delivery");
}
