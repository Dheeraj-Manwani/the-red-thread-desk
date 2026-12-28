import { randomBytes } from "node:crypto";
import type { Order, Proof } from "@/generated/prisma/client";
import { getAccount } from "@/lib/account";
import { safely } from "@/lib/attribution";
import { fileSendKind, getClient } from "@/lib/channels";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enroll } from "@/lib/followups";
import { formatDay } from "@/lib/format";
import { displayName, notifyAbout, replyWindowOpen } from "@/lib/inbox";
import { withLock } from "@/lib/locks";
import { formUrl, orderLabel, statusMessages } from "@/lib/orders";
import { getSetting } from "@/lib/settings";
import { absoluteUrl, isStoredUrl, MB, putFile, storageMode, type StoredFile } from "@/lib/storage";
import { whatsapp } from "@/lib/whatsapp";

/**
 * Custom orders after payment: the details form, the delivery clock, proofs and delivery.
 *
 * Dates (event, due) are calendar dates in India stored as midnight UTC. The delivery clock starts when the details
 * are complete: due = that day + N business days, Sundays off (N from Settings, or set per order).
 */

const DAY = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

/** Guests need the invite ahead of the event: less than this between delivery and the event is a rush. */
export const GUEST_NOTICE_DAYS = 7;

const newToken = () => randomBytes(12).toString("base64url");

/** Today's date in India, stored the same way as event and due dates. */
export function istToday(at = new Date()) {
  const ist = new Date(at.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** `n` business days after `from` (Sundays off). The start day itself doesn't count. */
export function addBusinessDays(from: Date, n: number) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0) left--;
  }
  return d;
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / DAY);
}

export async function deliveryDaysFor(order: Pick<Order, "deliveryDays">) {
  return order.deliveryDays ?? (await getSetting("deliveryDays"));
}

export type Track = {
  key: "waiting_details" | "on_track" | "at_risk" | "overdue" | "delivered";
  label: string;
  tone: "green" | "amber" | "red" | "grey";
};

/** On track / at risk / overdue, for paid orders. Null for unpaid or cancelled orders. */
export function trackOf(
  o: Pick<Order, "stage" | "paymentStatus" | "dueAt" | "deliveredAt" | "eventDate">,
  now = new Date(),
): Track | null {
  if (o.stage === "CANCELLED") return null;
  if (o.stage === "DELIVERED" || o.deliveredAt) return { key: "delivered", label: "Delivered", tone: "green" };
  if (o.paymentStatus !== "PAID") return null;
  if (!o.dueAt) return { key: "waiting_details", label: "Waiting for details", tone: "grey" };
  const left = daysBetween(istToday(now), o.dueAt);
  if (left < 0) return { key: "overdue", label: `Overdue by ${-left} day${left === -1 ? "" : "s"}`, tone: "red" };
  if (o.eventDate && o.eventDate <= o.dueAt) {
    return { key: "at_risk", label: `Due ${formatDay(o.dueAt)}, event ${formatDay(o.eventDate)}`, tone: "red" };
  }
  if (left <= 1) return { key: "at_risk", label: left === 0 ? "Due today" : "Due tomorrow", tone: "amber" };
  return { key: "on_track", label: `Due ${formatDay(o.dueAt)}`, tone: "green" };
}

export type Rush = { readyBy: Date; daysBefore: number; tooLate: boolean; message: string };

/**
 * Rush: at the normal pace the invite would be ready less than a week before the event. Before the details are in
 * this counts from today (the best case: details arrive today); after, from the due date.
 */
export function rushFor(
  o: Pick<Order, "eventDate" | "dueAt" | "stage" | "deliveredAt">,
  deliveryDays: number,
  now = new Date(),
): Rush | null {
  if (!o.eventDate || o.deliveredAt || o.stage === "DELIVERED" || o.stage === "CANCELLED") return null;
  const today = istToday(now);
  if (o.eventDate < today) return null;
  const readyBy = o.dueAt ?? addBusinessDays(today, deliveryDays);
  const daysBefore = daysBetween(readyBy, o.eventDate);
  if (daysBefore >= GUEST_NOTICE_DAYS) return null;
  const tooLate = daysBefore <= 0;
  const pace = o.dueAt ? "It's due" : `At the normal pace (${deliveryDays} business days after the details) it would be ready`;
  const message = tooLate
    ? `${pace} ${formatDay(readyBy)}, but the event is ${formatDay(o.eventDate)}. Charge for rush or say no.`
    : `${pace} ${formatDay(readyBy)}, only ${daysBefore} day${daysBefore === 1 ? "" : "s"} before the event (${formatDay(o.eventDate)}). Guests get little notice: consider charging for rush.`;
  return { readyBy, daysBefore, tooLate, message };
}

/** The person's event date, on every chat of theirs (Instagram, WhatsApp...), plus any answers to keep. */
export async function setPersonEventDate(contactId: string, eventDate: Date | null, fields: Record<string, string> = {}) {
  const c = await db.contact.findUnique({ where: { id: contactId } });
  if (!c) return;
  const extra = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
  if (Object.keys(extra).length) {
    await db.contact.update({
      where: { id: c.id },
      data: { fields: { ...((c.fields ?? {}) as Record<string, string>), ...extra } },
    });
  }
  if (!eventDate) return;
  await db.contact.updateMany({ where: c.personId ? { personId: c.personId } : { id: c.id }, data: { eventDate } });
}

// ---------- Details form ----------

/** The order's details form link, made once. Safe if two calls race: the first token wins. */
export async function ensureFormToken(orderId: string) {
  await db.order.updateMany({ where: { id: orderId, formToken: null }, data: { formToken: newToken() } });
  return db.order.findUniqueOrThrow({ where: { id: orderId } });
}

/**
 * Sends the form link if Meta allows a message now. `afterPayment` uses the "thank you, confirmed" wording.
 * Returns "sent", or "window_closed" when the 24-hour window is shut (send it yourself from the order).
 */
export async function sendFormLink(orderId: string, { afterPayment = false, source = "BOT" as "BOT" | "ADMIN" } = {}) {
  const order = await ensureFormToken(orderId);
  const contact = await db.contact.findUniqueOrThrow({ where: { id: order.contactId } });
  if (contact.channel === "YOUTUBE" || contact.optedOut || !replyWindowOpen(contact)) return "window_closed" as const;
  const text = (afterPayment ? statusMessages.paid_form : statusMessages.details)
    .replace("{order}", orderLabel(order))
    .replace("{form}", formUrl(order));
  const client = await getClient(contact.channel);
  await client.sendMessage(contact.dmId ?? contact.externalId, text, undefined, source);
  await db.order.update({ where: { id: orderId }, data: { formSentAt: new Date() } });
  return "sent" as const;
}

/** Paid (Cashfree or by hand): make the form link and start the "details not filled" reminders. */
export async function afterPaid(orderId: string, { sendForm }: { sendForm: boolean }) {
  const order = await ensureFormToken(orderId);
  await safely("enroll details", () => enroll(order.contactId, "DETAILS_PENDING", { orderId }));
  if (!sendForm || order.detailsAt || order.formSentAt) return "not_sent" as const;
  return sendFormLink(orderId, { afterPayment: true });
}

export const LANGUAGES = [
  "English",
  "Hindi",
  "Marathi",
  "Gujarati",
  "Punjabi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Urdu",
  "Other (say in notes)",
];

/** What the form asks. Keys match the answers flows collect, so both land in the same place. */
export const FORM_FIELDS = [
  "couple_names",
  "family_names",
  "venue",
  "maps_link",
  "ceremonies",
  "language",
  "music",
  "notes",
] as const;
export type DetailsInput = Partial<Record<(typeof FORM_FIELDS)[number], string>> & { event_date: string };

const ddmmyyyy = (d: Date) =>
  `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

/** Form sent: save the answers and photos, and start the delivery clock (first time only). */
export async function saveDetailsForm(token: string, input: DetailsInput, files: StoredFile[], now = new Date()) {
  return withLock(`order-form:${token}`, async () => {
    const order = await db.order.findUnique({ where: { formToken: token }, include: { contact: true } });
    if (!order || order.stage === "CANCELLED") throw new Error("This form link is no longer valid.");
    if (order.stage === "DELIVERED") throw new Error("This invite has been delivered, so the details can't change here.");
    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(input.event_date) ? new Date(`${input.event_date}T00:00:00Z`) : null;
    if (!eventDate || Number.isNaN(eventDate.getTime())) throw new Error("Pick the event date.");

    const answers: Record<string, string> = {};
    for (const key of FORM_FIELDS) {
      const value = input[key]?.trim();
      if (value) answers[key] = value.slice(0, 2000);
    }
    answers.event_date = ddmmyyyy(eventDate);
    const first = !order.detailsAt;
    const dueAt = order.dueAt ?? addBusinessDays(istToday(now), await deliveryDaysFor(order));
    await db.$transaction([
      db.order.update({
        where: { id: order.id },
        data: {
          details: { ...((order.details ?? {}) as Record<string, string>), ...answers },
          eventDate,
          detailsAt: order.detailsAt ?? now,
          dueAt,
          ...(order.stage === "PAID" || order.stage === "DETAILS" ? { stage: "IN_PROGRESS" as const } : {}),
        },
      }),
      db.orderFile.createMany({
        data: files
          .filter((f) => isStoredUrl(f.url))
          .map((f) => ({ orderId: order.id, url: f.url, name: f.name.slice(0, 200), contentType: f.contentType, size: f.size })),
      }),
    ]);
    await setPersonEventDate(order.contactId, eventDate, {
      event_date: answers.event_date,
      ...(answers.couple_names ? { couple_names: answers.couple_names } : {}),
    });

    const label = orderLabel(order);
    const who = answers.couple_names ?? displayName(order.contact);
    if (first) {
      await db.task.create({
        data: {
          contactId: order.contactId,
          orderId: order.id,
          text: `Details are in for ${label} (${who}): start the design. Due ${formatDay(dueAt)}.`,
        },
      });
    }
    await safely("notify details", () =>
      notifyAbout(order.contact, first ? `Details in: ${label}` : `Details updated: ${label}`, `${who} · due ${formatDay(dueAt)}`),
    );
    return { first, dueAt };
  });
}

/** They sent the details in chat instead: start the delivery clock by hand. */
export async function markDetailsComplete(orderId: string, now = new Date()) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.detailsAt) return order;
  return db.order.update({
    where: { id: orderId },
    data: {
      detailsAt: now,
      dueAt: order.dueAt ?? addBusinessDays(istToday(now), await deliveryDaysFor(order)),
      ...(order.stage === "PAID" || order.stage === "DETAILS" ? { stage: "IN_PROGRESS" as const } : {}),
    },
  });
}

// ---------- Photos sent in chat (#23: Instagram and Messenger links expire) ----------

const CDN = /^https:\/\/\S+\.(fbcdn|cdninstagram)\.|lookaside/;

/** Copies chat photos (WhatsApp media, Instagram / Messenger CDN links) in an answer to storage, once each. */
export async function copyChatPhotos(orderId: string, value: string) {
  if (!storageMode()) return 0;
  const refs = value
    .split("\n")
    .map((u) => u.trim())
    .filter((u) => u.startsWith("wa-media:") || CDN.test(u));
  let copied = 0;
  for (const ref of refs) {
    const name = ref.slice(0, 200);
    if (await db.orderFile.findFirst({ where: { orderId, name, source: "chat" } })) continue;
    let res: Response;
    let type: string | null = null;
    if (ref.startsWith("wa-media:")) {
      const account = await getAccount("WHATSAPP");
      const info = await whatsapp.mediaInfo(account.accessToken, ref.slice(9));
      type = info.mime_type;
      res = await fetch(info.url, { headers: { Authorization: `Bearer ${account.accessToken}` }, cache: "no-store" });
    } else {
      res = await fetch(ref, { cache: "no-store" });
    }
    if (!res.ok) continue;
    const contentType = (type ?? res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > 15 * MB) continue;
    const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
    const stored = await putFile("photo", `chat-photo.${ext}`, body, contentType);
    await db.orderFile.create({
      data: { orderId, url: stored.url, name, contentType, size: stored.size, source: "chat" },
    });
    copied++;
  }
  return copied;
}

// ---------- Proofs ----------

export const proofUrl = (p: Pick<Proof, "token">) => `${env().APP_URL.replace(/\/$/, "")}/p/${p.token}`;

/** Next version (v1, v2...). Locked so two quick clicks can't both become v2. */
export function addProof(orderId: string, input: { url: string; note?: string | null }) {
  return withLock(`proof:${orderId}`, async () => {
    const last = await db.proof.findFirst({ where: { orderId }, orderBy: { version: "desc" } });
    return db.proof.create({
      data: { orderId, version: (last?.version ?? 0) + 1, url: input.url, note: input.note || null, token: newToken() },
    });
  });
}

/** Messages the approval link. Returns "window_closed" if Meta doesn't allow a message now. */
export async function sendProof(proofId: string, source: "BOT" | "ADMIN" = "ADMIN") {
  const proof = await db.proof.findUniqueOrThrow({ where: { id: proofId }, include: { order: { include: { contact: true } } } });
  const c = proof.order.contact;
  if (c.channel === "YOUTUBE" || c.optedOut || !replyWindowOpen(c)) return "window_closed" as const;
  const text = [
    `Your invite preview (version ${proof.version}) is ready 💌`,
    proof.note ? `What's new: ${proof.note}` : "",
    `Have a look and tap Approve, or tell us what to change:\n${proofUrl(proof)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const client = await getClient(c.channel);
  await client.sendMessage(c.dmId ?? c.externalId, text, undefined, source);
  await db.proof.update({ where: { id: proofId }, data: { sentAt: new Date() } });
  return "sent" as const;
}

export type ProofReply = "approved" | "changes" | "already" | "superseded";

/** The customer's answer on /p/<token>. Only the newest version can be answered, and only once. */
export function respondToProof(token: string, decision: "approve" | "changes", comment: string, now = new Date()) {
  return withLock(`proof-reply:${token}`, async (): Promise<ProofReply> => {
    const proof = await db.proof.findUnique({ where: { token }, include: { order: { include: { contact: true } } } });
    if (!proof || proof.order.stage === "CANCELLED") throw new Error("This preview link is no longer valid.");
    const latest = await db.proof.findFirst({ where: { orderId: proof.orderId }, orderBy: { version: "desc" } });
    if (latest && latest.id !== proof.id) return "superseded";
    if (proof.status !== "SENT") return "already";
    const note = comment.trim().slice(0, 2000);
    if (decision === "changes" && !note) throw new Error("Tell us what to change.");
    await db.proof.update({
      where: { id: proof.id },
      data: { status: decision === "approve" ? "APPROVED" : "CHANGES", comment: note || null, respondedAt: now },
    });
    const { order } = proof;
    const label = `${orderLabel(order)} v${proof.version}`;
    const who = ((order.details ?? {}) as Record<string, string>).couple_names ?? displayName(order.contact);
    await db.task.create({
      data: {
        contactId: order.contactId,
        orderId: order.id,
        text:
          decision === "approve"
            ? `${who} approved ${label}. Send the final file from the order's Delivery tab.`
            : `${who} asked for changes on ${label}: “${note}”. Make them and send a new version.`,
      },
    });
    await safely("notify proof", () =>
      notifyAbout(order.contact, decision === "approve" ? `Approved: ${label}` : `Changes asked: ${label}`, note || who, {
        urgent: true,
      }),
    );
    return decision === "approve" ? "approved" : "changes";
  });
}

// ---------- Delivery ----------

/**
 * Sends the final file (WhatsApp: the file itself when it's one we stored; otherwise the link) and marks the order
 * delivered. `send: false` only marks it delivered (you sent it some other way).
 */
export async function deliverOrder(orderId: string, input: { url: string | null; size?: number | null; send: boolean }) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { contact: true } });
  const url = input.url || order.finalUrl;
  if (input.send) {
    if (!url) throw new Error("Add the final file or a link first.");
    const c = order.contact;
    if (c.channel === "YOUTUBE" || !replyWindowOpen(c)) {
      throw new Error("Meta only allows messages within 24 hours of the customer's last message. Send it from the app, then mark it delivered.");
    }
    const client = await getClient(order.channel);
    await client.sendFile(
      c.dmId ?? c.externalId,
      absoluteUrl(url),
      `Here's your invite! 💌 Thank you for choosing Red Thread. (${orderLabel(order)})`,
      { as: isStoredUrl(url) ? fileSendKind(url, input.size) : "link", source: "ADMIN" },
    );
  }
  // Phase 13 hooks in here: the review request and referral code start after delivery.
  return db.order.update({
    where: { id: orderId },
    data: { finalUrl: url ?? null, deliveredAt: order.deliveredAt ?? new Date(), stage: "DELIVERED" },
  });
}
