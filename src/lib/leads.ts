import type { Contact } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseEventDate } from "@/lib/orders";

/**
 * Lead status from simple, visible rules (no hidden scoring):
 *  - Lost: you marked them lost (cleared when they write again).
 *  - Customer: they've paid at least once.
 *  - Hot: showed buying interest in the last 3 days (an automation or flow started for them, they got a payment
 *    link, or they sent a code), or their event is within 60 days and they were active this week.
 *  - Warm: active (or interested) in the last 14 days.
 *  - Cold: everyone else.
 */
export type LeadStatus = "HOT" | "WARM" | "COLD" | "CUSTOMER" | "LOST";

export const leadLabels: Record<LeadStatus, string> = {
  HOT: "Hot",
  WARM: "Warm",
  COLD: "Cold",
  CUSTOMER: "Customer",
  LOST: "Lost",
};

export const leadTones = { HOT: "red", WARM: "amber", COLD: "grey", CUSTOMER: "green", LOST: "grey" } as const;

export const LOST_REASONS = {
  price: "Price too high",
  timing: "Date too close / not now",
  elsewhere: "Went with someone else",
  no_reply: "Stopped replying",
  other: "Other",
} as const;
export type LostReason = keyof typeof LOST_REASONS;

const DAY = 86_400_000;
const HOT_DAYS = 3;
const EVENT_SOON_DAYS = 60;
const ACTIVE_WEEK_DAYS = 7;
const WARM_DAYS = 14;

export type Lead = { status: LeadStatus; why: string; lastInterestAt: Date | null; eventDate: Date | null };

const ago = (d: Date, now: Date) => {
  const h = Math.round((now.getTime() - d.getTime()) / 3_600_000);
  return h < 24 ? `${Math.max(h, 1)} h ago` : `${Math.round(h / 24)} days ago`;
};
const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

type Contactish = Pick<Contact, "id" | "lostAt" | "lostReason" | "lastInboundAt" | "lastMessageAt" | "fields"> &
  Partial<Pick<Contact, "eventDate">>;

/** Status for many contacts at once (a few grouped queries, not one per contact). */
export async function leadsFor(contacts: Contactish[], now = new Date()): Promise<Map<string, Lead>> {
  const ids = contacts.map((c) => c.id);
  const result = new Map<string, Lead>();
  if (ids.length === 0) return result;

  const [runs, sessions, orders, codes, paid, events] = await Promise.all([
    db.flowRun.groupBy({ by: ["contactId"], where: { contactId: { in: ids } }, _max: { startedAt: true } }),
    db.linkSession.groupBy({ by: ["contactId"], where: { contactId: { in: ids } }, _max: { createdAt: true } }),
    db.order.groupBy({ by: ["contactId"], where: { contactId: { in: ids } }, _max: { createdAt: true } }),
    db.touch.groupBy({ by: ["contactId"], where: { contactId: { in: ids }, kind: "CODE" }, _max: { createdAt: true } }),
    db.order.groupBy({ by: ["contactId"], where: { contactId: { in: ids }, paymentStatus: "PAID" }, _count: { _all: true } }),
    db.order.groupBy({
      by: ["contactId"],
      where: { contactId: { in: ids }, eventDate: { gte: new Date(now.getTime() - DAY) } },
      _min: { eventDate: true },
    }),
  ]);
  const latest = new Map<string, Date>();
  const bump = (id: string, d: Date | null | undefined) => {
    if (d && (!latest.has(id) || d > latest.get(id)!)) latest.set(id, d);
  };
  for (const r of runs) bump(r.contactId, r._max.startedAt);
  for (const r of sessions) bump(r.contactId, r._max.createdAt);
  for (const r of orders) bump(r.contactId, r._max.createdAt);
  for (const r of codes) bump(r.contactId, r._max.createdAt);
  const paidBy = new Set(paid.filter((p) => p._count._all > 0).map((p) => p.contactId));
  const eventBy = new Map(events.map((e) => [e.contactId, e._min.eventDate]));

  for (const c of contacts) {
    const interest = latest.get(c.id) ?? null;
    const typed = (c.fields as Record<string, string> | null)?.event_date;
    const eventDate = eventBy.get(c.id) ?? c.eventDate ?? (typed ? parseEventDate(typed) : null);
    const active = c.lastInboundAt ?? c.lastMessageAt;
    const lead = (status: LeadStatus, why: string): Lead => ({ status, why, lastInterestAt: interest, eventDate });

    if (c.lostAt) {
      const reason = c.lostReason && c.lostReason in LOST_REASONS ? LOST_REASONS[c.lostReason as LostReason] : "no reason";
      result.set(c.id, lead("LOST", `You marked them lost (${reason.toLowerCase()}).`));
    } else if (paidBy.has(c.id)) {
      result.set(c.id, lead("CUSTOMER", "Has paid for an order."));
    } else if (interest && now.getTime() - interest.getTime() <= HOT_DAYS * DAY) {
      result.set(c.id, lead("HOT", `Showed buying interest ${ago(interest, now)} and hasn't paid.`));
    } else if (
      eventDate &&
      eventDate.getTime() - now.getTime() <= EVENT_SOON_DAYS * DAY &&
      eventDate.getTime() >= now.getTime() - DAY &&
      active &&
      now.getTime() - active.getTime() <= ACTIVE_WEEK_DAYS * DAY
    ) {
      result.set(c.id, lead("HOT", `Event on ${shortDate(eventDate)} and active ${ago(active, now)}.`));
    } else if ((active && now.getTime() - active.getTime() <= WARM_DAYS * DAY) || (interest && now.getTime() - interest.getTime() <= WARM_DAYS * DAY)) {
      const last = [active, interest].filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0];
      result.set(c.id, lead("WARM", `Active ${ago(last, now)}.`));
    } else {
      result.set(c.id, lead("COLD", active ? `Last active ${ago(active, now)}.` : "No recent activity."));
    }
  }
  return result;
}

/** Contacts with buying interest in the last 3 days: the candidates for "Hot leads". */
export async function recentlyInterested(now = new Date()) {
  const since = new Date(now.getTime() - HOT_DAYS * DAY);
  const [runs, sessions, orders, codes] = await Promise.all([
    db.flowRun.findMany({ where: { startedAt: { gte: since } }, select: { contactId: true }, distinct: ["contactId"] }),
    db.linkSession.findMany({ where: { createdAt: { gte: since } }, select: { contactId: true }, distinct: ["contactId"] }),
    db.order.findMany({ where: { createdAt: { gte: since } }, select: { contactId: true }, distinct: ["contactId"] }),
    db.touch.findMany({ where: { createdAt: { gte: since }, kind: "CODE" }, select: { contactId: true }, distinct: ["contactId"] }),
  ]);
  return [...new Set([...runs, ...sessions, ...orders, ...codes].map((r) => r.contactId))];
}
