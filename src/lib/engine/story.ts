import type { Contact, Trigger } from "@/generated/prisma/client";
import type { ChannelClient } from "@/lib/channels";
import { db } from "@/lib/db";
import { advanceSession } from "@/lib/engine/session";
import { chooseTrigger, isCatchAll } from "@/lib/engine/triggers";
import { startFlow } from "@/lib/flows/engine";
import { safely } from "@/lib/attribution";
import { enroll } from "@/lib/followups";
import { withLock } from "@/lib/locks";
import { normalize } from "@/lib/matching";

const OPEN_SESSION_MINUTES = 10;

/**
 * Runs a story-reply or DM-keyword automation. The person just messaged us, so the 24 h window
 * and consent are there: start the flow, or send the DM text and go straight to the follow check and link.
 */
async function runTrigger(client: ChannelClient, contact: Contact, senderId: string, trigger: Trigger, storyId?: string) {
  if (contact.optedOut) return "opted_out";
  if (!trigger.oncePerPerson) return startTrigger(client, contact, senderId, trigger, storyId);
  // Check and start in one go per person, so two quick messages can't both start it.
  return withLock(`trigger:${trigger.id}:${contact.id}:${storyId ?? ""}`, () =>
    startTrigger(client, contact, senderId, trigger, storyId),
  );
}

async function startTrigger(client: ChannelClient, contact: Contact, senderId: string, trigger: Trigger, storyId?: string) {
  if (trigger.oncePerPerson) {
    const where = { triggerId: trigger.id, contactId: contact.id, ...(storyId ? { storyId } : {}) };
    // A link sent, or one still waiting on a tap or follow from the last few minutes (a second
    // quick message shouldn't start a second session).
    const recent = new Date(Date.now() - OPEN_SESSION_MINUTES * 60_000);
    const already = trigger.flowId
      ? await db.flowRun.findFirst({ where })
      : await db.linkSession.findFirst({
          where: { ...where, OR: [{ status: "LINK_SENT" }, { createdAt: { gte: recent } }] },
        });
    if (already) return "already_sent";
  }

  if (trigger.flowId) {
    return startFlow({ flowId: trigger.flowId, client, contact, triggerId: trigger.id, storyId, senderId });
  }

  const data = { channel: client.channel, contactId: contact.id, triggerId: trigger.id, storyId };
  // A catch-all with no link only sends its message. The finished session stops it repeating.
  if (!trigger.linkUrl) {
    await client.sendMessage(senderId, trigger.dmText);
    await db.linkSession.create({ data: { ...data, status: "LINK_SENT" } });
    return "replied";
  }

  const session = await db.linkSession.create({ data });
  await safely("enroll interested", () => enroll(contact.id, "INTERESTED"));
  if (trigger.dmText.trim()) await client.sendMessage(senderId, trigger.dmText);
  return advanceSession(session.id, senderId, "TAP");
}

const messageTriggers = (client: ChannelClient, kind: "STORY_REPLY" | "DM_KEYWORD") =>
  db.trigger.findMany({
    where: { active: true, channel: client.channel, kind, scope: { in: ["ALL_POSTS", "DEFAULT"] } },
  });

/** Instagram story reply → story automation. */
export async function handleStoryReply(
  client: ChannelClient,
  contact: Contact,
  senderId: string,
  storyId: string,
  text: string,
) {
  // Emoji-only replies are quick reactions (🔥, ❤️), not questions: they stay in the inbox, no automation.
  if (!normalize(text)) return "story_reaction";
  const trigger = chooseTrigger(await messageTriggers(client, "STORY_REPLY"), text);
  if (!trigger) return "no_trigger";
  return runTrigger(client, contact, senderId, trigger, storyId);
}

/** A DM that matches a keyword automation. Catch-alls wait for handleDmCatchAll. */
export async function handleDmKeyword(client: ChannelClient, contact: Contact, senderId: string, text: string) {
  const triggers = (await messageTriggers(client, "DM_KEYWORD")).filter((t) => t.keywords.length > 0);
  const trigger = chooseTrigger(triggers, text);
  if (!trigger) return "no_trigger";
  return runTrigger(client, contact, senderId, trigger);
}

/** A DM nothing else answered: keywords, AI and open conversations all passed on it. */
export async function handleDmCatchAll(client: ChannelClient, contact: Contact, senderId: string, text: string) {
  const triggers = (await messageTriggers(client, "DM_KEYWORD")).filter(isCatchAll);
  const trigger = chooseTrigger(triggers, text);
  if (!trigger) return "no_trigger";
  return runTrigger(client, contact, senderId, trigger);
}

/** The AI picked an intent: run the first DM keyword automation that lists it. */
export async function handleIntent(client: ChannelClient, contact: Contact, senderId: string, intent: string) {
  const triggers = await messageTriggers(client, "DM_KEYWORD");
  const trigger = triggers
    .filter((t) => t.intents.includes(intent))
    .sort((a, b) => b.priority - a.priority)[0];
  if (!trigger) return "no_trigger";
  return runTrigger(client, contact, senderId, trigger);
}
