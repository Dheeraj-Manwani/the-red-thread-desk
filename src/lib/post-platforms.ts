import type { Channel, PostPlatform } from "@/generated/prisma/client";

/**
 * What the Post Kit knows about each platform: where you upload, what the text may look like, and how to read a
 * post's link. Plain data and pure functions only, so the browser can use it too.
 */
export const PLATFORM_GROUPS = {
  main: "Main",
  india: "Indian apps",
  chat: "Chats and channels",
  more: "More places",
} as const;

export type PlatformGroup = keyof typeof PLATFORM_GROUPS;

export type PlatformInfo = {
  label: string;
  /** Codes on this platform: IG7, PN2… */
  prefix: string;
  group: PlatformGroup;
  /** The app channel whose posts and comments we can read, if any. */
  channel: Channel | null;
  /** Where to post in a browser. Null = do it in the phone app. */
  uploadUrl: string | null;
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
  /** We aren't sure what this app's share links look like, so any web link is taken. */
  anyLink?: boolean;
  /** Not ticked on a new kit: something stops most people from using it. */
  optional?: boolean;
  /** A warning that goes wherever the platform is picked or posted to. */
  warning?: string;
  /** Links in the text can be tapped, so drafts may carry your bio link. */
  linkInText?: boolean;
  /** Has its own box for a link to you. */
  linkBox?: boolean;
  /** How AI should write for it. */
  ai: string;
};

const PHONE_TEXT = "Get the text to your phone: open this page there, or send it to yourself on WhatsApp.";

export const PLATFORMS: Record<PostPlatform, PlatformInfo> = {
  INSTAGRAM: {
    label: "Instagram Reel",
    prefix: "IG",
    group: "main",
    channel: "INSTAGRAM",
    uploadUrl: "https://www.instagram.com/",
    titleMax: 0,
    captionMax: 2200,
    captionLabel: "Caption",
    steps: ["Press Create (+) and choose Post.", "Drop in the video and pick the 9:16 shape.", "Choose a cover, then paste the caption."],
    hosts: ["instagram.com"],
    linkExample: "https://www.instagram.com/reel/…",
    ai: "Strong first line of under 60 characters (it's all people see before “more”). Ask them to comment the keyword to get details by DM, or to WhatsApp the code (link in bio). 3 to 5 relevant hashtags at the end. Empty title.",
  },
  YOUTUBE: {
    label: "YouTube Short",
    prefix: "YT",
    group: "main",
    channel: "YOUTUBE",
    uploadUrl: "https://www.youtube.com/upload",
    titleMax: 100,
    captionMax: 5000,
    captionLabel: "Description",
    steps: ["Drop in the video (vertical, up to 3 minutes, becomes a Short).", "Paste the title and description.", "Choose “No, it's not made for kids”, then Public."],
    hosts: ["youtube.com", "youtu.be"],
    linkExample: "https://www.youtube.com/shorts/…",
    ai: "Title under 70 characters with words people search for (occasion, community or style, “invitation video”). Two or three line description. To order: tap the link on the channel page and send the code on WhatsApp. End with 2 or 3 hashtags including #shorts.",
  },
  FACEBOOK: {
    label: "Facebook Reel",
    prefix: "FB",
    group: "main",
    channel: "FACEBOOK",
    uploadUrl: "https://www.facebook.com/reels/create",
    titleMax: 0,
    captionMax: 2200,
    captionLabel: "Description",
    steps: ["Switch to your Page first, or it goes on your personal profile.", "Add the video.", "Paste the description."],
    hosts: ["facebook.com", "fb.watch"],
    linkExample: "https://www.facebook.com/reel/…",
    linkInText: true,
    ai: "Friendly, for parents and relatives too. No hashtags. If a link is given, put it on its own line. Empty title.",
  },
  THREADS: {
    label: "Threads",
    prefix: "TH",
    group: "main",
    channel: null,
    uploadUrl: "https://www.threads.com/",
    titleMax: 0,
    captionMax: 500,
    captionLabel: "Post",
    steps: ["Start a new post and add the video.", "Paste the text, then post."],
    hosts: ["threads.com", "threads.net"],
    linkExample: "https://www.threads.com/@yourname/post/…",
    linkInText: true,
    ai: "Under 450 characters, conversational, like telling a friend what you made. At most one hashtag. Empty title.",
  },
  PINTEREST: {
    label: "Pinterest Pin",
    prefix: "PN",
    group: "main",
    channel: null,
    uploadUrl: "https://www.pinterest.com/pin-creation-tool/",
    titleMax: 100,
    captionMax: 500,
    captionLabel: "Description",
    steps: ["Add the video, then paste the title and description.", "Paste the link below into the Link box.", "Pick a board, for example “Wedding invitation videos”."],
    hosts: ["pinterest.com", "pin.it"],
    linkExample: "https://www.pinterest.com/pin/…",
    linkBox: true,
    ai: "Title under 90 characters and a description under 400 characters, both full of natural search words (occasion, colours, style). No hashtags.",
  },
  SNAPCHAT: {
    label: "Snapchat Spotlight",
    prefix: "SC",
    group: "main",
    channel: null,
    uploadUrl: "https://profile.snapchat.com/",
    titleMax: 0,
    captionMax: 160,
    captionLabel: "Caption",
    steps: ["Sign in, add the video and choose Spotlight. If the website won't let you, post it from the phone app.", "Paste the caption, then post."],
    hosts: ["snapchat.com"],
    linkExample: "https://www.snapchat.com/spotlight/…",
    ai: "Under 140 characters in total, including the code and up to three hashtags. Empty title.",
  },
  X: {
    label: "X (Twitter) post",
    prefix: "TW",
    group: "main",
    channel: null,
    uploadUrl: "https://x.com/compose/post",
    titleMax: 0,
    captionMax: 280,
    captionLabel: "Post",
    steps: ["Add the video and paste the text.", "Press Post."],
    hosts: ["x.com", "twitter.com"],
    linkExample: "https://x.com/yourname/status/…",
    linkInText: true,
    ai: "Under 250 characters in total. One or two hashtags. Empty title.",
  },
  LINKEDIN: {
    label: "LinkedIn post",
    prefix: "LI",
    group: "main",
    channel: null,
    uploadUrl: "https://www.linkedin.com/feed/",
    titleMax: 0,
    captionMax: 3000,
    captionLabel: "Post",
    steps: ["Press Start a post and add the video.", "Paste the text, then post."],
    hosts: ["linkedin.com", "lnkd.in"],
    linkExample: "https://www.linkedin.com/posts/…",
    linkInText: true,
    ai: "A short, plain note from a small business owner about this design and who it's for. No sales shouting. Up to 3 hashtags. Empty title.",
  },
  REDDIT: {
    label: "Reddit post",
    prefix: "RD",
    group: "main",
    channel: null,
    uploadUrl: "https://www.reddit.com/submit",
    titleMax: 300,
    captionMax: 5000,
    captionLabel: "Body",
    steps: ["Pick a subreddit and read its rules before anything else.", "Choose a video post, then paste the title and body."],
    hosts: ["reddit.com", "redd.it"],
    linkExample: "https://www.reddit.com/r/…/comments/…",
    warning: "Many subreddits remove adverts and ban the account. Post only where the rules allow your own business.",
    ai: "Title that reads like a person sharing their work, not an advert. Body says plainly that you make these for your own business, describes the design and asks for feedback, with the code in one last line. No hashtags, no emoji.",
  },
  SHARECHAT: {
    label: "ShareChat post",
    prefix: "SH",
    group: "india",
    channel: null,
    uploadUrl: null,
    titleMax: 0,
    captionMax: 500,
    captionLabel: "Caption",
    steps: [PHONE_TEXT, "In ShareChat, press the create button and choose the video.", "Pick the language, paste the caption and post."],
    hosts: ["sharechat.com"],
    linkExample: "https://sharechat.com/…",
    anyLink: true,
    ai: "Hinglish unless the notes ask for another language. Short and festive, for families outside big cities. 2 or 3 hashtags. Empty title.",
  },
  MOJ: {
    label: "Moj video",
    prefix: "MJ",
    group: "india",
    channel: null,
    uploadUrl: null,
    titleMax: 0,
    captionMax: 500,
    captionLabel: "Caption",
    steps: [PHONE_TEXT, "In Moj, press + and choose the video.", "Paste the caption and post."],
    hosts: ["mojapp.in"],
    linkExample: "https://mojapp.in/…",
    anyLink: true,
    ai: "Hinglish unless the notes ask for another language. One or two lines and 2 or 3 hashtags. Empty title.",
  },
  WHATSAPP_STATUS: {
    label: "WhatsApp Status",
    prefix: "WA",
    group: "chat",
    channel: null,
    uploadUrl: "https://web.whatsapp.com/",
    titleMax: 0,
    captionMax: 700,
    captionLabel: "Caption",
    steps: ["Open Status and add the video. If the browser won't take it, do this one on your phone.", "Paste the caption.", "It disappears after 24 hours, so post it when people are free to reply."],
    hosts: [],
    linkExample: "",
    ai: "One or two short lines to people who already know the business, ending with asking them to reply with the code. Empty title.",
  },
  WHATSAPP_CHANNEL: {
    label: "WhatsApp Channel",
    prefix: "WC",
    group: "chat",
    channel: null,
    uploadUrl: "https://web.whatsapp.com/",
    titleMax: 0,
    captionMax: 1000,
    captionLabel: "Caption",
    steps: ["Open your channel (create one first if you have none).", "Attach the video, paste the caption and send."],
    hosts: ["whatsapp.com"],
    linkExample: "https://whatsapp.com/channel/…",
    linkInText: true,
    ai: "A short update to followers: what's new and how to order one. No hashtags. Empty title.",
  },
  TELEGRAM: {
    label: "Telegram channel",
    prefix: "TG",
    group: "chat",
    channel: null,
    uploadUrl: "https://web.telegram.org/",
    titleMax: 0,
    captionMax: 1024,
    captionLabel: "Caption",
    steps: ["Open your channel (create one first if you have none).", "Attach the video, paste the caption and send."],
    hosts: ["t.me", "telegram.me"],
    linkExample: "https://t.me/yourchannel/…",
    linkInText: true,
    ai: "A short update to channel followers with the details and how to order. Empty title.",
  },
  ARATTAI: {
    label: "Arattai channel",
    prefix: "AR",
    group: "chat",
    channel: null,
    uploadUrl: null,
    titleMax: 0,
    captionMax: 1000,
    captionLabel: "Caption",
    steps: [PHONE_TEXT, "Open your Arattai channel, attach the video, paste the caption and send."],
    hosts: ["arattai.in"],
    linkExample: "https://arattai.in/…",
    anyLink: true,
    linkInText: true,
    ai: "A short update to channel followers and how to order. Empty title.",
  },
  TIKTOK: {
    label: "TikTok video",
    prefix: "TT",
    group: "more",
    channel: null,
    uploadUrl: "https://www.tiktok.com/tiktokstudio/upload",
    titleMax: 0,
    captionMax: 2200,
    captionLabel: "Description",
    steps: [
      "Add the vertical video, then paste the description.",
      "If TikTok asks whether it promotes your own business, turn that disclosure on.",
      "Choose Everyone under who can watch, then post.",
    ],
    hosts: ["tiktok.com"],
    linkExample: "https://www.tiktok.com/@yourname/video/…",
    optional: true,
    warning: "TikTok is blocked in India. Post here only from outside India, for example through someone abroad who runs the account.",
    ai: "For Indian families living abroad. Short, with the first line saying what it is. To order: tap the link on the profile and send the code on WhatsApp. 3 to 5 relevant hashtags at the end. Empty title.",
  },
  GOOGLE_BUSINESS: {
    label: "Google Business post",
    prefix: "GB",
    group: "more",
    channel: null,
    uploadUrl: "https://business.google.com/",
    titleMax: 0,
    captionMax: 1500,
    captionLabel: "Description",
    steps: ["Choose your business, then Add update.", "Add the video, or a still picture from it if Google won't take the video.", "Paste the text and the link below."],
    hosts: ["google.com", "g.page", "goo.gl"],
    linkExample: "https://business.google.com/…",
    optional: true,
    warning: "Google only allows businesses that meet customers in person. An online-only business can have its profile suspended.",
    linkBox: true,
    ai: "Plain description of the design and occasion with words people search for. No phone numbers, no hashtags. Empty title.",
  },
  BLUESKY: {
    label: "Bluesky post",
    prefix: "BS",
    group: "more",
    channel: null,
    uploadUrl: "https://bsky.app/",
    titleMax: 0,
    captionMax: 300,
    captionLabel: "Post",
    steps: ["Start a new post and add the video.", "Paste the text, then post."],
    hosts: ["bsky.app"],
    linkExample: "https://bsky.app/profile/…/post/…",
    linkInText: true,
    ai: "Under 270 characters in total. One or two hashtags. Empty title.",
  },
  TUMBLR: {
    label: "Tumblr post",
    prefix: "TB",
    group: "more",
    channel: null,
    uploadUrl: "https://www.tumblr.com/new/video",
    titleMax: 0,
    captionMax: 2000,
    captionLabel: "Caption",
    steps: ["Add the video and paste the caption.", "Copy its hashtags into the tags box too, then post."],
    hosts: ["tumblr.com"],
    linkExample: "https://www.tumblr.com/yourname/…",
    linkInText: true,
    ai: "A few lines about the design's look and occasion, then 5 to 8 search hashtags. Empty title.",
  },
  QUORA: {
    label: "Quora post",
    prefix: "QU",
    group: "more",
    channel: null,
    uploadUrl: "https://www.quora.com/",
    titleMax: 0,
    captionMax: 3000,
    captionLabel: "Post",
    steps: ["Post in your own Space, or answer a question about invitations.", "Add the video, paste the text and say it's your business."],
    hosts: ["quora.com", "qr.ae"],
    linkExample: "https://www.quora.com/…",
    linkInText: true,
    ai: "Helpful first: one useful tip about sending invitations for this occasion, then this design, saying plainly it's yours. No hashtags. Empty title.",
  },
  DAILYMOTION: {
    label: "Dailymotion video",
    prefix: "DM",
    group: "more",
    channel: null,
    uploadUrl: "https://www.dailymotion.com/partner",
    titleMax: 100,
    captionMax: 3000,
    captionLabel: "Description",
    steps: ["Upload the video.", "Paste the title and description, then publish."],
    hosts: ["dailymotion.com", "dai.ly"],
    linkExample: "https://www.dailymotion.com/video/…",
    linkInText: true,
    ai: "Searchable title under 90 characters and a two or three line description. Empty hashtags are fine.",
  },
  VIMEO: {
    label: "Vimeo video",
    prefix: "VM",
    group: "more",
    channel: null,
    uploadUrl: "https://vimeo.com/upload",
    titleMax: 100,
    captionMax: 3000,
    captionLabel: "Description",
    steps: ["Upload the video.", "Paste the title and description, then set it to public."],
    hosts: ["vimeo.com"],
    linkExample: "https://vimeo.com/…",
    linkInText: true,
    ai: "Searchable title under 90 characters and a two or three line description. No hashtags.",
  },
};

/** Grouped, and in the order they show everywhere. */
export const PLATFORM_ORDER = [
  "INSTAGRAM",
  "YOUTUBE",
  "FACEBOOK",
  "THREADS",
  "PINTEREST",
  "SNAPCHAT",
  "X",
  "LINKEDIN",
  "REDDIT",
  "SHARECHAT",
  "MOJ",
  "WHATSAPP_STATUS",
  "WHATSAPP_CHANNEL",
  "TELEGRAM",
  "ARATTAI",
  "TIKTOK",
  "GOOGLE_BUSINESS",
  "BLUESKY",
  "TUMBLR",
  "QUORA",
  "DAILYMOTION",
  "VIMEO",
] as const satisfies readonly PostPlatform[];

/**
 * What a new kit can have. Chats and channels aren't offered: they only reach people who already know you. Their
 * entries above stay, so kits made earlier still open.
 */
export const PICKABLE_PLATFORMS: PostPlatform[] = PLATFORM_ORDER.filter((p) => PLATFORMS[p].group !== "chat");

/** Ticked on a new kit. */
export const DEFAULT_PLATFORMS: PostPlatform[] = PICKABLE_PLATFORMS.filter((p) => !PLATFORMS[p].optional);

export const isPlatform = (v: unknown): v is PostPlatform => PICKABLE_PLATFORMS.includes(v as PostPlatform);

/** Is this a link to that platform? Pinterest uses country sites (in.pinterest.com, pinterest.co.uk). */
export function validPostLink(platform: PostPlatform, raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (PLATFORMS[platform].anyLink) return true;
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
  const { captionMax, linkInText } = PLATFORMS[platform];
  const join = (...parts: (string | false | null)[]) => parts.filter(Boolean).join("\n\n");

  const order =
    linkInText && d.link
      ? `See designs and chat with us on WhatsApp: ${d.link}\nCode: ${d.code}`
      : `To order, WhatsApp us code ${d.code} (link on our profile).`;

  /** Name, as much of your description as there's room for, then the closing lines, which are never cut. */
  const fitted = (...end: (string | false)[]): DraftText => {
    const head = `${d.name} 💌`;
    const tail = join(...end);
    const room = captionMax - head.length - tail.length - 4;
    return { title: "", caption: join(head, room > 30 && clip(about, room), tail) };
  };
  /** For places with very little room: the offer goes only if it fits beside the order line. */
  const short = (tags: string) => {
    const withOffer = join(offer, order, tags);
    return fitted(d.name.length + withOffer.length + 8 <= captionMax ? withOffer : join(order, tags));
  };
  const long = (tags: string) => fitted(offer, order, tags);
  const video = (tags: string): DraftText => ({ title: `${d.name} | Digital Invitation Video`, caption: join(about, offer, order, tags) });
  const hinglish = () =>
    fitted(offer, `Apne function ke liye aisa invite chahiye? WhatsApp par code ${d.code} bhejein.`, "#shaadi #shadicard #invitationvideo");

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
    THREADS: () => short("#weddinginvitation"),
    PINTEREST: () => ({
      title: `${d.name} | Digital Invitation Video Idea`,
      caption: join(clip(about, 300), offer && clip(offer, 80), `Tap the link to see designs. WhatsApp code: ${d.code}`),
    }),
    SNAPCHAT: () => ({ title: "", caption: join(clip(d.name, 60), `WhatsApp code ${d.code}`, "#wedding #invitation") }),
    X: () => short("#weddinginvitation"),
    LINKEDIN: () => long("#weddinginvitation #digitalinvitation #smallbusiness"),
    REDDIT: () => ({
      title: `I made this digital invitation video: ${d.name}`,
      caption: join(
        "I run a small business making digital invitations, and this is one of ours.",
        about,
        "What would you change?",
        `(If you want one like it, our WhatsApp code for this design is ${d.code}.)`,
      ),
    }),
    SHARECHAT: hinglish,
    MOJ: hinglish,
    WHATSAPP_STATUS: () => ({
      title: "",
      caption: join(d.name, offer, `Reply “${d.code}” to get one like this for your function 💌`),
    }),
    WHATSAPP_CHANNEL: () => long(""),
    TELEGRAM: () => long("#weddinginvitation"),
    ARATTAI: () => long(""),
    TIKTOK: () => ({
      title: "",
      caption: join(
        `${d.name} 💌`,
        about,
        offer,
        `To order from anywhere, tap the link on our profile and send code ${d.code} on WhatsApp.`,
        "#weddinginvitation #digitalinvitation #indianwedding #nriwedding",
      ),
    }),
    GOOGLE_BUSINESS: () => long(""),
    BLUESKY: () => short("#weddinginvitation"),
    TUMBLR: () => long("#weddinginvitation #digitalinvitation #einvite #indianwedding #invitationvideo"),
    QUORA: () => long(""),
    DAILYMOTION: () => video("#weddinginvitation #digitalinvitation"),
    VIMEO: () => video(""),
  };
  return fitDraft(platform, drafts[platform](), d.code);
}
