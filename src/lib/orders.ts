import type { Contact, Order, OrderStage, Prisma } from "@/generated/prisma/client";
import { creditFor, safely } from "@/lib/attribution";
import { enroll } from "@/lib/followups";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { copyChatPhotos, setPersonEventDate } from "@/lib/fulfilment";
import { createPaymentLink } from "@/lib/cashfree";
import { linkByPhone } from "@/lib/people";
import { normalizePhone } from "@/lib/whatsapp";

export const stageLabels: Record<OrderStage, string> = {
  LEAD: "Lead",
  PAYMENT_SENT: "Payment sent",
  PAID: "Paid",
  DETAILS: "Details",
  IN_PROGRESS: "In progress",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
export const STAGES = Object.keys(stageLabels) as OrderStage[];

/** Ready-made status messages for the order page (plan: "Your invite is ready" / "Edits done"). */
export const statusMessages: Record<string, string> = {
  paid: "Payment received, thank you! 🎉 Your order {order} is confirmed. We'll ask for a few details next.",
  /** Sent by itself after payment: {form} is the order's details form. */
  paid_form:
    "Payment received, thank you! 🎉 Your order {order} is confirmed.\n\nTo start on your invite, please fill in a few details here (about 5 minutes, photos welcome):\n{form}",
  details: "Could you fill in the invite details here? Names, date, venue and photos, about 5 minutes:\n{form}",
  ready: "Your invite is ready! 💌 Have a look: ",
  edits: "Edits done ✅ Have another look and tell us if anything else should change.",
};

export const orderLabel = (o: Pick<Order, "number">) => `RT-${1000 + o.number}`;

/** The public details form for this order (made when it's paid; see fulfilment.ts). */
export const formUrl = (o: Pick<Order, "formToken">) =>
  o.formToken ? `${env().APP_URL.replace(/\/$/, "")}/f/${o.formToken}` : "";

const fieldsOf = (c: Contact) => (c.fields ?? {}) as Record<string, string>;

/** The number to give Cashfree, which won't make a link without one. Indian numbers go without the 91. */
export function paymentPhone(contact: Pick<Contact, "fields" | "phone">) {
  const digits = normalizePhone((contact.fields as Record<string, string> | null)?.phone) ?? contact.phone;
  if (!digits) return undefined;
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : `+${digits}`;
}

/** Saves a number typed next to a "send link" button (nothing typed: the contact as it was). */
export async function withTypedPhone(contact: Contact, raw: FormDataEntryValue | null) {
  const typed = String(raw ?? "").trim();
  if (!typed) return contact;
  const digits = normalizePhone(typed);
  if (!digits) throw new Error("Enter their 10-digit mobile number.");
  const updated = await db.contact.update({
    where: { id: contact.id },
    data: { phone: digits, fields: { ...fieldsOf(contact), phone: digits } },
  });
  await safely("link by phone", () => linkByPhone(contact.id));
  return updated;
}

type NewOrder = {
  contact: Contact;
  title: string;
  amountInr: number;
  packageId?: string;
  designId?: string;
  flowRunId?: string;
  /** Custom quote: what's included. */
  scope?: string | null;
  eventDate?: Date | null;
};

/** A custom quote: an order at the Lead stage, no payment link yet. Credited to what brought them, like any order. */
export async function createQuote(input: NewOrder) {
  const credit = await safely("order credit", () => creditFor(input.contact));
  const order = await db.order.create({
    data: {
      touchId: credit?.touchId,
      postId: credit?.postId,
      channel: input.contact.channel,
      contactId: input.contact.id,
      title: input.title,
      amountInr: input.amountInr,
      packageId: input.packageId,
      designId: input.designId,
      flowRunId: input.flowRunId,
      scope: input.scope || null,
      eventDate: input.eventDate ?? input.contact.eventDate ?? null,
      stage: "LEAD",
    },
  });
  if (input.eventDate) await setPersonEventDate(input.contact.id, input.eventDate);
  return order;
}

/** Makes a Cashfree link for the order's amount and starts the "not paid" follow-ups. */
export async function attachPaymentLink(order: Order, contact: Contact) {
  const f = fieldsOf(contact);
  const phone = paymentPhone(contact);
  if (!phone) throw new Error("Cashfree needs their mobile number before it can make a payment link.");
  const link = await createPaymentLink({
    amountInr: order.amountInr,
    description: `${order.title} · Red Thread · ${orderLabel(order)}`,
    // A second link for the same order needs its own ID (Cashfree wants them unique).
    linkId: order.paymentLinkId ? `${order.id}-${Date.now().toString(36)}` : order.id,
    customer: { phone, name: f.couple_names || contact.name || undefined, email: f.email },
    notes: { order: orderLabel(order), contact: contact.id },
  });
  const withLink = await db.order.update({
    where: { id: order.id },
    data: { paymentLinkId: link.link_id, paymentLinkUrl: link.link_url, paymentStatus: "UNPAID", stage: "PAYMENT_SENT" },
  });
  // Follow up if they don't pay (stops by itself once they do).
  await safely("enroll payment", () => enroll(contact.id, "PAYMENT_PENDING", { orderId: withLink.id }));
  return withLink;
}

/** Creates the order and its Cashfree link. Nothing is kept if Cashfree refuses. */
export async function createOrderWithLink(input: NewOrder) {
  const order = await createQuote(input);
  try {
    return await attachPaymentLink(order, input.contact);
  } catch (error) {
    await db.order.delete({ where: { id: order.id } });
    throw error;
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Best-effort: 14/02/2027, 14-2-27, 2027-02-14, 14 Feb 2027. Day first, as written in India. */
export function parseEventDate(text: string): Date | null {
  const t = text.trim().toLowerCase();
  let d: number, m: number, y: number;
  let match = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{2,4})$/))) {
    [d, m, y] = [Number(match[1]), MONTHS.indexOf(match[2]) + 1, Number(match[3])];
  } else return null;
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 ? date : null;
}

/** Saves one intake answer on the order; event_date also fills Order.eventDate. */
export async function saveOrderDetail(orderId: string, field: string, value: string) {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return;
  const details = { ...((order.details ?? {}) as Record<string, string>), [field]: value };
  const data: Prisma.OrderUpdateInput = { details };
  if (field === "event_date") data.eventDate = parseEventDate(value);
  if (order.stage === "PAID") data.stage = "DETAILS";
  await db.order.update({ where: { id: orderId }, data });
  if (data.eventDate) await setPersonEventDate(order.contactId, data.eventDate as Date);
  // Instagram and Messenger photo links expire: keep a copy (#23).
  await safely("copy chat photos", () => copyChatPhotos(orderId, value));
}
