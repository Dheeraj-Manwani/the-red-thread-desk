import { Suspense } from "react";
import { UnreadBadge } from "@/app/(admin)/inbox/unread-badge";
import { AppShell } from "@/components/app-shell";

/** Admin screens: behind the login (proxy.ts), with the sidebar / tab-bar navigation. */
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      inboxBadge={
        <Suspense fallback={null}>
          <UnreadBadge />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
