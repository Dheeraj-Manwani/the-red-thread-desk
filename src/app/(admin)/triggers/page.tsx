import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { deleteTrigger, toggleTrigger } from "@/app/actions";
import { triggerTypeLabel } from "@/app/(admin)/triggers/trigger-types";
import { isCatchAll } from "@/lib/engine/triggers";
import { Badge, buttonClass, Card, dangerButtonClass, Empty, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { ActionForm, LinkSpinner, SubmitButton } from "@/components/pending";

const scopeLabel = {
  COMMENT: { POSTS: "Chosen posts", ALL_POSTS: "All posts", DEFAULT: "When nothing else fits" },
  STORY_REPLY: { POSTS: "Chosen stories", ALL_POSTS: "Every story", DEFAULT: "When nothing else fits" },
  DM_KEYWORD: { POSTS: "Messages", ALL_POSTS: "Every message", DEFAULT: "When nothing else fits" },
} as const;

async function TriggerList() {
  await connection();
  const triggers = await db.trigger.findMany({
    orderBy: [{ channel: "asc" }, { kind: "asc" }, { scope: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { comments: true, sessions: { where: { status: "LINK_SENT" } } } } },
  });
  if (triggers.length === 0) {
    return (
      <Empty
        title="No automations yet"
        action={
          <Link href="/triggers/new" className={`relative ${buttonClass}`}>
            Make the first one
            <LinkSpinner />
          </Link>
        }
      >
        An automation answers a comment, a story reply or a message for you, day and night.
      </Empty>
    );
  }
  return (
    <div className="space-y-3">
      {triggers.map((t) => (
        <Card key={t.id} className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-72 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/triggers/${t.id}`} className="text-base font-semibold hover:underline">
                {t.name}
              </Link>
              <Badge tone={t.active ? "green" : "grey"}>{t.active ? "Live" : "Paused"}</Badge>
              <Badge>{triggerTypeLabel(t.channel, t.kind)}</Badge>
              {/* A catch-all DM or story reply is always the fallback, so its scope says nothing more. */}
              {!(isCatchAll(t) && t.kind !== "COMMENT") && <Badge>{scopeLabel[t.kind][t.scope]}</Badge>}
              {isCatchAll(t) && <Badge tone="amber">Catch all</Badge>}
              {t.followGate && t.channel === "INSTAGRAM" && <Badge tone="amber">Asks for a follow</Badge>}
            </div>
            <p className="text-sm text-neutral-600">
              {isCatchAll(t) ? "Answers what no other automation did" : `Answers: ${t.keywords.join(", ") || "no words yet"}`}
              {t.intents.length > 0 && `. AI also spots: ${t.intents.join(", ")}`}
              {t.scope === "POSTS" && `, on ${t.mediaIds.length} post${t.mediaIds.length === 1 ? "" : "s"}`}
            </p>
            <p className="text-sm text-neutral-500">
              {t.kind === "COMMENT" ? `${t._count.comments} comments matched, ` : ""}
              {t._count.sessions} {t.linkUrl || t.flowId ? "links" : "replies"} sent
            </p>
          </div>
          <div className="flex gap-2">
            <ActionForm action={toggleTrigger}>
              <input type="hidden" name="id" value={t.id} />
              <SubmitButton className={secondaryButtonClass}>{t.active ? "Pause" : "Resume"}</SubmitButton>
            </ActionForm>
            <ActionForm action={deleteTrigger}>
              <input type="hidden" name="id" value={t.id} />
              <SubmitButton
                className={dangerButtonClass}
                confirm={{ title: `Delete “${t.name}”?`, body: "It stops answering right away. To stop it for a while, use Pause instead.", action: "Delete automation" }}
              >
                Delete
              </SubmitButton>
            </ActionForm>
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function TriggersPage() {
  return (
    <>
      <PageTitle title="Automations" help={help.automations}>
        <Link href="/triggers/new" className={`relative ${buttonClass}`}>
          New automation
          <LinkSpinner />
        </Link>
      </PageTitle>
      <Suspense fallback={<Loading shape="table" />}>
        <TriggerList />
      </Suspense>
    </>
  );
}
