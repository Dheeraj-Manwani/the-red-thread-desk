"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { useTopLoader } from "nextjs-toploader";
import { LinkSpinner } from "@/components/pending";
import { setupScreens } from "@/components/setup-screens";
import { ThreadMark, ThreadTrail } from "@/components/thread";
import { useIsDark } from "@/components/use-dark";
import { comingLater } from "@/lib/coming-later";
import {
  BellRing,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  CornerDownLeft,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  ListTodo,
  Megaphone,
  Menu,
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

/**
 * `hint` says what the screen is for; it's shown on the phone's full menu and in the "Go to…" search.
 * `hidden` keeps a screen out of the menu; the search still finds it.
 */
type Item = { href: string; label: string; icon: LucideIcon; hint: string; keywords?: string; hidden?: boolean };
type Group = { title: string | null; items: Item[] };

/**
 * The whole app, grouped by what you're doing. Daily work comes first and has no heading; the rest is
 * tucked under short headings so the menu reads as a few small lists. Setup screens live on Settings
 * (setup-screens.ts) and parked features are hidden until they're switched on.
 */
const groups: Group[] = [
  {
    title: null,
    items: [
      { href: "/", label: "Today", icon: ListTodo, hint: "What needs you now", keywords: "home tasks to do" },
      { href: "/inbox", label: "Inbox", icon: Inbox, hint: "Read and answer messages", keywords: "messages dm chat reply" },
      { href: "/contacts", label: "Contacts", icon: Users, hint: "Everyone who has been in touch", keywords: "leads customers people" },
      { href: "/orders", label: "Orders", icon: ShoppingBag, hint: "Quotes, payments and deliveries", keywords: "custom orders payments" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, hint: "Event dates and due dates", keywords: "events due dates" },
    ],
  },
  {
    title: "Get customers",
    items: [
      { href: "/post-kit", label: "Post Kit", icon: Send, hint: "Get a video ready for every platform", keywords: "upload video caption instagram pinterest tiktok post everywhere marketing" },
      { href: "/content", label: "Content", icon: Clapperboard, hint: "Which videos bring orders", keywords: "posts reels what to post marketing" },
      { href: "/youtube", label: "YouTube", icon: SquarePlay, hint: "Your Shorts and their comments", keywords: "shorts comments marketing" },
      { href: "/broadcasts", label: "Broadcasts", icon: Megaphone, hint: "One message to many people", keywords: "send to everyone bulk", hidden: comingLater.broadcasts },
      { href: "/sequences", label: "Follow-ups", icon: BellRing, hint: "Messages when someone goes quiet", keywords: "sequences nudge reminders", hidden: comingLater.followUps },
    ],
  },
  {
    title: "Your bot",
    items: [
      { href: "/triggers", label: "Automations", icon: Zap, hint: "What the bot answers, and how", keywords: "triggers keywords comment to dm" },
      { href: "/flows", label: "Flows", icon: Workflow, hint: "Step-by-step chats", keywords: "builder journey" },
      { href: "/comments", label: "Comment log", icon: MessageSquareText, hint: "What the bot did with each comment", keywords: "comments history" },
    ],
  },
  {
    title: "How it's going",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Today and this month in numbers", keywords: "overview numbers insights" },
      { href: "/stats", label: "Stats", icon: ChartColumn, hint: "Each post, from comment to payment", keywords: "analytics numbers insights" },
    ],
  },
  {
    title: "Setup and help",
    items: [
      { href: "/start", label: "Start here", icon: LifeBuoy, hint: "Daily routine and what every word means", keywords: "help guide learn glossary" },
      { href: "/settings", label: "Settings", icon: Settings, hint: "Accounts, prices, notifications", keywords: "accounts webhooks tokens notifications" },
    ],
  },
];

const allItems: Item[] = [...groups.flatMap((g) => g.items), ...setupScreens];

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
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200 hover:text-neutral-900 ${className}`}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

/* ---------- menu (sidebar + phone sheet) ---------- */

function NavLink({
  item,
  pathname,
  badge,
  hints,
  onNavigate,
}: {
  item: Item;
  pathname: string;
  badge?: ReactNode;
  hints?: boolean;
  onNavigate?: () => void;
}) {
  // On a setup screen, Settings stays lit: that's where you came from.
  const active =
    isActive(pathname, item.href) || (item.href === "/settings" && setupScreens.some((s) => isActive(pathname, s.href)));
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={hints ? undefined : item.hint}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-3 rounded-lg px-2.5 transition-colors ${hints ? "py-2" : "h-[34px]"} ${
        active ? "bg-surface font-semibold text-neutral-900" : "font-medium text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900"
      }`}
    >
      <LinkSpinner className="h-[18px] w-[18px]">
        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-accent" : "text-neutral-500 group-hover:text-neutral-700"}`} aria-hidden />
      </LinkSpinner>
      <span className="min-w-0 flex-1 truncate text-sm">
        {item.label}
        {hints && <span className="block truncate text-xs font-normal text-neutral-500">{item.hint}</span>}
      </span>
      {item.href === "/inbox" && badge}
    </Link>
  );
}

function NavList({ pathname, inboxBadge, hints, onNavigate }: { pathname: string; inboxBadge: ReactNode; hints?: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-3">
      {groups.map((g, i) => (
        <div key={g.title ?? i} className="space-y-0.5">
          {g.title && <p className="px-2.5 pb-0.5 text-xs text-neutral-500">{g.title}</p>}
          {g.items
            .filter((item) => !item.hidden)
            .map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} badge={inboxBadge} hints={hints} onNavigate={onNavigate} />
            ))}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Red Thread, go to Today">
      <ThreadMark />
      <span className="text-lg font-semibold tracking-tight [font-stretch:112%]">Red Thread</span>
    </Link>
  );
}

/* ---------- quick jump (Ctrl/Cmd + K) ---------- */

function QuickJump({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const loader = useTopLoader();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((i) => `${i.label} ${i.hint} ${i.keywords ?? ""}`.toLowerCase().includes(q));
  }, [query]);

  const go = (href: string) => {
    onOpenChange(false);
    if (href !== window.location.pathname) loader.start();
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
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-xl bg-surface text-neutral-900 shadow-pop transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <Dialog.Title className="sr-only">Go to a screen</Dialog.Title>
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
              placeholder="Where to? Try “payments” or “prices”"
              aria-label="Search screens"
              className="h-13 w-full bg-transparent text-base outline-none placeholder:text-neutral-400"
            />
          </div>
          <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox" aria-label="Screens">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-500">No screen matches “{query}”. Try a shorter word.</li>}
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
                    <span className="font-medium">{item.label}</span>
                    <span className="min-w-0 flex-1 truncate text-neutral-500">{item.hint}</span>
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
        aria-label="Go to a screen"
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
      className="flex h-9 w-full items-center gap-3 rounded-lg border border-neutral-300 bg-surface px-2.5 text-sm text-neutral-500 transition-colors hover:border-neutral-400 hover:text-neutral-700"
    >
      <Search className="h-4 w-4" />
      <span className="flex-1 text-left">Go to…</span>
      <kbd className="font-sans text-xs text-neutral-400">Ctrl K</kbd>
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
      <a
        href="#main"
        className="sr-only z-[70] rounded-lg bg-surface px-4 py-2 text-sm font-medium shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the page
      </a>

      {/* Desktop menu. The thread starts at the mark (28px wide, 16px in) and runs down its left edge. */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-neutral-200 [scrollbar-color:transparent_transparent] hover:[scrollbar-color:var(--color-neutral-300)_transparent] lg:block">
        <WithPathname>
          {(pathname) => (
            <ThreadTrail where={pathname} from={34} className="pt-5 pr-3 pb-4 pl-[14px]">
              <div className="flex items-center justify-between">
                <Brand />
                <ThemeToggle />
              </div>
              <div className="mt-3 mb-3 pl-4">
                <SearchButton onClick={() => setJumpOpen(true)} />
              </div>
              <div className="pl-4">
                <NavList pathname={pathname} inboxBadge={inboxBadge} />
              </div>
            </ThreadTrail>
          )}
        </WithPathname>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-neutral-200 bg-neutral-50 px-4 lg:hidden">
          <span className="flex-1">
            <Brand />
          </span>
          <SearchButton compact onClick={() => setJumpOpen(true)} />
          <ThemeToggle />
        </header>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 outline-none lg:px-10 lg:py-9">
          {children}
        </main>
      </div>

      {/* Phone bottom tabs */}
      <Dialog.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          <WithPathname>
            {(pathname) => {
              const elsewhere = pathname !== "" && !tabHrefs.some((h) => isActive(pathname, h));
              return (
                <ThreadTrail where={pathname} axis="x">
                  <div className="grid grid-cols-6">
                    {tabs.map((item) => {
                      const active = isActive(pathname, item.href);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`relative flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-xs ${active ? "font-semibold text-neutral-900" : "font-medium text-neutral-500"}`}
                        >
                          <LinkSpinner className="h-5 w-5">
                            <Icon className={`h-5 w-5 ${active ? "text-accent" : ""}`} aria-hidden />
                          </LinkSpinner>
                          {item.label}
                          {item.href === "/inbox" && <span className="absolute top-1.5 left-1/2 ml-1.5 flex">{inboxBadge}</span>}
                        </Link>
                      );
                    })}
                    <Dialog.Trigger
                      aria-current={elsewhere ? "page" : undefined}
                      className={`flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-xs ${elsewhere ? "font-semibold text-neutral-900" : "font-medium text-neutral-500"}`}
                    >
                      <Menu className={`h-5 w-5 ${elsewhere ? "text-accent" : ""}`} aria-hidden />
                      More
                    </Dialog.Trigger>
                  </div>
                </ThreadTrail>
              );
            }}
          </WithPathname>
        </nav>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-2xl bg-neutral-50 text-neutral-900 shadow-pop transition-transform duration-200 ease-out data-ending-style:translate-y-full data-starting-style:translate-y-full">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3">
              <Dialog.Title className="text-lg font-semibold">All screens</Dialog.Title>
              <Dialog.Close aria-label="Close" className="-mr-2 rounded-lg p-2 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900">
                <X className="h-5 w-5" />
              </Dialog.Close>
            </div>
            <div className="overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <WithPathname>
                {(pathname) => <NavList pathname={pathname} inboxBadge={inboxBadge} hints onNavigate={closeSheet} />}
              </WithPathname>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <QuickJump open={jumpOpen} onOpenChange={setJumpOpen} />
    </div>
  );
}
