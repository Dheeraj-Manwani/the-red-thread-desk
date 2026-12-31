"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ComponentProps, type ReactNode, type SubmitEvent } from "react";
import { useFormStatus } from "react-dom";
import { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useTopLoader } from "nextjs-toploader";
import { settle } from "@/components/toast";
import type { ActionResult } from "@/lib/result";

type Action = (data: FormData) => Promise<ActionResult>;
/** React's `action` props want a function returning nothing. It's only used before the page's scripts are ready. */
const asAction = (action: Action) => action as unknown as (data: FormData) => void;

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

const FormContext = createContext<{ pending: boolean; active: string | null; choose: (action?: Action) => void } | null>(null);

/**
 * A form for a server action: one send at a time, a spinner on the button pressed (use SubmitButton), and a toast
 * with the result. It sends by hand instead of through `action`, so React doesn't clear what was typed when the
 * action fails. `onFail` runs in that case.
 */
export function ActionForm({
  action,
  onSubmit,
  onFail,
  ...props
}: Omit<ComponentProps<"form">, "action"> & { action: Action; onFail?: () => void }) {
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  const running = useRef(false);
  /** The pressed button's own action, if it has one. */
  const chosen = useRef<Action | undefined>(undefined);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    onSubmit?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (running.current) return;
    running.current = true;

    const form = event.currentTarget;
    const { submitter } = event.nativeEvent;
    const data = new FormData(form, submitter);
    const run = chosen.current ?? action;
    setActive(submitter?.dataset.submitId ?? null);
    startTransition(async () => {
      try {
        const result = await settle(() => run(data));
        if (result?.error) onFail?.();
        else form.reset();
      } finally {
        running.current = false;
      }
    });
  }

  return (
    <FormContext value={{ pending, active, choose: (a) => (chosen.current = a) }}>
      <form {...props} action={asAction(action)} onSubmit={submit} />
    </FormContext>
  );
}

/**
 * A GET filter or search form: changes the address without reloading the page, and shows that it's working. Picking
 * something from a list applies it straight away; typed text waits for Enter or the button.
 */
export function FilterForm({ action, ...props }: Omit<ComponentProps<"form">, "action" | "method" | "onSubmit" | "onChange"> & { action: string }) {
  const router = useRouter();
  const loader = useTopLoader();
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useState<string | null>(null);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const { submitter } = event.nativeEvent;
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget, submitter)) query.append(key, String(value));
    setActive(submitter?.dataset.submitId ?? null);
    loader.start(); // Next's own address change ends it.
    startTransition(() => router.push(`${action}?${query}`));
  }

  return (
    <FormContext value={{ pending, active, choose: () => {} }}>
      <form
        {...props}
        action={action}
        onSubmit={submit}
        onChange={(event) => {
          if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit();
        }}
      />
    </FormContext>
  );
}

/** A spinner that shows while the form around it is sending, for forms with no button. */
export function FormSpinner() {
  return useContext(FormContext)?.pending ? <Spinner /> : null;
}

/** What's inside a busy button or link: the label stays in place (so nothing jumps) with a spinner over it. */
function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <>
      <span className={busy ? "inline-flex items-center justify-center gap-[inherit] opacity-0" : "contents"}>{children}</span>
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
          <span className="sr-only">Working…</span>
        </span>
      )}
    </>
  );
}

/**
 * The submit button for every form that runs a server action: inside ActionForm, or a plain `<form action>`.
 * Disabled while the form is sending; the one pressed shows a spinner. `pendingLabel` replaces the label for
 * slow jobs, `action` gives this button its own server action. `confirm` asks first, for anything that can't be
 * undone: its `title` is the question, `body` what happens, `action` the words on the button that goes ahead.
 */
export function SubmitButton({
  children,
  className = "",
  disabled,
  pendingLabel,
  action,
  confirm,
  onClick,
  ...props
}: Omit<ComponentProps<"button">, "formAction" | "type" | "action" | "ref"> & {
  pendingLabel?: string;
  action?: Action;
  confirm?: { title: string; body?: string; action: string; /** Words on the button that backs out. */ keep?: string };
}) {
  const form = useContext(FormContext);
  const status = useFormStatus();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  const pending = form ? form.pending : status.pending;
  const mine = pending && (form ? form.active === id : !props.name || status.data?.get(props.name) === props.value);

  return (
    <>
      <button
        {...props}
        ref={button}
        type="submit"
        data-submit-id={id}
        formAction={action && asAction(action)}
        disabled={disabled || pending}
        aria-busy={mine || undefined}
        onClick={(event) => {
          if (confirm && !confirmed.current) {
            event.preventDefault();
            setAsking(true);
            return;
          }
          confirmed.current = false;
          onClick?.(event);
          if (!event.defaultPrevented) form?.choose(action);
        }}
        className={`relative aria-busy:cursor-progress! aria-busy:opacity-100! ${className}`}
      >
        {pendingLabel && mine ? (
          <span className="inline-flex items-center gap-2">
            <Spinner />
            {pendingLabel}
          </span>
        ) : (
          <Busy busy={mine}>{children}</Busy>
        )}
      </button>
      {confirm && (
        <AlertDialog.Root open={asking} onOpenChange={setAsking}>
          <AlertDialog.Portal>
            <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
            <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 text-neutral-900 shadow-pop transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
              <AlertDialog.Title className="text-lg leading-snug font-semibold">{confirm.title}</AlertDialog.Title>
              {confirm.body && <AlertDialog.Description className="mt-1.5 text-sm text-neutral-600">{confirm.body}</AlertDialog.Description>}
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <AlertDialog.Close className="min-h-10 rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100">{confirm.keep ?? "Keep it"}</AlertDialog.Close>
                <button
                  type="button"
                  className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
                  onClick={() => {
                    confirmed.current = true;
                    setAsking(false);
                    button.current?.click();
                  }}
                >
                  {confirm.action}
                </button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
    </>
  );
}

/**
 * Inside a `<Link>`: shows a spinner while that page loads. With `children` (an icon or arrow) it takes their
 * place. Otherwise it sits in the link's right padding, so nothing moves; the link needs `relative`. Pass
 * `className` to place it some other way.
 */
export function LinkSpinner({ children, className }: { children?: ReactNode; className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return children ?? null;
  return <Spinner className={className ?? "pointer-events-none absolute top-1/2 right-px -mt-[5px] h-2.5 w-2.5"} />;
}

/**
 * A plain link that leaves the app or reloads the page (sign-in, WhatsApp): shows a spinner and ignores a second
 * tap. It gives up after a few seconds, for links that open another app and leave this page where it was.
 */
export function PendingAnchor({
  children,
  className = "",
  onClick,
  overlay = false,
  ...props
}: ComponentProps<"a"> & { /** For cards: keep the contents, dimmed, under the spinner. */ overlay?: boolean }) {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const done = () => setPending(false);
    const timer = setTimeout(done, 6000);
    // Coming back with the browser's Back button can restore the page as it was left.
    window.addEventListener("pageshow", done);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", done);
    };
  }, [pending]);

  return (
    <a
      {...props}
      aria-busy={pending || undefined}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || props.href?.startsWith("#")) return;
        if (pending) event.preventDefault();
        else setPending(true);
      }}
      className={`relative aria-busy:cursor-progress ${overlay ? "aria-busy:opacity-60" : ""} ${className}`}
    >
      {overlay ? (
        <>
          {children}
          {pending && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Spinner className="h-6 w-6" />
            </span>
          )}
        </>
      ) : (
        <Busy busy={pending}>{children}</Busy>
      )}
    </a>
  );
}
