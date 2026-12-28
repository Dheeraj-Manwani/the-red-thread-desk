import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { reloadToken, subscribeWebhooks } from "@/app/actions";
import { saveDeliveryDays } from "@/app/order-actions";
import { setupScreens } from "@/components/setup-screens";
import { Card, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Channel } from "@/generated/prisma/client";
import { getAccount } from "@/lib/account";
import { channelLabel } from "@/lib/channels";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { pushStatus } from "@/lib/push";
import { cashfreeConfigured } from "@/lib/cashfree";
import { aiConfigured, aiSpendThisMonth } from "@/lib/ai";
import { PushSetup } from "@/app/(admin)/settings/push-setup";
import { youtubeConfigured } from "@/lib/youtube";
import { getSetting } from "@/lib/settings";
import { storageMode } from "@/lib/storage";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** ok: ready. warn: works, but look. missing: something doesn't work without it. off: optional, not set up. */
type State = "ok" | "warn" | "missing" | "off";

type Check = {
  title: string;
  state: State;
  status: ReactNode;
  /** Needed before real customers. */
  essential?: boolean;
  action?: ReactNode;
  /** The technical part, folded away. */
  how?: ReactNode;
};

const stateLook = {
  ok: { icon: CheckCircle2, color: "text-green-700", label: "Ready" },
  warn: { icon: AlertTriangle, color: "text-amber-700", label: "Check this" },
  missing: { icon: XCircle, color: "text-accent", label: "Missing" },
  off: { icon: MinusCircle, color: "text-neutral-400", label: "Optional, not set up" },
} as const;

const Code = ({ children }: { children: ReactNode }) => <code className="rounded bg-neutral-100 px-1 break-all">{children}</code>;

const webhookSetup = {
  INSTAGRAM: {
    path: "/api/webhooks/instagram",
    where: "Use cases > Instagram API > API setup with Unified login > Configure webhooks",
    token: "INSTAGRAM_VERIFY_TOKEN",
    fields: "comments, messages, messaging_postbacks",
    keys: ["META_APP_SECRET", "INSTAGRAM_ACCOUNT_ID", "INSTAGRAM_ACCESS_TOKEN"],
    missing: "Not connected. Instagram comments and messages won't be answered.",
  },
  FACEBOOK: {
    path: "/api/webhooks/facebook",
    where: "Webhooks > Page (and Messenger > Webhooks for your Page)",
    token: "FACEBOOK_VERIFY_TOKEN (or INSTAGRAM_VERIFY_TOKEN if unset)",
    fields: "feed, messages, messaging_postbacks, message_echoes",
    keys: ["FACEBOOK_PAGE_ACCESS_TOKEN"],
    missing: "Not connected. Needed only for Facebook comments and Messenger.",
  },
  WHATSAPP: {
    path: "/api/webhooks/whatsapp",
    where: "WhatsApp > Configuration > Webhook (same Meta app)",
    token: "WHATSAPP_VERIFY_TOKEN (or INSTAGRAM_VERIFY_TOKEN if unset)",
    fields: "messages, message_template_status_update, smb_message_echoes (Coexistence)",
    keys: ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_BUSINESS_ACCOUNT_ID", "WHATSAPP_ACCESS_TOKEN"],
    missing: "Not connected. Replying within 24 hours is free; Meta charges for messages you start later.",
  },
} as const;

async function channelCheck(channel: keyof typeof webhookSetup, appUrl: string): Promise<Check> {
  let account: Awaited<ReturnType<typeof getAccount>> | null = null;
  let error = "";
  try {
    account = await getAccount(channel);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const setup = webhookSetup[channel];
  const e = env();
  // A token that's there but refused is a fault; no token at all just means it isn't set up.
  const hasToken = Boolean(
    channel === "INSTAGRAM" ? e.INSTAGRAM_ACCESS_TOKEN : channel === "FACEBOOK" ? e.FACEBOOK_PAGE_ACCESS_TOKEN : e.WHATSAPP_ACCESS_TOKEN,
  );
  const essential = channel === "INSTAGRAM";
  const name = account && (channel === "INSTAGRAM" ? `@${account.username}` : account.username);

  return {
    title: channelLabel[channel],
    essential,
    state: account ? "ok" : hasToken || essential ? "missing" : "off",
    status: account ? (
      `Connected as ${name}.`
    ) : hasToken ? (
      <span className="text-accent">Couldn&apos;t connect: {error}</span>
    ) : (
      setup.missing
    ),
    how: (
      <>
        {account && (
          <>
            <p>ID {account.externalId}</p>
            <div className="flex flex-wrap gap-2 py-1">
              <form action={subscribeWebhooks}>
                <input type="hidden" name="channel" value={channel} />
                <button className={secondaryButtonClass}>Subscribe to webhooks</button>
              </form>
              <form action={reloadToken}>
                <input type="hidden" name="channel" value={channel} />
                <button className={secondaryButtonClass}>Use token from .env</button>
              </form>
            </div>
          </>
        )}
        <p>
          Keys:{" "}
          {setup.keys.map((k) => (
            <span key={k} className="mr-1">
              <Code>{k}</Code>
            </span>
          ))}
        </p>
        <p>
          Callback URL: <Code>{appUrl + setup.path}</Code>
        </p>
        <p>Where in Meta: {setup.where}</p>
        <p>Verify token: {setup.token}</p>
        <p>Fields: {setup.fields}</p>
      </>
    ),
  };
}

async function youtubeCheck(): Promise<Check> {
  const account = await db.account.findUnique({ where: { channel: "YOUTUBE" } });
  const configured = youtubeConfigured();
  const connected = configured && Boolean(account?.refreshToken);
  return {
    title: "YouTube",
    state: connected ? "ok" : configured ? "warn" : "off",
    status: connected
      ? `Connected: ${account?.username}. Comments are read only when you press Refresh on the YouTube screen.`
      : configured
        ? "Keys are in. Now press Connect on the YouTube screen."
        : "Not set up. Needed only to reply to comments on your Shorts.",
    action: (
      <Link href="/youtube" className={secondaryButtonClass}>
        Open YouTube
      </Link>
    ),
    how: (
      <p>
        Keys: <Code>GOOGLE_CLIENT_ID</Code> <Code>GOOGLE_CLIENT_SECRET</Code>
      </p>
    ),
  };
}

function sellingChecks(appUrl: string): Check[] {
  const keys = cashfreeConfigured();
  const live = env().CASHFREE_ENV === "production";
  const storage = storageMode();
  const catalogue = Boolean(env().CATALOGUE_URL);
  return [
    {
      title: "Payments (Cashfree)",
      essential: true,
      state: !keys ? "missing" : live ? "ok" : "warn",
      status: !keys
        ? "Not set up. You can't send payment links."
        : live
          ? "Live: payments are real money."
          : "Test mode: no real money is taken yet.",
      how: (
        <>
          <p>
            Keys (Cashfree &gt; Developers &gt; API Keys): <Code>CASHFREE_APP_ID</Code> <Code>CASHFREE_SECRET_KEY</Code>. For real
            money set <Code>CASHFREE_ENV</Code> to <Code>production</Code>.
          </p>
          <p>
            Add this under Developers &gt; Webhooks so orders turn Paid by themselves: <Code>{appUrl}/api/webhooks/cashfree</Code>
          </p>
        </>
      ),
    },
    {
      title: "File storage",
      essential: true,
      state: storage === "blob" ? "ok" : storage === "local" ? "warn" : "missing",
      status:
        storage === "blob"
          ? "Ready: customer photos, proofs and final invites are kept in Vercel Blob."
          : storage === "local"
            ? "Files are saved on this computer only. Fine for testing, not for the live app."
            : "Not set up. Customers can't upload photos and you can't upload proofs.",
      how: (
        <p>
          In Vercel: Storage &gt; Create &gt; Blob, then copy its token into <Code>BLOB_READ_WRITE_TOKEN</Code>.
        </p>
      ),
    },
    {
      title: "Design catalogue",
      state: catalogue ? "ok" : "off",
      status: catalogue ? "Your designs are read from your website." : "Optional: lets you show your designs in chat.",
      how: (
        <p>
          Address of the design list on your website: <Code>CATALOGUE_URL</Code>
        </p>
      ),
    },
  ];
}

function liveChecks(appUrl: string): Check[] {
  const online = appUrl.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(appUrl);
  const password = Boolean(env().ADMIN_PASSWORD);
  const cron = Boolean(env().CRON_SECRET);
  return [
    {
      title: "Web address",
      essential: true,
      state: online ? "ok" : "missing",
      status: online ? `Online at ${appUrl}` : "Still on this computer only. Instagram can't reach it.",
      how: (
        <p>
          Put the app online (docs/go-live.md), then set <Code>APP_URL</Code> to its https address.
        </p>
      ),
    },
    {
      title: "Password for this dashboard",
      essential: true,
      state: password ? "ok" : "missing",
      status: password
        ? "This dashboard asks for a password."
        : "No password yet. The live app stays locked until you set one.",
      how: (
        <p>
          Set <Code>ADMIN_PASSWORD</Code> (the username is <Code>{env().ADMIN_USER}</Code>).
        </p>
      ),
    },
    {
      title: "Daily jobs",
      essential: true,
      state: cron ? "ok" : "missing",
      status: cron ? "The morning alert and retries are allowed to run." : "The morning alert and retries won't run on the live app.",
      how: (
        <p>
          Set <Code>CRON_SECRET</Code> to any long random text.
        </p>
      ),
    },
  ];
}

async function notificationCheck(): Promise<Check> {
  let problem: string | null;
  let publicKey: string | undefined;
  try {
    problem = pushStatus();
    publicKey = env().VAPID_PUBLIC_KEY;
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  const devices = await db.pushSubscription.count();
  const ready = !problem && Boolean(publicKey);
  return {
    title: "Alerts on your phone",
    state: !ready ? "off" : devices > 0 ? "ok" : "warn",
    status: !ready
      ? "Not set up. You won't be told when someone asks for you."
      : devices > 0
        ? `${devices} device${devices === 1 ? "" : "s"} will get alerts.`
        : "Ready, but no phone or computer is turned on yet.",
    action: ready && publicKey ? <PushSetup publicKey={publicKey} /> : undefined,
    how: (
      <>
        {problem && <p>{problem}</p>}
        <p>Install this app on your phone first (Add to Home Screen), then turn alerts on from there.</p>
      </>
    ),
  };
}

async function aiCheck(): Promise<Check> {
  const e = env();
  const spend = aiConfigured() ? await aiSpendThisMonth() : null;
  const capped = Boolean(spend && spend.costUsd >= e.AI_MONTHLY_CAP_USD);
  return {
    title: "AI replies (Hinglish)",
    state: !spend ? "off" : capped ? "warn" : "ok",
    status: !spend
      ? "Off. Optional, and paid: Anthropic charges per message."
      : `$${spend.costUsd.toFixed(2)} of $${e.AI_MONTHLY_CAP_USD} used this month over ${spend.calls} messages.${capped ? " Cap reached, so AI is paused." : ""}`,
    how: (
      <p>
        <Code>ANTHROPIC_API_KEY</Code> turns it on. <Code>AI_MONTHLY_CAP_USD</Code> limits the spend; <Code>AI_MODEL</Code> picks
        the model (now {e.AI_MODEL}).
      </p>
    ),
  };
}

function CheckRow({ check }: { check: Check }) {
  const { icon: Icon, color, label } = stateLook[check.state];
  return (
    <li className="flex gap-3 py-3">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-medium">
          {check.title} <span className="sr-only">({label})</span>
        </h3>
        <p className="text-sm break-words text-neutral-600">{check.status}</p>
        {check.action && <div className="pt-1">{check.action}</div>}
        {check.how && (
          <details className="text-xs">
            <summary className="cursor-pointer text-accent-strong">{check.state === "ok" ? "Details" : "How to set it up"}</summary>
            <div className="mt-2 space-y-1 text-neutral-700">{check.how}</div>
          </details>
        )}
      </div>
    </li>
  );
}

async function FulfilmentCard() {
  const days = await getSetting("deliveryDays");
  return (
    <Card className="space-y-3 text-sm">
      <h2 className="font-medium">Custom orders</h2>
      <form action={saveDeliveryDays} className="flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="block font-medium">Delivery time</span>
          <span className="flex items-center gap-2">
            <input name="deliveryDays" type="number" min={1} max={60} required defaultValue={days} className={`${inputClass} w-20`} />
            business days after the details are in (Sundays off)
          </span>
        </label>
        <button className={secondaryButtonClass}>Save</button>
      </form>
      <p className="text-neutral-600">
        Sets each new due date and the rush warnings. Change it on a single order from its Quote tab.
      </p>
    </Card>
  );
}

const notices: Record<string, (v: string) => string> = {
  subscribed: (v) => `${channelLabel[v as Channel] ?? v} subscribed to webhooks.`,
  reloaded: (v) => `${channelLabel[v as Channel] ?? v} token reloaded from .env.`,
  saved: () => "Delivery time saved.",
};

async function Checklist({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const appUrl = env().APP_URL.replace(/\/$/, "");
  const [instagram, facebook, whatsapp, youtube, alerts, ai] = await Promise.all([
    channelCheck("INSTAGRAM", appUrl),
    channelCheck("FACEBOOK", appUrl),
    channelCheck("WHATSAPP", appUrl),
    youtubeCheck(),
    notificationCheck(),
    aiCheck(),
  ]);
  const groups: { title: string; checks: Check[] }[] = [
    { title: "Where customers message you", checks: [instagram, facebook, whatsapp, youtube] },
    { title: "Selling", checks: sellingChecks(appUrl) },
    { title: "Going live", checks: liveChecks(appUrl) },
    { title: "Extras", checks: [alerts, ai] },
  ];
  const essentials = groups.flatMap((g) => g.checks).filter((c) => c.essential);
  const ready = essentials.filter((c) => c.state === "ok").length;
  const left = essentials.filter((c) => c.state !== "ok").map((c) => c.title);

  return (
    <div className="space-y-4">
      {Object.entries(notices).map(([key, text]) =>
        typeof sp[key] === "string" ? (
          <p key={key} className="text-sm text-green-700">
            {text(sp[key])}
          </p>
        ) : null,
      )}
      <Card className="space-y-2">
        <h2 className="font-medium">
          {left.length === 0 ? "Ready for customers" : `${ready} of ${essentials.length} essentials ready`}
        </h2>
        <div className="h-2 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
          <div className="h-full rounded-full bg-red-700" style={{ width: `${(ready / essentials.length) * 100}%` }} />
        </div>
        {left.length > 0 && <p className="text-sm text-neutral-600">Still to do: {left.join(", ")}.</p>}
        <p className="text-xs text-neutral-500">
          Keys go in the .env file on this computer, or in Vercel &gt; Settings &gt; Environment Variables for the live app.
          Restart or redeploy after a change.
        </p>
      </Card>
      {groups.map((g) => (
        <Card key={g.title} className="pb-1 sm:pb-2">
          <h2 className="text-sm font-semibold text-neutral-500">{g.title}</h2>
          <ul className="divide-y divide-neutral-100">
            {g.checks.map((c) => (
              <CheckRow key={c.title} check={c} />
            ))}
          </ul>
        </Card>
      ))}
      <FulfilmentCard />
    </div>
  );
}

function SetupCard() {
  return (
    <Card className="mb-4 space-y-2">
      <h2 className="font-medium">Set up your shop and chat</h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {setupScreens.map(({ href, label, hint, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex h-full gap-3 rounded-lg border border-neutral-200 p-3 text-sm hover:bg-neutral-100">
              <Icon className="h-5 w-5 shrink-0 text-neutral-500" aria-hidden />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-neutral-500">{hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle title="Settings" help={help.settings} />
      <SetupCard />
      <Suspense fallback={<Loading />}>
        <Checklist searchParams={searchParams} />
      </Suspense>
    </>
  );
}
