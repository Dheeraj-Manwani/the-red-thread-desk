import { cookies } from "next/headers";
import { FLASH_COOKIE, type ToastTone } from "@/lib/result";

/**
 * Shows a toast once the server action is done, also when it ends in redirect(). Call it before redirecting.
 * The browser reads the cookie and deletes it (components/toast.tsx), so it isn't httpOnly. Keep secrets out.
 */
export async function flash(message: string, tone: ToastTone = "success") {
  (await cookies()).set(FLASH_COOKIE, JSON.stringify({ message: message.slice(0, 500), tone }), {
    path: "/",
    maxAge: 60,
    sameSite: "lax",
  });
}
