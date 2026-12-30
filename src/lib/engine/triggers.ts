import type { Trigger } from "@/generated/prisma/client";
import { containsAny, matchesKeywords } from "@/lib/matching";

type Matchable = Pick<Trigger, "scope" | "priority" | "keywords" | "intents" | "excludeWords">;

/** A "Catch all" automation: no words and no AI intents, so it takes whatever is left. */
export function isCatchAll(trigger: Pick<Trigger, "keywords" | "intents">) {
  return trigger.keywords.length === 0 && trigger.intents.length === 0;
}

/**
 * Lower runs first. This post's own triggers, then keyword ones for all posts and default, then
 * catch-alls, so a catch-all never takes a message another automation was written for.
 */
function rank({ scope, keywords }: Matchable) {
  const catchAll = keywords.length === 0 ? 1 : 0;
  if (scope === "POSTS") return catchAll;
  return 2 + catchAll * 2 + (scope === "DEFAULT" ? 1 : 0);
}

/**
 * The first match by rank, higher priority first within a rank.
 * A default trigger only runs when the post has no trigger of its own.
 * Pass only the triggers that apply (same channel and kind, and POSTS ones for this post).
 */
export function chooseTrigger<T extends Matchable>(triggers: T[], text: string): T | null {
  const sorted = [...triggers].sort((a, b) => rank(a) - rank(b) || b.priority - a.priority);
  // No words means "any text" only for a catch-all: one with just AI intents waits for the AI.
  const matches = (t: T) =>
    (t.keywords.length > 0 || isCatchAll(t)) && !containsAny(text, t.excludeWords) && matchesKeywords(text, t.keywords);

  const own = sorted.some((t) => t.scope === "POSTS");
  return sorted.find((t) => !(own && t.scope === "DEFAULT") && matches(t)) ?? null;
}
