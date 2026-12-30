"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { guarded } from "@/lib/action";
import { requireAdmin } from "@/lib/auth";
import { flash } from "@/lib/flash";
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

const WINDOW_CLOSED =
  "Meta only allows messages within 24 hours of the customer's last message. Copy the link and send it from the app.";
const NO_FILE = "Upload a file or paste a link first.";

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
export const createQuoteAction = guarded(async (form: FormData) => {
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
  await flash("Quote saved. Check it, then send the payment link.");
  redirect(page(order.id, "quote"));
});

/** Edit the quote. The amount is locked while an unpaid link is out (the link is for the old amount). */
export const saveQuote = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id } });
  if (order.paymentStatus === "PAID") throw new Error("This order is already paid, so the quote can't change.");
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
  await flash("Quote saved.");
  redirect(page(id, "quote"));
});

/** Makes the Cashfree link for the quoted amount and sends it in the chat. */
export const sendQuoteLink = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (order.paymentStatus === "PAID") throw new Error("This order is already paid.");
  if (!replyWindowOpen(order.contact)) throw new Error(WINDOW_CLOSED);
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
  await flash("Payment link sent in the chat.");
  redirect(page(id, "quote"));
});

export const sendFormAction = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const result = await sendFormLink(id, { source: "ADMIN" });
  if (result !== "sent") throw new Error(WINDOW_CLOSED);
  await flash("Form link sent.");
  redirect(page(id, "details"));
});

export const detailsDoneAction = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  await markDetailsComplete(id);
  await flash("Details marked complete: the delivery clock has started.");
  redirect(page(id, "details"));
});

/** A new proof version: an uploaded file or a pasted link, sent now or saved to send yourself. */
export const addProofAction = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const file = parseUploads(form.get("file"))[0];
  const link = String(form.get("link") ?? "").trim();
  const url = file?.url ?? (/^https:\/\/\S+$/.test(link) ? link : "");
  if (!url) throw new Error(NO_FILE);
  const note = z.string().trim().max(500).parse(form.get("note") ?? "");
  const proof = await addProof(id, { url, note });
  if (form.get("send") !== "on") {
    await flash("New version added. Copy its link to send it yourself.");
    redirect(page(id, "proofs"));
  }
  // The version is saved by now, so a closed window goes on the flash: the page still has to move on.
  const result = await sendProof(proof.id);
  if (result === "sent") await flash("New version added and the approval link sent.");
  else await flash(WINDOW_CLOSED, "error");
  redirect(page(id, "proofs"));
});

export const sendProofAction = guarded(async (form: FormData) => {
  await requireAdmin();
  const proof = await db.proof.findUniqueOrThrow({ where: { id: String(form.get("proofId")) } });
  const result = await sendProof(proof.id);
  if (result !== "sent") throw new Error(WINDOW_CLOSED);
  await flash("Approval link sent.");
  redirect(page(proof.orderId, "proofs"));
});

/** Delivery: "send" sends the file and marks it delivered; "mark" only marks it (you sent it some other way). */
export const deliverAction = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const file = parseUploads(form.get("file"))[0];
  const link = String(form.get("link") ?? "").trim();
  const url = file?.url ?? (/^https:\/\/\S+$/.test(link) ? link : null);
  const send = form.get("mode") === "send";
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (send && !url && !order.finalUrl) throw new Error(NO_FILE);
  if (send && !replyWindowOpen(order.contact)) throw new Error(WINDOW_CLOSED);
  await deliverOrder(id, { url, size: file?.size, send });
  await flash(send ? "Final file sent and the order marked delivered." : "Marked delivered.");
  redirect(page(id, "delivery"));
});

export const saveDeliveryDays = guarded(async (form: FormData) => {
  await requireAdmin();
  const days = z.coerce.number().int().min(1, "At least 1 day").max(60).parse(form.get("deliveryDays"));
  await setSetting("deliveryDays", days);
  await flash("Delivery time saved.");
  redirect("/settings");
});
