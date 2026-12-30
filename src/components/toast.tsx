"use client";

import { useEffect } from "react";
import { unstable_rethrow } from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { FLASH_COOKIE, type ActionResult, type ToastTone } from "@/lib/result";

const manager = Toast.createToastManager();
const FAILED = "That didn't work. Check your connection and try again.";

export function toast(message: string, tone: ToastTone = "success") {
  manager.add({
    description: message,
    type: tone,
    timeout: tone === "error" ? 10_000 : 5_000,
    priority: tone === "error" ? "high" : "low",
  });
}

/** Shows the toast a server action left in its cookie (lib/flash.ts), once. */
function flushFlash() {
  const found = document.cookie.split("; ").find((c) => c.startsWith(`${FLASH_COOKIE}=`));
  if (!found) return;
  document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/`;
  try {
    const { message, tone } = JSON.parse(decodeURIComponent(found.slice(FLASH_COOKIE.length + 1)));
    toast(message, tone);
  } catch {
    // Not ours, or cut short: nothing to show.
  }
}

/**
 * Runs a server action and toasts how it went. A redirect() is passed on (Next is already navigating); anything
 * else that throws, such as a dropped connection, becomes a toast instead of the error page.
 */
export async function settle<T>(run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    const result = await run();
    flushFlash();
    const { error, message } = (result ?? {}) as Exclude<ActionResult, void>;
    if (error) toast(error, "error");
    else if (message) toast(message);
    return result;
  } catch (error) {
    flushFlash();
    unstable_rethrow(error);
    console.error(error);
    toast(FAILED, "error");
    return { error: FAILED };
  }
}

const looks = {
  success: { icon: CircleCheck, box: "border-green-200 bg-green-50 text-green-800" },
  error: { icon: CircleAlert, box: "border-red-200 bg-red-50 text-accent-strong" },
  info: { icon: Info, box: "border-neutral-200 bg-surface text-neutral-800" },
};

function ToastList() {
  return Toast.useToastManager().toasts.map((t) => {
    const { icon: Icon, box } = looks[(t.type as ToastTone) in looks ? (t.type as ToastTone) : "info"];
    return (
      <Toast.Root
        key={t.id}
        toast={t}
        className={`pointer-events-auto w-full rounded-lg border shadow-lg transition-[opacity,translate] duration-200 data-ending-style:translate-y-2 data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-y-2 data-starting-style:opacity-0 ${box}`}
      >
        <Toast.Content className="flex items-start gap-2 py-2.5 pr-2 pl-3 text-sm">
          <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <Toast.Description className="min-w-0 flex-1 break-words" />
          <Toast.Close aria-label="Dismiss" className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}

/** Mounted once, in the root layout. */
export function Toaster() {
  // For a page reached by a full load, such as a form sent before the page's scripts were ready.
  useEffect(flushFlash, []);
  return (
    <Toast.Provider toastManager={manager} limit={3}>
      <Toast.Portal>
        {/* Above the phone tab bar; bottom right on wider screens. */}
        <Toast.Viewport className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] mx-auto flex max-w-sm flex-col-reverse gap-2 sm:right-6 sm:left-auto sm:mx-0 sm:w-96 lg:bottom-6">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
