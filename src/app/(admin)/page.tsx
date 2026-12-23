import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Socials } from "@/app/(admin)/socials";
import { completeTask, markLost, snoozeContact } from "@/app/actions";
import { Badge, Card, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Contact } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";
import { formatDateTime, formatDay } from "@/lib/format";
import { displayName, REPLY_WINDOW_HOURS } from "@/lib/inbox";
import { LOST_REASONS } from "@/lib/leads";
import { orderLabel, stageLabels } from "@/lib/orders";
import { CLOSING_HOURS, todayLists, todaySummary } from "@/lib/today";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function hoursLeft(lastInboundAt: Date | null, now: Date) {
  if (!lastInboundAt) return "";
  const ms = lastInboundAt.getTime() + REPLY_WINDOW_HOURS * 3_600_000 - now.getTime();
  const h = Math.floor(ms / 3_600_000);
  const m = Math.max(0, Math.round((ms % 3_600_000) / 60_000));
  return h > 0 ? `${h} h ${m} min left` : `${m} min left`;
}

/** Snooze a day, or mark lost with a reason. Kept small so a long list stays readable. */
function RowActions({ contact }: { contact: Contact }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-neutral-500 hover:text-neutral-900">More</summary>
      <div className="mt-1 flex flex-wrap gap-2">
        <form action={snoozeContact}>
          <input type="hidden" name="contactId" value={contact.id} />
          <input type="hidden" name="days" value="1" />
          <input type="hidden" name="back" value="/" />
          <button className={`${secondaryButtonClass} py-1 text-xs`}>Snooze 1 day</button>
        </form>
        <form action={markLost} className="flex gap-1">
          <input type="hidden" name="contactId" value={contact.id} />
          <input type="hidden" name="back" value="/" />
          <select name="reason" defaultValue="no_reply" className={`${inputClass} w-36 py-1 text-xs`} aria-label="Why lost">
            {Object.entries(LOST_REASONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className={`${secondaryButtonClass} py-1 text-xs`}>Mark lost</button>
        </form>
      </div>
    </details>
  );
}

function Row({ contact, detail, actions = true }: { contact: Contact; detail: React.ReactNode; actions?: boolean }) {
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-neutral-100 py-2 first:border-0">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <Link href={`/inbox/${contact.id}`} className="font-medium hover:underline">
            {displayName(contact)}
          </Link>
          <Badge>{channelLabel[contact.channel]}</Badge>
        </p>
        <div className="text-xs text-neutral-600">{detail}</div>
      </div>
      <div className="flex items-start gap-2">
        <Link href={`/inbox/${contact.id}`} className={`${secondaryButtonClass} py-1 text-xs`}>
          Open chat
        </Link>
        {actions && <RowActions contact={contact} />}
      </div>
    </li>
  );
}

function Section({ title, hint, count, children }: { title: string; hint: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <Card className="space-y-1">
      <div className="flex items-baseline gap-2">
        <h2 className="font-medium">{title}</h2>
        <span className="text-sm text-neutral-500">{count}</span>
      </div>
      <p className="text-xs text-neutral-500">{hint}</p>
      <ul>{children}</ul>
    </Card>
  );
}

async function Today() {
  await connection();
  const now = new Date();
  const t = await todayLists(now);
  const empty = Object.values(t).every((list) => list.length === 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">{todaySummary(t)}</p>
      {empty && (
        <Card className="text-sm text-neutral-600">
          You&apos;re all caught up. Check{" "}
          <Link href="/content" className="underline">
            Content
          </Link>{" "}
          for what to post next, or{" "}
          <Link href="/sequences" className="underline">
            turn on follow-ups
          </Link>{" "}
          so quiet leads get a nudge.
        </Card>
      )}

      <Section
        title="Waiting for a reply"
        hint="They asked for a person, or wrote and nobody has answered yet. Oldest first."
        count={t.askedForYou.length + t.unanswered.length}
      >
        {t.askedForYou.map((c) => (
          <Row
            key={c.id}
            contact={c}
            actions={false}
            detail={
              <>
                <Badge tone="red">asked for you</Badge> since {formatDateTime(c.handoffAskedAt)}
              </>
            }
          />
        ))}
        {t.unanswered.map((c) => (
          <Row key={c.id} contact={c} detail={`Wrote ${formatDateTime(c.lastInboundAt)}, no reply yet`} />
        ))}
      </Section>

      <Section
        title={`24-hour windows closing (under ${CLOSING_HOURS} h)`}
        hint="After this, Instagram and Messenger block your messages, and WhatsApp needs a paid template."
        count={t.closing.length}
      >
        {t.closing.map((c) => (
          <Row key={c.id} contact={c} detail={<span className="text-accent">{hoursLeft(c.lastInboundAt, now)}</span>} />
        ))}
      </Section>

      <Section
        title="Tasks for you"
        hint="Follow-ups the bot couldn't send (window closed, or sending failed), details that came in, and proofs the customer answered. Do it, then press Done."
        count={t.tasks.length}
      >
        {t.tasks.map((task) => (
          <li key={task.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-neutral-100 py-2 first:border-0">
            <div className="min-w-0 flex-1 text-sm">
              <Link href={`/inbox/${task.contactId}`} className="font-medium hover:underline">
                {displayName(task.contact)}
              </Link>{" "}
              <Badge>{channelLabel[task.contact.channel]}</Badge>
              <p className="text-xs text-neutral-600">{task.text}</p>
            </div>
            <div className="flex gap-2">
              {task.orderId ? (
                <Link href={`/orders/${task.orderId}`} className={`${secondaryButtonClass} py-1 text-xs`}>
                  Open order
                </Link>
              ) : (
                <Link href={`/inbox/${task.contactId}`} className={`${secondaryButtonClass} py-1 text-xs`}>
                  Open chat
                </Link>
              )}
              <form action={completeTask}>
                <input type="hidden" name="id" value={task.id} />
                <input type="hidden" name="back" value="/" />
                <button className={`${secondaryButtonClass} py-1 text-xs`}>Done</button>
              </form>
            </div>
          </li>
        ))}
      </Section>

      <Section
        title="Orders due"
        hint="Custom orders that are late, due today or tomorrow, or paid 2+ days ago with no details yet."
        count={t.ordersDue.length}
      >
        {t.ordersDue.map(({ order: o, track }) => (
          <Row
            key={o.id}
            contact={o.contact}
            actions={false}
            detail={
              <>
                <Link href={`/orders/${o.id}`} className="hover:underline">
                  {orderLabel(o)}
                </Link>{" "}
                · {o.title} ·{" "}
                {o.dueAt ? (
                  <span className={track?.tone === "red" ? "text-accent" : "text-amber-800"}>{track?.label}</span>
                ) : (
                  <span className="text-amber-800">
                    paid {formatDateTime(o.paidAt)}, details not in{o.formSentAt ? "" : " (form link not sent)"}
                  </span>
                )}
              </>
            }
          />
        ))}
      </Section>

      <Section
        title="Rush quotes"
        hint="Unpaid quotes whose event is too close for the normal delivery time. Charge for rush, or say no, before they pay."
        count={t.rushQuotes.length}
      >
        {t.rushQuotes.map(({ order: o, rush }) => (
          <Row
            key={o.id}
            contact={o.contact}
            detail={
              <>
                <Link href={`/orders/${o.id}?tab=quote`} className="hover:underline">
                  {orderLabel(o)}
                </Link>{" "}
                · <span className={rush.tooLate ? "text-accent" : "text-amber-800"}>{rush.message}</span>
              </>
            }
          />
        ))}
      </Section>

      <Section
        title="Hot leads not paid"
        hint="Showed buying interest in the last 3 days (or their event is close). A personal message often closes the sale."
        count={t.hot.length}
      >
        {t.hot.map(({ contact, lead }) => (
          <Row key={contact.id} contact={contact} detail={lead.why} />
        ))}
      </Section>

      <Section
        title="Payment links not paid"
        hint="Sent more than an hour ago. Ask if anything is stopping them, or send a new link if it expired."
        count={t.unpaid.length}
      >
        {t.unpaid.map((o) => (
          <Row
            key={o.id}
            contact={o.contact}
            detail={
              <>
                <Link href={`/orders/${o.id}`} className="hover:underline">
                  {orderLabel(o)}
                </Link>{" "}
                · {o.title} · {rupees(o.amountInr)} · sent {formatDateTime(o.createdAt)}
                {o.paymentStatus === "EXPIRED" && <span className="text-accent"> · link expired</span>}
              </>
            }
          />
        ))}
      </Section>

      <Section
        title="Events in the next 2 weeks"
        hint="Paid orders with the event coming up. Make sure the invite is on track."
        count={t.eventsSoon.length}
      >
        {t.eventsSoon.map((o) => (
          <Row
            key={o.id}
            contact={o.contact}
            actions={false}
            detail={
              <>
                <Link href={`/orders/${o.id}`} className="hover:underline">
                  {orderLabel(o)}
                </Link>{" "}
                · event {formatDay(o.eventDate)} · {stageLabels[o.stage]}
              </>
            }
          />
        ))}
      </Section>
    </div>
  );
}

export default function TodayPage() {
  return (
    <>
      <PageTitle title="Today" help={help.today} />
      <Suspense fallback={null}>
        <Socials />
      </Suspense>
      <Suspense fallback={<Loading />}>
        <Today />
      </Suspense>
    </>
  );
}
