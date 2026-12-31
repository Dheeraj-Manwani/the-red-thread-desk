"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { moveOrderStage } from "@/app/actions";
import { LinkSpinner, Spinner } from "@/components/pending";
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

/** Kanban by stage. Drag a card to another column, or pick the column on the card (phones can't drag). */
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
            className={`w-[17rem] shrink-0 space-y-2 rounded-xl p-2 transition-colors ${
              over === s.id ? "bg-red-50 outline-2 outline-red-400" : "bg-neutral-200/60"
            }`}
          >
            <h2 className="px-1.5 pt-1 text-sm font-semibold">
              {s.label} <span className="font-normal text-neutral-500 tabular-nums">{column.length}</span>
            </h2>
            {column.length === 0 && <p className="px-1.5 pb-2 text-xs text-neutral-500">Nothing here</p>}
            {column.map((c) => (
              <article
                key={c.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
                className="relative cursor-grab space-y-1.5 rounded-lg border border-neutral-200 bg-surface p-3 text-xs transition-colors hover:border-neutral-400 active:cursor-grabbing"
              >
                <div className="flex items-start justify-between gap-2">
                  {/* The link covers the whole card; the stage picker sits on top of it. */}
                  <Link href={`/orders/${c.id}`} draggable={false} className="min-w-0 text-sm font-semibold break-words after:absolute after:inset-0 after:rounded-lg">
                    {c.couple ?? c.who}
                    <LinkSpinner className="ml-1.5 h-3 w-3 align-[-0.1em]" />
                  </Link>
                  {c.paid ? (
                    <span className="rounded-md bg-green-100 px-1.5 py-0.5 font-medium text-green-800">Paid</span>
                  ) : (
                    <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-600">Not paid</span>
                  )}
                </div>
                <p className="text-neutral-600">
                  {c.title}, ₹{c.amountInr.toLocaleString("en-IN")}
                </p>
                {(c.occasion || c.eventDate) && (
                  <p className="text-neutral-500">
                    {[c.occasion ?? "Event", c.eventDate].filter(Boolean).join(", ")}
                    {c.daysToEvent !== null && (
                      <span className={c.daysToEvent <= 7 ? "font-semibold text-accent" : ""}>
                        {c.daysToEvent > 1 ? ` (in ${c.daysToEvent} days)` : c.daysToEvent === 1 ? " (tomorrow)" : c.daysToEvent === 0 ? " (today)" : " (passed)"}
                      </span>
                    )}
                  </p>
                )}
                {(c.track || c.rush) && (
                  <p className="flex flex-wrap gap-1">
                    {c.track && c.track.label !== "Delivered" && (
                      <span className={`rounded-md px-1.5 py-0.5 font-medium ${chip[c.track.tone]}`}>{c.track.label}</span>
                    )}
                    {c.rush && (
                      <span title={c.rush} className={`rounded-md px-1.5 py-0.5 font-medium ${chip.amber}`}>
                        Rush
                      </span>
                    )}
                  </p>
                )}
                <div className="flex items-center justify-between gap-1.5 text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    {c.label}
                    {saving && moved === c.id && <Spinner className="h-3 w-3" />}
                  </span>
                  <select
                    value={c.stage}
                    onChange={(e) => drop(e.target.value, c.id)}
                    aria-label={`Move ${c.label} to another stage`}
                    title="Move to another stage"
                    className="relative z-10 -mr-1 max-w-32 rounded-md bg-transparent py-0.5 text-right text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                  >
                    {stages.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            ))}
          </div>
        );
      })}
    </div>
  );
}
