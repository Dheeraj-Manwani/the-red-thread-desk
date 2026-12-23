import type { Channel, Contact, Post, SourceCode } from "@/generated/prisma/client";
import { db, isUniqueViolation } from "@/lib/db";
import { claimKitCode } from "@/lib/kit-link";
import { withLock } from "@/lib/locks";
import { personFor } from "@/lib/people";

/**
 * Attribution: which post (and so which creative) brought each person and each order.
 *
 * Touches are recorded when someone comments on a post, sends a code ("Hi! Code YT42"), or arrives from an ad.
 * An order is credited to the person's most recent touch in the 60 days before it, or their first touch if
 * there's none that recent. The credit is copied onto the order, so later touches don't change past sales.
 */

export const CODE_PREFIX: Record<Channel, string> = { INSTAGRAM: "IG", FACEBOOK: "FB", WHATSAPP: "WA", YOUTUBE: "YT" };
const CREDIT_WINDOW_DAYS = 60;
/** The same code from the same person within a day is one touch (and starts its flow once). */
const REPEAT_CODE_HOURS = 24;

/** Codes are stored uppercase, letters and digits only. */
export function cleanCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Next free code for a prefix: IG1, IG2… Call it holding the prefix's lock, so two never read the same highest number. */
async function nextCode(prefix: string) {
  const [row] = await db.$queryRaw<{ n: number }[]>`
    SELECT COALESCE(MAX(CAST(SUBSTRING("code" FROM ${prefix.length + 1}::int) AS INTEGER)), 0)::int AS n
    FROM "SourceCode" WHERE "code" ~ ${`^${prefix}[0-9]+$`}`;
  return `${prefix}${(row?.n ?? 0) + 1}`;
}

/** The post's code: the one its Post Kit put in the caption, or else the next free one. */
function createPostCode(post: Post, prefix: string): Promise<SourceCode> {
  return withLock(`post-code:${prefix}`, async () => {
    const own = () => db.sourceCode.findUnique({ where: { postId: post.id } });
    const existing = (await own()) ?? ((await safely("claim kit code", () => claimKitCode(post))) ? await own() : null);
    if (existing) return existing;
    return db.sourceCode.create({ data: { code: await nextCode(prefix), kind: "POST", postId: post.id } });
  });
}

/** Post Kit: a code to put in a caption before the post exists. */
export function reserveCode(prefix: string, label: string): Promise<SourceCode> {
  return withLock(`post-code:${prefix}`, async () =>
    db.sourceCode.create({ data: { code: await nextCode(prefix), kind: "POST", label: label.slice(0, 80) } }),
  );
}

export type PostInfo = { label?: string; caption?: string; url?: string; thumbnail?: string; postedAt?: Date };

/** The Post row for a platform post (created on first sight), with its code. Info only fills blanks. */
export async function ensurePost(channel: Channel, externalId: string, info: PostInfo = {}) {
  let post = await db.post.findUnique({ where: { channel_externalId: { channel, externalId } }, include: { code: true } });
  if (!post) {
    try {
      post = await db.post.create({ data: { channel, externalId, ...info }, include: { code: true } });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      post = await db.post.findUniqueOrThrow({ where: { channel_externalId: { channel, externalId } }, include: { code: true } });
    }
  } else {
    const blanks = Object.fromEntries(
      Object.entries(info).filter(([k, v]) => v !== undefined && post![k as keyof PostInfo] == null),
    );
    if (Object.keys(blanks).length) {
      post = await db.post.update({ where: { id: post.id }, data: blanks, include: { code: true } });
    }
  }
  const code = post.code ?? (await createPostCode(post, CODE_PREFIX[channel]));
  return { ...post, code };
}

/** A comment is a touch on its post. Safe to call twice for the same comment. */
export async function recordCommentTouch(
  contact: Pick<Contact, "id" | "personId" | "phone">,
  comment: { id: string; channel: Channel; mediaId: string; text: string },
) {
  const [personId, post] = await Promise.all([personFor(contact), ensurePost(comment.channel, comment.mediaId)]);
  return db.touch.upsert({
    where: { commentId: comment.id },
    create: {
      personId,
      contactId: contact.id,
      channel: comment.channel,
      kind: "COMMENT",
      postId: post.id,
      commentId: comment.id,
      detail: comment.text.slice(0, 120),
    },
    update: {},
  });
}

/** The first known code in a message ("Hi Red Thread! Code yt42" → YT42), if any. */
export async function findCode(text: string) {
  const candidates = [...new Set((text.toUpperCase().match(/[A-Z0-9][A-Z0-9-]{1,19}/g) ?? []).map(cleanCode))]
    .filter((c) => c.length >= 2)
    .slice(0, 40);
  if (candidates.length === 0) return null;
  const found = await db.sourceCode.findMany({ where: { code: { in: candidates } } });
  if (found.length === 0) return null;
  // The one that appears first in the message.
  return found.sort((a, b) => candidates.indexOf(a.code) - candidates.indexOf(b.code))[0];
}

/** Records that this person sent the code. `fresh` is false when they sent it in the last day already. */
export async function recordCodeTouch(contact: Contact, code: SourceCode, text: string) {
  const personId = await personFor(contact);
  const recent = await db.touch.findFirst({
    where: { personId, codeId: code.id, createdAt: { gte: new Date(Date.now() - REPEAT_CODE_HOURS * 3_600_000) } },
  });
  if (recent) return { touch: recent, fresh: false };
  // A Post Kit code can point at a post that has a code of its own (see kit-link.ts).
  const postId = code.postId ?? (await db.kitPost.findUnique({ where: { codeId: code.id }, select: { postId: true } }))?.postId;
  const touch = await db.touch.create({
    data: {
      personId,
      contactId: contact.id,
      channel: contact.channel,
      kind: "CODE",
      codeId: code.id,
      postId,
      detail: text.slice(0, 120),
    },
  });
  return { touch, fresh: true };
}

/** They came from an ad (click-to-WhatsApp, or a Messenger / Instagram ad). */
export async function recordAdTouch(contact: Contact, ad: { adId?: string; headline?: string }) {
  const personId = await personFor(contact);
  if (ad.adId) {
    const seen = await db.touch.findFirst({ where: { personId, kind: "AD", adId: ad.adId } });
    if (seen) return seen;
  }
  return db.touch.create({
    data: { personId, contactId: contact.id, channel: contact.channel, kind: "AD", adId: ad.adId, detail: ad.headline?.slice(0, 120) },
  });
}

/** What an order for this contact is credited to: latest touch in the last 60 days, else the first ever. */
export async function creditFor(contact: Pick<Contact, "id" | "personId" | "phone">) {
  const personId = await personFor(contact);
  const since = new Date(Date.now() - CREDIT_WINDOW_DAYS * 86_400_000);
  const touch =
    (await db.touch.findFirst({ where: { personId, createdAt: { gte: since } }, orderBy: { createdAt: "desc" } })) ??
    (await db.touch.findFirst({ where: { personId }, orderBy: { createdAt: "asc" } }));
  return { touchId: touch?.id ?? null, postId: touch?.postId ?? null };
}

/** Attribution must never stop a reply or a sale: log and carry on. */
export async function safely<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    console.error(`[attribution] ${label} failed`, error);
    return undefined;
  }
}
