import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { assignPost, createCreative, importRecentPosts } from "@/app/actions";
import { Badge, buttonClass, Card, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Channel } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";
import { contentFunnels, emptyFunnel, inr, peopleCount, postTitle, sumFunnels, WINDOWS, windowFrom, type Funnel } from "@/lib/content";
import { db } from "@/lib/db";

type SearchParams = Promise<{ days?: string; imported?: string; failed?: string }>;

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

function FunnelCells({ f }: { f: Funnel }) {
  return (
    <>
      <td className="px-3 py-2 text-right tabular-nums">{f.comments}</td>
      <td className="px-3 py-2 text-right tabular-nums">{f.people}</td>
      <td className="px-3 py-2 text-right tabular-nums">{f.orders}</td>
      <td className="px-3 py-2 text-right tabular-nums">
        {f.paid}
        <span className="ml-1 text-xs text-neutral-500">{f.people ? pct(f.paid, f.people) : ""}</span>
      </td>
      <td className="px-3 py-2 text-right font-medium tabular-nums">{inr(f.revenue)}</td>
    </>
  );
}

function Head({ first }: { first: string }) {
  return (
    <thead className="border-b border-neutral-200 text-neutral-500">
      <tr>
        <th className="px-3 py-2 text-left font-medium">{first}</th>
        <th className="px-3 py-2 text-right font-medium">Comments</th>
        <th className="px-3 py-2 text-right font-medium">People</th>
        <th className="px-3 py-2 text-right font-medium">Orders</th>
        <th className="px-3 py-2 text-right font-medium">Paid</th>
        <th className="px-3 py-2 text-right font-medium">Revenue</th>
      </tr>
    </thead>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const { days, since } = windowFrom(sp.days);
  const [posts, creatives, { byPost, peopleByCreative }] = await Promise.all([
    db.post.findMany({ include: { code: true }, orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }] }),
    db.creative.findMany({ orderBy: { createdAt: "desc" } }),
    contentFunnels(since),
  ]);
  const funnel = (id: string) => byPost.get(id) ?? emptyFunnel();

  const rows = creatives
    .map((c) => {
      const own = posts.filter((p) => p.creativeId === c.id);
      const channels = [...new Set(own.map((p) => p.channel))] as Channel[];
      return {
        creative: c,
        posts: own,
        total: sumFunnels(own.map((p) => funnel(p.id)), peopleByCreative.get(c.id) ?? 0),
        perChannel: channels.map((ch) => ({
          channel: ch,
          f: sumFunnels(
            own.filter((p) => p.channel === ch).map((p) => funnel(p.id)),
            peopleByCreative.get(`${c.id}:${ch}`) ?? 0,
          ),
        })),
      };
    })
    .sort((a, b) => b.total.revenue - a.total.revenue || b.total.people - a.total.people);
  const loose = posts.filter((p) => !p.creativeId);

  return (
    <div className="space-y-6">
      {sp.imported !== undefined && (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          Imported {sp.imported} recent posts.
          {sp.failed && ` Couldn't reach ${sp.failed}: check its connection in Settings.`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {WINDOWS.map((w) => (
          <Link
            key={w}
            href={`/content?days=${w}`}
            className={`rounded-md border px-3 py-1.5 ${
              w === days ? "border-red-700 bg-red-50 text-accent-strong" : "border-neutral-300 bg-surface hover:bg-neutral-100"
            }`}
          >
            {w} days
          </Link>
        ))}
        <span className="ml-auto flex flex-wrap gap-2">
          <Link href="/content/codes" className={secondaryButtonClass}>
            Codes and bio link
          </Link>
          <form action={importRecentPosts}>
            <button className={secondaryButtonClass}>Import recent posts</button>
          </form>
        </span>
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
          <h2 className="font-medium">Creatives</h2>
          <form action={createCreative} className="flex gap-2">
            <input name="name" placeholder="New creative name" className={`${inputClass} w-56`} />
            <button className={buttonClass}>Add</button>
          </form>
        </div>
        <table className="mt-3 w-full text-sm">
          <Head first="Creative" />
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-neutral-500">
                  No creatives yet. Group the same video&apos;s posts below, or add one above.
                </td>
              </tr>
            )}
            {rows.map(({ creative, posts: own, total, perChannel }) => (
              <tr key={creative.id} className="border-b border-neutral-100 align-top last:border-0">
                <td className="px-3 py-2">
                  <Link href={`/content/${creative.id}`} className="font-medium text-accent-strong hover:underline">
                    {creative.name}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {own.map((p) => (
                      <Badge key={p.id}>
                        {channelLabel[p.channel]} {p.code?.code}
                      </Badge>
                    ))}
                  </div>
                  {perChannel.length > 1 && (
                    <div className="mt-1 space-y-0.5 text-xs text-neutral-500">
                      {perChannel.map(({ channel, f }) => (
                        <p key={channel}>
                          {channelLabel[channel]}: {peopleCount(f.people)} · {f.paid} paid · {inr(f.revenue)}
                        </p>
                      ))}
                    </div>
                  )}
                </td>
                <FunnelCells f={total} />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-x-auto p-0">
        <div className="px-4 pt-4">
          <h2 className="font-medium">Posts not in a creative yet</h2>
          <p className="text-xs text-neutral-500">
            Posts appear here when their first comment arrives, or with “Import recent posts”. Put the same video&apos;s
            posts from each platform in one creative.
          </p>
        </div>
        <table className="mt-3 w-full text-sm">
          <Head first="Post" />
          <tbody>
            {loose.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-neutral-500">
                  Nothing here. {posts.length === 0 && "Press “Import recent posts” to fetch your latest posts."}
                </td>
              </tr>
            )}
            {loose.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 align-top last:border-0">
                <td className="px-3 py-2">
                  <div className="flex gap-3">
                    {p.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="break-words">
                        {p.url ? (
                          <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">
                            {postTitle(p)}
                          </a>
                        ) : (
                          postTitle(p)
                        )}
                      </p>
                      <p className="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
                        <Badge>{channelLabel[p.channel]}</Badge>
                        <Badge tone="amber">{p.code?.code}</Badge>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {creatives.length > 0 && (
                          <form action={assignPost} className="flex gap-1">
                            <input type="hidden" name="postId" value={p.id} />
                            <input type="hidden" name="back" value={`/content?days=${days}`} />
                            <select name="creativeId" className={`${inputClass} w-44 py-1 text-xs`} defaultValue="">
                              <option value="" disabled>
                                Add to creative…
                              </option>
                              {creatives.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <button className={`${secondaryButtonClass} py-1 text-xs`}>Add</button>
                          </form>
                        )}
                        <form action={createCreative}>
                          <input type="hidden" name="postId" value={p.id} />
                          <button className={`${secondaryButtonClass} py-1 text-xs`}>New creative from this</button>
                        </form>
                      </div>
                    </div>
                  </div>
                </td>
                <FunnelCells f={funnel(p.id)} />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function ContentPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="Content" help={help.content} />
      <Suspense fallback={<Loading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
