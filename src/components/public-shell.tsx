import type { ReactNode } from "react";

/** Frame for customer pages (/f, /p): the Red Thread mark, a title, and a narrow column that suits phones. */
export function PublicShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-red-50 via-white to-white">
      <main className="mx-auto max-w-lg px-4 pt-10 pb-16">
        <header className="mb-6 space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-700 text-lg font-semibold text-white shadow-sm">
            RT
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          {subtitle && <p className="text-sm text-neutral-600">{subtitle}</p>}
        </header>
        {children}
      </main>
    </div>
  );
}

export const publicInput =
  "w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2.5 text-base outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100";
export const publicButton =
  "flex w-full items-center justify-center rounded-full bg-red-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:opacity-60";
