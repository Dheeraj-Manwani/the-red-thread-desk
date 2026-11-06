import type { Contact, Order, SequenceStart, SequenceStep, WaTemplate } from "@/generated/prisma/client";
import { getAccount } from "@/lib/account";
import { bodyText, variableCount } from "@/lib/broadcasts";
import { getClient } from "@/lib/channels";
import { db } from "@/lib/db";
import { displayName, inHandoff, recordMessage, replyWindowOpen } from "@/lib/inbox";
import { LockTimeout, withLock } from "@/lib/locks";
import { formUrl, orderLabel } from "@/lib/orders";
import { whatsapp } from "@/lib/whatsapp";

/**
 * Follow-ups: timed messages for people who went quiet.
 *
 * Someone is enrolled when an automation or flow starts for them (INTERESTED), when they get a payment link
 * (PAYMENT_PENDING), or when they pay and the details form isn't filled yet (DETAILS_PENDING). Each step waits its
 * hours, then:
 *  - inside the 24-hour window: the bot sends the step's text;
 *  - outside it, on WhatsApp: the step's approved template (marketing templates only with offers opt-in);
 *  - otherwise: a task for you on Today, because Meta doesn't allow the message.
 * The sequence stops when they pay, order, reply to a follow-up, opt out, are marked lost, or you take over.
 * Stop rules are checked right before each step, so nothing needs to watch for those events.
 */

export const startLabels: Record<SequenceStart, string> = {
  INTERESTED: "Interested, no order yet",
  PAYMENT_PENDING: "Payment link not paid",
  DETAILS_PENDING: "Paid, details form not filled",
};

export const stopLabels: Record<string, string> = {
  paid: "paid",
  ordered: "ordered",
  replied: "replied to a follow-up",
  opted_out: "sent STOP",
  lost: "marked lost",
  you_took_over: "you took over",
  cancelled: "order cancelled",
  details_done: "filled in the details",
  delivered: "order delivered",
  turned_off: "sequence turned off",
  stopped_by_you: "stopped by you",
  no_channel: "can't be messaged",
};

/** Steps a sequence can have (the editor shows this many rows). */
export const MAX_SEQUENCE_STEPS = 6;

/** Don't interrupt a live chat: a step due while they wrote in the last half hour waits an hour. */
const ACTIVE_CHAT_MS = 30 * 60_000;
const POSTPONE_MS = 60 * 60_000;

/** The sequences the app starts with: switched off until you turn them on. */
const DEFAULTS: { startsOn: SequenceStart; name: string; steps: { delayHours: number; text: string }[] }[] = [
  {
    startsOn: "INTERESTED",
    name: "Interested, no order yet",
    steps: [
      { delayHours: 2, text: "Hi {name}! Did you get a chance to look at the designs? Happy to answer any questions 😊" },
      {
        delayHours: 18,
        text: "Just checking in, {name}: would you like the prices for a custom invite? Reply here and I'll share them 💌",
      },
      { delayHours: 52, text: "Hi {name}, still planning your invite? Tell us the date and we'll suggest a few designs." },
    ],
  },
  {
    startsOn: "PAYMENT_PENDING",
    name: "Payment link not paid",
    steps: [
      { delayHours: 3, text: "Hi {name}, your payment link for {order} ({amount}) is here whenever you're ready: {link} Any questions about the design?" },
      { delayHours: 18, text: "A gentle reminder, {name}: {order} is reserved for you. Pay here: {link}" },
      { delayHours: 117, text: "Hi {name}, the payment link for {order} expires soon. Shall we keep your slot? {link}" },
    ],
  },
  {
    startsOn: "DETAILS_PENDING",
    name: "Paid, details form not filled",
    steps: [
      {
        delayHours: 24,
        text: "Hi {name}! To start on your invite we just need a few details (about 5 minutes): {form}",
      },
      {
        delayHours: 48,
        text: "A gentle reminder, {name}: we start designing {order} as soon as the details are in 💌 {form}",
      },
    ],
  },
];

export async function ensureDefaultSequences() {
  for (const d of DEFAULTS) {
    if (await db.sequence.count({ where: { startsOn: d.startsOn } })) continue;
    await db.sequence.create({
      data: {
        name: d.name,
        startsOn: d.startsOn,
        active: false,
        steps: { create: d.steps.map((s, i) => ({ ...s, position: i, templateParams: [] })) },
      },
    });
  }
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function fillIn(text: string, contact: Contact, order: Order | null) {
  const first = (contact.name ?? contact.username ?? "").split(" ")[0] || "there";
  return text
    .replaceAll("{name}", first)
    .replaceAll("{order}", order ? orderLabel(order) : "your order")
    .replaceAll("{amount}", order ? rupees(order.amountInr) : "")
    .replaceAll("{link}", order?.razorpayLinkUrl ?? "")
    .replaceAll("{form}", order ? formUrl(order) : "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Starts the active sequence for this event, unless they're already in it (or can't be followed up). */
export async function enroll(contactId: string, startsOn: SequenceStart, opts: { orderId?: string } = {}) {
  const sequence = await db.sequence.findFirst({
    where: { startsOn, active: true },
    orderBy: { createdAt: "asc" },
    include: { steps: { orderBy: { position: "asc" }, take: 1 } },
  });
  if (!sequence || sequence.steps.length === 0) return null;
  return withLock(`enroll:${sequence.id}:${contactId}`, async () => {
    const contact = await db.contact.findUnique({ where: { id: contactId } });
    if (!contact || contact.channel === "YOUTUBE" || contact.optedOut || contact.lostAt) return null;
    const existing = await db.enrollment.findFirst({ where: { sequenceId: sequence.id, contactId, status: "ACTIVE" } });
    if (existing) {
      // A newer payment link replaces the one being followed up.
      if (opts.orderId && existing.orderId !== opts.orderId) {
        return db.enrollment.update({ where: { id: existing.id }, data: { orderId: opts.orderId } });
      }
      return existing;
    }
    // Got a payment link: the "interested" follow-ups have done their job.
    if (startsOn === "PAYMENT_PENDING") {
      await db.enrollment.updateMany({
        where: { contactId, status: "ACTIVE", sequence: { startsOn: "INTERESTED" } },
        data: { status: "STOPPED", stopReason: "ordered", nextAt: null },
      });
    }
    return db.enrollment.create({
      data: {
        sequenceId: sequence.id,
        contactId,
        orderId: opts.orderId,
        nextAt: new Date(Date.now() + sequence.steps[0].delayHours * 3_600_000),
      },
    });
  });
}

/** Stops every active follow-up for this contact (you pressed Stop, or marked them lost). */
export function stopFollowUps(contactId: string, reason: string) {
  return db.enrollment.updateMany({
    where: { contactId, status: "ACTIVE" },
    data: { status: "STOPPED", stopReason: reason, nextAt: null },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

function load(id: string) {
  return db.enrollment.findUnique({
    where: { id },
    include: {
      sequence: { include: { steps: { orderBy: { position: "asc" }, include: { template: true } } } },
      contact: true,
      order: true,
    },
  });
}

async function whyStop(e: Loaded, now: Date): Promise<string | null> {
  const c = e.contact;
  if (!e.sequence.active) return "turned_off";
  if (c.optedOut) return "opted_out";
  if (c.lostAt) return "lost";
  if (inHandoff(c, now)) return "you_took_over";
  // A reply ("will send tomorrow") doesn't fill the form, so details reminders don't stop on replies.
  const replied = e.lastSentAt && c.lastInboundAt && c.lastInboundAt > e.lastSentAt;
  if (replied && e.sequence.startsOn !== "DETAILS_PENDING") return "replied";
  if (e.sequence.startsOn === "DETAILS_PENDING") {
    if (!e.order || e.order.stage === "CANCELLED") return "cancelled";
    if (e.order.stage === "DELIVERED") return "delivered";
    if (e.order.detailsAt) return "details_done";
  } else if (e.sequence.startsOn === "INTERESTED") {
    const ordered = await db.order.findFirst({ where: { contactId: c.id, createdAt: { gte: e.startedAt } } });
    if (ordered) return "ordered";
  } else {
    if (!e.order) return "cancelled";
    if (e.order.paymentStatus === "PAID") return "paid";
    if (e.order.paymentStatus === "CANCELLED" || e.order.stage === "CANCELLED") return "cancelled";
  }
  return null;
}

/** Template the step may use for this contact right now, or null. */
function usableTemplate(step: SequenceStep & { template: WaTemplate | null }, contact: Contact) {
  const t = step.template;
  if (contact.channel !== "WHATSAPP" || !t || t.status !== "APPROVED") return null;
  if (t.category === "MARKETING" && !contact.marketingOptInAt) return null;
  return t;
}

async function sendTemplate(contact: Contact, template: WaTemplate, params: string[]) {
  const account = await getAccount("WHATSAPP");
  const res = await whatsapp.sendTemplate(account.accessToken, account.externalId, contact.externalId, template.name, template.language, params);
  const mid = res.messages?.[0]?.id;
  const body = bodyText(template.components).replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
  await recordMessage({ channel: "WHATSAPP", contactId: contact.id, direction: "OUT", source: "BOT", text: `[${template.name}] ${body}`, mid }).catch(
    () => {},
  );
}

/** Runs one due step. Called under the enrollment's lock. */
async function runStep(id: string, now = new Date()) {
  const e = await load(id);
  if (!e || e.status !== "ACTIVE" || !e.nextAt || e.nextAt > now) return "not_due";

  const stop = await whyStop(e, now);
  if (stop) {
    await db.enrollment.update({ where: { id }, data: { status: "STOPPED", stopReason: stop, nextAt: null } });
    return `stopped:${stop}`;
  }
  const step = e.sequence.steps[e.nextStep];
  if (!step) {
    await db.enrollment.update({ where: { id }, data: { status: "DONE", nextAt: null } });
    return "done";
  }
  const c = e.contact;
  if (c.snoozedUntil && c.snoozedUntil > now) {
    await db.enrollment.update({ where: { id }, data: { nextAt: c.snoozedUntil } });
    return "snoozed";
  }
  if (c.lastInboundAt && now.getTime() - c.lastInboundAt.getTime() < ACTIVE_CHAT_MS) {
    await db.enrollment.update({ where: { id }, data: { nextAt: new Date(now.getTime() + POSTPONE_MS) } });
    return "chatting";
  }

  const text = fillIn(step.text, c, e.order);
  let outcome: "sent" | "template" | "task";
  const template = usableTemplate(step, c);
  if (replyWindowOpen(c, now) && text) {
    const client = await getClient(c.channel);
    await client.sendMessage(c.dmId ?? c.externalId, text);
    outcome = "sent";
  } else if (template) {
    const params = Array.from({ length: variableCount(template.components) }, (_, i) =>
      fillIn(step.templateParams[i] ?? (i === 0 ? "{name}" : "-"), c, e.order) || "-",
    );
    await sendTemplate(c, template, params);
    outcome = "template";
  } else {
    await db.task.create({
      data: {
        contactId: c.id,
        enrollmentId: e.id,
        text: `Follow up with ${displayName(c)} (${e.sequence.name}, step ${e.nextStep + 1}). The 24-hour window is closed, so the bot couldn't send: “${text}”`,
      },
    });
    outcome = "task";
  }

  const next = e.sequence.steps[e.nextStep + 1];
  await db.enrollment.update({
    where: { id },
    data: {
      nextStep: e.nextStep + 1,
      ...(outcome !== "task" ? { lastSentAt: now } : {}),
      nextAt: next ? new Date(now.getTime() + next.delayHours * 3_600_000) : null,
      status: next ? "ACTIVE" : "DONE",
    },
  });
  return outcome;
}

/** A step that couldn't be sent becomes a task for you, and the sequence moves on (no endless retries). */
async function failStep(id: string, error: unknown) {
  const e = await load(id);
  if (!e || e.status !== "ACTIVE") return;
  const reason = (error instanceof Error ? error.message : String(error)).slice(0, 200);
  await db.task.create({
    data: {
      contactId: e.contactId,
      enrollmentId: e.id,
      text: `Follow up with ${displayName(e.contact)} (${e.sequence.name}, step ${e.nextStep + 1}). Sending failed: ${reason}`,
    },
  });
  const next = e.sequence.steps[e.nextStep + 1];
  await db.enrollment.update({
    where: { id },
    data: {
      nextStep: e.nextStep + 1,
      nextAt: next ? new Date(Date.now() + next.delayHours * 3_600_000) : null,
      status: next ? "ACTIVE" : "DONE",
    },
  });
}

/**
 * Every-minute cron: runs due steps until the time budget is spent. Each enrollment is locked while its step
 * runs, so overlapping cron runs never send a step twice.
 */
export async function processFollowUps(budgetMs = 45_000) {
  const started = Date.now();
  const due = await db.enrollment.findMany({
    where: { status: "ACTIVE", nextAt: { lte: new Date() } },
    orderBy: { nextAt: "asc" },
    take: 100,
    select: { id: true },
  });
  const counts: Record<string, number> = {};
  for (const { id } of due) {
    if (Date.now() - started > budgetMs) break;
    let result: string;
    try {
      // maxWaitMs 0: if another cron run holds this enrollment, it's handling the step; skip it here.
      result = await withLock(`enrollment:${id}`, () => runStep(id), { maxWaitMs: 0 });
    } catch (error) {
      if (error instanceof LockTimeout) {
        counts.busy = (counts.busy ?? 0) + 1;
        continue;
      }
      console.error("[followups] step failed", id, error);
      await failStep(id, error).catch((e) => console.error("[followups] could not record the failure", id, e));
      result = "error";
    }
    counts[result] = (counts[result] ?? 0) + 1;
  }
  return { due: due.length, ...counts };
}
