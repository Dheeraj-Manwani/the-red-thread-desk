import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Board, type BoardCard } from "@/app/(admin)/orders/board";
import { LinkSpinner } from "@/components/pending";
import { Badge, buttonClass, Card, Empty, Loading, PageTitle, TabLink, Tabs } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { daysUntil, formatDateTime } from "@/lib/format";
import { displayName } from "@/lib/inbox";
import { rushFor, trackOf } from "@/lib/fulfilment";
import { orderLabel, STAGES, stageLabels } from "@/lib/orders";
import { getSetting } from "@/lib/settings";

type SearchParams = Promise<{ view?: string }>;

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { view } = await searchParams;
  const list = view === "list";
  const defaultDays = await getSetting("deliveryDays");
  const orders = await db.order.findMany({
    orderBy: [{ eventDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: 300,
    include: { contact: true, design: { select: { occasion: true } } },
  });
  const cards: BoardCard[] = orders.map((o) => {
    const details = (o.details ?? {}) as Record<string, string>;
    const fields = (o.contact.fields ?? {}) as Record<string, string>;
    return {
      id: o.id,
      label: orderLabel(o),
      stage: o.stage,
      who: displayName(o.contact),
      couple: details.couple_names ?? fields.couple_names ?? null,
      occasion: details.occasion ?? fields.occasion ?? o.design?.occasion ?? null,
      title: o.title,
      amountInr: o.amountInr,
      paid: o.paymentStatus === "PAID",
      eventDate: o.eventDate ? day.format(o.eventDate) : (details.event_date ?? null),
      daysToEvent: o.eventDate ? daysUntil(o.eventDate) : null,
      track: trackOf(o),
      rush: rushFor(o, o.deliveryDays ?? defaultDays)?.message ?? null,
    };
  });

  return (
    <div className="space-y-4">
      {orders.length > 0 && (
        <Tabs label="How to show orders">
          <TabLink href="/orders?view=board" active={!list}>
            Board
          </TabLink>
          <TabLink href="/orders?view=list" active={list}>
            List
          </TabLink>
        </Tabs>
      )}
      {orders.length === 0 && (
        <Empty
          title="No orders yet"
          action={
            <Link href="/inbox" className={`relative ${buttonClass}`}>
              Open the inbox
              <LinkSpinner />
            </Link>
          }
        >
          An order starts when you send someone a quote or payment link from their chat, or when the bot sends one for you.
        </Empty>
      )}
      {orders.length > 0 && !list && <Board cards={cards} stages={STAGES.map((s) => ({ id: s, label: stageLabels[s] }))} />}
      {orders.length > 0 && list && (
        <Card flush className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Item</th>
                <th className="num">Amount (₹)</th>
                <th>Stage</th>
                <th>Event</th>
                <th>Delivery</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c, i) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/orders/${c.id}`} className="font-medium hover:underline">
                      {c.label}
                    </Link>
                  </td>
                  <td>{c.couple ?? c.who}</td>
                  <td>{c.title}</td>
                  <td className="num">{c.amountInr.toLocaleString("en-IN")}</td>
                  <td>
                    <Badge tone={c.paid ? "green" : "grey"}>{stageLabels[orders[i].stage]}</Badge>
                  </td>
                  <td>{c.eventDate ?? "—"}</td>
                  <td>
                    {c.track ? <Badge tone={c.track.tone}>{c.track.label}</Badge> : "—"}
                    {c.rush && (
                      <span title={c.rush}>
                        {" "}
                        <Badge tone="amber">Rush</Badge>
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-neutral-500">{formatDateTime(orders[i].createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="w-full">
      <PageTitle title="Orders" help={help.orders} />
      <Suspense fallback={<Loading shape="board" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
