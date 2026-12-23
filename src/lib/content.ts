import type { Channel } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Numbers for one post, a creative, or one platform of a creative, over a time window. */
export type Funnel = { comments: number; people: number; clicks: number; orders: number; paid: number; revenue: number };

export const emptyFunnel = (): Funnel => ({ comments: 0, people: 0, clicks: 0, orders: 0, paid: 0, revenue: 0 });

type Row = { id: string; n: number };

/**
 * Per-post and per-creative funnels since `since`:
 * comments on the post → people who touched it (commented or sent its code) → taps on its bio link →
 * orders credited to it (created in the window) → of those, paid → ₹ paid.
 * People are counted once per creative (and once per creative + platform), even across several posts.
 */
export async function contentFunnels(since: Date) {
  const [comments, people, clicks, orders, creativePeople] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT p."id", COUNT(c."id")::int AS n FROM "Post" p
      JOIN "Comment" c ON c."channel" = p."channel" AND c."mediaId" = p."externalId"
      WHERE c."createdAt" >= ${since} GROUP BY p."id"`,
    db.$queryRaw<Row[]>`
      SELECT "postId" AS "id", COUNT(DISTINCT "personId")::int AS n FROM "Touch"
      WHERE "postId" IS NOT NULL AND "createdAt" >= ${since} GROUP BY "postId"`,
    db.$queryRaw<Row[]>`
      SELECT COALESCE(sc."postId", kp."postId") AS "id", COUNT(*)::int AS n FROM "CodeClick" cc
      JOIN "SourceCode" sc ON sc."id" = cc."codeId"
      LEFT JOIN "KitPost" kp ON kp."codeId" = sc."id"
      WHERE COALESCE(sc."postId", kp."postId") IS NOT NULL AND cc."createdAt" >= ${since} GROUP BY 1`,
    db.$queryRaw<{ id: string; orders: number; paid: number; revenue: number }[]>`
      SELECT "postId" AS "id", COUNT(*)::int AS orders,
             COUNT(*) FILTER (WHERE "paymentStatus" = 'PAID')::int AS paid,
             COALESCE(SUM("amountInr") FILTER (WHERE "paymentStatus" = 'PAID'), 0)::int AS revenue
      FROM "Order" WHERE "postId" IS NOT NULL AND "createdAt" >= ${since} GROUP BY "postId"`,
    db.$queryRaw<{ creativeId: string; channel: Channel | null; n: number }[]>`
      SELECT p."creativeId", p."channel", COUNT(DISTINCT t."personId")::int AS n
      FROM "Touch" t JOIN "Post" p ON p."id" = t."postId"
      WHERE p."creativeId" IS NOT NULL AND t."createdAt" >= ${since}
      GROUP BY GROUPING SETS ((p."creativeId", p."channel"), (p."creativeId"))`,
  ]);

  const byPost = new Map<string, Funnel>();
  const get = (id: string) => byPost.get(id) ?? byPost.set(id, emptyFunnel()).get(id)!;
  for (const r of comments) get(r.id).comments = r.n;
  for (const r of people) get(r.id).people = r.n;
  for (const r of clicks) get(r.id).clicks = r.n;
  for (const r of orders) Object.assign(get(r.id), { orders: r.orders, paid: r.paid, revenue: r.revenue });

  /** Distinct people per creative (key: id) and per creative + platform (key: `${id}:${channel}`). */
  const peopleByCreative = new Map<string, number>();
  for (const r of creativePeople) peopleByCreative.set(r.channel ? `${r.creativeId}:${r.channel}` : r.creativeId, r.n);

  return { byPost, peopleByCreative };
}

/** Adds post funnels together (people are replaced by the distinct count when given). */
export function sumFunnels(funnels: Funnel[], distinctPeople?: number): Funnel {
  const total = emptyFunnel();
  for (const f of funnels) {
    total.comments += f.comments;
    total.people += f.people;
    total.clicks += f.clicks;
    total.orders += f.orders;
    total.paid += f.paid;
    total.revenue += f.revenue;
  }
  if (distinctPeople !== undefined) total.people = distinctPeople;
  return total;
}

export const WINDOWS = [7, 30, 90] as const;

export function windowFrom(raw: string | undefined) {
  const days = WINDOWS.find((w) => String(w) === raw) ?? 30;
  return { days, since: new Date(Date.now() - days * 86_400_000) };
}

/** Short name for a post: its caption's start, or its type and date. */
export function postTitle(p: { label: string | null; caption: string | null; postedAt: Date | null; createdAt: Date }) {
  const caption = p.caption?.replace(/\s+/g, " ").trim();
  if (caption) return caption.length > 60 ? `${caption.slice(0, 57)}…` : caption;
  const date = (p.postedAt ?? p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return `${p.label ?? "Post"} · ${date}`;
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const peopleCount = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
