import { Suspense } from "react";
import Link from "next/link";
import { UnreadBadge } from "@/app/(admin)/inbox/unread-badge";

const nav = [
  { href: "/", label: "Today" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inbox", label: "Inbox" },
  { href: "/contacts", label: "Contacts" },
  { href: "/orders", label: "Orders" },
  { href: "/calendar", label: "Calendar" },
  { href: "/sequences", label: "Follow-ups" },
  { href: "/content", label: "Content" },
  { href: "/youtube", label: "YouTube" },
  { href: "/broadcasts", label: "Broadcasts" },
  { href: "/triggers", label: "Automations" },
  { href: "/flows", label: "Flows" },
  { href: "/stats", label: "Stats" },
  { href: "/comments", label: "Comment log" },
  { href: "/ice-breakers", label: "Ice breakers" },
  { href: "/packages", label: "Packages" },
  { href: "/catalogue", label: "Catalogue" },
  { href: "/settings", label: "Settings" },
  { href: "/start", label: "Start here" },
];

/** Admin screens: behind the login (proxy.ts), with the nav. */
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-neutral-200 bg-white">
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
          <span className="font-semibold text-red-700">red thread · autoreply</span>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="text-neutral-600 hover:text-neutral-900">
              {n.label}
              {n.href === "/inbox" && (
                <Suspense fallback={null}>
                  <UnreadBadge />
                </Suspense>
              )}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </>
  );
}
