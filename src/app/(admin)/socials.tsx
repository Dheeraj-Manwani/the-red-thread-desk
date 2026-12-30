import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { connection } from "next/server";
import { SocialForm } from "@/app/(admin)/social-form";
import { removeSocial } from "@/app/social-actions";
import { SocialIcon } from "@/components/social-icon";
import { Badge, Card, secondaryButtonClass } from "@/components/ui";
import type { Channel } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { platforms, type Shortcut, type SocialLink } from "@/lib/socials";
import { ActionForm, SubmitButton } from "@/components/pending";

const chip = `${secondaryButtonClass} gap-1 px-2.5 py-1 text-xs`;

function SocialCard({ link, accounts }: { link: SocialLink; accounts: Map<Channel, string | null> }) {
  const p = platforms[link.platform];
  const channel = "channel" in p ? p.channel : null;
  const hasAccount = channel !== null && accounts.has(channel);
  const accountName = (channel && accounts.get(channel)) || null;
  // Only Instagram stores the same name as the link, so only there can we tell it's a different profile.
  const otherAccount =
    channel === "INSTAGRAM" && accountName !== null && link.handle.toLowerCase() !== `@${accountName}`.toLowerCase();
  const isConnected = hasAccount && !otherAccount;
  const tools: readonly Shortcut[] = p.tools;
  const external: readonly Shortcut[] = p.external;

  return (
    <li className="rounded-lg border border-neutral-200 p-3">
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${p.label} ${link.handle} in a new tab`}
        className="group flex items-center gap-3"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-700">
          <SocialIcon platform={link.platform} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium group-hover:underline">{p.label}</span>
          <span className="block truncate text-xs text-neutral-500">{link.handle}</span>
        </span>
        {channel && <Badge tone={isConnected ? "green" : "grey"}>{isConnected ? "Connected" : "Link only"}</Badge>}
        <ExternalLink className="h-4 w-4 shrink-0 text-neutral-400 group-hover:text-neutral-700" aria-hidden />
      </a>

      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-neutral-500 hover:text-neutral-900">
          {tools.length > 0 ? "What you can do" : "More"}
        </summary>
        <div className="mt-2 space-y-3">
          {tools.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-neutral-500">In this app</p>
              {otherAccount && (
                <p className="text-amber-700">These work with your connected account, @{accountName}, not this profile.</p>
              )}
              {!hasAccount && (
                <p className="text-amber-700">
                  These start working once {p.label} is connected.{" "}
                  <Link href={channel === "YOUTUBE" ? "/youtube" : "/settings"} className="underline">
                    Connect it
                  </Link>
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {tools.map((t) => (
                  <Link key={t.href} href={t.href} className={chip}>
                    {t.label}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {external.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-neutral-500">On {p.label}</p>
              <div className="flex flex-wrap gap-1.5">
                {external.map((t) => (
                  <a key={t.href} href={t.href} target="_blank" rel="noopener noreferrer" className={chip}>
                    {t.label}
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          )}
          {tools.length === 0 && link.platform !== "website" && (
            <p className="text-neutral-500">This app can&apos;t read or reply on {p.label}. The card opens your profile.</p>
          )}
          <ActionForm action={removeSocial}>
            <input type="hidden" name="id" value={link.id} />
            <SubmitButton className="text-neutral-500 underline hover:text-accent">Remove link</SubmitButton>
          </ActionForm>
        </div>
      </details>
    </li>
  );
}

/** Your own profiles, under the to-do list on Today. */
export async function Socials() {
  await connection();
  const [links, rows] = await Promise.all([
    getSetting("socials"),
    db.account.findMany({ select: { channel: true, username: true } }),
  ]);
  const accounts = new Map(rows.map((a) => [a.channel, a.username]));

  return (
    <Card className="mt-6 space-y-3">
      <div>
        <h2 className="font-medium">Your socials</h2>
        {links.length === 0 && (
          <p className="text-xs text-neutral-500">
            Add a link to each profile you have. The app works out which platform it is, so you can open them all from here.
          </p>
        )}
      </div>
      {links.length > 0 && (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {links.map((l) => (
            <SocialCard key={l.id} link={l} accounts={accounts} />
          ))}
        </ul>
      )}
      <SocialForm />
    </Card>
  );
}
