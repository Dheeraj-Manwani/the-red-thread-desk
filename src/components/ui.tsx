import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { InfoButton } from "@/components/info-button";
import { LinkSpinner } from "@/components/pending";
import type { ScreenHelp } from "@/content/help/types";

export { Loading } from "@/components/loading";

export const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2 text-sm outline-none transition-colors placeholder:text-neutral-400 hover:border-neutral-400 focus:border-accent focus:ring-3 focus:ring-red-500/20";
/** The main action. One per screen or card; everything beside it is secondary. */
export const buttonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800 active:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-red-700";
export const secondaryButtonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-surface px-3 py-1.5 text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-surface";
/** For removing something: quiet until you point at it. Pair it with SubmitButton's `confirm`. */
export const dangerButtonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-red-50 hover:text-accent-strong disabled:cursor-not-allowed disabled:opacity-50";

/** A white sheet on the page. `flush` for lists and tables that bring their own padding. */
export function Card({ children, className = "", flush = false }: { children: ReactNode; className?: string; flush?: boolean }) {
  return <div className={`rounded-xl border border-neutral-200 bg-surface ${flush ? "" : "p-4 sm:p-5"} ${className}`}>{children}</div>;
}

/**
 * Every admin screen's title, with one plain line on what the screen is for. `help` is required: a screen isn't
 * finished without its "i" help. `back` is for a screen you reach from a list.
 */
export function PageTitle({
  title,
  help,
  back,
  children,
}: {
  title: ReactNode;
  help: ScreenHelp;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <header className="mb-6">
      {back && <BackLink {...back} />}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight break-words">{title}</h1>
            <InfoButton help={help} />
          </div>
          {help.intro && <p className="mt-1 max-w-2xl text-sm text-neutral-500">{help.intro}</p>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-2 -ml-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm text-neutral-500 hover:text-neutral-900">
      <LinkSpinner className="h-4 w-4">
        <ArrowLeft className="h-4 w-4" aria-hidden />
      </LinkSpinner>
      {label}
    </Link>
  );
}

/** A heading inside a screen, with an optional line under it and an action beside it. */
export function SectionTitle({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-lg leading-snug font-semibold">{title}</h2>
        {note && <p className="max-w-2xl text-sm text-neutral-500">{note}</p>}
      </div>
      {children}
    </div>
  );
}

const tones = {
  green: "bg-green-100 text-green-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-accent-strong",
  grey: "bg-neutral-100 text-neutral-600",
} as const;

export function Badge({ tone = "grey", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

const notices = {
  info: { icon: Info, box: "border-neutral-200 bg-neutral-100 text-neutral-700" },
  warning: { icon: TriangleAlert, box: "border-amber-200 bg-amber-50 text-amber-900" },
  error: { icon: CircleAlert, box: "border-red-200 bg-red-50 text-accent-strong" },
} as const;

/** Something to know before going on. `warning` for "this will bite you", `error` for "this is broken". */
export function Notice({ tone = "info", children, className = "" }: { tone?: keyof typeof notices; children: ReactNode; className?: string }) {
  const { icon: Icon, box } = notices[tone];
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${box} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

/** An empty list: says what will show up here and offers the way to fill it. */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-neutral-300 px-6 py-12 text-center">
      <span aria-hidden className="thread-x mb-4 h-1 w-12 rounded-full" />
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-neutral-500">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** A row of views or filters. The one you're on is filled in. */
export function Tabs({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <nav aria-label={label} className={`flex max-w-full flex-wrap gap-1 text-sm ${className}`}>
      {children}
    </nav>
  );
}

export function TabLink({ href, active, count, children }: { href: string; active: boolean; count?: number; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`relative inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition-colors ${
        active
          ? "border-neutral-900 bg-neutral-900 text-neutral-50"
          : "border-neutral-300 bg-surface text-neutral-700 hover:border-neutral-400 hover:bg-neutral-100"
      }`}
    >
      {children}
      {count !== undefined && <span className={`tabular-nums ${active ? "opacity-70" : "text-neutral-500"}`}>{count}</span>}
      <LinkSpinner />
    </Link>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

/** A number that matters, with what it counts. */
export function Stat({ label, value, note }: { label: ReactNode; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-neutral-500">{label}</p>
      <p className="text-[1.75rem] leading-tight font-semibold tabular-nums">{value}</p>
      {note && <p className="text-xs text-neutral-500">{note}</p>}
    </div>
  );
}
