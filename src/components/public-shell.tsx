import type { ReactNode } from "react";
import { ThreadMark } from "@/components/thread";

/** Frame for customer pages (/f, /p): the thread tied at the top, a title, and a narrow column that suits phones. */
export function PublicShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-neutral-50">
      <PublicBand />
      <main className="mx-auto max-w-lg px-4 pb-16">
        <header className="mt-5 mb-7">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-base text-neutral-600">{subtitle}</p>}
        </header>
        {children}
      </main>
    </div>
  );
}

/** The thread pulled across the page, with the mark tied into it and the name beside it. */
export function PublicBand() {
  return (
    <div className="relative pt-9">
      <span aria-hidden className="thread-x absolute inset-x-0 top-[47px] h-1" />
      <div className="mx-auto flex max-w-lg px-4">
        <span className="relative flex items-center gap-2 bg-neutral-50 pr-3 pl-3">
          <ThreadMark />
          <span className="text-lg font-semibold tracking-tight [font-stretch:112%]">Red Thread</span>
        </span>
      </div>
    </div>
  );
}

export const publicInput =
  "w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2.5 text-base outline-none transition-colors hover:border-neutral-400 focus:border-accent focus:ring-3 focus:ring-red-500/20";
export const publicButton =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-60";
