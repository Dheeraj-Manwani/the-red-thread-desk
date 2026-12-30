"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { moveOrderStage } from "@/app/actions";
import { Spinner } from "@/components/pending";
import { settle, toast } from "@/components/toast";

export type BoardCard = {
  id: string;
  label: string;
  stage: string;
  who: string;
  couple: string | null;
  occasion: string | null;
  title: string;
  amountInr: number;
  paid: boolean;
  eventDate: string | null;
  daysToEvent: number | null;
  /** Paid orders: on track / at risk / overdue / waiting for details. */
  track: { label: string; tone: "green" | "amber" | "red" | "grey" } | null;
  /** Why the event is too close for the normal delivery time, if it is. */
  rush: string | null;
};

const chip = {
  green: "bg-green-100 text-green-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-accent-strong",
  grey: "bg-neutral-100 text-neutral-600",
};

/** Kanban by stage. Drag a card to another column to move it. */
export function Board({ cards, stages }: { cards: BoardCard[]; stages: { id: string; label: string }[] }) {
  const router = useRouter();
  const [saving, startMove] = useTransition();
  const [moved, setMoved] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const [optimistic, move] = useOptimistic(cards, (state, { id, stage }: { id: string; stage: string }) =>
    state.map((c) => (c.id === id ? { ...c, stage } : c)),
  );

  function drop(stage: string, id: string) {
    setOver(null);
    const card = optimistic.find((c) => c.id === id);
    if (!card || card.stage === stage) return;
    setMoved(id);
    startMove(async () => {
      move({ id, stage });
      const result = await settle(() => moveOrderStage(id, stage));
      if (!("error" in result)) toast(`${card.label} moved to ${stages.find((s) => s.id === stage)?.label}.`);
      router.refresh();
    });
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {stages.map((s) => {
        const column = optimistic.filter((c) => c.stage === s.id);
        return (
          <div
            key={s.id}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(s.id);
            }}
            onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
            onDrop={(e) => drop(s.id, e.dataTransfer.getData("text/plain"))}
            className={`w-64 shrink-0 space-y-2 rounded-lg border p-2 ${
              over === s.id ? "border-red-400 bg-red-50" : "border-neutral-200 bg-neutral-100"
            }`}
          >
            <h2 className="px-1 text-sm font-medium text-neutral-700">
              {s.label} <span className="text-neutral-400">{column.length}</span>
            </h2>
            {column.map((c) => (
              <Link
                key={c.id}
                href={`/orders/${c.id}`}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
                className="block space-y-1 rounded-md border border-neutral-200 bg-surface p-2 text-xs shadow-sm hover:border-neutral-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-neutral-900">{c.couple ?? c.who}</span>
                  {c.paid ? (
                    <span className="rounded bg-green-100 px-1.5 text-green-800">paid</span>
                  ) : (
                    <span className="rounded bg-neutral-100 px-1.5 text-neutral-600">unpaid</span>
                  )}
                </div>
                <p className="text-neutral-600">
                  {c.title} · ₹{c.amountInr.toLocaleString("en-IN")}
                </p>
                <p className="text-neutral-500">
                  {[c.occasion, c.eventDate].filter(Boolean).join(" · ")}
                  {c.daysToEvent !== null && (
                    <span className={c.daysToEvent <= 7 ? " font-medium text-accent" : ""}>
                      {" "}
                      · {c.daysToEvent >= 0 ? `${c.daysToEvent} d to go` : "event passed"}
                    </span>
                  )}
                </p>
                {(c.track || c.rush) && (
                  <p className="flex flex-wrap gap-1">
                    {c.track && c.track.label !== "Delivered" && (
                      <span className={`rounded px-1.5 ${chip[c.track.tone]}`}>{c.track.label}</span>
                    )}
                    {c.rush && (
                      <span title={c.rush} className={`rounded px-1.5 ${chip.amber}`}>
                        Rush
                      </span>
                    )}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-neutral-400">
                  {c.label}
                  {saving && moved === c.id && <Spinner className="h-3 w-3" />}
                </p>
              </Link>
            ))}
          </div>
        );
      })}
    </div>
  );
}
