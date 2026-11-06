import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addBusinessDays, istToday, rushFor, trackOf } from "@/lib/fulfilment";
import { REPLY_WINDOW_HOURS } from "@/lib/inbox";
import { leadsFor, recentlyInterested } from "@/lib/leads";
import { getSetting } from "@/lib/settings";

/** Windows closing within this many hours are listed (so you can still reply for free). */
export const CLOSING_HOURS = 3;
const UNPAID_AFTER_MS = 60 * 60_000;
const EVENTS_AHEAD_DAYS = 14;
/** Paid this long ago with no details yet: worth a nudge. */
const DETAILS_LATE_MS = 2 * 86_400_000;
/** Quotes for events further away than this can't be a rush. */
const RUSH_LOOKAHEAD_DAYS = 60;
const LIMIT = 20;

/**
 * Everything on the Today screen, and the counts for the morning push. Snoozed and lost people are left out
 * (except people who asked for you: they're always shown).
 */
export async function todayLists(now = new Date()) {
  const visible: Prisma.ContactWhereInput = {
    lostAt: null,
    OR: [{ snoozedUntil: null }, { snoozedUntil: { lt: now } }],
  };

  // Unread chats whose last message is theirs: nobody (bot or you) has answered yet.
  const unansweredIds = await db.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "Contact" c
    WHERE c."lastInboundAt" IS NOT NULL
      AND (c."lastReadAt" IS NULL OR c."lastInboundAt" > c."lastReadAt")
      AND c."handoffAskedAt" IS NULL
      AND c."lostAt" IS NULL
      AND (c."snoozedUntil" IS NULL OR c."snoozedUntil" < ${now})
      AND (SELECT m."direction" FROM "Message" m WHERE m."contactId" = c."id" ORDER BY m."createdAt" DESC LIMIT 1) = 'IN'
    ORDER BY c."lastInboundAt" ASC
    LIMIT ${LIMIT}`;

  const windowStart = new Date(now.getTime() - REPLY_WINDOW_HOURS * 3_600_000);
  const windowSoon = new Date(now.getTime() - (REPLY_WINDOW_HOURS - CLOSING_HOURS) * 3_600_000);

  const today = istToday(now);
  const [askedForYou, unanswered, closing, tasks, unpaid, eventsSoon, interestedIds, dueSoon, quotes, defaultDays] = await Promise.all([
    db.contact.findMany({ where: { handoffAskedAt: { not: null } }, orderBy: { handoffAskedAt: "asc" }, take: LIMIT }),
    db.contact.findMany({ where: { id: { in: unansweredIds.map((r) => r.id) } }, orderBy: { lastInboundAt: "asc" } }),
    db.contact.findMany({
      where: {
        ...visible,
        lastInboundAt: { gt: windowStart, lte: windowSoon },
        optedOut: false,
        channel: { not: "YOUTUBE" },
        handoffAskedAt: null,
      },
      orderBy: { lastInboundAt: "asc" },
      take: LIMIT,
    }),
    db.task.findMany({
      where: { doneAt: null, dueAt: { lte: now }, contact: visible },
      orderBy: { dueAt: "asc" },
      take: LIMIT,
      include: { contact: true },
    }),
    db.order.findMany({
      where: {
        stage: "PAYMENT_SENT",
        paymentStatus: { in: ["UNPAID", "EXPIRED"] },
        createdAt: { lt: new Date(now.getTime() - UNPAID_AFTER_MS) },
        contact: visible,
      },
      orderBy: { createdAt: "asc" },
      take: LIMIT,
      include: { contact: true },
    }),
    db.order.findMany({
      where: {
        eventDate: { gte: new Date(now.getTime() - 86_400_000), lte: new Date(now.getTime() + EVENTS_AHEAD_DAYS * 86_400_000) },
        stage: { notIn: ["DELIVERED", "CANCELLED", "LEAD"] },
      },
      orderBy: { eventDate: "asc" },
      take: LIMIT,
      include: { contact: true },
    }),
    recentlyInterested(now),
    // Custom orders: due by tomorrow (or late), or paid two days ago with no details yet.
    db.order.findMany({
      where: {
        paymentStatus: "PAID",
        stage: { notIn: ["DELIVERED", "CANCELLED"] },
        OR: [
          { dueAt: { lte: addBusinessDays(today, 1) } },
          { dueAt: null, detailsAt: null, paidAt: { lt: new Date(now.getTime() - DETAILS_LATE_MS) } },
        ],
      },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { paidAt: "asc" }],
      take: LIMIT,
      include: { contact: true },
    }),
    // Unpaid quotes with an event soon: candidates for a rush warning.
    db.order.findMany({
      where: {
        stage: { in: ["LEAD", "PAYMENT_SENT"] },
        paymentStatus: { not: "PAID" },
        eventDate: { gte: today, lte: new Date(today.getTime() + RUSH_LOOKAHEAD_DAYS * 86_400_000) },
        contact: visible,
      },
      orderBy: { eventDate: "asc" },
      take: 100,
      include: { contact: true },
    }),
    getSetting("deliveryDays"),
  ]);

  const ordersDue = dueSoon.map((order) => ({ order, track: trackOf(order, now) }));
  const rushQuotes = quotes
    .map((order) => ({ order, rush: rushFor(order, order.deliveryDays ?? defaultDays, now) }))
    .filter((q): q is { order: (typeof quotes)[number]; rush: NonNullable<typeof q.rush> } => q.rush !== null)
    .slice(0, LIMIT);

  // Hot leads: interested lately, not paid, not already listed above with something more urgent.
  const listed = new Set([...askedForYou, ...unanswered, ...closing].map((c) => c.id));
  const unpaidIds = new Set(unpaid.map((o) => o.contactId));
  const candidates = await db.contact.findMany({
    where: { ...visible, id: { in: interestedIds.filter((id) => !listed.has(id) && !unpaidIds.has(id)) }, channel: { not: "YOUTUBE" } },
  });
  const leads = await leadsFor(candidates, now);
  const hot = candidates
    .map((c) => ({ contact: c, lead: leads.get(c.id)! }))
    .filter((h) => h.lead.status === "HOT")
    .sort((a, b) => (b.lead.lastInterestAt?.getTime() ?? 0) - (a.lead.lastInterestAt?.getTime() ?? 0))
    .slice(0, LIMIT);

  return { askedForYou, unanswered, closing, tasks, ordersDue, rushQuotes, hot, unpaid, eventsSoon };
}

export type TodayLists = Awaited<ReturnType<typeof todayLists>>;

/** One line for the morning push, e.g. "2 asked for you · 5 hot leads · 3 links unpaid". */
export function todaySummary(t: TodayLists) {
  const parts = [
    [t.askedForYou.length + t.unanswered.length, "waiting for a reply", "waiting for a reply"],
    [t.closing.length, "window closing", "windows closing"],
    [t.tasks.length, "task for you", "tasks for you"],
    [t.ordersDue.length, "order due or waiting", "orders due or waiting"],
    [t.rushQuotes.length, "rush quote", "rush quotes"],
    [t.hot.length, "hot lead", "hot leads"],
    [t.unpaid.length, "payment link unpaid", "payment links unpaid"],
    [t.eventsSoon.length, "event in the next 2 weeks", "events in the next 2 weeks"],
  ] as const;
  const text = parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(" · ");
  return text || "Nothing waiting. A good day to post a new video.";
}
