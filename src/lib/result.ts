/** What a server action can hand back to the page. Safe to import from client components. */
export type ToastTone = "success" | "error" | "info";

/** `error` and `message` are shown as a toast. Actions that redirect use flash() (lib/flash.ts) instead. */
export type ActionResult = void | { error?: string; message?: string };

/** The cookie that carries a toast across a redirect. */
export const FLASH_COOKIE = "flash";
