import type { Contact } from "@/generated/prisma/client";
import type { ChannelClient } from "@/lib/channels";
import { db } from "@/lib/db";
import { findCode, recordAdTouch, recordCodeTouch, safely } from "@/lib/attribution";
import type { Referral } from "@/lib/engine/types";
import { findWaitingRun, startFlow } from "@/lib/flows/engine";
import { withLock } from "@/lib/locks";
import { getSetting } from "@/lib/settings";

/**
 * A message with a code ("Hi Red Thread! Code YT42"): records where the person came from, and starts the
 * code's flow (or the default code flow) unless they're already in one or sent this code in the last day.
 * Returns the flow result, or null to carry on with the usual handling (keywords, AI, you).
 */
export async function handleCode(client: ChannelClient, contact: Contact, senderId: string, text: string) {
  const code = await safely("find code", () => findCode(text));
  if (!code) return null;
  return withLock(`code:${contact.id}`, async () => {
    const recorded = await safely("code touch", () => recordCodeTouch(contact, code, text));
    if (!recorded?.fresh || contact.optedOut) return null;
    if (await findWaitingRun(contact.id)) return null;
    const flowId = code.flowId ?? (await getSetting("codeFlowId"));
    if (!flowId || !(await db.flow.findUnique({ where: { id: flowId }, select: { id: true } }))) return null;
    const result = await startFlow({ flowId, client, contact, senderId });
    return `code_${code.code}:${result}`;
  });
}

/** Ad or ref link that started (or continued) the conversation. */
export async function handleReferral(contact: Contact, referral: Referral) {
  if (referral.ref) {
    const code = await safely("find ref code", () => findCode(referral.ref!));
    if (code) await safely("ref touch", () => recordCodeTouch(contact, code, `link ref ${referral.ref}`));
  }
  if (referral.ad_id || referral.source?.toUpperCase() === "ADS") {
    await safely("ad touch", () => recordAdTouch(contact, { adId: referral.ad_id, headline: referral.headline }));
  }
}
