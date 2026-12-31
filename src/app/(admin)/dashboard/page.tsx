import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Badge, Card, Loading, PageTitle, Stat } from "@/components/ui";
import { help } from "@/content/help";
import { aiConfigured, aiSpendThisMonth } from "@/lib/ai";
import { waSpendThisMonth } from "@/lib/broadcasts";
import { channelLabel } from "@/lib/channels";
import { contentFunnels, inr, peopleCount, postTitle, sumFunnels, type Funnel } from "@/lib/content";
import { db } from "@/lib/db";
import { daysAgo, formatDateTime } from "@/lib/format";
import { displayName, REPLY_WINDOW_HOURS } from "@/lib/inbox";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function startOfTodayIst() {
  const ist = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return new Date(`${ist}T00:00:00+05:30`);
}

function StatLink({ label, value, href }: { label: string; value: string | number; href: string }) {
  return (
    <Link href={href} className="relative -m-2 rounded-lg p-2 transition-colors hover:bg-neutral-100">
      <Stat label={label} value={value} />
    </Link>
  );
}

/** Top 3 creatives (or ungrouped posts) by revenue, then people, since `since`. */
async function bestContent(since: Date) {
  const [{ byPost, peopleByCreative }, posts] = await Promise.all([
    contentFunnels(since),
    db.post.findMany({ include: { creative: true, code: true } }),
  ]);
  const items = new Map<string, { key: string; name: string; href?: string; f: Funnel }>();
  for (const p of posts) {
    const f = byPost.get(p.id);
    if (!f) continue;
    if (p.creative) {
      const key = `c:${p.creative.id}`;
      const prev = items.get(key);
      const sum = sumFunnels(prev ? [prev.f, f] : [f], peopleByCreative.get(p.creative.id));
      items.set(key, { key, name: p.creative.name, href: `/content/${p.creative.id}`, f: sum });
    } else {
      items.set(`p:${p.id}`, { key: `p:${p.id}`, name: `${p.code?.code ?? ""} ${postTitle(p)}`.trim(), href: "/content", f });
    }
  }
  return [...items.values()]
    .filter((i) => i.f.people || i.f.comments)
    .sort((a, b) => b.f.revenue - a.f.revenue || b.f.people - a.f.people || b.f.comments - a.f.comments)
    .slice(0, 3);
}

async function Dashboard() {
  await connection();
  const today = startOfTodayIst();
  const week = daysAgo(7);
  // Windows that close within the next 4 hours: last DM 20–24 h ago.
  const closingFrom = daysAgo(REPLY_WINDOW_HOURS / 24);
  const closingTo = daysAgo((REPLY_WINDOW_HOURS - 4) / 24);

  const [comments, dmsIn, newLeads, paidToday, paidWeek, handoffs, closing, topPosts, failed, waSpend, ai] =
    await Promise.all([
      db.comment.count({ where: { createdAt: { gte: today } } }),
      db.message.count({ where: { direction: "IN", createdAt: { gte: today } } }),
      db.contact.count({ where: { createdAt: { gte: today } } }),
      db.order.aggregate({ _count: true, _sum: { amountInr: true }, where: { paymentStatus: "PAID", paidAt: { gte: today } } }),
      db.order.aggregate({ _count: true, _sum: { amountInr: true }, where: { paymentStatus: "PAID", paidAt: { gte: week } } }),
      db.contact.findMany({ where: { handoffAskedAt: { not: null } }, orderBy: { handoffAskedAt: "asc" }, take: 8 }),
      db.contact.findMany({
        where: { lastInboundAt: { gte: closingFrom, lt: closingTo }, optedOut: false },
        orderBy: { lastInboundAt: "asc" },
        take: 8,
      }),
      bestContent(week),
      db.webhookEvent.count({ where: { status: "FAILED", receivedAt: { gte: week } } }),
      waSpendThisMonth(),
      aiConfigured() ? aiSpendThisMonth() : Promise.resolve(null),
    ]);
  const newByChannel = await db.contact.groupBy({ by: ["channel"], where: { createdAt: { gte: week } }, _count: { _all: true } });

  return (
    <div className="space-y-6">
      <Card className="space-y-5">
        <h2 className="text-lg leading-snug font-semibold">So far today</h2>
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">
          <StatLink label="Comments" value={comments} href="/comments" />
          <StatLink label="Messages in" value={dmsIn} href="/inbox" />
          <StatLink label="New people" value={newLeads} href="/contacts" />
          <StatLink label="Payments" value={paidToday._count} href="/orders" />
          <StatLink label="Money in" value={rupees(paidToday._sum.amountInr ?? 0)} href="/orders" />
        </div>
        <p className="border-t border-neutral-100 pt-4 text-sm text-neutral-600">
          In the last 7 days: {paidWeek._count} {paidWeek._count === 1 ? "payment" : "payments"}, {rupees(paidWeek._sum.amountInr ?? 0)}.{" "}
          <Link className="font-medium text-accent-strong hover:underline" href="/stats">
            See the stats
          </Link>
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Waiting for you</h2>
          {handoffs.length === 0 && <p className="text-sm text-neutral-500">Nobody has asked for you.</p>}
          {handoffs.map((c) => (
            <Link key={c.id} href={`/inbox/${c.id}`} className="flex items-center gap-2 text-sm hover:underline">
              <Badge tone="red">{channelLabel[c.channel]}</Badge>
              {displayName(c)}
              <span className="ml-auto text-xs text-neutral-500">since {formatDateTime(c.handoffAskedAt)}</span>
            </Link>
          ))}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Reply soon, or you can&apos;t</h2>
          {closing.length === 0 && <p className="text-sm text-neutral-500">No chat closes in the next 4 hours.</p>}
          {closing.map((c) => (
            <Link key={c.id} href={`/inbox/${c.id}`} className="flex items-center gap-2 text-sm hover:underline">
              <Badge tone="amber">{channelLabel[c.channel]}</Badge>
              {displayName(c)}
              <span className="ml-auto text-xs text-neutral-500">wrote {formatDateTime(c.lastInboundAt)}</span>
            </Link>
          ))}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Best content this week</h2>
          {topPosts.length === 0 && <p className="text-sm text-neutral-500">No comments or codes this week.</p>}
          {topPosts.map((p) => (
            <p key={p.key} className="text-sm">
              {p.href ? (
                <Link href={p.href} className="font-medium hover:underline">
                  {p.name}
                </Link>
              ) : (
                <span className="font-medium">{p.name}</span>
              )}{" "}
              <span className="block text-neutral-500">
                {peopleCount(p.f.people)}, {p.f.paid} paid, {inr(p.f.revenue)}
              </span>
            </p>
          ))}
          <p className="text-xs text-neutral-500">
            New people by platform:{" "}
            {newByChannel.length === 0
              ? "none"
              : newByChannel.map((c) => `${channelLabel[c.channel]} ${c._count._all}`).join(", ")}
          </p>
          <Link className="text-sm font-medium text-accent-strong hover:underline" href="/content">
            See all content
          </Link>
        </Card>

        <Card className="space-y-1 text-sm">
          <h2 className="text-lg leading-snug font-semibold">Spend this month</h2>
          <p>WhatsApp broadcasts: about {rupees(waSpend)}, with GST</p>
          <p>
            AI reading messages:{" "}
            {ai ? `$${ai.costUsd.toFixed(2)} over ${ai.calls} messages` : "off, so nothing"}
          </p>
          {failed > 0 && (
            <p className="text-accent">
              {failed} {failed === 1 ? "comment or message" : "comments or messages"} didn&apos;t go through this week. See the{" "}
              <Link className="underline" href="/comments">
                comment log
              </Link>
              .
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageTitle title="Dashboard" help={help.dashboard} />
      <Suspense fallback={<Loading shape="stats" />}>
        <Dashboard />
      </Suspense>
    </>
  );
}
