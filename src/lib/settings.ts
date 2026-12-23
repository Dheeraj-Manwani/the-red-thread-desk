import { db } from "@/lib/db";
import type { SocialLink } from "@/lib/socials";

/** Settings changed from the app. Add keys here so every use is typed. */
export type YouTubeRefresh = {
  at: string;
  newVideos: number;
  newComments: number;
  matched: number;
  autoSent: number;
  units: number;
  /** Set when the channel-wide comment list wasn't available and recent videos were read one by one. */
  fallback?: boolean;
  error?: string;
};

export type Settings = {
  /** Flow started when a code arrives and the code has no flow of its own. */
  codeFlowId: string | null;
  /** YouTube: newest comment time seen, so a refresh only reads what's new. */
  ytCommentCursor: string | null;
  /** YouTube: what the last refresh found. */
  ytLastRefresh: YouTubeRefresh | null;
  /** Custom orders: business days (Sundays off) from complete details to delivery. */
  deliveryDays: number;
  /** Your own social profiles, shown on Today. */
  socials: SocialLink[];
};

const defaults: Settings = { codeFlowId: null, ytCommentCursor: null, ytLastRefresh: null, deliveryDays: 5, socials: [] };

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const row = await db.appSetting.findUnique({ where: { key } });
  return row ? (row.value as Settings[K]) : defaults[key];
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  // Prisma won't store a bare null in a Json column; no row means "the default" anyway.
  if (value === null) {
    await db.appSetting.deleteMany({ where: { key } });
    return;
  }
  await db.appSetting.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
}
