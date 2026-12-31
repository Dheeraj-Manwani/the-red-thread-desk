import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { connection } from "next/server";
import { LinkSpinner } from "@/components/pending";
import { Card, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { monthLabel, nextMonths } from "@/lib/format";
import { istToday } from "@/lib/fulfilment";
import { displayName } from "@/lib/inbox";
import { orderLabel } from "@/lib/orders";

type SearchParams = Promise<{ m?: string }>;

type Entry = { kind: "event" | "due"; href: string; text: string; tone: string };

const DAY = 86_400_000;
const key = (d: Date) => d.toISOString().slice(0, 10);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Monday on or before the 1st, to Sunday on or after the last day: whole weeks. */
function gridFor(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  const start = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY);
  const end = new Date(last.getTime() + ((7 - last.getUTCDay()) % 7) * DAY);
  const days: Date[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) days.push(new Date(t));
  return { start, end, days, monthIndex: m - 1 };
}

const tones = {
  event: "bg-red-50 text-accent-strong border-red-200",
  due: "bg-amber-50 text-amber-900 border-amber-200",
  overdue: "bg-red-100 text-accent-strong border-red-300 font-medium",
  delivered: "bg-green-50 text-green-800 border-green-200 line-through decoration-green-700/40",
};

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { m } = await searchParams;
  const thisMonth = nextMonths(1)[0];
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : thisMonth;
  const { start, end, days, monthIndex } = gridFor(month);
  const today = istToday();
  const until = new Date(end.getTime() + DAY);

  const [orders, leads] = await Promise.all([
    db.order.findMany({
      where: {
        stage: { not: "CANCELLED" },
        OR: [{ eventDate: { gte: start, lt: until } }, { dueAt: { gte: start, lt: until } }],
      },
      include: { contact: true },
    }),
    // Leads with an event date who haven't paid: weddings that may still order. One per person.
    db.$queryRaw<{ day: Date; people: number }[]>`
      SELECT c."eventDate" AS day, COUNT(DISTINCT COALESCE(c."personId", c."id"))::int AS people
      FROM "Contact" c
      WHERE c."eventDate" >= ${start} AND c."eventDate" < ${until}
        AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."contactId" = c."id" AND o."paymentStatus" = 'PAID')
        AND NOT EXISTS (
          SELECT 1 FROM "Contact" c2 JOIN "Order" o2 ON o2."contactId" = c2."id"
          WHERE c."personId" IS NOT NULL AND c2."personId" = c."personId" AND o2."paymentStatus" = 'PAID'
        )
      GROUP BY c."eventDate"`,
  ]);

  const byDay = new Map<string, Entry[]>();
  const add = (d: Date, e: Entry) => byDay.set(key(d), [...(byDay.get(key(d)) ?? []), e]);
  for (const o of orders) {
    const who = ((o.details ?? {}) as Record<string, string>).couple_names ?? displayName(o.contact);
    if (o.eventDate && o.eventDate >= start && o.eventDate < until) {
      add(o.eventDate, { kind: "event", href: `/orders/${o.id}`, text: `🎉 ${who}`, tone: tones.event });
    }
    if (o.dueAt && o.dueAt >= start && o.dueAt < until) {
      const done = o.stage === "DELIVERED";
      const late = !done && o.dueAt < today;
      add(o.dueAt, {
        kind: "due",
        href: `/orders/${o.id}?tab=${done ? "delivery" : "proofs"}`,
        text: `📦 ${orderLabel(o)} due`,
        tone: done ? tones.delivered : late ? tones.overdue : tones.due,
      });
    }
  }
  const leadsBy = new Map(leads.map((l) => [key(l.day), l.people]));

  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const dueIn = (week: Date[]) => week.reduce((n, d) => n + (byDay.get(key(d)) ?? []).filter((e) => e.kind === "due").length, 0);
  const inMonth = days.filter((d) => d.getUTCMonth() === monthIndex);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/calendar?m=${shiftMonth(month, -1)}`} aria-label="Previous month" title="Previous month" className={`${secondaryButtonClass} w-10 px-0`}>
          <LinkSpinner>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </LinkSpinner>
        </Link>
        <h2 className="min-w-44 text-center text-lg font-semibold">{monthLabel(month)}</h2>
        <Link href={`/calendar?m=${shiftMonth(month, 1)}`} aria-label="Next month" title="Next month" className={`${secondaryButtonClass} w-10 px-0`}>
          <LinkSpinner>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </LinkSpinner>
        </Link>
        {month !== thisMonth && (
          <Link href="/calendar" className={`relative ${secondaryButtonClass}`}>
            Back to this month
            <LinkSpinner />
          </Link>
        )}
        <p className="ml-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
          <span>🎉 The event</span>
          <span>📦 Invite due</span>
          <span>+2 leads: 2 people with an event that day who haven&apos;t ordered</span>
        </p>
      </div>

      {/* Phones: a list of the days that have something. */}
      <Card className="space-y-4 md:hidden">
        {inMonth.filter((d) => byDay.has(key(d)) || leadsBy.has(key(d))).length === 0 && (
          <p className="text-sm text-neutral-600">No events or deliveries this month.</p>
        )}
        {inMonth
          .filter((d) => byDay.has(key(d)) || leadsBy.has(key(d)))
          .map((d) => (
            <div key={key(d)} className="space-y-1">
              <p className={`text-sm font-semibold ${key(d) === key(today) ? "text-accent" : "text-neutral-500"}`}>
                {WEEKDAYS[(d.getUTCDay() + 6) % 7]} {d.getUTCDate()}
              </p>
              {(byDay.get(key(d)) ?? []).map((e) => (
                <Link key={e.href + e.kind} href={e.href} className={`block rounded-lg border px-3 py-2 text-sm ${e.tone}`}>
                  {e.text}
                </Link>
              ))}
              {leadsBy.get(key(d)) && <p className="text-xs text-neutral-500">+{leadsBy.get(key(d))} leads</p>}
            </div>
          ))}
      </Card>

      {/* Wider screens: the month grid, with the deliveries due each week on the right. */}
      <div className="hidden overflow-hidden rounded-xl border border-neutral-200 bg-surface md:block">
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_4.5rem] border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-500">
          {WEEKDAYS.map((w) => (
            <div key={w} className={`px-2 py-1.5 ${w === "Sun" ? "text-neutral-400" : ""}`}>
              {w}
            </div>
          ))}
          <div className="px-2 py-1.5 text-right">Due</div>
        </div>
        {weeks.map((week) => {
          const due = dueIn(week);
          return (
            <div key={key(week[0])} className="grid grid-cols-[repeat(7,minmax(0,1fr))_4.5rem] border-b border-neutral-100 last:border-0">
              {week.map((d) => {
                const entries = byDay.get(key(d)) ?? [];
                const lead = leadsBy.get(key(d));
                const outside = d.getUTCMonth() !== monthIndex;
                const isToday = key(d) === key(today);
                return (
                  <div
                    key={key(d)}
                    className={`min-h-26 space-y-1 border-r border-neutral-100 p-1.5 ${outside ? "bg-neutral-50/70" : ""} ${
                      d.getUTCDay() === 0 ? "bg-neutral-50" : ""
                    }`}
                  >
                    <p
                      className={`text-xs ${
                        isToday
                          ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-red-700 font-semibold text-white"
                          : outside
                            ? "text-neutral-300"
                            : "text-neutral-500"
                      }`}
                    >
                      {d.getUTCDate()}
                    </p>
                    {entries.map((e) => (
                      <Link
                        key={e.href + e.kind}
                        href={e.href}
                        title={e.text}
                        className={`block truncate rounded-md border px-1.5 text-xs leading-6 ${e.tone}`}
                      >
                        {e.text}
                      </Link>
                    ))}
                    {lead && <p className="text-xs text-neutral-500">+{lead} lead{lead === 1 ? "" : "s"}</p>}
                  </div>
                );
              })}
              <div className={`p-2 text-right text-sm ${due >= 4 ? "font-semibold text-accent-strong" : due ? "text-neutral-800" : "text-neutral-300"}`}>
                {due || "–"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="w-full">
      <PageTitle title="Calendar" help={help.calendar} />
      <Suspense fallback={<Loading shape="calendar" />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
