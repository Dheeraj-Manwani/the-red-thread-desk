import { Suspense } from "react";
import { connection } from "next/server";
import { dismissWebhookEvent, retryWebhookEvent } from "@/app/actions";
import { Badge, Card, Loading, PageTitle, secondaryButtonClass, SectionTitle } from "@/components/ui";
import { help } from "@/content/help";
import { channelLabel } from "@/lib/channels";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/pending";

const statusLabel = { LINK_SENT: "Link sent", AWAITING_FOLLOW: "Waiting for a follow", AWAITING_TAP: "Waiting for a tap" } as const;
const statusTone = {
  LINK_SENT: "green",
  AWAITING_FOLLOW: "amber",
  AWAITING_TAP: "grey",
} as const;

/** "already_replied" as words: "Already replied". */
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");

async function CommentTable() {
  await connection();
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
      {failedEvents.length > 0 && (
        <Card className="space-y-3 border-red-300">
          <SectionTitle
            title="These didn't go through"
            note="The app tries again by itself once a day, up to three times. Press Try again to do it now, or Dismiss once you've handled it by hand."
          />
          {failedEvents.map((e) => (
            <div key={e.id} className="flex flex-wrap items-start gap-3 border-t border-neutral-100 pt-3 text-sm">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-neutral-700">
                  {formatDateTime(e.receivedAt)}, {e.kind}, {e.attempts} {e.attempts === 1 ? "try" : "tries"}
                </p>
                <p className="break-words text-neutral-900">{e.error}</p>
                <p className="text-xs text-neutral-500">
                  {e.nextAttemptAt ? `Next automatic try ${formatDateTime(e.nextAttemptAt)}` : "No more automatic tries."}
                </p>
              </div>
              <div className="flex gap-2">
                <ActionForm action={retryWebhookEvent}>
                  <input type="hidden" name="id" value={e.id} />
                  <SubmitButton className={secondaryButtonClass}>Try again</SubmitButton>
                </ActionForm>
                <ActionForm action={dismissWebhookEvent}>
                  <input type="hidden" name="id" value={e.id} />
                  <SubmitButton className={secondaryButtonClass}>Dismiss</SubmitButton>
                </ActionForm>
              </div>
            </div>
          ))}
        </Card>
      )}
      <Card flush className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>When</th>
              <th>From</th>
              <th>Comment</th>
              <th>Automation</th>
              <th>Result</th>
              <th className="num">Link clicks</th>
            </tr>
          </thead>
          <tbody>
            {comments.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10! text-center text-neutral-500">
                  No comments yet. Comment on one of your posts from another account to test.
                </td>
              </tr>
            )}
            {comments.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap text-neutral-500">{formatDateTime(c.createdAt)}</td>
                <td className="space-y-1">
                  <Badge>{channelLabel[c.channel]}</Badge>
                  <p>{c.fromUsername ? (c.channel === "INSTAGRAM" ? `@${c.fromUsername}` : c.fromUsername) : c.fromId}</p>
                </td>
                <td className="max-w-xs">{c.text}</td>
                <td>{c.trigger?.name ?? <span className="text-neutral-400">none</span>}</td>
                <td className="space-y-1">
                  {c.session ? (
                    <Badge tone={statusTone[c.session.status]}>{statusLabel[c.session.status]}</Badge>
                  ) : c.skipReason ? (
                    <Badge>{sentence(c.skipReason)}</Badge>
                  ) : (
                    <Badge>No automation matched</Badge>
                  )}
                  {c.error && <p className="text-xs text-accent">{c.error}</p>}
                </td>
                <td className="num">{c.session?.shortLink?.clicks ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function CommentsPage() {
  return (
    <>
      <PageTitle title="Comment log" help={help.comments} />
      <Suspense fallback={<Loading shape="table" />}>
        <CommentTable />
      </Suspense>
    </>
  );
}
