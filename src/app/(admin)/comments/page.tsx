import { Suspense } from "react";
import { connection } from "next/server";
import { dismissWebhookEvent, retryWebhookEvent } from "@/app/actions";
import { Badge, Card, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { channelLabel } from "@/lib/channels";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

const statusTone = {
  LINK_SENT: "green",
  AWAITING_FOLLOW: "amber",
  AWAITING_TAP: "grey",
} as const;

type SearchParams = Promise<{ retried?: string }>;

async function CommentTable({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { retried } = await searchParams;
  const [comments, failedEvents] = await Promise.all([
    db.comment.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { trigger: { select: { name: true } }, session: { include: { shortLink: true } } },
    }),
    db.webhookEvent.findMany({ where: { status: "FAILED" }, orderBy: { receivedAt: "desc" }, take: 10 }),
  ]);

  return (
    <div className="space-y-6">
      {retried && (
        <p
          className={`rounded-md border px-3 py-2 text-sm ${
            retried === "ok" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-accent-strong"
          }`}
        >
          {retried === "ok" ? "Retried: it went through this time." : "Retried, and it failed again. The reason is below."}
        </p>
      )}
      {failedEvents.length > 0 && (
        <Card className="space-y-3 border-red-200">
          <div>
            <h2 className="font-medium text-accent-strong">Failed webhook events</h2>
            <p className="text-xs text-neutral-500">
              The app tries again by itself after 2 minutes, 10 minutes and 1 hour. After that, use Retry, or Dismiss
              once you&apos;ve handled it by hand.
            </p>
          </div>
          {failedEvents.map((e) => (
            <div key={e.id} className="flex flex-wrap items-start gap-3 border-t border-red-100 pt-3 text-sm">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-neutral-700">
                  {formatDateTime(e.receivedAt)} · {e.kind} · {e.attempts} {e.attempts === 1 ? "try" : "tries"}
                </p>
                <p className="break-words text-neutral-900">{e.error}</p>
                <p className="text-xs text-neutral-500">
                  {e.nextAttemptAt ? `Next automatic try ${formatDateTime(e.nextAttemptAt)}` : "No more automatic tries."}
                </p>
              </div>
              <div className="flex gap-2">
                <form action={retryWebhookEvent}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className={secondaryButtonClass}>Retry</button>
                </form>
                <form action={dismissWebhookEvent}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className={secondaryButtonClass}>Dismiss</button>
                </form>
              </div>
            </div>
          ))}
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-4 py-2 font-medium">From</th>
              <th className="px-4 py-2 font-medium">Comment</th>
              <th className="px-4 py-2 font-medium">Automation</th>
              <th className="px-4 py-2 font-medium">Result</th>
              <th className="px-4 py-2 font-medium">Clicks</th>
            </tr>
          </thead>
          <tbody>
            {comments.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-neutral-500">
                  No comments yet. Comment on one of your posts from another account to test.
                </td>
              </tr>
            )}
            {comments.map((c) => (
              <tr key={c.id} className="border-b border-neutral-100 align-top last:border-0">
                <td className="whitespace-nowrap px-4 py-2 text-neutral-500">{formatDateTime(c.createdAt)}</td>
                <td className="space-y-1 px-4 py-2">
                  <Badge>{channelLabel[c.channel]}</Badge>
                  <p>{c.fromUsername ? (c.channel === "INSTAGRAM" ? `@${c.fromUsername}` : c.fromUsername) : c.fromId}</p>
                </td>
                <td className="max-w-xs px-4 py-2">{c.text}</td>
                <td className="px-4 py-2">{c.trigger?.name ?? <span className="text-neutral-400">none</span>}</td>
                <td className="space-y-1 px-4 py-2">
                  {c.session ? (
                    <Badge tone={statusTone[c.session.status]}>{c.session.status.replaceAll("_", " ").toLowerCase()}</Badge>
                  ) : c.skipReason ? (
                    <Badge>{c.skipReason.replaceAll("_", " ")}</Badge>
                  ) : (
                    <Badge>no match</Badge>
                  )}
                  {c.error && <p className="text-xs text-accent">{c.error}</p>}
                </td>
                <td className="px-4 py-2">{c.session?.shortLink?.clicks ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function CommentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="Comment log" help={help.comments} />
      <Suspense fallback={<Loading />}>
        <CommentTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}
