import { db } from "@/lib/db";
import { handleComment } from "@/lib/engine/comments";
import { handleMessage } from "@/lib/engine/messages";
import { handleCashfreeEvent } from "@/lib/engine/payments";
import { handleTemplateUpdate, handleWaStatus } from "@/lib/engine/whatsapp-events";
import type { StoredEvent } from "@/lib/engine/types";

const IGNORED = new Set(["own_comment", "own_message", "echo", "duplicate", "no_session", "ignored", "stale_button", "unknown_order", "unknown_template", "duplicate_tap", "story_reaction"]);

/** Automatic tries after the first one fails: 2 min, 10 min, 1 h later. Then it waits for you. */
const RETRY_DELAYS_MIN = [2, 10, 60];
/** Still RECEIVED this long after arriving: the function died mid-way (timeout, deploy). */
const STUCK_AFTER_MIN = 10;

export const PARTLY_HANDLED =
  "The first try got part of the way (the comment or message was already saved), so trying again could repeat a message. Check the conversation and reply by hand if needed.";

function run(stored: StoredEvent) {
  return stored.kind === "comment"
    ? handleComment(stored.channel, stored.comment, stored.accountId)
    : stored.kind === "message"
      ? handleMessage(stored.channel, stored.value, stored.accountId)
      : stored.kind === "cashfree"
        ? handleCashfreeEvent(stored.event)
        : stored.kind === "wa_status"
          ? handleWaStatus(stored.status)
          : handleTemplateUpdate(stored.update);
}

/** Runs one saved webhook event and records the outcome on it. */
export async function processEvent(eventId: string) {
  const found = await db.webhookEvent.findUnique({ where: { id: eventId } });
  if (!found || found.status !== "RECEIVED") return;
  const event = await db.webhookEvent.update({ where: { id: eventId }, data: { attempts: { increment: 1 } } });

  try {
    const result = await run(event.payload as unknown as StoredEvent);
    // On a retry, "duplicate" means the failed try saved the comment or message and then stopped,
    // so we can't tell what the person already got. Leave it failed for you to look at.
    if (event.attempts > 1 && result === "duplicate") {
      await db.webhookEvent.update({
        where: { id: eventId },
        data: { status: "FAILED", error: PARTLY_HANDLED, nextAttemptAt: null, processedAt: new Date() },
      });
      return;
    }
    await db.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: IGNORED.has(result) ? "IGNORED" : "PROCESSED",
        error: result,
        nextAttemptAt: null,
        processedAt: new Date(),
      },
    });
  } catch (error) {
    console.error("[webhook] processing failed", eventId, `attempt ${event.attempts}`, error);
    const delay = RETRY_DELAYS_MIN[event.attempts - 1];
    await db.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        error: error instanceof Error ? error.message : String(error),
        nextAttemptAt: delay === undefined ? null : new Date(Date.now() + delay * 60_000),
        processedAt: new Date(),
      },
    });
  }
}

/**
 * Takes a FAILED event back to RECEIVED so exactly one caller processes it.
 * `due` = only if its automatic retry time has come (cron); otherwise any failed event (Retry button).
 */
async function claimFailed(id: string, due: boolean) {
  const now = new Date();
  const claimed = await db.webhookEvent.updateMany({
    where: { id, status: "FAILED", ...(due ? { nextAttemptAt: { lte: now } } : {}) },
    data: { status: "RECEIVED", nextAttemptAt: null },
  });
  return claimed.count === 1;
}

/** The Retry button: runs it again now and returns the new state. */
export async function retryEvent(id: string) {
  if (await claimFailed(id, false)) await processEvent(id);
  return db.webhookEvent.findUnique({ where: { id }, select: { status: true, error: true } });
}

/** Cron: events whose function died mid-way count as failed, then due retries run. */
export async function retryDueEvents({ limit = 20, deadlineMs = 50_000 } = {}) {
  const started = Date.now();
  const stuck = await db.webhookEvent.updateMany({
    where: { status: "RECEIVED", receivedAt: { lt: new Date(Date.now() - STUCK_AFTER_MIN * 60_000) } },
    data: { status: "FAILED", error: "Stopped before finishing (timeout or restart).", nextAttemptAt: new Date() },
  });

  const due = await db.webhookEvent.findMany({
    where: { status: "FAILED", nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { id: true },
  });
  let retried = 0;
  for (const { id } of due) {
    if (Date.now() - started > deadlineMs) break;
    if (await claimFailed(id, true)) {
      await processEvent(id);
      retried++;
    }
  }
  return { stuck: stuck.count, due: due.length, retried };
}
