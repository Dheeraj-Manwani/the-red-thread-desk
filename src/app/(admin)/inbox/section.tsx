"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

// Pressing a button on the chat page redraws it, so which panels you opened is remembered here.
const opened = new Map<string, boolean>();

/** A panel that stays folded until you need it. `id` must be different for every chat and panel. */
export function Section({ id, title, note, open = false, children }: { id: string; title: string; note?: string; open?: boolean; children: ReactNode }) {
  return (
    <details
      open={opened.get(id) ?? open}
      onToggle={(event) => opened.set(id, event.currentTarget.open)}
      className="group rounded-xl border border-neutral-200 bg-surface text-sm shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-open:rotate-90" aria-hidden />
        {title}
        {note && <span className="ml-auto min-w-0 truncate text-xs font-normal text-neutral-500">{note}</span>}
      </summary>
      <div className="space-y-2 px-4 pb-4">{children}</div>
    </details>
  );
}
