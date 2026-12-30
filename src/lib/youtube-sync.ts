import type { Trigger } from "@/generated/prisma/client";
import { aiConfigured, classifyIntent } from "@/lib/ai";
import { ensurePost, recordCommentTouch, safely } from "@/lib/attribution";
import { db } from "@/lib/db";
import { chooseTrigger, isCatchAll } from "@/lib/engine/triggers";
import { withLock } from "@/lib/locks";
import { getSetting, setSetting, type YouTubeRefresh } from "@/lib/settings";
import {
  channelThreads,
  durationSeconds,
  latestUploads,
  quotaToday,
  replyToComment,
  UNITS,
  videoDetails,
  videoThreads,
  YouTubeError,
  type YtThread,
} from "@/lib/youtube";

/**
 * Refresh YouTube: what happens when you press the button. Nothing here runs on a timer.
 *
 * 1. Latest uploads become posts (with YT codes), so they show on Content and in automations.
 * 2. Comments newer than the last refresh are read, saved, and counted as touches on their Short.
 * 3. YouTube automations (keywords, then AI intents) draft a reply for each match. Drafts wait for your review
 *    on the YouTube screen, except automations set to reply without review.
 */

/** First refresh: read comments from the last week. */
const FIRST_LOOKBACK_DAYS = 7;
/** At most 500 new comments per refresh (5 pages of 100, 1 unit each). */
const MAX_PAGES = 5;
/** Fallback when the channel-wide list is refused: recent videos one by one. */
const FALLBACK_VIDEOS = 15;
const FALLBACK_DAYS = 30;
/** AI reads at most this many unmatched comments per refresh (the monthly AI cap still applies). */
const AI_PER_REFRESH = 30;
/** Shorts can be up to 3 minutes. */
const SHORT_MAX_SECONDS = 180;

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

export function renderReply(template: string, vars: { username: string; code: string }) {
  return template.replaceAll("{username}", vars.username).replaceAll("{code}", vars.code).replace(/\s+/g, " ").trim();
}

async function syncUploads(channelId: string) {
  const items = await latestUploads(channelId);
  const ids = items.map((i) => i.snippet.resourceId.videoId);
  const known = new Set(
    (
      await db.post.findMany({ where: { channel: "YOUTUBE", externalId: { in: ids } }, select: { externalId: true } })
    ).map((p) => p.externalId),
  );
  const fresh = items.filter((i) => !known.has(i.snippet.resourceId.videoId));
  if (fresh.length === 0) return 0;
  const details = new Map((await videoDetails(fresh.map((i) => i.snippet.resourceId.videoId))).map((v) => [v.id, v]));
  for (const item of fresh) {
    const id = item.snippet.resourceId.videoId;
    const seconds = durationSeconds(details.get(id)?.contentDetails?.duration);
    const short = seconds !== null && seconds <= SHORT_MAX_SECONDS;
    const thumbs = item.snippet.thumbnails ?? {};
    await ensurePost("YOUTUBE", id, {
      label: short ? "Short" : "Video",
      caption: item.snippet.title,
      url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      thumbnail: (thumbs.medium ?? thumbs.high ?? thumbs.default)?.url,
      postedAt: new Date(item.snippet.publishedAt),
    });
  }
  return fresh.length;
}

const publishedAt = (t: YtThread) => new Date(t.snippet.topLevelComment.snippet.publishedAt);

/** Comment threads newer than the cursor, oldest first. */
async function newThreads(channelId: string, since: Date) {
  const found: YtThread[] = [];
  try {
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await channelThreads(channelId, pageToken);
      const items = res.items ?? [];
      found.push(...items.filter((t) => publishedAt(t) > since));
      const reachedOld = items.some((t) => publishedAt(t) <= since);
      if (reachedOld || !res.nextPageToken) break;
      pageToken = res.nextPageToken;
    }
    return { threads: found.reverse(), fallback: false };
  } catch (error) {
    // The channel-wide list can be refused; read recent videos one by one instead. Quota errors aren't retried.
    if (!(error instanceof YouTubeError) || error.reason === "quotaExceeded" || ![400, 403].includes(error.status))
      throw error;
  }
  const recent = await db.post.findMany({
    where: { channel: "YOUTUBE", postedAt: { gte: new Date(Date.now() - FALLBACK_DAYS * 86_400_000) } },
    orderBy: { postedAt: "desc" },
    take: FALLBACK_VIDEOS,
  });
  for (const post of recent) {
    try {
      const res = await videoThreads(post.externalId);
      found.push(...(res.items ?? []).filter((t) => publishedAt(t) > since));
    } catch (error) {
      // Comments turned off on that video: skip it.
      if (error instanceof YouTubeError && error.reason === "commentsDisabled") continue;
      throw error;
    }
  }
  return { threads: found.sort((a, b) => publishedAt(a).getTime() - publishedAt(b).getTime()), fallback: true };
}

function applicable(triggers: Trigger[], videoId: string) {
  return triggers.filter((t) => t.scope !== "POSTS" || t.mediaIds.includes(videoId));
}

async function processThreads(channelId: string, threads: YtThread[]) {
  const triggers = await db.trigger.findMany({ where: { active: true, channel: "YOUTUBE", kind: "COMMENT" } });
  const useAi = aiConfigured() && triggers.some((t) => t.intents.length > 0);
  let aiCalls = 0;
  let newComments = 0;
  let matched = 0;
  const autoSend: string[] = [];

  for (const thread of threads) {
    const top = thread.snippet.topLevelComment;
    const videoId = thread.snippet.videoId;
    const authorId = top.snippet.authorChannelId?.value;
    // Channel discussion (no video), our own comments, and authors without a channel ID are skipped.
    if (!videoId || !authorId || authorId === channelId) continue;
    const text = (top.snippet.textOriginal ?? top.snippet.textDisplay ?? "").trim();
    const name = top.snippet.authorDisplayName ?? "there";

    if (await db.comment.findUnique({ where: { channel_commentId: { channel: "YOUTUBE", commentId: top.id } } }))
      continue;
    const contact = await db.contact.upsert({
      where: { channel_externalId: { channel: "YOUTUBE", externalId: authorId } },
      create: { channel: "YOUTUBE", externalId: authorId, username: name },
      update: { username: name },
    });
    const post = await ensurePost("YOUTUBE", videoId);

    const options = applicable(triggers, videoId);
    let trigger = chooseTrigger(options, text);
    // An AI intent is more specific than a catch-all, so it gets a look first.
    if ((!trigger || isCatchAll(trigger)) && useAi && aiCalls < AI_PER_REFRESH && options.some((t) => t.intents.length)) {
      aiCalls++;
      const ai = await safely("youtube intent", () => classifyIntent(text));
      if (ai)
        trigger =
          options.filter((t) => t.intents.includes(ai.intent)).sort((a, b) => b.priority - a.priority)[0] ?? trigger;
    }

    const comment = await db.comment.create({
      data: {
        channel: "YOUTUBE",
        commentId: top.id,
        mediaId: videoId,
        text,
        fromId: authorId,
        fromUsername: name,
        contactId: contact.id,
        triggerId: trigger?.id,
        matched: Boolean(trigger),
        createdAt: publishedAt(thread),
      },
    });
    newComments++;
    await safely("youtube touch", () =>
      recordCommentTouch(contact, { id: comment.id, channel: "YOUTUBE", mediaId: videoId, text }),
    );
    if (!trigger || trigger.publicReplies.length === 0) continue;

    if (trigger.oncePerPerson) {
      const already = await db.comment.findFirst({
        where: {
          id: { not: comment.id },
          channel: "YOUTUBE",
          triggerId: trigger.id,
          mediaId: videoId,
          fromId: authorId,
          OR: [{ publicReplyId: { not: null } }, { replyDraft: { not: null }, skipReason: null }],
        },
      });
      if (already) {
        await db.comment.update({ where: { id: comment.id }, data: { skipReason: "already_replied" } });
        continue;
      }
    }
    const draft = renderReply(pick(trigger.publicReplies), { username: name, code: post.code.code });
    await db.comment.update({ where: { id: comment.id }, data: { replyDraft: draft } });
    matched++;
    if (trigger.autoReply) autoSend.push(comment.id);
  }
  return { newComments, matched, autoSend };
}

/** Press "Refresh YouTube". One at a time: a second press waits, then reads only what's new since. */
export function refreshYouTube(): Promise<YouTubeRefresh> {
  return withLock(
    "youtube-refresh",
    async () => {
      const account = await db.account.findUnique({ where: { channel: "YOUTUBE" } });
      if (!account?.refreshToken)
        throw new YouTubeError("YouTube isn't connected. Press Connect YouTube first.", 401, "not_connected");
      const before = (await quotaToday()).used;
      const cursor = await getSetting("ytCommentCursor");
      const since = cursor ? new Date(cursor) : new Date(Date.now() - FIRST_LOOKBACK_DAYS * 86_400_000);

      const newVideos = await syncUploads(account.externalId);
      const { threads, fallback } = await newThreads(account.externalId, since);
      const { newComments, matched, autoSend } = await processThreads(account.externalId, threads);
      // Move the cursor only after the comments are saved, so a failed refresh reads them again next time.
      const newest = threads.reduce((max, t) => Math.max(max, publishedAt(t).getTime()), since.getTime());
      await setSetting("ytCommentCursor", new Date(newest).toISOString());

      const autoSent = autoSend.length ? (await sendReplies(autoSend.map((id) => ({ id })))).sent : 0;
      const result: YouTubeRefresh = {
        at: new Date().toISOString(),
        newVideos,
        newComments,
        matched,
        autoSent,
        units: (await quotaToday()).used - before,
        ...(fallback ? { fallback } : {}),
      };
      await setSetting("ytLastRefresh", result);
      return result;
    },
    { maxWaitMs: 120_000 },
  );
}

/**
 * Posts replies (50 units each), as many as today's quota allows. `text` replaces the draft when given
 * (you edited it, or typed a reply to a comment no automation matched).
 */
export async function sendReplies(items: { id: string; text?: string }[]) {
  let sent = 0;
  let failed = 0;
  let noQuota = 0;
  for (const item of items) {
    const { left } = await quotaToday();
    if (left < UNITS.reply) {
      noQuota++;
      continue;
    }
    const outcome = await withLock(`ytreply:${item.id}`, async () => {
      const c = await db.comment.findUnique({ where: { id: item.id } });
      if (!c || c.channel !== "YOUTUBE" || c.publicReplyId) return "skip";
      const text = (item.text ?? c.replyDraft ?? "").trim().slice(0, 1000);
      if (!text) return "skip";
      try {
        const replyId = await replyToComment(c.commentId, text);
        await db.comment.update({
          where: { id: c.id },
          data: { publicReplyId: replyId, replyDraft: text, error: null, skipReason: null },
        });
        return "sent";
      } catch (error) {
        await db.comment.update({
          where: { id: c.id },
          data: { error: error instanceof Error ? error.message : String(error), replyDraft: text },
        });
        return error instanceof YouTubeError && error.reason === "quotaExceeded" ? "quota" : "failed";
      }
    });
    if (outcome === "sent") sent++;
    if (outcome === "failed") failed++;
    if (outcome === "quota") {
      noQuota += 1;
      break;
    }
  }
  return { sent, failed, noQuota };
}
