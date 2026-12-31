import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { toggleSequence } from "@/app/actions";
import { ComingLater } from "@/components/coming-later";
import { Badge, buttonClass, Card, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { comingLater } from "@/lib/coming-later";
import { db } from "@/lib/db";
import { daysAgo } from "@/lib/format";
import { ensureDefaultSequences, startLabels, stopLabels } from "@/lib/followups";
import { ActionForm, LinkSpinner, SubmitButton } from "@/components/pending";

/** "2 h, then 18 h, then 2 days 4 h" → when each step goes out after the start. */
function stepTimes(delays: number[]) {
  let total = 0;
  return delays.map((d) => {
    total += d;
    return total < 48 ? `${total} hours` : `Day ${Math.round(total / 24)}`;
  });
}

async function Sequences() {
  await connection();
  await ensureDefaultSequences();
  const since = daysAgo(30);
  const [sequences, byStatus, byReason] = await Promise.all([
    db.sequence.findMany({ orderBy: { createdAt: "asc" }, include: { steps: { orderBy: { position: "asc" } } } }),
    db.enrollment.groupBy({ by: ["sequenceId", "status"], where: { startedAt: { gte: since } }, _count: { _all: true } }),
    db.enrollment.groupBy({
      by: ["sequenceId", "stopReason"],
      where: { startedAt: { gte: since }, status: "STOPPED" },
      _count: { _all: true },
    }),
  ]);
  const count = (id: string, status: string) =>
    byStatus.find((r) => r.sequenceId === id && r.status === status)?._count._all ?? 0;

  return (
    <div className="space-y-4">
      {comingLater.followUps && (
        <ComingLater>
          Follow-ups will be enabled in the future. They aren&apos;t needed for now, so nothing here is sent and nothing is
          charged. You can still read and edit the messages.
        </ComingLater>
      )}
      {sequences.map((s) => {
        const reasons = byReason.filter((r) => r.sequenceId === s.id && r.stopReason);
        return (
          <Card key={s.id} className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg leading-snug font-semibold">{s.name}</h2>
                <p className="text-sm text-neutral-500">Starts when: {startLabels[s.startsOn].toLowerCase()}</p>
              </div>
              <Badge tone={s.active ? "green" : "grey"}>{s.active ? "On" : "Off"}</Badge>
              {(s.active || !comingLater.followUps) && (
                <ActionForm action={toggleSequence.bind(null, s.id)}>
                  <SubmitButton className={s.active ? secondaryButtonClass : buttonClass}>{s.active ? "Turn off" : "Turn on"}</SubmitButton>
                </ActionForm>
              )}
              <Link href={`/sequences/${s.id}`} className={`relative ${secondaryButtonClass}`}>
                Edit steps
                <LinkSpinner />
              </Link>
            </div>
            <ol className="space-y-2 text-sm">
              {s.steps.map((step, i) => (
                <li key={step.id} className="flex gap-2">
                  <span className="w-20 shrink-0 text-neutral-500 tabular-nums">{stepTimes(s.steps.map((x) => x.delayHours))[i]}</span>
                  <span className="text-neutral-800">{step.text || <em className="text-neutral-500">WhatsApp template only</em>}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-neutral-500">
              Last 30 days: {count(s.id, "ACTIVE")} in progress, {count(s.id, "DONE")} got every step,{" "}
              {count(s.id, "STOPPED")} stopped
              {reasons.length > 0 &&
                ` (${reasons.map((r) => `${r._count._all} ${stopLabels[r.stopReason!] ?? r.stopReason}`).join(", ")})`}
            </p>
          </Card>
        );
      })}
    </div>
  );
}

export default function SequencesPage() {
  return (
    <>
      <PageTitle title="Follow-ups" help={help.sequences} />
      <Suspense fallback={<Loading shape="cards" />}>
        <Sequences />
      </Suspense>
    </>
  );
}
