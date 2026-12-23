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
import { Badge, buttonClass, Card, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { contentFunnels, peopleCount, postTitle } from "@/lib/content";
import { db } from "@/lib/db";
import { daysAgo, formatDateTime } from "@/lib/format";
import { getSetting } from "@/lib/settings";
import { quotaToday, redirectUri, UNITS, youtubeConfigured } from "@/lib/youtube";

type SearchParams = Promise<Record<string, string | undefined>>;

const connectErrors: Record<string, string> = {
  state: "The sign-in link expired or was opened in another browser. Press Connect YouTube again.",
  no_code: "Google didn't send a sign-in code. Try again.",
  no_refresh_token:
    "Google didn't give a lasting sign-in. Remove the app's access in your Google account, then connect again.",
  scope: "Allow managing your YouTube comments on Google's screen, or replies can't be posted.",
  access_denied: "You cancelled on Google's screen.",
};

function Notice({ tone, children }: { tone: "green" | "red" | "amber"; children: React.ReactNode }) {
  const tones = {
    green: "border-green-200 bg-green-50 text-green-800",
    red: "border-red-200 bg-red-50 text-accent-strong",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
  };
  return <div className={`rounded-md border px-3 py-2 text-sm ${tones[tone]}`}>{children}</div>;
}

function Setup() {
  return (
    <Card className="space-y-3 text-sm">
      <h2 className="font-medium">Set up YouTube (once)</h2>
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
          Credentials → Create OAuth client ID → Web application. Authorised redirect URI:{" "}
          <code className="rounded bg-neutral-100 px-1">{redirectUri()}</code>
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
        <Notice tone="green">YouTube connected. Press Refresh YouTube to read your latest Shorts and comments.</Notice>
      )}
      {sp.disconnected && <Notice tone="green">YouTube disconnected. Your posts, comments and numbers stay.</Notice>}
      {sp.error && <Notice tone="red">{connectErrors[sp.error] ?? sp.error}</Notice>}
      {sp.sent !== undefined && (
        <Notice tone={Number(sp.failed) || Number(sp.noquota) ? "amber" : "green"}>
          Posted {sp.sent} {sp.sent === "1" ? "reply" : "replies"}.
          {Number(sp.failed) > 0 && ` ${sp.failed} failed (the reason is on each one below).`}
          {Number(sp.noquota) > 0 && ` ${sp.noquota} not sent: not enough quota left today.`}
        </Notice>
      )}
    </>
  );

  if (!account?.refreshToken) {
    return (
      <div className="space-y-4">
        {banners}
        <Card className="space-y-3 text-sm">
          <h2 className="font-medium">Connect your channel</h2>
          <p className="text-neutral-600">
            Sign in with the Google account that owns the Red Thread YouTube channel and allow managing comments.
            Nothing is read until you press Refresh.
          </p>
          <a href="/api/youtube/connect" className={buttonClass}>
            Connect YouTube
          </a>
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
        <Notice tone={last.newComments || last.newVideos ? "green" : "amber"}>
          {last.newVideos} new {last.newVideos === 1 ? "video" : "videos"}, {last.newComments} new{" "}
          {last.newComments === 1 ? "comment" : "comments"}, {last.matched} {last.matched === 1 ? "looks" : "look"} like
          buyers{last.autoSent ? `, ${last.autoSent} replied automatically` : ""}. Used {last.units} units.
          {last.fallback && " (Read your recent videos one by one: the channel-wide comment list wasn't available.)"}
        </Notice>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-medium">{account.username}</h2>
            <p className="text-xs text-neutral-500">
              {last ? `Last refreshed ${formatDateTime(new Date(last.at))}` : "Not refreshed yet"} · a refresh uses
              about 2–7 units
            </p>
          </div>
          <form action={refreshYouTubeAction}>
            <button className={buttonClass}>Refresh YouTube</button>
          </form>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-neutral-600">
            <span>
              Today: {quota.used.toLocaleString("en-IN")} of {quota.limit.toLocaleString("en-IN")} units used
            </span>
            <span>Resets {formatDateTime(quota.resetsAt)}</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-neutral-100"
            role="meter"
            aria-valuenow={quota.used}
            aria-valuemin={0}
            aria-valuemax={quota.limit}
            aria-label="YouTube quota used today"
          >
            <div
              className={`h-full ${pct > 85 ? "bg-red-600" : pct > 60 ? "bg-amber-500" : "bg-green-600"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-neutral-500">
            Each reply uses {UNITS.reply} units: enough left for {canSend.toLocaleString("en-IN")} more today.
          </p>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Replies to review ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Nothing waiting. Press Refresh YouTube to read new comments; matches from your YouTube automations appear
            here.
          </p>
        ) : (
          <form action={sendYouTubeReplies} className="space-y-3">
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
                        {video.code?.code} · {postTitle(video)}
                      </a>
                    )}
                    {c.trigger && <Badge>{c.trigger.name}</Badge>}
                  </div>
                  <p className="rounded bg-neutral-50 px-3 py-2 text-neutral-800">“{c.text}”</p>
                  <textarea
                    name={`text_${c.id}`}
                    defaultValue={c.replyDraft ?? ""}
                    rows={2}
                    maxLength={1000}
                    className={inputClass}
                  />
                  {c.error && <p className="text-xs text-accent">Last try failed: {c.error}</p>}
                  <button
                    formAction={skipYouTubeReply.bind(null, c.id)}
                    className="text-xs text-neutral-500 hover:text-accent hover:underline"
                  >
                    Skip (no reply)
                  </button>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-3">
              <button className={buttonClass}>Send ticked replies</button>
              <span className="text-xs text-neutral-500">
                {UNITS.reply} units each · all {pending.length} would use{" "}
                {(pending.length * UNITS.reply).toLocaleString("en-IN")} of {quota.left.toLocaleString("en-IN")} left
                {pending.length > canSend && ` · only the first ${canSend} would go today`}
              </span>
            </div>
          </form>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Card className="space-y-2">
          <h2 className="font-medium">Recent comments</h2>
          {recent.length === 0 && <p className="text-sm text-neutral-500">None yet.</p>}
          {recent.map((c) => {
            const video = videos.get(c.mediaId);
            const status = c.publicReplyId
              ? { tone: "green" as const, label: "replied" }
              : c.skipReason === "skipped"
                ? { tone: "grey" as const, label: "skipped" }
                : c.skipReason === "already_replied"
                  ? { tone: "grey" as const, label: "already replied before" }
                  : c.replyDraft
                    ? { tone: "amber" as const, label: "waiting for review" }
                    : { tone: "grey" as const, label: "no match" };
            return (
              <div key={c.id} className="space-y-1 border-t border-neutral-100 pt-2 text-sm first:border-0 first:pt-0">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/inbox/${c.contactId}`} className="font-medium hover:underline">
                    {c.fromUsername}
                  </Link>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <span className="text-xs text-neutral-500">
                    {formatDateTime(c.createdAt)}
                    {video ? ` · ${video.code?.code}` : ""}
                  </span>
                </p>
                <p className="break-words text-neutral-800">{c.text}</p>
                {c.publicReplyId && c.replyDraft && <p className="text-xs text-neutral-500">You: {c.replyDraft}</p>}
                {!c.publicReplyId && (
                  <details>
                    <summary className="cursor-pointer text-xs text-accent-strong">Reply ({UNITS.reply} units)</summary>
                    <form action={replyYouTubeComment} className="mt-1 flex gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input
                        name="text"
                        required
                        maxLength={1000}
                        defaultValue={c.replyDraft ?? ""}
                        className={`${inputClass} py-1`}
                      />
                      <button className={`${secondaryButtonClass} py-1`}>Reply</button>
                    </form>
                  </details>
                )}
              </div>
            );
          })}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-medium">Your latest uploads</h2>
          {shorts.length === 0 && <p className="text-sm text-neutral-500">Press Refresh YouTube to read them.</p>}
          {shorts.map((p) => (
            <div key={p.id} className="flex gap-2 text-sm">
              {p.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
              )}
              <div className="min-w-0">
                <a href={p.url ?? "#"} target="_blank" rel="noreferrer" className="line-clamp-2 hover:underline">
                  {postTitle(p)}
                </a>
                <p className="text-xs text-neutral-500">
                  <span className="font-mono font-semibold text-neutral-700">{p.code?.code}</span> ·{" "}
                  {p.label ?? "Video"} · {peopleCount(funnels.byPost.get(p.id)?.people ?? 0)} (30 days)
                </p>
              </div>
            </div>
          ))}
          <Link href="/content" className="text-sm underline">
            Group them with your Reels on Content
          </Link>
          <form action={disconnectYouTube} className="border-t border-neutral-100 pt-2">
            <button className="text-xs text-neutral-500 hover:text-accent hover:underline">Disconnect YouTube</button>
          </form>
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
