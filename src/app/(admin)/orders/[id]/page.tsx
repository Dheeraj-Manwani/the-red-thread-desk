import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { sendOrderMessage } from "@/app/actions";
import { DeliveryTab, DetailsTab, ProofsTab, QuoteTab } from "@/app/(admin)/orders/[id]/tabs";
import { InfoButton } from "@/components/info-button";
import { Badge, buttonClass, Card, inputClass, Loading, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { channelLabel } from "@/lib/channels";
import { postTitle } from "@/lib/content";
import { db } from "@/lib/db";
import { formatDateTime, formatDay } from "@/lib/format";
import { deliveryDaysFor, rushFor, trackOf } from "@/lib/fulfilment";
import { displayName, replyWindowOpen } from "@/lib/inbox";
import { formUrl, orderLabel, stageLabels, statusMessages } from "@/lib/orders";
import { razorpayConfigured } from "@/lib/razorpay";
import { getSetting } from "@/lib/settings";
import { storageMode } from "@/lib/storage";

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

const flashes: Record<string, string> = {
  saved: "Saved.",
  sent: "Message sent.",
  renewed: "New payment link created. Send it from the message box below.",
  quoted: "Quote saved. Check it, then send the payment link.",
  linkSent: "Payment link sent in the chat.",
  paid: "Marked paid. The details form link is ready: send it below.",
  formSent: "Form link sent.",
  clock: "Details marked complete: the delivery clock has started.",
};
const proofFlash: Record<string, string> = {
  sent: "New version added and the approval link sent.",
  saved: "New version added. Copy its link to send it yourself.",
};
const errors: Record<string, string> = {
  window: "Meta only allows messages within 24 hours of the customer's last message. Copy the link and send it from the app.",
  nofile: "Upload a file or paste a link first.",
};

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
  const flash = Object.keys(flashes).find((k) => sp[k]);
  const latestProof = order.proofs[order.proofs.length - 1];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/orders" className="text-sm text-neutral-600 hover:underline">
            ← Orders
          </Link>
          <h1 className="text-lg font-semibold">{orderLabel(order)}</h1>
          <InfoButton help={help.order} />
          <Badge tone={order.paymentStatus === "PAID" ? "green" : order.paymentStatus === "UNPAID" ? "grey" : "red"}>
            {order.paymentStatus.toLowerCase()}
          </Badge>
          <Badge>{stageLabels[order.stage]}</Badge>
          {track && track.key !== "delivered" && <Badge tone={track.tone}>{track.label}</Badge>}
          {rush && <Badge tone={rush.tooLate ? "red" : "amber"}>Rush</Badge>}
        </div>
        {flash && <p className="text-sm text-green-700">{flashes[flash]}</p>}
        {sp.proof && proofFlash[sp.proof] && <p className="text-sm text-green-700">{proofFlash[sp.proof]}</p>}
        {sp.delivered && (
          <p className="text-sm text-green-700">
            {sp.delivered === "sent" ? "Final file sent and the order marked delivered." : "Marked delivered."}
          </p>
        )}
        {sp.error && errors[sp.error] && <p className="text-sm text-accent">{errors[sp.error]}</p>}

        <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200 text-sm" aria-label="Order sections">
          {TABS.map(([t, label]) => (
            <Link
              key={t}
              href={`/orders/${order.id}?tab=${t}`}
              aria-current={t === tab ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 whitespace-nowrap ${
                t === tab ? "border-red-700 font-medium text-accent-strong" : "border-transparent text-neutral-600 hover:text-neutral-900"
              }`}
            >
              {label}
              {t === "proofs" && order.proofs.length > 0 && <span className="text-neutral-400"> {order.proofs.length}</span>}
              {t === "proofs" && latestProof?.status === "CHANGES" && <span className="text-accent"> •</span>}
            </Link>
          ))}
        </nav>

        {tab === "quote" && (
          <QuoteTab order={order} rush={rush} defaultDays={defaultDays} canMessage={canMessage} canCharge={razorpayConfigured()} />
        )}
        {tab === "details" && (
          <DetailsTab order={order} track={track} defaultDays={defaultDays} canMessage={canMessage} chatPhotos={chatPhotos} />
        )}
        {tab === "proofs" && <ProofsTab order={order} storage={storage} canMessage={canMessage} />}
        {tab === "delivery" && <DeliveryTab order={order} storage={storage} canMessage={canMessage} />}

        <Card className="space-y-3">
          <h2 className="font-medium">Message the customer</h2>
          {canMessage ? (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                {Object.keys(presetLabels).map((k) => (
                  <Link key={k} href={`/orders/${order.id}?tab=${tab}&preset=${k}`} className={secondaryButtonClass}>
                    {presetLabels[k]}
                  </Link>
                ))}
              </div>
              <form action={sendOrderMessage} className="space-y-2">
                <input type="hidden" name="id" value={order.id} />
                <textarea
                  key={sp.preset ?? "none"}
                  name="text"
                  rows={3}
                  required
                  maxLength={1000}
                  defaultValue={sp.renewed ? `Here's a new payment link: ${order.razorpayLinkUrl}` : preset}
                  className={inputClass}
                />
                <button className={buttonClass}>Send on {channelLabel[order.channel]}</button>
              </form>
            </>
          ) : (
            <p className="text-sm text-amber-800">
              The 24 h window is closed (last message {formatDateTime(order.contact.lastInboundAt)}). Message them from
              the {channelLabel[order.channel]} app, or wait for them to write.
            </p>
          )}
        </Card>
      </div>

      <aside className="space-y-3">
        <Card className="space-y-1 text-sm">
          <h2 className="font-medium">Order</h2>
          <p>
            {order.title} · ₹{order.amountInr.toLocaleString("en-IN")}
          </p>
          {order.design?.previewUrl && (
            <a href={order.design.previewUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Design preview
            </a>
          )}
          <p className="text-neutral-600">Created {formatDateTime(order.createdAt)}</p>
          {order.paidAt && <p className="text-neutral-600">Paid {formatDateTime(order.paidAt)}</p>}
          {order.eventDate && <p className="text-neutral-600">Event {formatDay(order.eventDate)}</p>}
          {order.dueAt && <p className="text-neutral-600">Due {formatDay(order.dueAt)}</p>}
          {order.razorpayPaymentId && <p className="text-xs text-neutral-500">Payment {order.razorpayPaymentId}</p>}
          {order.flowRun && <p className="text-xs text-neutral-500">From flow “{order.flowRun.flow.name}”</p>}
          <p className="text-xs text-neutral-500">
            Came from:{" "}
            {order.post ? (
              <Link
                href={order.post.creative ? `/content/${order.post.creative.id}` : "/content"}
                className="text-accent-strong hover:underline"
              >
                {order.post.code?.code} · {order.post.creative?.name ?? postTitle(order.post)}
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
          <h2 className="font-medium">Customer</h2>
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
    <Suspense fallback={<Loading />}>
      <OrderDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
