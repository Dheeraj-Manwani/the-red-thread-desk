import type { Channel } from "@/generated/prisma/client";

/** Your own social profiles, shown on Today. No server imports: the add form uses this in the browser too. */

export type Shortcut = { label: string; href: string };

type Platform = {
  label: string;
  /** Matches the domain itself and any subdomain (m.facebook.com), never look-alikes (notfacebook.com). */
  hosts: string[];
  /** Set when this app can work with the platform, not just link to it. */
  channel?: Channel;
  /** Screens in this app that do something for the platform. */
  tools: Shortcut[];
  /** The platform's own pages for running the account. */
  external: Shortcut[];
};

export const platforms = {
  instagram: {
    label: "Instagram",
    hosts: ["instagram.com", "instagr.am", "ig.me"],
    channel: "INSTAGRAM",
    tools: [
      { label: "Inbox", href: "/inbox" },
      { label: "Contacts", href: "/contacts?channel=INSTAGRAM" },
      { label: "Automations", href: "/triggers" },
      { label: "Flows", href: "/flows" },
      { label: "Ice breakers", href: "/ice-breakers" },
      { label: "Comment log", href: "/comments" },
      { label: "Content", href: "/content" },
      { label: "Follow-ups", href: "/sequences" },
    ],
    external: [
      { label: "Instagram DMs", href: "https://www.instagram.com/direct/inbox/" },
      { label: "Meta Business Suite", href: "https://business.facebook.com/" },
    ],
  },
  facebook: {
    label: "Facebook",
    hosts: ["facebook.com", "fb.com", "fb.me", "m.me"],
    channel: "FACEBOOK",
    tools: [
      { label: "Inbox", href: "/inbox" },
      { label: "Contacts", href: "/contacts?channel=FACEBOOK" },
      { label: "Automations", href: "/triggers" },
      { label: "Flows", href: "/flows" },
      { label: "Ice breakers", href: "/ice-breakers" },
      { label: "Comment log", href: "/comments" },
      { label: "Content", href: "/content" },
      { label: "Follow-ups", href: "/sequences" },
    ],
    external: [{ label: "Meta Business Suite", href: "https://business.facebook.com/" }],
  },
  whatsapp: {
    label: "WhatsApp",
    hosts: ["whatsapp.com", "wa.me"],
    channel: "WHATSAPP",
    tools: [
      { label: "Inbox", href: "/inbox" },
      { label: "Contacts", href: "/contacts?channel=WHATSAPP" },
      { label: "Broadcasts", href: "/broadcasts" },
      { label: "Automations", href: "/triggers" },
      { label: "Flows", href: "/flows" },
      { label: "Follow-ups", href: "/sequences" },
    ],
    external: [{ label: "WhatsApp Web", href: "https://web.whatsapp.com/" }],
  },
  youtube: {
    label: "YouTube",
    hosts: ["youtube.com", "youtu.be"],
    channel: "YOUTUBE",
    tools: [
      { label: "Shorts and comments", href: "/youtube" },
      { label: "Contacts", href: "/contacts?channel=YOUTUBE" },
      { label: "Automations", href: "/triggers" },
      { label: "Content", href: "/content" },
    ],
    external: [{ label: "YouTube Studio", href: "https://studio.youtube.com/" }],
  },
  threads: { label: "Threads", hosts: ["threads.net", "threads.com"], tools: [], external: [] },
  tiktok: {
    label: "TikTok",
    hosts: ["tiktok.com"],
    tools: [],
    external: [{ label: "TikTok Studio", href: "https://www.tiktok.com/tiktokstudio" }],
  },
  x: { label: "X (Twitter)", hosts: ["x.com", "twitter.com"], tools: [], external: [] },
  linkedin: { label: "LinkedIn", hosts: ["linkedin.com", "lnkd.in"], tools: [], external: [] },
  pinterest: { label: "Pinterest", hosts: ["pinterest.com", "pinterest.co.uk", "pin.it"], tools: [], external: [] },
  telegram: { label: "Telegram", hosts: ["t.me", "telegram.me"], tools: [], external: [] },
  snapchat: { label: "Snapchat", hosts: ["snapchat.com"], tools: [], external: [] },
  discord: { label: "Discord", hosts: ["discord.com", "discord.gg"], tools: [], external: [] },
  reddit: { label: "Reddit", hosts: ["reddit.com"], tools: [], external: [] },
  website: { label: "Website", hosts: [], tools: [], external: [] },
} as const satisfies Record<string, Platform>;

export type PlatformKey = keyof typeof platforms;

export type SocialLink = { id: string; platform: PlatformKey; url: string; handle: string };

export const MAX_SOCIALS = 30;

/** Share-button tracking that isn't part of the profile's address. */
const TRACKING = /^(utm_.+|igsh|igshid|si|fbclid|mibextid|_t|_r|feature|s|t)$/i;

/** First path words that aren't a name: youtube.com/channel/…, linkedin.com/in/…, reddit.com/r/… */
const PREFIXES = new Set(["channel", "c", "user", "u", "r", "in", "company", "school", "add", "invite", "people", "p", "pages", "send"]);

function detectPlatform(host: string): PlatformKey {
  for (const [key, p] of Object.entries(platforms) as [PlatformKey, Platform][]) {
    if (p.hosts.some((h) => host === h || host.endsWith(`.${h}`))) return key;
  }
  return "website";
}

function decode(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function handleOf(platform: PlatformKey, url: URL, host: string) {
  if (platform === "website") return host;
  const label = platforms[platform].label;
  const parts = url.pathname.split("/").filter(Boolean).map(decode);
  if (platform === "whatsapp") {
    const phone = (url.searchParams.get("phone") ?? parts[0] ?? "").replace(/^\+/, "");
    return /^\d{7,15}$/.test(phone) ? `+${phone}` : "WhatsApp link";
  }
  if (platform === "facebook" && parts[0] === "profile.php") return `Profile ${url.searchParams.get("id") ?? ""}`.trim();
  const name = parts.length > 1 && PREFIXES.has(parts[0].toLowerCase()) ? parts[1] : parts[0];
  if (!name) return label;
  if (name.startsWith("@")) return name;
  return platform === "instagram" || platform === "x" || platform === "telegram" ? `@${name}` : name;
}

export type ParsedSocial = Omit<SocialLink, "id">;

/** Turns whatever was pasted into a clean link and works out which platform it is. */
export function parseSocial(raw: string): { ok: true; link: ParsedSocial } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: false, error: "Paste a link first." };
  if (text.startsWith("@")) {
    return { ok: false, error: "That's a username, and it could be on any platform. Paste the full link, e.g. instagram.com/yourname." };
  }
  const bad = { ok: false, error: "That doesn't look like a link. Try something like instagram.com/yourname." } as const;
  if (text.length > 500 || /\s/.test(text)) return bad;

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return bad;
  }
  // Only web links: this blocks javascript: and data: links, and links that hide a login.
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return bad;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!/\.[a-z][a-z\d-]+$/.test(host)) return bad;

  const platform = detectPlatform(host);
  if (platform !== "website") {
    url.protocol = "https:";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  return { ok: true, link: { platform, url: url.toString(), handle: handleOf(platform, url, host) } };
}

/** Same profile, however it was typed (www., trailing slash, http). */
export function socialKey(url: string) {
  const u = new URL(url);
  return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
}
