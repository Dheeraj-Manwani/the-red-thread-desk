import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { MoreHorizontal } from "lucide-react";
import { Socials } from "@/app/(admin)/socials";
import { completeTask, markLost, snoozeContact } from "@/app/actions";
import { ChannelIcon } from "@/components/channel-icon";
import { Badge, buttonClass, Card, Empty, inputClass, Loading, PageTitle, secondaryButtonClass, SectionTitle } from "@/components/ui";
import { help } from "@/content/help";
import type { Contact } from "@/generated/prisma/client";
import { comingLater } from "@/lib/coming-later";
import { db } from "@/lib/db";
import { formatDateTime, formatDay } from "@/lib/format";
import { displayName, REPLY_WINDOW_HOURS } from "@/lib/inbox";
import { LOST_REASONS } from "@/lib/leads";
import { orderLabel, stageLabels } from "@/lib/orders";
import { todayLists, type TodayLists } from "@/lib/today";
import { ActionForm, LinkSpinner, SubmitButton } from "@/components/pending";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function hoursLeft(lastInboundAt: Date | null, now: Date) {
  if (!lastInboundAt) return "";
  const ms = lastInboundAt.getTime() + REPLY_WINDOW_HOURS * 3_600_000 - now.getTime();
  if (ms <= 0) return "";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} min left to reply` : `${m} min left to reply`;
}

/** The list in four parts, so it's clear what can't wait and what can. */
const parts = {
  reply: { title: "Answer these people first", note: "You can only message someone within 24 hours of their last message." },
  work: { title: "Orders to move on", note: "Work you've been paid for, and tasks." },
  sell: { title: "Close to buying", note: "A short message now often brings the order." },
  soon: { title: "Events coming up", note: "Check that the invite is ready in time." },
} as const;
type Part = keyof typeof parts;

/** One line on the list. */
type Todo = {
  key: string;
  part: Part;
  contact: Contact;
  tag: string;
  tone: "red" | "amber" | "green" | "grey";
  detail: ReactNode;
  /** The last thing they wrote. */
  said?: string;
  action: { label: string; href: string };
  taskId?: string;
  /** Can be snoozed or marked lost. */
  canDrop?: boolean;
};

/** Everything on the list in one order, most urgent first. */
function toTodos(t: TodayLists, said: Map<string, string>, now: Date): Todo[] {
  const chat = (contactId: string) => `/inbox/${contactId}`;
  const closingIds = new Set(t.closing.map((c) => c.id));
  const unansweredIds = new Set(t.unanswered.map((c) => c.id));
  const rushIds = new Set(t.rushQuotes.map((q) => q.order.id));
  const dueIds = new Set(t.ordersDue.map((d) => d.order.id));

  return [
    ...t.askedForYou.map(
      (c): Todo => ({
        key: `asked-${c.id}`,
        part: "reply",
        contact: c,
        tag: "Asked for you",
        tone: "red",
        detail: [`Since ${formatDateTime(c.handoffAskedAt)}`, hoursLeft(c.lastInboundAt, now)].filter(Boolean).join(", "),
        said: said.get(c.id),
        action: { label: "Reply", href: chat(c.id) },
      }),
    ),
    // Someone who is both unanswered and running out of time is listed once, here.
    ...t.closing.map((c): Todo => {
      const waiting = unansweredIds.has(c.id);
      return {
        key: `closing-${c.id}`,
        part: "reply",
        contact: c,
        tag: waiting ? "Reply now" : "Window closing",
        tone: waiting ? "red" : "amber",
        detail: hoursLeft(c.lastInboundAt, now),
        said: said.get(c.id),
        action: { label: waiting ? "Reply" : "Open chat", href: chat(c.id) },
        canDrop: true,
      };
    }),
    ...t.unanswered
      .filter((c) => !closingIds.has(c.id))
      .map(
        (c): Todo => ({
          key: `unanswered-${c.id}`,
          part: "reply",
          contact: c,
          tag: "No reply yet",
          tone: "amber",
          detail: `Wrote ${formatDateTime(c.lastInboundAt)}`,
          said: said.get(c.id),
          action: { label: "Reply", href: chat(c.id) },
          canDrop: true,
        }),
      ),
    ...t.tasks.map(
      (task): Todo => ({
        key: `task-${task.id}`,
        part: "work",
        contact: task.contact,
        tag: "Task",
        tone: "amber",
        detail: task.text,
        action: task.orderId ? { label: "Open order", href: `/orders/${task.orderId}` } : { label: "Open chat", href: chat(task.contactId) },
        taskId: task.id,
      }),
    ),
    ...t.ordersDue.map(
      ({ order: o, track }): Todo => ({
        key: `due-${o.id}`,
        part: "work",
        contact: o.contact,
        tag: o.dueAt ? "Order due" : "Details missing",
        tone: track?.tone === "red" ? "red" : "amber",
        detail: `${o.title} (${orderLabel(o)}), ${
          o.dueAt ? (track?.label ?? "").toLowerCase() : `paid ${formatDateTime(o.paidAt)}${o.formSentAt ? "" : ", form link not sent"}`
        }`,
        action: { label: "Open order", href: `/orders/${o.id}` },
      }),
    ),
    ...t.rushQuotes.map(
      ({ order: o, rush }): Todo => ({
        key: `rush-${o.id}`,
        part: "sell",
        contact: o.contact,
        tag: "Rush quote",
        tone: rush.tooLate ? "red" : "amber",
        detail: `${orderLabel(o)}: ${rush.message}${o.stage === "PAYMENT_SENT" ? " Payment link sent, not paid yet." : ""}`,
        action: { label: "Check quote", href: `/orders/${o.id}?tab=quote` },
        canDrop: true,
      }),
    ),
    ...t.hot.map(
      ({ contact, lead }): Todo => ({
        key: `hot-${contact.id}`,
        part: "sell",
        contact,
        tag: "Hot lead",
        tone: "green",
        detail: lead.why,
        action: { label: "Open chat", href: chat(contact.id) },
        canDrop: true,
      }),
    ),
    ...t.unpaid
      .filter((o) => !rushIds.has(o.id))
      .map((o): Todo => {
        const expired = o.paymentStatus === "EXPIRED";
        return {
          key: `unpaid-${o.id}`,
          part: "sell",
          contact: o.contact,
          tag: expired ? "Link expired" : "Not paid",
          tone: expired ? "red" : "grey",
          detail: `${o.title} (${orderLabel(o)}), ${rupees(o.amountInr)}, sent ${formatDateTime(o.createdAt)}`,
          action: expired ? { label: "New link", href: `/orders/${o.id}` } : { label: "Open chat", href: chat(o.contactId) },
          canDrop: true,
        };
      }),
    ...t.eventsSoon
      .filter((o) => !dueIds.has(o.id))
      .map(
        (o): Todo => ({
          key: `event-${o.id}`,
          part: "soon",
          contact: o.contact,
          tag: "Event soon",
          tone: "grey",
          detail: `Event on ${formatDay(o.eventDate)}. ${orderLabel(o)} is at “${stageLabels[o.stage]}”.`,
          action: { label: "Open order", href: `/orders/${o.id}` },
        }),
      ),
  ];
}

/** Snooze a day, or mark lost with a reason. */
function RowMenu({ contact }: { contact: Contact }) {
  return (
    <details className="relative">
      <summary
        aria-label={`More for ${displayName(contact)}`}
        className={`${secondaryButtonClass} cursor-pointer list-none px-2 [&::-webkit-details-marker]:hidden`}
      >
        <MoreHorizontal className="h-5 w-4" aria-hidden />
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-64 space-y-3 rounded-xl bg-surface p-3 shadow-pop">
        <ActionForm action={snoozeContact}>
          <input type="hidden" name="contactId" value={contact.id} />
          <input type="hidden" name="days" value="1" />
          <input type="hidden" name="back" value="/" />
          <SubmitButton className={`${secondaryButtonClass} w-full`}>Hide until tomorrow</SubmitButton>
        </ActionForm>
        <ActionForm action={markLost} className="space-y-2 border-t border-neutral-200 pt-3">
          <input type="hidden" name="contactId" value={contact.id} />
          <input type="hidden" name="back" value="/" />
          <select name="reason" defaultValue="no_reply" className={`${inputClass}`} aria-label="Why they won't buy">
            {Object.entries(LOST_REASONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <SubmitButton className={`${secondaryButtonClass} w-full`}>Mark as lost</SubmitButton>
        </ActionForm>
      </div>
    </details>
  );
}

function Row({ todo, first }: { todo: Todo; first: boolean }) {
  const { contact } = todo;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-neutral-100 py-3.5 first:border-0">
      <ChannelIcon channel={contact.channel} className="h-9 w-9 self-start" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="flex flex-wrap items-center gap-2">
          <Link href={`/inbox/${contact.id}`} className="font-semibold hover:underline">
            {displayName(contact)}
          </Link>
          <Badge tone={todo.tone}>{todo.tag}</Badge>
        </p>
        {todo.said && <p className="line-clamp-2 text-sm">“{todo.said}”</p>}
        <p className={`break-words text-neutral-500 ${todo.said ? "text-xs" : "text-sm"}`}>{todo.detail}</p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        {todo.taskId && (
          <ActionForm action={completeTask}>
            <input type="hidden" name="id" value={todo.taskId} />
            <input type="hidden" name="back" value="/" />
            <SubmitButton className={secondaryButtonClass}>Done</SubmitButton>
          </ActionForm>
        )}
        <Link href={todo.action.href} className={`relative ${first ? buttonClass : secondaryButtonClass}`}>
          {todo.action.label}
          <LinkSpinner />
        </Link>
        {todo.canDrop && <RowMenu contact={contact} />}
      </div>
    </li>
  );
}

async function Today() {
  await connection();
  const now = new Date();
  const t = await todayLists(now);
  const chatIds = [...t.askedForYou, ...t.unanswered, ...t.closing].map((c) => c.id);
  const messages = await db.message.findMany({
    where: { contactId: { in: chatIds }, direction: "IN" },
    orderBy: { createdAt: "desc" },
    distinct: ["contactId"],
    select: { contactId: true, text: true },
  });
  const todos = toTodos(t, new Map(messages.map((m) => [m.contactId, m.text])), now);

  if (todos.length === 0) {
    return (
      <Empty
        title="You're all caught up"
        action={
          <>
            <Link href="/post-kit" className={`relative ${buttonClass}`}>
              Get a new video ready
              <LinkSpinner />
            </Link>
            <Link href="/content" className={`relative ${secondaryButtonClass}`}>
              See what sells
              <LinkSpinner />
            </Link>
          </>
        }
      >
        Nobody is waiting and nothing is due. A good time to post
        {comingLater.followUps ? (
          "."
        ) : (
          <>
            , or{" "}
            <Link href="/sequences" className="underline">
              turn on follow-ups
            </Link>{" "}
            so quiet leads get a nudge.
          </>
        )}
      </Empty>
    );
  }

  return (
    <div className="space-y-7">
      {(Object.keys(parts) as Part[]).map((part) => {
        const rows = todos.filter((todo) => todo.part === part);
        if (rows.length === 0) return null;
        return (
          <section key={part} className="space-y-3">
            <SectionTitle
              title={
                <>
                  {parts[part].title} <span className="font-normal text-neutral-500 tabular-nums">{rows.length}</span>
                </>
              }
              note={parts[part].note}
            />
            <Card className="py-1 sm:py-1">
              <ul>
                {rows.map((todo) => (
                  <Row key={todo.key} todo={todo} first={todo === todos[0]} />
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </div>
  );
}

export default function TodayPage() {
  return (
    <>
      <PageTitle title="Today" help={help.today} />
      <Suspense fallback={<Loading />}>
        <Today />
      </Suspense>
      <Suspense fallback={null}>
        <Socials />
      </Suspense>
    </>
  );
}
