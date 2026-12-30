"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { LinkSpinner } from "@/components/pending";
import { setupScreens } from "@/components/setup-screens";
import { useIsDark } from "@/components/use-dark";
import { comingLater } from "@/lib/coming-later";
import {
  BellRing,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  CornerDownLeft,
  Ellipsis,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  MessageSquareText,
  Moon,
  Search,
  Send,
  Settings,
  ShoppingBag,
  Sun,
  SquarePlay,
  Users,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** `hidden` keeps a screen out of the menu; the "Jump to…" search still finds it. */
type Item = { href: string; label: string; icon: LucideIcon; keywords?: string; hidden?: boolean };
type Group = { title: string | null; items: Item[] };

/**
 * The whole app, grouped by what you're doing. Daily work comes first and has no heading; the rest is
 * tucked under short headings so the sidebar reads as a few small lists. Setup screens live on Settings
 * (setup-screens.ts) and parked features are hidden until they're switched on.
 */
const groups: Group[] = [
  {
    title: null,
    items: [
      { href: "/", label: "Today", icon: Sun, keywords: "home tasks to do" },
      { href: "/inbox", label: "Inbox", icon: Inbox, keywords: "messages dm chat reply" },
      { href: "/contacts", label: "Contacts", icon: Users, keywords: "leads customers people" },
      { href: "/orders", label: "Orders", icon: ShoppingBag, keywords: "custom orders payments" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, keywords: "events due dates" },
    ],
  },
  {
    title: "Marketing",
    items: [
      { href: "/post-kit", label: "Post Kit", icon: Send, keywords: "upload video caption instagram pinterest tiktok post everywhere" },
      { href: "/content", label: "Content", icon: Clapperboard, keywords: "posts reels what to post" },
      { href: "/youtube", label: "YouTube", icon: SquarePlay, keywords: "shorts comments" },
      { href: "/broadcasts", label: "Broadcasts", icon: Megaphone, keywords: "send to everyone bulk", hidden: comingLater.broadcasts },
      { href: "/sequences", label: "Follow-ups", icon: BellRing, keywords: "sequences nudge reminders", hidden: comingLater.followUps },
    ],
  },
  {
    title: "Automation",
    items: [
      { href: "/triggers", label: "Automations", icon: Zap, keywords: "triggers keywords comment to dm" },
      { href: "/flows", label: "Flows", icon: Workflow, keywords: "builder journey" },
      { href: "/comments", label: "Comment log", icon: MessageSquareText, keywords: "comments history" },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, keywords: "overview numbers" },
      { href: "/stats", label: "Stats", icon: ChartColumn, keywords: "analytics numbers" },
    ],
  },
];

const footerItems: Item[] = [
  { href: "/start", label: "Start here", icon: LifeBuoy, keywords: "help guide learn glossary" },
  { href: "/settings", label: "Settings", icon: Settings, keywords: "accounts webhooks tokens notifications" },
];

const allItems: Item[] = [...groups.flatMap((g) => g.items), ...setupScreens, ...footerItems];

/** The screens you use all day, pinned to the bottom of a phone. Everything else lives under "More". */
const tabHrefs = ["/", "/inbox", "/post-kit", "/contacts", "/orders"];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/* ---------- current screen ---------- */

function PathnameReader({ children }: { children: (pathname: string) => ReactNode }) {
  return children(usePathname());
}

/**
 * Renders something that depends on the current address (highlighting the active link). On pages like
 * /orders/[id] the address isn't known when the app is built, so this part is first drawn with no address
 * (nothing highlighted) and filled in on request. Keep usePathname inside this: calling it in AppShell itself
 * would make every page wait, and the production build fails.
 */
function WithPathname({ children }: { children: (pathname: string) => ReactNode }) {
  return (
    <Suspense fallback={children("")}>
      <PathnameReader>{children}</PathnameReader>
    </Suspense>
  );
}

const currentLabel = (pathname: string) => allItems.find((i) => isActive(pathname, i.href))?.label;

/* ---------- theme ---------- */

function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useIsDark();
  return (
    <button
      type="button"
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        try {
          window.localStorage.setItem("theme", next ? "dark" : "light");
        } catch {
          // Storage blocked: the choice just won't survive a reload.
        }
      }}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 ${className}`}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

/* ---------- nav list (sidebar + mobile sheet) ---------- */

function NavLink({ item, pathname, badge, onNavigate }: { item: Item; pathname: string; badge?: ReactNode; onNavigate?: () => void }) {
  // On a setup screen, Settings stays lit: that's where you came from.
  const active =
    isActive(pathname, item.href) || (item.href === "/settings" && setupScreens.some((s) => isActive(pathname, s.href)));
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active ? "bg-red-700/15 text-accent-strong" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      }`}
    >
      <LinkSpinner className="h-[18px] w-[18px]">
        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-accent" : "text-neutral-400 group-hover:text-neutral-600"}`} />
      </LinkSpinner>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.href === "/inbox" && badge}
    </Link>
  );
}

function NavList({ pathname, inboxBadge, onNavigate }: { pathname: string; inboxBadge: ReactNode; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-5">
      {groups.map((g, i) => (
        <div key={g.title ?? i} className="space-y-0.5">
          {g.title && <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">{g.title}</p>}
          {g.items.filter((item) => !item.hidden).map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} badge={inboxBadge} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Red Thread, go to Today">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-700 text-xs font-bold tracking-tight text-white shadow-sm">RT</span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold">Red Thread</span>
        <span className="block text-[11px] text-neutral-500">Autoreply</span>
      </span>
    </Link>
  );
}

/* ---------- quick jump (Ctrl/Cmd + K) ---------- */

function QuickJump({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((i) => `${i.label} ${i.keywords ?? ""}`.toLowerCase().includes(q));
  }, [query]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-neutral-200 bg-surface text-neutral-900 shadow-2xl transition-[scale,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
          <Dialog.Title className="sr-only">Jump to a screen</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-neutral-200 px-4">
            <Search className="h-4 w-4 shrink-0 text-neutral-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, results.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter" && results[active]) {
                  e.preventDefault();
                  go(results[active].href);
                }
              }}
              placeholder="Jump to… (try “orders” or “payments”)"
              aria-label="Search screens"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
            />
          </div>
          <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox" aria-label="Screens">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-500">No screen matches “{query}”.</li>}
            {results.map((item, i) => {
              const Icon = item.icon;
              return (
                <li key={item.href} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onClick={() => go(item.href)}
                    onMouseMove={() => setActive(i)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                      i === active ? "bg-neutral-100 text-neutral-900" : "text-neutral-700"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-neutral-400" />
                    <span className="flex-1">{item.label}</span>
                    {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-neutral-400" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="Jump to a screen"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
      >
        <Search className="h-[18px] w-[18px]" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 transition-colors hover:border-neutral-300 hover:text-neutral-700"
    >
      <Search className="h-4 w-4" />
      <span className="flex-1 text-left">Jump to…</span>
      <kbd className="rounded border border-neutral-300 px-1.5 text-[11px] font-medium text-neutral-500">Ctrl K</kbd>
    </button>
  );
}

/* ---------- shell ---------- */

/**
 * Admin chrome. Desktop: a fixed sidebar with grouped links. Phone: a slim top bar, five pinned tabs and a
 * "More" sheet with the full list. `inboxBadge` is the server-rendered unread count, passed in as a slot.
 */
export function AppShell({ inboxBadge, children }: { inboxBadge: ReactNode; children: ReactNode }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJumpOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tabs = tabHrefs.map((h) => allItems.find((i) => i.href === h)!);
  const closeSheet = () => setSheetOpen(false);

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-neutral-200 bg-surface lg:flex">
        <div className="px-4 pt-5 pb-4">
          <Brand />
        </div>
        <div className="px-3 pb-3">
          <SearchButton onClick={() => setJumpOpen(true)} />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <WithPathname>{(pathname) => <NavList pathname={pathname} inboxBadge={inboxBadge} />}</WithPathname>
        </div>
        <div className="space-y-0.5 border-t border-neutral-200 p-3">
          <WithPathname>
            {(pathname) => footerItems.map((item) => <NavLink key={item.href} item={item} pathname={pathname} />)}
          </WithPathname>
          <div className="flex items-center justify-between px-3 pt-2 text-xs text-neutral-500">
            <span>Theme</span>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-neutral-200 bg-surface/90 px-4 backdrop-blur lg:hidden">
          <Brand />
          <span className="ml-1 min-w-0 flex-1 truncate text-sm font-medium text-neutral-500">
            <WithPathname>
              {(pathname) => {
                const label = currentLabel(pathname);
                return label ? `/ ${label}` : "";
              }}
            </WithPathname>
          </span>
          <SearchButton compact onClick={() => setJumpOpen(true)} />
          <ThemeToggle />
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 lg:px-10 lg:py-10">{children}</main>
      </div>

      {/* Phone bottom tabs */}
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-neutral-200 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <WithPathname>
          {(pathname) =>
            tabs.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-accent" : "text-neutral-500"}`}
                >
                  <LinkSpinner className="h-5 w-5">
                    <Icon className="h-5 w-5" />
                  </LinkSpinner>
                  {item.label}
                  {item.href === "/inbox" && <span className="absolute top-1 left-1/2 ml-2.5 flex">{inboxBadge}</span>}
                </Link>
              );
            })
          }
        </WithPathname>
        <Dialog.Root open={sheetOpen} onOpenChange={setSheetOpen}>
          <Dialog.Trigger className="py-2 text-[11px] font-medium">
            <WithPathname>
              {(pathname) => {
                const active = pathname !== "" && !tabHrefs.some((h) => isActive(pathname, h));
                return (
                  <span className={`flex flex-col items-center gap-0.5 ${active ? "text-accent" : "text-neutral-500"}`}>
                    <Ellipsis className="h-5 w-5" />
                    More
                  </span>
                );
              }}
            </WithPathname>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
            <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-t border-neutral-200 bg-surface text-neutral-900 shadow-2xl transition-transform duration-200 ease-out data-ending-style:translate-y-full data-starting-style:translate-y-full">
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <Dialog.Title className="text-base font-semibold">All screens</Dialog.Title>
                <Dialog.Close aria-label="Close" className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
                  <X className="h-5 w-5" />
                </Dialog.Close>
              </div>
              <div className="space-y-5 overflow-y-auto overscroll-contain px-3 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <WithPathname>
                  {(pathname) => (
                    <>
                      <NavList pathname={pathname} inboxBadge={inboxBadge} onNavigate={closeSheet} />
                      <div className="space-y-0.5 border-t border-neutral-200 pt-3">
                        {footerItems.map((item) => (
                          <NavLink key={item.href} item={item} pathname={pathname} onNavigate={closeSheet} />
                        ))}
                      </div>
                    </>
                  )}
                </WithPathname>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </nav>

      <QuickJump open={jumpOpen} onOpenChange={setJumpOpen} />
    </div>
  );
}
