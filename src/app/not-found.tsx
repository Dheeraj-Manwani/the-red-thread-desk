import type { Metadata } from "next";
import { PublicShell } from "@/components/public-shell";

export const metadata: Metadata = { title: "Page not found, Red Thread" };

/** Mostly seen by customers with an old or mistyped link, so it speaks to them. */
export default function NotFound() {
  return (
    <PublicShell title="This link doesn't work" subtitle="It may be old, or part of it may be missing.">
      <p className="text-base">Go back to our chat and tap the link again, or message us there and we&apos;ll send a new one.</p>
    </PublicShell>
  );
}
