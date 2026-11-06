import { db } from "@/lib/db";

class LockBusy extends Error {}

/** Thrown when the lock stays taken longer than `maxWaitMs`: someone else is doing this right now. */
export class LockTimeout extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs `fn` while holding a Postgres advisory lock on `key`, so two webhooks about the same thing
 * (a double tap on a flow button, two comments from one person seconds apart) run one after the other.
 * The second one then sees what the first did (the run moved on, the DM was sent) and acts on that.
 *
 * The lock is transaction-scoped (`pg_advisory_xact_lock` family), which works through Neon's pooler.
 * The transaction only holds the lock: `fn` uses the normal client, so its writes stay even if it throws.
 * Waiters poll with a try-lock and give their connection back between tries, so a queue of waiters
 * can't use up the pool that the lock holder needs.
 */
export async function withLock<T>(key: string, fn: () => Promise<T>, { maxWaitMs = 30_000 } = {}): Promise<T> {
  const started = Date.now();
  for (let delay = 100; ; delay = Math.min(delay * 2, 1_000)) {
    try {
      return await db.$transaction(
        async (tx) => {
          const [row] = await tx.$queryRaw<{ locked: boolean }[]>`
            SELECT pg_try_advisory_xact_lock(hashtextextended(${key}, 0)) AS locked`;
          if (!row?.locked) throw new LockBusy();
          return fn();
        },
        // Long enough for a few Graph API and Razorpay calls; the lock is released when it ends.
        { maxWait: 10_000, timeout: 120_000 },
      );
    } catch (error) {
      if (!(error instanceof LockBusy)) throw error;
      if (Date.now() - started >= maxWaitMs) throw new LockTimeout(`Timed out waiting for lock ${key}`);
      await sleep(delay);
    }
  }
}
