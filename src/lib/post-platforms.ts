import type { Channel, PostPlatform } from "@/generated/prisma/client";

/**
 * What the Post Kit knows about each platform: where you upload, what the text may look like, and how to read a
 * post's link. Plain data and pure functions only, so the browser can use it too.
 */
export type PlatformInfo = {
  label: string;
  /** Codes on this platform: IG7, PN2… */
  prefix: string;
  /** The app channel whose posts and comments we can read, if any. */
  channel: Channel | null;
  uploadUrl: string;
  /** Longest title allowed; 0 = the platform has no title. */
  titleMax: number;
  captionMax: number;
  /** What the caption box is called there. */
  captionLabel: string;
  /** Upload steps, in the order you do them. */
  steps: string[];
  /** Hosts a link to a post may have. Empty = posts have no link. */
  hosts: string[];
  linkExample: string;
};

export const PLATFORMS: Record<PostPlatform, PlatformInfo> = {
  INSTAGRAM: {
    label: "Instagram Reel",
    prefix: "IG",
    channel: "INSTAGRAM",
    uploadUrl: "https://www.instagram.com/",
    titleMax: 0,
    captionMax: 2200,
    captionLabel: "Caption",
    steps: ["Press Create (+) and choose Post.", "Drop in the video and pick the 9:16 shape.", "Choose a cover, then paste the caption."],
    hosts: ["instagram.com"],
    linkExample: "https://www.instagram.com/reel/…",
  },
  YOUTUBE: {
    label: "YouTube Short",
    prefix: "YT",
    channel: "YOUTUBE",
    uploadUrl: "https://www.youtube.com/upload",
    titleMax: 100,
    captionMax: 5000,
    captionLabel: "Description",
    steps: ["Drop in the video (vertical, up to 3 minutes, becomes a Short).", "Paste the title and description.", "Choose “No, it's not made for kids”, then Public."],
    hosts: ["youtube.com", "youtu.be"],
    linkExample: "https://www.youtube.com/shorts/…",
  },
  FACEBOOK: {
    label: "Facebook Reel",
    prefix: "FB",
    channel: "FACEBOOK",
    uploadUrl: "https://www.facebook.com/reels/create",
    titleMax: 0,
    captionMax: 2200,
    captionLabel: "Description",
    steps: ["Switch to your Page first, or it goes on your personal profile.", "Add the video.", "Paste the description."],
    hosts: ["facebook.com", "fb.watch"],
    linkExample: "https://www.facebook.com/reel/…",
  },
  PINTEREST: {
    label: "Pinterest Pin",
    prefix: "PN",
    channel: null,
    uploadUrl: "https://www.pinterest.com/pin-creation-tool/",
    titleMax: 100,
    captionMax: 500,
    captionLabel: "Description",
    steps: ["Add the video, then paste the title and description.", "Paste the link below into the Link box.", "Pick a board, for example “Wedding invitation videos”."],
    hosts: ["pinterest.com", "pin.it"],
    linkExample: "https://www.pinterest.com/pin/…",
  },
  WHATSAPP_STATUS: {
    label: "WhatsApp Status",
    prefix: "WA",
    channel: null,
    uploadUrl: "https://web.whatsapp.com/",
    titleMax: 0,
    captionMax: 700,
    captionLabel: "Caption",
    steps: ["Open Status and add the video. If the browser won't take it, do this one on your phone.", "Paste the caption.", "It disappears after 24 hours, so post it when people are free to reply."],
    hosts: [],
    linkExample: "",
  },
};

export const PLATFORM_ORDER = ["INSTAGRAM", "YOUTUBE", "FACEBOOK", "PINTEREST", "WHATSAPP_STATUS"] as const satisfies readonly PostPlatform[];

export const isPlatform = (v: unknown): v is PostPlatform => PLATFORM_ORDER.includes(v as PostPlatform);

/** Is this a link to that platform? Pinterest uses country sites (in.pinterest.com, pinterest.co.uk). */
export function validPostLink(platform: PostPlatform, raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  if (platform === "PINTEREST" && /(^|\.)pinterest\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return true;
  return PLATFORMS[platform].hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

const keyPatterns: Partial<Record<PostPlatform, RegExp[]>> = {
  INSTAGRAM: [/\/(?:reels?|p|tv)\/([\w-]+)/],
  YOUTUBE: [/\/shorts\/([\w-]{11})/, /[?&]v=([\w-]{11})/, /youtu\.be\/([\w-]{11})/, /\/(?:video|live|embed)\/([\w-]{11})/],
  FACEBOOK: [/\/reel\/(\d+)/, /\/videos\/(?:[^/?]+\/)?(\d+)/, /[?&]v=(\d+)/, /[?&]story_fbid=(\w+)/, /\/posts\/(?:[^/?]+\/)?(\w+)/],
};

/** The part of a link that names the post: the same for every way of writing that link. For YouTube, the video ID. */
export function linkKey(platform: PostPlatform, url: string | null | undefined) {
  if (!url) return null;
  for (const pattern of keyPatterns[platform] ?? []) {
    const found = pattern.exec(url);
    if (found) return found[1];
  }
  return null;
}

/** Does the text contain this exact code (IG7, but not IG71)? */
export function hasCode(text: string | null | undefined, code: string) {
  return Boolean(text) && new RegExp(`(^|[^A-Z0-9])${code}(?![A-Z0-9])`, "i").test(text!);
}

export type DraftInput = {
  name: string;
  about: string;
  offer: string;
  code: string;
  /** Word people comment to get a DM. */
  keyword: string;
  /** This code's link-in-bio page, when the app has a public address. */
  link: string | null;
};

export type DraftText = { title: string; caption: string };

function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Fits a draft to the platform's limits and makes sure the code is in it. The code line is never cut off. */
export function fitDraft(platform: PostPlatform, text: DraftText, code: string): DraftText {
  const { titleMax, captionMax } = PLATFORMS[platform];
  const caption = text.caption.trim();
  const title = titleMax ? clip(text.title.replace(/\s+/g, " ").trim(), titleMax) : "";
  if (hasCode(clip(caption, captionMax), code)) return { title, caption: clip(caption, captionMax) };
  const line = `\n\nWhatsApp code: ${code}`;
  return { title, caption: clip(caption, captionMax - line.length) + line };
}

/** Ready-to-edit text without AI: your own words in the shape that suits each platform. */
export function templateDraft(platform: PostPlatform, d: DraftInput): DraftText {
  const about = d.about.trim();
  const offer = d.offer.trim();
  const join = (...parts: (string | false | null)[]) => parts.filter(Boolean).join("\n\n");
  const drafts: Record<PostPlatform, () => DraftText> = {
    INSTAGRAM: () => ({
      title: "",
      caption: join(
        `${d.name} 💌`,
        about,
        offer,
        `Comment “${d.keyword}” and we'll DM you the details.\nOr WhatsApp us code ${d.code} (link in bio).`,
        "#weddinginvitation #digitalinvitation #weddinginvitationvideo #indianwedding #einvite",
      ),
    }),
    YOUTUBE: () => ({
      title: `${d.name} | Digital Invitation Video`,
      caption: join(
        about,
        offer,
        `To order, tap the link on our channel page and send code ${d.code} on WhatsApp.`,
        "#weddinginvitation #digitalinvitation #shorts",
      ),
    }),
    FACEBOOK: () => ({
      title: "",
      caption: join(
        d.name,
        about,
        offer,
        d.link
          ? `See designs and chat with us on WhatsApp: ${d.link}\nCode: ${d.code}`
          : `Comment “${d.keyword}” or WhatsApp us code ${d.code} for details.`,
        "Know someone planning a function? Share this with them.",
      ),
    }),
    PINTEREST: () => ({
      title: `${d.name} | Digital Invitation Video Idea`,
      caption: join(clip(about, 300), offer && clip(offer, 80), `Tap the link to see designs. WhatsApp code: ${d.code}`),
    }),
    WHATSAPP_STATUS: () => ({
      title: "",
      caption: join(d.name, offer, `Reply “${d.code}” to get one like this for your function 💌`),
    }),
  };
  return fitDraft(platform, drafts[platform](), d.code);
}
