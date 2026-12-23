import type { Channel, PostPlatform } from "@/generated/prisma/client";
import { db, isUniqueViolation } from "@/lib/db";
import { hasCode, linkKey } from "@/lib/post-platforms";

/**
 * Connects a Post Kit text to the real post once the app sees it.
 *
 * A kit's code goes in the caption before the post exists, so it starts without a post. The post is recognised by
 * the link you paste, or by its caption containing the code. Usually the kit's code then becomes the post's own
 * code. If a comment got there first, the post already has an automatic code: it keeps that one, and the kit's
 * code counts for the same post through KitPost.postId.
 */

/** Only kits from the last while are looked at when a new post appears. */
const LOOKBACK_DAYS = 60;

/** Channels whose posts the app can see. The names match on both sides. */
const LINKABLE = ["INSTAGRAM", "FACEBOOK", "YOUTUBE"] as const satisfies readonly (Channel & PostPlatform)[];
type Linkable = (typeof LINKABLE)[number];
const isLinkable = (c: string): c is Linkable => (LINKABLE as readonly string[]).includes(c);

type SeenPost = { id: string; channel: Channel; externalId: string; url: string | null; caption: string | null };

function isSamePost(kitPost: { platform: PostPlatform; url: string | null; code: { code: string } }, post: SeenPost) {
  if (kitPost.platform !== post.channel) return false;
  const key = linkKey(kitPost.platform, kitPost.url);
  // The same link, or our code in its caption (Facebook share links can't be compared).
  const postKey = post.channel === "YOUTUBE" ? post.externalId : linkKey(kitPost.platform, post.url);
  if (key && postKey && key === postKey) return true;
  return hasCode(post.caption, kitPost.code.code);
}

/** Kit texts not connected to a post yet, newest first. */
function openKitPosts(channels: readonly Linkable[]) {
  return db.kitPost.findMany({
    where: { platform: { in: [...channels] }, postId: null, createdAt: { gte: new Date(Date.now() - LOOKBACK_DAYS * 86_400_000) } },
    include: { code: true, kit: { select: { creativeId: true } } },
    orderBy: { createdAt: "desc" },
  });
}

type OpenKitPost = Awaited<ReturnType<typeof openKitPosts>>[number];

async function link(kitPost: OpenKitPost, post: SeenPost) {
  const row = await db.post.findUniqueOrThrow({ where: { id: post.id }, include: { code: true, kitPosts: { select: { id: true } } } });
  if (row.kitPosts.length > 0) return false;

  if (!row.code && !kitPost.code.postId) {
    try {
      await db.sourceCode.update({ where: { id: kitPost.codeId }, data: { postId: post.id } });
    } catch (error) {
      // The post got its automatic code a moment ago: the kit's code still counts for it, through postId below.
      if (!isUniqueViolation(error)) throw error;
    }
  }
  await db.$transaction([
    db.kitPost.update({
      where: { id: kitPost.id },
      data: { postId: post.id, url: kitPost.url ?? row.url, postedAt: kitPost.postedAt ?? row.postedAt ?? new Date() },
    }),
    db.post.update({ where: { id: post.id }, data: { creativeId: row.creativeId ?? kitPost.kit.creativeId } }),
    // People who sent the code before the post was recognised, and their orders, count for it too.
    db.order.updateMany({ where: { postId: null, touch: { codeId: kitPost.codeId, postId: null } }, data: { postId: post.id } }),
    db.touch.updateMany({ where: { codeId: kitPost.codeId, postId: null }, data: { postId: post.id } }),
  ]);
  return true;
}

/** A post seen for the first time: if it came from a kit, connect it and return true (its code is then set). */
export async function claimKitCode(post: SeenPost) {
  if (!isLinkable(post.channel)) return false;
  const match = (await openKitPosts([post.channel])).find((k) => isSamePost(k, post));
  return match ? link(match, post) : false;
}

/** After an import, a refresh or a pasted link: connect whatever can be recognised now. */
export async function matchKitPosts() {
  const open = await openKitPosts(LINKABLE);
  if (open.length === 0) return 0;
  const posts = await db.post.findMany({
    where: { channel: { in: [...LINKABLE] }, kitPosts: { none: {} } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  let linked = 0;
  for (const kitPost of open) {
    const post = posts.find((p) => isSamePost(kitPost, p));
    if (post && (await link(kitPost, post))) linked++;
  }
  return linked;
}
