import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { CashfreeError } from "@/lib/cashfree";
import { GraphApiError } from "@/lib/graph";
import { KitJsonError } from "@/lib/kit-json";
import { LockTimeout } from "@/lib/locks";
import { YouTubeError } from "@/lib/youtube";

const GENERIC = "Something went wrong. Please try again.";

/** Our own `throw new Error("…")` messages are written for people. Library errors are subclasses or carry a code. */
const isOwnMessage = (error: unknown): error is Error =>
  error instanceof Error && error.constructor === Error && !("code" in error);

/** A sentence fit to show on the dashboard. */
export function readableError(error: unknown): string {
  if (error instanceof LockTimeout) return "This is already being done. Wait a moment and try again.";
  if (error instanceof ZodError) {
    return error.issues
      .map((i) => (/^(Too |Invalid )/.test(i.message) && i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
      .join("; ");
  }
  if (error instanceof GraphApiError) return `Meta said: ${error.message}`;
  if (error instanceof CashfreeError) return `Cashfree said: ${error.message}`;
  if (error instanceof YouTubeError || error instanceof KitJsonError) return error.message;
  if (isOwnMessage(error)) {
    return error.message === "Unauthorized" ? "You're signed out. Reload the page and sign in again." : error.message;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
    return "That item no longer exists. Reload the page.";
  }
  return GENERIC;
}

/** For customer pages: nothing about our setup or the services behind it. */
export const customerError = (error: unknown) => (isOwnMessage(error) ? error.message : GENERIC);

/**
 * Wraps a server action so a failure comes back as `{ error }`, which the page shows as a toast. A thrown error
 * would not do: in production Next replaces its message and shows the error page. redirect() and notFound() pass
 * through. The page is refreshed on failure, in case the action got part of the way.
 */
export function guarded<A extends unknown[], R>(fn: (...args: A) => Promise<R>, toMessage = readableError) {
  return async (...args: A): Promise<R | { error: string }> => {
    try {
      return await fn(...args);
    } catch (error) {
      unstable_rethrow(error);
      console.error("[action] failed", error);
      refresh();
      return { error: toMessage(error) };
    }
  };
}
