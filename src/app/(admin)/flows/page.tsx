import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createFlow, deleteFlow } from "@/app/actions";
import { buttonClass, Card, dangerButtonClass, Empty, Field, inputClass, Loading, PageTitle } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { parseGraph } from "@/lib/flows/graph";
import { formatDateTime } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/pending";

async function FlowList() {
  await connection();
  const flows = await db.flow.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      triggers: { select: { id: true, name: true } },
      iceBreakers: { select: { id: true, question: true } },
      _count: { select: { runs: true } },
    },
  });
  return (
    <div className="space-y-3">
      <Card>
        <ActionForm action={createFlow} className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-sm">
            <Field label="Name a new flow">
              <input name="name" required maxLength={80} placeholder="Package enquiry" className={inputClass} />
            </Field>
          </div>
          <SubmitButton className={buttonClass}>Create flow</SubmitButton>
        </ActionForm>
      </Card>
      {flows.length === 0 && (
        <Empty title="No flows yet">
          A flow is a chat with several steps: it asks questions, shows packages and sends the payment link. Name one above
          to start.
        </Empty>
      )}
      {flows.map((f) => {
        const steps = parseGraph(f.graph).nodes.length - 1;
        const usedBy = [...f.triggers.map((t) => t.name), ...f.iceBreakers.map((i) => `ice breaker “${i.question}”`)];
        return (
          <Card key={f.id} className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 basis-72 space-y-1">
              <Link href={`/flows/${f.id}`} className="text-base font-semibold hover:underline">
                {f.name}
              </Link>
              <p className="text-sm text-neutral-600">
                {steps} step{steps === 1 ? "" : "s"}, used in {f._count.runs} {f._count.runs === 1 ? "chat" : "chats"}, edited {formatDateTime(f.updatedAt)}
              </p>
              <p className="text-sm text-neutral-500">{usedBy.length ? `Started by ${usedBy.join(", ")}` : "Nothing starts it yet. Pick it in an automation or ice breaker."}</p>
            </div>
            <ActionForm action={deleteFlow}>
              <input type="hidden" name="id" value={f.id} />
              <SubmitButton
                className={dangerButtonClass}
                confirm={{
                  title: `Delete “${f.name}”?`,
                  body: "Chats in the middle of it stop there, and nothing can start it any more.",
                  action: "Delete flow",
                }}
              >
                Delete
              </SubmitButton>
            </ActionForm>
          </Card>
        );
      })}
    </div>
  );
}

export default function FlowsPage() {
  return (
    <>
      <PageTitle title="Flows" help={help.flows} />
      <Suspense fallback={<Loading shape="cards" />}>
        <FlowList />
      </Suspense>
    </>
  );
}
