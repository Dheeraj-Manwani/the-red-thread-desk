import type { PostPlatform } from "@/generated/prisma/client";
import { writeCaptions } from "@/lib/ai";
import { ensurePost, reserveCode, safely } from "@/lib/attribution";
import { bioLink } from "@/lib/bio";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fillKitText } from "@/lib/kit-json";
import { matchKitPosts } from "@/lib/kit-link";
import { loadRecentMedia } from "@/lib/media";
import { hasCode, linkKey, PLATFORM_ORDER, PLATFORMS, templateDraft, type DraftInput, type DraftText } from "@/lib/post-platforms";

/**
 * Post Kit: one video, ready-to-paste text for each platform, posted by hand. Nothing here posts anything.
 */

/** The link-in-bio page for a code, or null while the app only runs on this computer (nobody else could open it). */
export function publicLink(code: string) {
  const { protocol, hostname } = new URL(env().APP_URL);
  const local = hostname === "localhost" || hostname.endsWith(".localhost") || /^(127\.|10\.|192\.168\.|\[)/.test(hostname);
  return protocol === "https:" && !local ? bioLink(code) : null;
}

const DEFAULT_KEYWORD = "PRICE";

/**
 * The word to ask for in comments, per channel: one that an active automation for all posts answers.
 * `covered` is false when no automation would answer it.
 */
export async function commentKeyword(channel: "INSTAGRAM" | "FACEBOOK") {
  const triggers = await db.trigger.findMany({
    where: { active: true, channel, kind: "COMMENT", scope: { not: "POSTS" } },
    orderBy: { priority: "desc" },
    select: { keywords: true },
  });
  const words = triggers.flatMap((t) => t.keywords).filter((k) => /^[\p{L}\p{N}]+$/u.test(k));
  // No keywords means the automation answers every comment.
  if (triggers.some((t) => t.keywords.length === 0) || words.some((w) => w.toUpperCase() === DEFAULT_KEYWORD)) {
    return { keyword: DEFAULT_KEYWORD, covered: true };
  }
  return words.length ? { keyword: words[0].toUpperCase(), covered: true } : { keyword: DEFAULT_KEYWORD, covered: false };
}

type KitWords = { name: string; about: string; offer: string };

/** Text per platform: written by AI when it's on and working, otherwise from the templates. */
async function draftTexts(kit: KitWords, codes: Map<PostPlatform, string>) {
  const [instagram, facebook] = await Promise.all([commentKeyword("INSTAGRAM"), commentKeyword("FACEBOOK")]);
  const inputs = [...codes].map(([platform, code]) => {
    const draft: DraftInput = {
      name: kit.name,
      about: kit.about,
      offer: kit.offer,
      code,
      keyword: (platform === "FACEBOOK" ? facebook : instagram).keyword,
      link: publicLink(code),
    };
    return { platform, draft };
  });
  const written = await writeCaptions(inputs);
  const texts = new Map<PostPlatform, DraftText>(
    inputs.map(({ platform, draft }) => [platform, written?.get(platform) ?? templateDraft(platform, draft)]),
  );
  return { texts, byAi: Boolean(written?.size) };
}

/** Text pasted in as JSON, with this kit's codes put in. Throws KitJsonError on text that can't be used. */
async function pastedTexts(written: Map<PostPlatform, DraftText>, codes: Map<PostPlatform, string>) {
  const [instagram, facebook] = await Promise.all([commentKeyword("INSTAGRAM"), commentKeyword("FACEBOOK")]);
  const texts = new Map<PostPlatform, DraftText>(
    [...codes].map(([platform, code]) => {
      const { keyword } = platform === "FACEBOOK" ? facebook : instagram;
      return [platform, fillKitText(platform, written.get(platform)!, { code, keyword, link: publicLink(code) })];
    }),
  );
  return { texts, byAi: false };
}

/** `written` is text you already have for every one of `platforms`; without it the app writes the drafts. */
export async function createPostKit(
  input: KitWords & { platforms: PostPlatform[]; videoUrl?: string; videoName?: string; written?: Map<PostPlatform, DraftText> },
) {
  const { name, about, offer, videoUrl, videoName, written } = input;
  const platforms = PLATFORM_ORDER.filter((p) => input.platforms.includes(p));
  const codes = new Map<PostPlatform, { id: string; code: string }>();
  try {
    for (const p of platforms) codes.set(p, await reserveCode(PLATFORMS[p].prefix, `${PLATFORMS[p].label}: ${name}`));
    const reserved = new Map([...codes].map(([p, c]) => [p, c.code]));
    const { texts, byAi } = written ? await pastedTexts(written, reserved) : await draftTexts(input, reserved);
    const kit = await db.postKit.create({
      data: {
        name,
        about,
        offer,
        videoUrl,
        videoName,
        creative: { create: { name, notes: about } },
        posts: { create: platforms.map((p) => ({ platform: p, codeId: codes.get(p)!.id, ...texts.get(p)! })) },
      },
    });
    return { id: kit.id, byAi };
  } catch (error) {
    // Don't leave codes behind that belong to nothing.
    await db.sourceCode.deleteMany({ where: { id: { in: [...codes.values()].map((c) => c.id) }, kitPost: null } });
    throw error;
  }
}

/** Writes one platform's text again, replacing what's there. */
export async function redraftKitPost(id: string) {
  const row = await db.kitPost.findUniqueOrThrow({ where: { id }, include: { kit: true, code: true } });
  const { texts, byAi } = await draftTexts(row.kit, new Map([[row.platform, row.code.code]]));
  await db.kitPost.update({ where: { id }, data: texts.get(row.platform)! });
  return byAi;
}

/**
 * You posted it: remember when and where, and connect it to the platform's post if the app can see it.
 * Instagram and Facebook are looked up by link or code among your latest posts. YouTube's link has the video ID in
 * it, so nothing is fetched (and no quota used).
 */
export async function markKitPosted(id: string, url: string | null) {
  const row = await db.kitPost.update({
    where: { id },
    data: { url, postedAt: new Date() },
    include: { code: true },
  });
  await safely("find posted video", async () => {
    if (row.platform === "YOUTUBE") {
      const videoId = linkKey("YOUTUBE", url);
      if (videoId) {
        await ensurePost("YOUTUBE", videoId, {
          label: "Short",
          caption: row.title,
          url: `https://www.youtube.com/shorts/${videoId}`,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          postedAt: row.postedAt ?? undefined,
        });
      }
    } else if (row.platform === "INSTAGRAM" || row.platform === "FACEBOOK") {
      const key = linkKey(row.platform, url);
      const { items } = await loadRecentMedia(row.platform, 30);
      const found = items.find(
        (m) => (key && linkKey(row.platform, m.permalink) === key) || hasCode(m.caption, row.code.code),
      );
      if (found) {
        await ensurePost(row.platform, found.id, {
          label: found.label,
          caption: found.caption,
          url: found.permalink,
          thumbnail: found.thumbnail,
          postedAt: new Date(found.date),
        });
      }
    }
    await matchKitPosts();
  });
}

/** Marked by mistake, or the wrong link: back to "not posted", with the post disconnected. */
export async function undoKitPosted(id: string) {
  const row = await db.kitPost.findUniqueOrThrow({
    where: { id },
    include: { code: true, kit: true, post: { include: { _count: { select: { touches: true, orders: true } } } } },
  });
  // Disconnect the code before anything else: deleting a post deletes the code it owns.
  await db.$transaction([
    ...(row.postId && row.code.postId === row.postId
      ? [db.sourceCode.update({ where: { id: row.codeId }, data: { postId: null } })]
      : []),
    db.kitPost.update({ where: { id }, data: { postedAt: null, url: null, postId: null } }),
    ...(row.post && row.post.creativeId === row.kit.creativeId
      ? [db.post.update({ where: { id: row.post.id }, data: { creativeId: null } })]
      : []),
  ]);
  // A YouTube post made only from the pasted link: drop it. If the video is real, Refresh brings it back.
  if (row.post?.channel === "YOUTUBE" && row.post._count.touches + row.post._count.orders === 0 && row.code.postId === row.postId) {
    await db.post.delete({ where: { id: row.post.id } });
  }
}

/** Deletes the kit. Codes that are in a published post, or that someone already sent, keep working. */
export async function deletePostKit(id: string) {
  const posts = await db.kitPost.findMany({ where: { kitId: id }, select: { codeId: true, postedAt: true } });
  await db.$transaction([
    db.sourceCode.deleteMany({
      where: {
        id: { in: posts.filter((p) => !p.postedAt).map((p) => p.codeId) },
        postId: null,
        touches: { none: {} },
        clicks: { none: {} },
      },
    }),
    db.postKit.deleteMany({ where: { id } }),
  ]);
}

/** People who sent each code, and the orders credited to those messages. Works for every platform, Pinterest included. */
export async function codeResults(codeIds: string[]) {
  if (codeIds.length === 0) return new Map<string, { people: number; paid: number }>();
  const rows = await db.$queryRaw<{ id: string; people: number; paid: number }[]>`
    SELECT t."codeId" AS "id", COUNT(DISTINCT t."personId")::int AS people,
           COUNT(DISTINCT o."id") FILTER (WHERE o."paymentStatus" = 'PAID')::int AS paid
    FROM "Touch" t LEFT JOIN "Order" o ON o."touchId" = t."id"
    WHERE t."codeId" = ANY(${codeIds}) GROUP BY t."codeId"`;
  return new Map(rows.map((r) => [r.id, { people: r.people, paid: r.paid }]));
}
