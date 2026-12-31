import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { assignPost, deleteCreative, updateCreative } from "@/app/actions";
import { Badge, buttonClass, Card, dangerButtonClass, Field, inputClass, Loading, PageTitle, secondaryButtonClass, Stat, TabLink, Tabs } from "@/components/ui";
import { help } from "@/content/help";
import type { Channel } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";
import { contentFunnels, emptyFunnel, inr, peopleCount, postTitle, sumFunnels, WINDOWS, windowFrom } from "@/lib/content";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { displayName } from "@/lib/inbox";
import { orderLabel, stageLabels } from "@/lib/orders";
import { ActionForm, SubmitButton } from "@/components/pending";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ days?: string; saved?: string }>;

async function Creative({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { days, since } = windowFrom(sp.days);
  const creative = await db.creative.findUnique({
    where: { id },
    include: { posts: { include: { code: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!creative) notFound();
  const postIds = creative.posts.map((p) => p.id);
  const [{ byPost, peopleByCreative }, loose, touches, orders] = await Promise.all([
    contentFunnels(since),
    db.post.findMany({ where: { creativeId: null }, include: { code: true }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.touch.findMany({
      where: { postId: { in: postIds }, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { contact: true, post: { include: { code: true } } },
    }),
    db.order.findMany({
      where: { postId: { in: postIds } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { contact: true, post: { include: { code: true } } },
    }),
  ]);
  const funnel = (pid: string) => byPost.get(pid) ?? emptyFunnel();
  const channels = [...new Set(creative.posts.map((p) => p.channel))] as Channel[];
  const total = sumFunnels(creative.posts.map((p) => funnel(p.id)), peopleByCreative.get(creative.id) ?? 0);
  // One row per person: their latest touch on this creative (touches are newest first).
  const latestByPerson = new Map<string, (typeof touches)[number]>();
  for (const t of touches) if (!latestByPerson.has(t.personId)) latestByPerson.set(t.personId, t);
  const people = [...latestByPerson.values()];

  const steps = [
    ["Comments", total.comments],
    ["People", total.people],
    ["Bio taps", total.clicks],
    ["Orders", total.orders],
    ["Paid", total.paid],
  ] as const;

  return (
    <div className="space-y-6">
      <PageTitle title={creative.name} help={help.creative} back={{ href: "/content", label: "Content" }} />

        <Tabs label="Time window">
          {WINDOWS.map((w) => (
            <TabLink key={w} href={`/content/${creative.id}?days=${w}`} active={w === days}>
              Last {w} days
            </TabLink>
          ))}
        </Tabs>

      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
          {steps.map(([label, n]) => (
            <Stat key={label} label={label} value={n} />
          ))}
          <Stat label="Revenue" value={inr(total.revenue)} />
        </div>
        {channels.length > 1 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Platform</th>
                <th className="num">Comments</th>
                <th className="num">People</th>
                <th className="num">Paid</th>
                <th className="num">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((ch) => {
                const f = sumFunnels(
                  creative.posts.filter((p) => p.channel === ch).map((p) => funnel(p.id)),
                  peopleByCreative.get(`${creative.id}:${ch}`) ?? 0,
                );
                return (
                  <tr key={ch}>
                    <td>{channelLabel[ch]}</td>
                    <td className="num">{f.comments}</td>
                    <td className="num">{f.people}</td>
                    <td className="num">{f.paid}</td>
                    <td className="num">{inr(f.revenue)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-lg leading-snug font-semibold">Posts</h2>
          {creative.posts.length === 0 && <p className="text-sm text-neutral-500">No posts yet. Add one below.</p>}
          {creative.posts.map((p) => (
            <div key={p.id} className="flex items-start gap-3 border-t border-neutral-100 pt-3 text-sm first:border-0 first:pt-0">
              {p.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <p className="break-words">
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">
                      {postTitle(p)}
                    </a>
                  ) : (
                    postTitle(p)
                  )}
                </p>
                <p className="mt-1 flex flex-wrap gap-1">
                  <Badge>{channelLabel[p.channel]}</Badge>
                  <Badge tone="amber">{p.code?.code}</Badge>
                  <span className="text-xs text-neutral-500">
                    {peopleCount(funnel(p.id).people)}, {inr(funnel(p.id).revenue)}
                  </span>
                </p>
              </div>
              <ActionForm action={assignPost}>
                <input type="hidden" name="postId" value={p.id} />
                <input type="hidden" name="creativeId" value="" />
                <input type="hidden" name="back" value={`/content/${creative.id}`} />
                <SubmitButton className={secondaryButtonClass}>Remove</SubmitButton>
              </ActionForm>
            </div>
          ))}
          {loose.length > 0 && (
            <ActionForm action={assignPost} className="flex gap-2 border-t border-neutral-100 pt-3">
              <input type="hidden" name="creativeId" value={creative.id} />
              <input type="hidden" name="back" value={`/content/${creative.id}`} />
              <select name="postId" className={inputClass} defaultValue="" required>
                <option value="" disabled>
                  Add a post…
                </option>
                {loose.map((p) => (
                  <option key={p.id} value={p.id}>
                    {channelLabel[p.channel]} {p.code?.code}: {postTitle(p)}
                  </option>
                ))}
              </select>
              <SubmitButton className={secondaryButtonClass}>Add</SubmitButton>
            </ActionForm>
          )}
        </Card>

        <Card className="space-y-3">
          <ActionForm action={updateCreative} className="space-y-3">
            <input type="hidden" name="id" value={creative.id} />
            <Field label="Name">
              <input name="name" defaultValue={creative.name} className={inputClass} required maxLength={80} />
            </Field>
            <Field label="Notes" hint="What's in the video, the hook, the song, what you'd change next time.">
              <textarea name="notes" defaultValue={creative.notes} rows={4} className={inputClass} />
            </Field>
            <div className="flex items-center gap-3">
              <SubmitButton className={buttonClass}>Save</SubmitButton>
            </div>
          </ActionForm>
          <ActionForm action={deleteCreative} className="border-t border-neutral-100 pt-3">
            <input type="hidden" name="id" value={creative.id} />
            <SubmitButton
              className={dangerButtonClass}
              confirm={{ title: `Delete “${creative.name}”?`, body: "Its posts and their numbers stay on Content.", action: "Delete video" }}
            >
              Delete this video
            </SubmitButton>
          </ActionForm>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">People it brought ({days} days)</h2>
          {people.length === 0 && <p className="text-sm text-neutral-500">Nobody yet.</p>}
          {people.map((t) => (
            <p key={t.personId} className="flex flex-wrap items-center gap-2 text-sm">
              <Link href={`/inbox/${t.contactId}`} className="font-medium hover:underline">
                {displayName(t.contact)}
              </Link>
              <Badge>{t.kind === "CODE" ? `sent ${t.post?.code?.code ?? "code"}` : "commented"}</Badge>
              <span className="text-xs text-neutral-500">{formatDateTime(t.createdAt)}</span>
            </p>
          ))}
        </Card>
        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Orders from it</h2>
          {orders.length === 0 && <p className="text-sm text-neutral-500">None yet.</p>}
          {orders.map((o) => (
            <p key={o.id} className="flex flex-wrap items-center gap-2 text-sm">
              <Link href={`/orders/${o.id}`} className="font-medium hover:underline">
                {orderLabel(o)}
              </Link>
              <span>{displayName(o.contact)}</span>
              <span className="tabular-nums">{inr(o.amountInr)}</span>
              <Badge tone={o.paymentStatus === "PAID" ? "green" : "grey"}>{stageLabels[o.stage]}</Badge>
            </p>
          ))}
        </Card>
      </div>
    </div>
  );
}

export default function CreativePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading shape="detail" />}>
      <Creative params={params} searchParams={searchParams} />
    </Suspense>
  );
}
