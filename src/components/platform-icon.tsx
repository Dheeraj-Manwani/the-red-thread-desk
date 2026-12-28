import type { PostPlatform } from "@/generated/prisma/client";

/**
 * Each platform's icon and brand colour, and a name short enough to sit under it. Logos come from Simple Icons over
 * jsDelivr, at a fixed version. ShareChat, Moj and Arattai aren't in that set, so they show letters.
 */
const ICONS: Record<PostPlatform, { short: string; color: string; slug?: string; letters?: string; version?: string; darkGlyph?: boolean }> = {
  INSTAGRAM: { short: "Instagram", color: "#E4405F", slug: "instagram" },
  YOUTUBE: { short: "YouTube", color: "#FF0000", slug: "youtube" },
  FACEBOOK: { short: "Facebook", color: "#0866FF", slug: "facebook" },
  THREADS: { short: "Threads", color: "#000000", slug: "threads" },
  PINTEREST: { short: "Pinterest", color: "#BD081C", slug: "pinterest" },
  SNAPCHAT: { short: "Snapchat", color: "#FFFC00", slug: "snapchat", darkGlyph: true },
  X: { short: "X", color: "#000000", slug: "x" },
  // LinkedIn was taken out of later versions of the set.
  LINKEDIN: { short: "LinkedIn", color: "#0A66C2", slug: "linkedin", version: "11.14.0" },
  REDDIT: { short: "Reddit", color: "#FF4500", slug: "reddit" },
  SHARECHAT: { short: "ShareChat", color: "#5B3CC4", letters: "SC" },
  MOJ: { short: "Moj", color: "#C2410C", letters: "Mj" },
  WHATSAPP_STATUS: { short: "WA Status", color: "#128C7E", slug: "whatsapp" },
  WHATSAPP_CHANNEL: { short: "WA Channel", color: "#075E54", slug: "whatsapp" },
  TELEGRAM: { short: "Telegram", color: "#26A5E4", slug: "telegram" },
  ARATTAI: { short: "Arattai", color: "#0F766E", letters: "Ar" },
  TIKTOK: { short: "TikTok", color: "#000000", slug: "tiktok" },
  GOOGLE_BUSINESS: { short: "Google", color: "#4285F4", slug: "google" },
  BLUESKY: { short: "Bluesky", color: "#0285FF", slug: "bluesky" },
  TUMBLR: { short: "Tumblr", color: "#36465D", slug: "tumblr" },
  QUORA: { short: "Quora", color: "#B92B27", slug: "quora" },
  DAILYMOTION: { short: "Dailymotion", color: "#0A0A0A", slug: "dailymotion" },
  VIMEO: { short: "Vimeo", color: "#1AB7EA", slug: "vimeo" },
};

export const platformShortName = (platform: PostPlatform) => ICONS[platform].short;

/** Decorative: whatever uses it names the platform in text beside it. */
export function PlatformIcon({ platform, className = "" }: { platform: PostPlatform; className?: string }) {
  const { color, slug, letters, version = "15.22.0", darkGlyph } = ICONS[platform];
  return (
    <span
      aria-hidden
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white ring-1 ring-neutral-400/30 ${className}`}
      style={{ backgroundColor: color }}
    >
      {slug ? (
        <span
          className={`h-[22px] w-[22px] bg-contain bg-center bg-no-repeat ${darkGlyph ? "brightness-0" : "brightness-0 invert"}`}
          style={{ backgroundImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@${version}/icons/${slug}.svg)` }}
        />
      ) : (
        letters
      )}
    </span>
  );
}

/** A square button or label holding an icon with its name under it. Add the border colour. */
export const platformTileClass =
  "relative flex w-full flex-col items-center gap-1 rounded-xl border-2 px-0.5 py-2 text-center text-[11px] leading-tight transition-colors hover:bg-neutral-100";

export const platformGridClass = "grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1";
