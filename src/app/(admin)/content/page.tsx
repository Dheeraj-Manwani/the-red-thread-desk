import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { assignPost, createCreative, importRecentPosts } from "@/app/actions";
import { Badge, buttonClass, Card, inputClass, Loading, PageTitle, secondaryButtonClass, TabLink, Tabs } from "@/components/ui";
import { help } from "@/content/help";
import type { Channel } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";
import { contentFunnels, emptyFunnel, inr, peopleCount, postTitle, sumFunnels, WINDOWS, windowFrom, type Funnel } from "@/lib/content";
import { db } from "@/lib/db";
import { ActionForm, LinkSpinner, SubmitButton } from "@/components/pending";

type SearchParams = Promise<{ days?: string; imported?: string; failed?: string }>;

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

function FunnelCells({ f }: { f: Funnel }) {
  return (
    <>
      <td className="num">{f.comments}</td>
      <td className="num">{f.people}</td>
      <td className="num">{f.orders}</td>
      <td className="num">
        {f.paid}
        <span className="ml-1 text-xs text-neutral-500">{f.people ? pct(f.paid, f.people) : ""}</span>
      </td>
      <td className="num font-medium">{inr(f.revenue)}</td>
    </>
  );
}

function Head({ first }: { first: string }) {
  return (
    <thead>
      <tr>
        <th>{first}</th>
        <th className="num">Comments</th>
        <th className="num">People</th>
        <th className="num">Orders</th>
        <th className="num">Paid</th>
        <th className="num">Revenue</th>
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
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Tabs label="Time window">
          {WINDOWS.map((w) => (
            <TabLink key={w} href={`/content?days=${w}`} active={w === days}>
              Last {w} days
            </TabLink>
          ))}
        </Tabs>
        <span className="ml-auto flex flex-wrap gap-2">
          <Link href="/content/codes" className={`relative ${secondaryButtonClass}`}>
            Codes and bio link
            <LinkSpinner />
          </Link>
          <ActionForm action={importRecentPosts}>
            <SubmitButton className={secondaryButtonClass}>Import recent posts</SubmitButton>
          </ActionForm>
        </span>
      </div>

      <Card flush className="overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
          <h2 className="text-lg leading-snug font-semibold">Your videos</h2>
          <ActionForm action={createCreative} className="flex gap-2">
            <input name="name" placeholder="Name a video" aria-label="Name of the video" className={`${inputClass} w-56!`} />
            <SubmitButton className={buttonClass}>Add video</SubmitButton>
          </ActionForm>
        </div>
        <table className="data-table">
          <Head first="Video" />
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10! text-center text-neutral-500">
                  No videos yet. Start one from a post below, or add one above.
                </td>
              </tr>
            )}
            {rows.map(({ creative, posts: own, total, perChannel }) => (
              <tr key={creative.id}>
                <td>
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
                          {channelLabel[channel]}: {peopleCount(f.people)}, {f.paid} paid, {inr(f.revenue)}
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

      <Card flush className="overflow-x-auto">
        <div className="px-4 pt-4 pb-2 sm:px-5">
          <h2 className="text-lg leading-snug font-semibold">Posts to sort</h2>
          <p className="max-w-2xl text-sm text-neutral-500">
            New posts land here. Put the same video&apos;s posts from Instagram, Facebook and YouTube together, so you see what
            the video earned in total.
          </p>
        </div>
        <table className="data-table">
          <Head first="Post" />
          <tbody>
            {loose.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10! text-center text-neutral-500">
                  Nothing here. {posts.length === 0 && "Press “Import recent posts” to fetch your latest posts."}
                </td>
              </tr>
            )}
            {loose.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="flex gap-3">
                    {p.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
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
                          <ActionForm action={assignPost} className="flex gap-1">
                            <input type="hidden" name="postId" value={p.id} />
                            <input type="hidden" name="back" value={`/content?days=${days}`} />
                            <select name="creativeId" className={`${inputClass} w-44!`} defaultValue="">
                              <option value="" disabled>
                                Part of…
                              </option>
                              {creatives.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <SubmitButton className={secondaryButtonClass}>Add</SubmitButton>
                          </ActionForm>
                        )}
                        <ActionForm action={createCreative}>
                          <input type="hidden" name="postId" value={p.id} />
                          <SubmitButton className={secondaryButtonClass}>This is a new video</SubmitButton>
                        </ActionForm>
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
      <Suspense fallback={<Loading shape="stats" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
