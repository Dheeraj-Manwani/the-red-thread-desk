import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ChannelIcon } from "@/components/channel-icon";
import { FilterForm, LinkSpinner, SubmitButton } from "@/components/pending";
import { Badge, Card, Empty, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { displayName } from "@/lib/inbox";

type SearchParams = Promise<{ q?: string; tag?: string; channel?: string; page?: string }>;
const PAGE_SIZE = 50;

async function ContactTable({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const tag = sp.tag?.trim().toLowerCase() ?? "";
  const channel =
    sp.channel === "INSTAGRAM" || sp.channel === "FACEBOOK" || sp.channel === "WHATSAPP" || sp.channel === "YOUTUBE"
      ? sp.channel
      : undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.ContactWhereInput = {
    ...(channel ? { channel } : {}),
    ...(tag ? { tags: { some: { tag: { name: tag } } } } : {}),
    ...(q
      ? { OR: [{ username: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }
      : {}),
  };
  const [total, contacts, tags] = await Promise.all([
    db.contact.count({ where }),
    db.contact.findMany({
      where,
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { tags: { include: { tag: true } }, _count: { select: { comments: true } } },
    }),
    db.tag.findMany({ orderBy: { name: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) =>
    `/contacts?${new URLSearchParams({ ...(q && { q }), ...(tag && { tag }), ...(channel && { channel }), page: String(p) })}`;

  return (
    <div className="space-y-4">
      <FilterForm action="/contacts" className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} type="search" placeholder="Find a name" aria-label="Find a name" className={`${inputClass} w-full sm:w-56`} />
        <select name="tag" defaultValue={tag} aria-label="Tag" className={`${inputClass} w-auto!`}>
          <option value="">Any tag</option>
          {tags.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
        <select name="channel" defaultValue={channel ?? ""} aria-label="Where they wrote from" className={`${inputClass} w-auto!`}>
          <option value="">Every app</option>
          <option value="INSTAGRAM">Instagram</option>
          <option value="FACEBOOK">Facebook</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="YOUTUBE">YouTube</option>
        </select>
        <SubmitButton className={secondaryButtonClass}>Search</SubmitButton>
        {(q || tag || channel) && (
          <Link href="/contacts" className="self-center px-2 text-sm text-neutral-500 underline hover:text-neutral-900">
            Clear
          </Link>
        )}
      </FilterForm>

      {contacts.length === 0 && (
        <Empty title={q || tag || channel ? "Nobody matches" : "No contacts yet"}>
          {q || tag || channel ? "Try another name, or clear the filters." : "Everyone who comments, messages you or taps a button is saved here by itself."}
        </Empty>
      )}
      <Card flush className={`overflow-x-auto ${contacts.length === 0 ? "hidden" : ""}`}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Tags</th>
              <th>Follows you</th>
              <th>Comments</th>
              <th>Last message</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="flex items-center gap-2">
                    <ChannelIcon channel={c.channel} className="h-8 w-8" />
                    <Link href={`/inbox/${c.id}`} className="font-medium hover:underline">
                      {displayName(c)}
                    </Link>
                    {c.optedOut && <Badge tone="red">Asked you to stop</Badge>}
                  </div>
                </td>
                <td><span className="flex flex-wrap gap-1">
                    {c.tags.map(({ tag: t }) => (
                      <Badge key={t.id}>{t.name}</Badge>
                    ))}
                  </span>
                </td>
                <td>{c.isFollower === null ? <span className="text-neutral-400">Not known</span> : c.isFollower ? "Yes" : "No"}</td>
                <td>{c._count.comments}</td>
                <td className="whitespace-nowrap text-neutral-500">{formatDateTime(c.lastMessageAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
        <span className="mr-2">
          {total} contact{total === 1 ? "" : "s"}
          {pages > 1 && `, page ${page} of ${pages}`}
        </span>
        {page > 1 && (
          <Link href={qs(page - 1)} className={`relative ${secondaryButtonClass}`}>
            Previous
            <LinkSpinner />
          </Link>
        )}
        {page < pages && (
          <Link href={qs(page + 1)} className={`relative ${secondaryButtonClass}`}>
            Next
            <LinkSpinner />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="Contacts" help={help.contacts} />
      <Suspense fallback={<Loading shape="table" />}>
        <ContactTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}
