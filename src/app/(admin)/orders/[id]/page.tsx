import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { connection } from "next/server";
import { sendOrderMessage } from "@/app/actions";
import { DeliveryTab, DetailsTab, ProofsTab, QuoteTab } from "@/app/(admin)/orders/[id]/tabs";
import { Badge, buttonClass, Card, inputClass, Loading, Notice, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { channelLabel } from "@/lib/channels";
import { postTitle } from "@/lib/content";
import { db } from "@/lib/db";
import { formatDateTime, formatDay } from "@/lib/format";
import { deliveryDaysFor, rushFor, trackOf } from "@/lib/fulfilment";
import { displayName, replyWindowOpen } from "@/lib/inbox";
import { formUrl, orderLabel, stageLabels, statusMessages } from "@/lib/orders";
import { cashfreeConfigured } from "@/lib/cashfree";
import { getSetting } from "@/lib/settings";
import { storageMode } from "@/lib/storage";
import { ActionForm, LinkSpinner, SubmitButton } from "@/components/pending";

const paymentLabel = { PAID: "Paid", UNPAID: "Not paid", EXPIRED: "Link expired", CANCELLED: "Payment cancelled" } as const;

type SearchParams = Promise<Record<string, string | undefined>>;

const presetLabels: Record<string, string> = {
  details: "Ask for details (form link)",
  ready: "Invite is ready",
  edits: "Edits done",
};

const TABS = [
  ["quote", "Quote"],
  ["details", "Details"],
  ["proofs", "Proofs"],
  ["delivery", "Delivery"],
] as const;
type Tab = (typeof TABS)[number][0];

/**
 * The four steps of an order, with the thread run as far as the work has got. Each step opens its own part of the
 * page; a finished one has a tick.
 */
function Steps({ order, tab }: { order: { id: string; paymentStatus: string; detailsAt: Date | null; stage: string; proofs: { status: string }[] }; tab: Tab }) {
  const delivered = order.stage === "DELIVERED";
  const done: Record<Tab, boolean> = {
    quote: order.paymentStatus === "PAID",
    details: Boolean(order.detailsAt) || delivered,
    proofs: order.proofs.some((p) => p.status === "APPROVED") || delivered,
    delivery: delivered,
  };
  const changes = order.proofs[order.proofs.length - 1]?.status === "CHANGES";
  return (
    <nav aria-label="Steps of this order" className="grid grid-cols-4">
      {TABS.map(([t, label], i) => (
        <Link
          key={t}
          href={`/orders/${order.id}?tab=${t}`}
          scroll={false}
          aria-current={t === tab ? "step" : undefined}
          className="group relative flex flex-col items-center gap-2 rounded-lg pt-1 pb-2 text-sm"
        >
          {i > 0 && (
            <span
              aria-hidden
              className={`absolute top-[18px] right-[calc(50%+1.125rem)] h-1 w-[calc(100%-2.25rem)] ${done[TABS[i - 1][0]] ? "thread-x" : "bg-neutral-300"}`}
            />
          )}
          <span
            className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 ${
              done[t] ? "border-kumkum bg-kumkum text-white" : "border-neutral-400 bg-neutral-50 text-neutral-500 group-hover:border-neutral-600"
            } ${t === tab ? "ring-3 ring-haldi" : ""}`}
          >
            <LinkSpinner className="h-4 w-4">
              {done[t] ? <Check className="h-4 w-4" aria-label="Done" /> : <span className="text-xs font-semibold tabular-nums">{i + 1}</span>}
            </LinkSpinner>
          </span>
          <span className={`text-center ${t === tab ? "font-semibold" : "text-neutral-600 group-hover:text-neutral-900"}`}>
            {label}
            {t === "proofs" && changes && !done.proofs && <span className="block text-xs font-medium text-accent">Changes asked</span>}
          </span>
        </Link>
      ))}
    </nav>
  );
}

/** The tab that needs you now: quote until paid, then details, then proofs, then delivery. */
function defaultTab(o: { paymentStatus: string; detailsAt: Date | null; stage: string; proofs: { status: string }[] }): Tab {
  if (o.stage === "DELIVERED") return "delivery";
  if (o.paymentStatus !== "PAID") return "quote";
  if (!o.detailsAt) return "details";
  if (o.proofs.some((p) => p.status === "APPROVED")) return "delivery";
  return "proofs";
}

async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const order = await db.order.findUnique({
    where: { id },
    include: {
      contact: true,
      design: true,
      package: true,
      flowRun: { include: { flow: { select: { name: true } } } },
      touch: { include: { code: true } },
      post: { include: { code: true, creative: { select: { id: true, name: true } } } },
      proofs: { orderBy: { version: "asc" } },
      files: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) notFound();
  const [defaultDays, days] = await Promise.all([getSetting("deliveryDays"), deliveryDaysFor(order)]);
  const details = Object.entries((order.details ?? {}) as Record<string, string>);
  // Photo answers from chat flows: WhatsApp media IDs (proxied, needs your login) or Instagram / Messenger CDN links.
  const copied = new Set(order.files.filter((f) => f.source === "chat").map((f) => f.name));
  const chatPhotos = details.flatMap(([, v]) =>
    String(v)
      .split("\n")
      .map((u) => u.trim())
      .filter((u) => u.startsWith("wa-media:") || /^https:\/\/\S+\.(fbcdn|cdninstagram)\./.test(u) || u.includes("lookaside"))
      .filter((u) => !copied.has(u.slice(0, 200))),
  );
  const canMessage = replyWindowOpen(order.contact) && !order.contact.optedOut;
  const track = trackOf(order);
  const rush = rushFor(order, days);
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : defaultTab(order);
  const preset =
    sp.preset && statusMessages[sp.preset]
      ? statusMessages[sp.preset].replace("{order}", orderLabel(order)).replace("{form}", formUrl(order) || "(the form link appears once the order is paid)")
      : "";
  const storage = storageMode();

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-4">
        <PageTitle
          title={order.title}
          help={help.order}
          back={{ href: "/orders", label: "Orders" }}
        />
        <div className="-mt-5 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
          <span>
            {orderLabel(order)} for {displayName(order.contact)}, ₹{order.amountInr.toLocaleString("en-IN")}
          </span>
          <Badge tone={order.paymentStatus === "PAID" ? "green" : order.paymentStatus === "UNPAID" ? "grey" : "red"}>
            {paymentLabel[order.paymentStatus]}
          </Badge>
          {track && track.key !== "delivered" && <Badge tone={track.tone}>{track.label}</Badge>}
          {rush && <Badge tone={rush.tooLate ? "red" : "amber"}>Rush</Badge>}
        </div>
        <Steps order={order} tab={tab} />

        {tab === "quote" && (
          <QuoteTab order={order} rush={rush} defaultDays={defaultDays} canMessage={canMessage} canCharge={cashfreeConfigured()} />
        )}
        {tab === "details" && (
          <DetailsTab order={order} track={track} defaultDays={defaultDays} canMessage={canMessage} chatPhotos={chatPhotos} />
        )}
        {tab === "proofs" && <ProofsTab order={order} storage={storage} canMessage={canMessage} />}
        {tab === "delivery" && <DeliveryTab order={order} storage={storage} canMessage={canMessage} />}

        <Card className="space-y-3">
          <h2 className="text-lg leading-snug font-semibold">Message the customer</h2>
          {canMessage ? (
            <>
              <p className="text-sm text-neutral-500">Pick a ready-made message, or write your own.</p>
              <div className="flex flex-wrap gap-2">
                {Object.keys(presetLabels).map((k) => (
                  <Link key={k} href={`/orders/${order.id}?tab=${tab}&preset=${k}`} className={`relative ${secondaryButtonClass}`}>
                    {presetLabels[k]}
                    <LinkSpinner />
                  </Link>
                ))}
              </div>
              <ActionForm action={sendOrderMessage} className="space-y-2">
                <input type="hidden" name="id" value={order.id} />
                <textarea
                  key={sp.preset ?? "none"}
                  name="text"
                  rows={3}
                  required
                  maxLength={1000}
                  defaultValue={sp.renewed ? `Here's a new payment link: ${order.paymentLinkUrl}` : preset}
                  className={inputClass}
                />
                <SubmitButton className={buttonClass}>Send on {channelLabel[order.channel]}</SubmitButton>
              </ActionForm>
            </>
          ) : (
            <Notice tone="warning">
              You can only message someone within 24 hours of their last message{order.contact.lastInboundAt ? ` (${formatDateTime(order.contact.lastInboundAt)})` : ""}. Message
              them from the {channelLabel[order.channel]} app, or wait for them to write.
            </Notice>
          )}
        </Card>
      </div>

      <aside className="space-y-3">
        <Card className="space-y-1 text-sm">
          <h2 className="text-lg leading-snug font-semibold">At a glance</h2>
          <p className="text-neutral-600">Stage: {stageLabels[order.stage]}</p>
          {order.design?.previewUrl && (
            <a href={order.design.previewUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Design preview
            </a>
          )}
          <p className="text-neutral-600">Created {formatDateTime(order.createdAt)}</p>
          {order.paidAt && <p className="text-neutral-600">Paid {formatDateTime(order.paidAt)}</p>}
          {order.eventDate && <p className="text-neutral-600">Event {formatDay(order.eventDate)}</p>}
          {order.dueAt && <p className="text-neutral-600">Due {formatDay(order.dueAt)}</p>}
          {order.paymentId && <p className="text-xs text-neutral-500">Payment {order.paymentId}</p>}
          {order.flowRun && <p className="text-xs text-neutral-500">From flow “{order.flowRun.flow.name}”</p>}
          <p className="text-xs text-neutral-500">
            Came from:{" "}
            {order.post ? (
              <Link
                href={order.post.creative ? `/content/${order.post.creative.id}` : "/content"}
                className="text-accent-strong hover:underline"
              >
                {order.post.code?.code}: {order.post.creative?.name ?? postTitle(order.post)}
              </Link>
            ) : order.touch?.kind === "AD" ? (
              `an ad${order.touch.detail ? ` (${order.touch.detail})` : ""}`
            ) : order.touch?.code ? (
              `code ${order.touch.code.code}${order.touch.code.label ? ` (${order.touch.code.label})` : ""}`
            ) : (
              "a direct message (no post, code or ad)"
            )}
          </p>
        </Card>

        <Card className="space-y-1 text-sm">
          <h2 className="text-lg leading-snug font-semibold">Customer</h2>
          <Link href={`/inbox/${order.contactId}`} className="font-medium hover:underline">
            {displayName(order.contact)}
          </Link>
          <p className="text-neutral-600">{channelLabel[order.channel]}</p>
        </Card>
      </aside>
    </div>
  );
}

export default function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading shape="detail" />}>
      <OrderDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
