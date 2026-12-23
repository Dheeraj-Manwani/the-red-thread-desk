"use client";

import { useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import type { ScreenHelp } from "@/content/help/types";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Round "i" button that opens the screen's help. Quiet by design: no pulsing, no badge. */
export function InfoButton({ help }: { help: ScreenHelp }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={`About this screen: ${help.title}`}
        title="About this screen"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-surface font-serif text-sm font-semibold text-neutral-500 italic transition-colors hover:border-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
      >
        i
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 min-h-dvh bg-black/60 backdrop-blur-[2px] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-neutral-200 bg-surface text-neutral-900 shadow-2xl transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
          <div className="flex items-start gap-3 border-b border-neutral-200 px-5 py-4">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-base font-semibold">{help.title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-neutral-600">{help.whatThisIs}</Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="-mt-1 -mr-2 rounded-md px-2 py-1 text-lg leading-none text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              ×
            </Dialog.Close>
          </div>

          <div className="space-y-5 overflow-y-auto overscroll-contain px-5 py-4 text-sm leading-relaxed">
            <Section title="Why it matters">
              <p>{help.whyItMatters}</p>
            </Section>

            <Section title="What to do here">
              <ol className="list-decimal space-y-1 pl-5">
                {help.whatToDo.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </Section>

            <Section title="When to come here">
              <p>{help.whenToCome}</p>
            </Section>

            {help.terms && help.terms.length > 0 && (
              <Section title="Words on this screen">
                <dl className="space-y-2">
                  {help.terms.map((t) => (
                    <div key={t.term}>
                      <dt className="font-medium">{t.term}</dt>
                      <dd className="text-neutral-600">{t.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}

            {help.mistakes && help.mistakes.length > 0 && (
              <Section title="Watch out for">
                <ul className="list-disc space-y-1 pl-5">
                  {help.mistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </Section>
            )}

            {help.related && help.related.length > 0 && (
              <Section title="Related screens">
                <div className="flex flex-wrap gap-2">
                  {help.related.map((r) => (
                    <Link
                      key={r.href}
                      href={r.href}
                      onClick={close}
                      className="rounded-md border border-neutral-300 px-2.5 py-1 text-sm hover:bg-neutral-100"
                    >
                      {r.label}
                    </Link>
                  ))}
                </div>
              </Section>
            )}
          </div>

          <div className="border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500">
            New here? The{" "}
            <Link href="/start" onClick={close} className="text-accent hover:underline">
              Start here
            </Link> page has the daily routine and every term in one place.
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
