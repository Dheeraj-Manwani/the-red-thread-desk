import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  disconnectYouTube,
  refreshYouTubeAction,
  replyYouTubeComment,
  sendYouTubeReplies,
  skipYouTubeReply,
} from "@/app/actions";
import { Badge, buttonClass, Card, dangerButtonClass, inputClass, Loading, Notice, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { contentFunnels, peopleCount, postTitle } from "@/lib/content";
import { db } from "@/lib/db";
import { daysAgo, formatDateTime } from "@/lib/format";
import { getSetting } from "@/lib/settings";
import { quotaToday, redirectUri, UNITS, youtubeConfigured } from "@/lib/youtube";
import { ActionForm, PendingAnchor, SubmitButton } from "@/components/pending";

type SearchParams = Promise<Record<string, string | undefined>>;

const connectErrors: Record<string, string> = {
  state: "The sign-in link expired or was opened in another browser. Press Connect YouTube again.",
  no_code: "Google didn't send a sign-in code. Try again.",
  no_refresh_token:
    "Google didn't give a lasting sign-in. Remove the app's access in your Google account, then connect again.",
  scope: "Allow managing your YouTube comments on Google's screen, or replies can't be posted.",
  access_denied: "You cancelled on Google's screen.",
};

function Setup() {
  return (
    <Card className="space-y-3 text-sm">
      <h2 className="text-lg leading-snug font-semibold">Set up YouTube (once)</h2>
      <ol className="list-decimal space-y-1.5 pl-5 text-neutral-700">
        <li>
          In Google Cloud Console, create a project and enable <b>YouTube Data API v3</b>.
        </li>
        <li>
          OAuth consent screen: External, add your Google account as a test user, then press <b>Publish app</b> (In
          production). In Testing mode Google ends the sign-in after 7 days. Google shows an “unverified app” warning
          when you connect: that&apos;s expected for your own channel.
        </li>
        <li>
          Open Credentials, press Create OAuth client ID and choose Web application. Authorised redirect URI:{" "}
          <code className="rounded bg-neutral-100 px-1 break-all">{redirectUri()}</code>
        </li>
        <li>
          Put the client ID and secret in .env as GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, restart, and come back
          here.
        </li>
      </ol>
    </Card>
  );
}

async function YouTube({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  if (!youtubeConfigured()) return <Setup />;

  const account = await db.account.findUnique({ where: { channel: "YOUTUBE" } });
  const banners = (
    <>
      {sp.connected && (
        <Notice>YouTube connected. Press Refresh YouTube to read your latest Shorts and comments.</Notice>
      )}
      {sp.error && <Notice tone="error">{connectErrors[sp.error] ?? sp.error}</Notice>}
    </>
  );

  if (!account?.refreshToken) {
    return (
      <div className="space-y-4">
        {banners}
        <Card className="space-y-3 text-sm">
          <h2 className="text-lg leading-snug font-semibold">Connect your channel</h2>
          <p className="text-neutral-600">
            Sign in with the Google account that owns the Red Thread YouTube channel and allow managing comments.
            Nothing is read until you press Refresh.
          </p>
          <PendingAnchor href="/api/youtube/connect" className={buttonClass}>
            Connect YouTube
          </PendingAnchor>
        </Card>
      </div>
    );
  }

  const [quota, last, pending, recent, shorts, funnels] = await Promise.all([
    quotaToday(),
    getSetting("ytLastRefresh"),
    db.comment.findMany({
      where: { channel: "YOUTUBE", replyDraft: { not: null }, publicReplyId: null, skipReason: null },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: { trigger: { select: { name: true } } },
    }),
    db.comment.findMany({
      where: { channel: "YOUTUBE" },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { trigger: { select: { name: true } } },
    }),
    db.post.findMany({
      where: { channel: "YOUTUBE" },
      orderBy: [{ postedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 12,
      include: { code: true },
    }),
    contentFunnels(daysAgo(30)),
  ]);
  const videos = new Map(
    (
      await db.post.findMany({
        where: { channel: "YOUTUBE", externalId: { in: [...new Set(recent.map((c) => c.mediaId))] } },
        include: { code: true },
      })
    ).map((p) => [p.externalId, p]),
  );
  const canSend = Math.floor(quota.left / UNITS.reply);
  const pct = Math.min(100, Math.round((quota.used / quota.limit) * 100));

  return (
    <div className="space-y-6">
      {banners}
      {sp.refreshed && last && (
        <Notice>
          {last.newVideos} new {last.newVideos === 1 ? "video" : "videos"}, {last.newComments} new{" "}
          {last.newComments === 1 ? "comment" : "comments"}, {last.matched} {last.matched === 1 ? "looks" : "look"} like
          buyers{last.autoSent ? `, ${last.autoSent} replied automatically` : ""}.
          {last.fallback && " (Read your recent videos one by one: the channel-wide comment list wasn't available.)"}
        </Notice>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug font-semibold">{account.username}</h2>
            <p className="text-xs text-neutral-500">
              {last ? `Last refreshed ${formatDateTime(new Date(last.at))}` : "Not refreshed yet"}. New
              comments show up when you press Refresh.
            </p>
          </div>
          <ActionForm action={refreshYouTubeAction}>
            <SubmitButton className={buttonClass}>Refresh YouTube</SubmitButton>
          </ActionForm>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-neutral-600">
            <span>
              YouTube allowance used today: {pct}%
            </span>
            <span>Resets {formatDateTime(quota.resetsAt)}</span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-neutral-200"
            role="meter"
            aria-valuenow={quota.used}
            aria-valuemin={0}
            aria-valuemax={quota.limit}
            aria-label="YouTube quota used today"
          >
            <div
              className={`h-full ${pct > 85 ? "bg-red-600" : pct > 60 ? "bg-haldi" : "bg-green-600"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-neutral-500">
            Enough left for {canSend.toLocaleString("en-IN")} more {canSend === 1 ? "reply" : "replies"} today.
          </p>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">Replies to check {pending.length > 0 && <Badge tone="amber">{pending.length}</Badge>}</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Nothing waiting. Press Refresh YouTube to read new comments; matches from your YouTube automations appear
            here.
          </p>
        ) : (
          <ActionForm action={sendYouTubeReplies} className="space-y-3">
            {pending.map((c) => {
              const video = videos.get(c.mediaId);
              return (
                <div
                  key={c.id}
                  className="space-y-2 border-t border-neutral-100 pt-3 text-sm first:border-0 first:pt-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      name="send"
                      value={c.id}
                      defaultChecked
                      aria-label={`Send reply to ${c.fromUsername}`}
                    />
                    <span className="font-medium">{c.fromUsername}</span>
                    <span className="text-xs text-neutral-500">{formatDateTime(c.createdAt)}</span>
                    {video && (
                      <a
                        href={video.url ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-accent-strong hover:underline"
                      >
                        {video.code?.code}: {postTitle(video)}
                      </a>
                    )}
                    {c.trigger && <Badge>{c.trigger.name}</Badge>}
                  </div>
                  <p className="rounded-lg bg-neutral-100 px-3 py-2">“{c.text}”</p>
                  <textarea
                    name={`text_${c.id}`}
                    defaultValue={c.replyDraft ?? ""}
                    aria-label={`Reply to ${c.fromUsername}`}
                    rows={2}
                    maxLength={1000}
                    className={inputClass}
                  />
                  {c.error && <p className="text-xs text-accent">Last try failed: {c.error}</p>}
                  <SubmitButton
                    action={skipYouTubeReply.bind(null, c.id)}
                    className="text-sm text-neutral-500 hover:text-accent hover:underline"
                  >
                    Don&apos;t reply to this one
                  </SubmitButton>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-3">
              <SubmitButton className={buttonClass}>Send ticked replies</SubmitButton>
              {pending.length > canSend && (
                <span className="text-xs text-neutral-500">
                  YouTube&apos;s daily allowance covers the first {canSend} today. Send the rest tomorrow.
                </span>
              )}
            </div>
          </ActionForm>
        )}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Recent comments</h2>
          {recent.length === 0 && <p className="text-sm text-neutral-500">None yet.</p>}
          {recent.map((c) => {
            const video = videos.get(c.mediaId);
            const status = c.publicReplyId
              ? { tone: "green" as const, label: "Replied" }
              : c.skipReason === "skipped"
                ? { tone: "grey" as const, label: "Skipped" }
                : c.skipReason === "already_replied"
                  ? { tone: "grey" as const, label: "Already replied before" }
                  : c.replyDraft
                    ? { tone: "amber" as const, label: "Waiting for you" }
                    : { tone: "grey" as const, label: "No automation matched" };
            return (
              <div key={c.id} className="space-y-1 border-t border-neutral-100 pt-2 text-sm first:border-0 first:pt-0">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/inbox/${c.contactId}`} className="font-medium hover:underline">
                    {c.fromUsername}
                  </Link>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <span className="text-xs text-neutral-500">
                    {formatDateTime(c.createdAt)}
                    {video ? `, on ${video.code?.code}` : ""}
                  </span>
                </p>
                <p className="break-words text-neutral-800">{c.text}</p>
                {c.publicReplyId && c.replyDraft && <p className="text-xs text-neutral-500">You: {c.replyDraft}</p>}
                {!c.publicReplyId && (
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-accent-strong">Reply</summary>
                    <ActionForm action={replyYouTubeComment} className="mt-1 flex gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input
                        name="text"
                        aria-label={`Reply to ${c.fromUsername}`}
                        required
                        maxLength={1000}
                        defaultValue={c.replyDraft ?? ""}
                        className={inputClass}
                      />
                      <SubmitButton className={secondaryButtonClass}>Reply</SubmitButton>
                    </ActionForm>
                  </details>
                )}
              </div>
            );
          })}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-lg leading-snug font-semibold">Your latest uploads</h2>
          {shorts.length === 0 && <p className="text-sm text-neutral-500">Press Refresh YouTube to read them.</p>}
          {shorts.map((p) => (
            <div key={p.id} className="flex gap-2 text-sm">
              {p.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              )}
              <div className="min-w-0">
                <a href={p.url ?? "#"} target="_blank" rel="noreferrer" className="line-clamp-2 hover:underline">
                  {postTitle(p)}
                </a>
                <p className="text-xs text-neutral-500">
                  <span className="font-semibold text-neutral-700">{p.code?.code}</span>, {p.label ?? "Video"},{" "}
                  {peopleCount(funnels.byPost.get(p.id)?.people ?? 0)} in 30 days
                </p>
              </div>
            </div>
          ))}
          <Link href="/content" className="block text-sm font-medium text-accent-strong hover:underline">
            Group them with your Reels on Content
          </Link>
          <ActionForm action={disconnectYouTube} className="border-t border-neutral-100 pt-2">
            <SubmitButton
              className={dangerButtonClass}
              confirm={{ title: "Disconnect YouTube?", body: "The app stops reading comments until you connect again. Nothing on YouTube changes.", action: "Disconnect" }}
            >
              Disconnect YouTube
            </SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}

export default function YouTubePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="YouTube" help={help.youtube} />
      <Suspense fallback={<Loading />}>
        <YouTube searchParams={searchParams} />
      </Suspense>
    </>
  );
}
