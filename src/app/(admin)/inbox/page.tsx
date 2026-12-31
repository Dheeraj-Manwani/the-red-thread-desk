import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AutoRefresh } from "@/app/(admin)/inbox/auto-refresh";
import { ChannelIcon } from "@/components/channel-icon";
import { FilterForm, FormSpinner, LinkSpinner } from "@/components/pending";
import { Badge, Card, Empty, inputClass, Loading, PageTitle, TabLink, Tabs } from "@/components/ui";
import { help } from "@/content/help";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { displayName, inHandoff, replyWindowOpen } from "@/lib/inbox";

type SearchParams = Promise<{ view?: string; q?: string }>;

const views = {
  all: "All",
  waiting: "Waiting for you",
  unread: "Unread",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
} as const;
type View = keyof typeof views;

async function Conversations({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const view: View = sp.view && sp.view in views ? (sp.view as View) : "all";
  const q = sp.q?.trim() ?? "";
  const now = new Date();

  const where: Prisma.ContactWhereInput = { lastMessageAt: { not: null } };
  if (view === "waiting") where.handoffAskedAt = { not: null };
  if (view === "instagram") where.channel = "INSTAGRAM";
  if (view === "facebook") where.channel = "FACEBOOK";
  if (view === "whatsapp") where.channel = "WHATSAPP";
  if (q) where.OR = [{ username: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }];

  let contacts = await db.contact.findMany({
    where,
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const isUnread = (c: (typeof contacts)[number]) =>
    Boolean(c.lastInboundAt && (!c.lastReadAt || c.lastInboundAt > c.lastReadAt));
  if (view === "unread") contacts = contacts.filter(isUnread);

  return (
    <div className="space-y-4">
      <AutoRefresh />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Tabs label="Which chats">
          {(Object.keys(views) as View[]).map((v) => (
            <TabLink key={v} href={`/inbox?view=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`} active={v === view}>
              {views[v]}
            </TabLink>
          ))}
        </Tabs>
        <FilterForm action="/inbox" className="ml-auto flex w-full items-center gap-2 sm:w-auto">
          <FormSpinner />
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={q} type="search" placeholder="Find a name, then Enter" aria-label="Find a name" className={`${inputClass} sm:w-56`} />
        </FilterForm>
      </div>

      {contacts.length === 0 && (
        <Empty title={q ? `No chat with “${q}”` : view === "all" ? "No chats yet" : "Nothing here right now"}>
          {q
            ? "Check the spelling, or look under All."
            : view === "waiting"
              ? "Nobody has asked for you. People land here when they tap “Talk to a person”."
              : view === "unread"
                ? "You've read everything."
                : "Chats show up here as soon as someone messages you or answers the bot."}
        </Empty>
      )}
      <Card flush className={`divide-y divide-neutral-100 overflow-hidden ${contacts.length === 0 ? "hidden" : ""}`}>
        {contacts.map((c) => {
          const last = c.messages[0];
          const unread = isUnread(c);
          return (
            <Link key={c.id} href={`/inbox/${c.id}`} className="relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-100/60">
              <span className="relative">
                <ChannelIcon channel={c.channel} />
                {unread && (
                  <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-haldi">
                    <span className="sr-only">Unread</span>
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={unread ? "font-semibold" : "font-medium"}>{displayName(c)}</span>
                  {c.handoffAskedAt && <Badge tone="red">Asked for you</Badge>}
                  {!c.handoffAskedAt && inHandoff(c, now) && <Badge tone="amber">You&apos;re answering</Badge>}
                  {!replyWindowOpen(c, now) && <Badge>Can&apos;t reply now</Badge>}
                  <span className="ml-auto text-xs text-neutral-500">{formatDateTime(c.lastMessageAt)}</span>
                </div>
                {last && (
                  <p className={`truncate text-sm ${unread ? "text-neutral-900" : "text-neutral-500"}`}>
                    {last.direction === "OUT" ? (last.source === "BOT" ? "Bot: " : "You: ") : ""}
                    {last.text}
                  </p>
                )}
              </div>
              <LinkSpinner className="absolute right-4 bottom-3.5 h-3.5 w-3.5 text-neutral-500" />
            </Link>
          );
        })}
      </Card>
    </div>
  );
}

export default function InboxPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="Inbox" help={help.inbox} />
      <Suspense fallback={<Loading />}>
        <Conversations searchParams={searchParams} />
      </Suspense>
    </>
  );
}
