import type { ReactNode } from "react";
import { InfoButton } from "@/components/info-button";
import type { ScreenHelp } from "@/content/help/types";

export const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2 text-sm outline-none transition-colors placeholder:text-neutral-400 hover:border-neutral-400 focus:border-red-500 focus:ring-3 focus:ring-red-500/20";
export const buttonClass =
  "inline-flex items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-red-800 active:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-red-700";
export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-surface px-3 py-1.5 text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-surface";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-neutral-200 bg-surface p-4 shadow-sm sm:p-5 ${className}`}>{children}</div>;
}

/** Every admin screen's title. `help` is required: a screen isn't finished without its "i" help. */
export function PageTitle({ title, help, children }: { title: string; help: ScreenHelp; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <InfoButton help={help} />
      </div>
      {children}
    </div>
  );
}

const tones = {
  green: "bg-green-50 text-green-800 border-green-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-accent-strong border-red-200",
  grey: "bg-neutral-100 text-neutral-700 border-neutral-200",
} as const;

export function Badge({ tone = "grey", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

export function Loading() {
  return (
    <p className="flex items-center gap-2 text-sm text-neutral-500" role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-500" aria-hidden />
      Loading…
    </p>
  );
}
