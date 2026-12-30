"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Channel } from "@/generated/prisma/client";
import { guarded } from "@/lib/action";
import { flash } from "@/lib/flash";
import { getAccount, reloadAccountFromEnv } from "@/lib/account";
import { requireAdmin } from "@/lib/auth";
import { db, isUniqueViolation } from "@/lib/db";
import { facebook } from "@/lib/facebook";
import { MAX_ICE_BREAKERS, publishIceBreakers } from "@/lib/engine/icebreakers";
import { retryEvent } from "@/lib/engine/process";
import { cleanCode, ensurePost } from "@/lib/attribution";
import { matchKitPosts } from "@/lib/kit-link";
import { postTitle } from "@/lib/content";
import { loadRecentMedia } from "@/lib/media";
import { joinContacts, separateContact } from "@/lib/people";
import { setSetting } from "@/lib/settings";
import { refreshYouTube, sendReplies } from "@/lib/youtube-sync";
import { MAX_SEQUENCE_STEPS, stopFollowUps } from "@/lib/followups";
import { LOST_REASONS } from "@/lib/leads";
import { instagram } from "@/lib/instagram";
import { channelLabel, getClient } from "@/lib/channels";
import { endHandoff, replyWindowOpen, startHandoff } from "@/lib/inbox";
import { sendPush } from "@/lib/push";
import { INTENTS } from "@/lib/ai";
import { whatsapp } from "@/lib/whatsapp";
import { after } from "next/server";
import {
  audienceWhere,
  estimateCost,
  processBroadcasts,
  submitTemplate,
  syncTemplates,
  variableCount,
  type VariableSource,
} from "@/lib/broadcasts";
import { syncCatalogue } from "@/lib/catalogue";
import { comingLater } from "@/lib/coming-later";
import { afterPaid, setPersonEventDate } from "@/lib/fulfilment";
import { attachPaymentLink, createOrderWithLink, orderLabel, withTypedPhone } from "@/lib/orders";
import { emptyGraph, validateGraph, type FlowGraph } from "@/lib/flows/graph";
import { lines, list } from "@/lib/matching";

const channelSchema = z.enum(["INSTAGRAM", "FACEBOOK", "WHATSAPP", "YOUTUBE"]);

const triggerSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  active: z.boolean(),
  channel: channelSchema,
  kind: z.enum(["COMMENT", "STORY_REPLY", "DM_KEYWORD"]),
  intents: z.array(z.enum(INTENTS)),
  scope: z.enum(["POSTS", "ALL_POSTS", "DEFAULT"]),
  mediaIds: z.array(z.string()),
  keywords: z.array(z.string()),
  excludeWords: z.array(z.string()),
  publicReplies: z.array(z.string().max(2200)),
  flowId: z.string().nullable(),
  dmText: z.string().trim().max(1000),
  dmButtonText: z.string().trim().min(1).max(20, "Button text: 20 characters max"),
  followGate: z.boolean(),
  followPromptText: z.string().trim().min(1).max(1000),
  followButtonText: z.string().trim().min(1).max(20, "Button text: 20 characters max"),
  linkUrl: z.union([z.literal(""), z.string().trim().url("Link must be a full URL (https://...)")]),
  linkMessage: z.string().trim().min(1).max(900),
  oncePerPerson: z.boolean(),
  autoReply: z.boolean(),
  priority: z.coerce.number().int().min(-100).max(100),
});

function parseTrigger(form: FormData) {
  const mediaIds = [...form.getAll("mediaIds").map(String), ...list(form.get("extraMediaIds"))];
  const parsed = triggerSchema.safeParse({
    name: form.get("name"),
    active: form.get("active") === "on",
    channel: form.get("channel"),
    kind: form.get("kind"),
    intents: form.getAll("intents").map(String),
    scope: form.get("scope"),
    mediaIds: [...new Set(mediaIds)],
    keywords: list(form.get("keywords")),
    excludeWords: list(form.get("excludeWords")),
    publicReplies: lines(form.get("publicReplies")),
    flowId: form.get("flowId") || null,
    dmText: form.get("dmText") ?? "",
    dmButtonText: form.get("dmButtonText") || "Send me the link",
    followGate: form.get("followGate") === "on",
    followPromptText: form.get("followPromptText") || "Follow us first, then tap the button below.",
    followButtonText: form.get("followButtonText") || "I've followed",
    linkUrl: String(form.get("linkUrl") ?? "").trim(),
    linkMessage: form.get("linkMessage") || "Here's your link:",
    oncePerPerson: form.get("oncePerPerson") === "on",
    autoReply: form.get("autoReply") === "on",
    priority: form.get("priority") || 0,
  });
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
  const data = parsed.data;

  // Catch all is stored as "no words and no AI intents"; with it off, one of them is needed.
  const catchAll = form.get("catchAll") === "on";
  if (data.channel !== "YOUTUBE" && data.kind !== "DM_KEYWORD") data.intents = [];
  if (catchAll) {
    data.keywords = [];
    data.intents = [];
    data.priority = 0;
  } else if (data.keywords.length === 0 && data.intents.length === 0) {
    throw new Error("Add at least one word, or turn on Catch all.");
  }

  // YouTube: public replies only (no DMs), keywords and optional AI intents.
  if (data.channel === "YOUTUBE") {
    if (data.kind !== "COMMENT") throw new Error("YouTube has comment automations only.");
    if (data.publicReplies.length === 0) throw new Error("Add at least one reply to post on YouTube.");
    if (data.scope === "POSTS" && data.mediaIds.length === 0) throw new Error("Pick at least one video, or change the scope.");
    return { ...data, flowId: null, dmText: "", linkUrl: "", followGate: false };
  }
  data.autoReply = false;
  // Without a flow, the fixed journey needs its DM and link. A catch-all reply to a DM or story may skip the link.
  if (!data.flowId) {
    if (!data.dmText) throw new Error("DM text is required (or pick a flow).");
    if (!data.linkUrl && !(catchAll && data.kind !== "COMMENT")) throw new Error("Link is required (or pick a flow).");
  }
  if (data.channel === "FACEBOOK") {
    if (data.kind === "STORY_REPLY") throw new Error("Story replies are Instagram only.");
    data.followGate = false; // No follow check on Facebook.
  }
  if (data.channel === "WHATSAPP") {
    if (data.kind !== "DM_KEYWORD") throw new Error("WhatsApp has keyword automations only.");
    data.followGate = false;
  }
  if (data.kind === "STORY_REPLY" || data.kind === "DM_KEYWORD") {
    if (data.scope === "POSTS") throw new Error("Pick every story / every DM, or default.");
    data.mediaIds = [];
    data.publicReplies = [];
    if (catchAll) data.scope = "DEFAULT";
  }
  if (data.scope === "POSTS" && data.mediaIds.length === 0) {
    throw new Error("Pick at least one post, or change the scope to all posts.");
  }
  return data;
}

export const saveTrigger = guarded(async (form: FormData) => {
  await requireAdmin();
  const data = parseTrigger(form);
  const id = form.get("id");
  if (typeof id === "string" && id) {
    // Channel and kind are fixed once created (undefined = leave as is).
    await db.trigger.update({ where: { id }, data: { ...data, channel: undefined, kind: undefined } });
  } else {
    await db.trigger.create({ data });
  }
  await flash("Automation saved.");
  redirect("/triggers");
});

export const toggleTrigger = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const trigger = await db.trigger.findUniqueOrThrow({ where: { id } });
  await db.trigger.update({ where: { id }, data: { active: !trigger.active } });
  await flash(trigger.active ? "Automation paused." : "Automation is on.");
  redirect("/triggers");
});

export const deleteTrigger = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.trigger.delete({ where: { id: String(form.get("id")) } });
  await flash("Automation deleted.");
  redirect("/triggers");
});

function channelFrom(form: FormData): Channel {
  return channelSchema.parse(form.get("channel"));
}

export const subscribeWebhooks = guarded(async (form: FormData) => {
  await requireAdmin();
  const channel = channelFrom(form);
  const account = await getAccount(channel);
  if (channel === "INSTAGRAM") await instagram.subscribeWebhooks(account.accessToken, account.externalId);
  else if (channel === "FACEBOOK") await facebook.subscribeWebhooks(account.accessToken, account.externalId);
  else {
    const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!waba) throw new Error("Set WHATSAPP_BUSINESS_ACCOUNT_ID first.");
    await whatsapp.subscribeWebhooks(account.accessToken, waba);
  }
  await flash(`${channelLabel[channel]} subscribed to webhooks.`);
  redirect("/settings");
});

export const reloadToken = guarded(async (form: FormData) => {
  await requireAdmin();
  const channel = channelFrom(form);
  await reloadAccountFromEnv(channel);
  await flash(`${channelLabel[channel]} token reloaded from .env.`);
  redirect("/settings");
});

const iceBreakerSchema = z.object({
  channel: channelSchema,
  question: z.string().trim().min(1, "Question is required").max(80, "Question: 80 characters max"),
  reply: z.string().trim().max(900),
  linkUrl: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.string().url("Link must be a full URL (https://...)").nullable()),
  flowId: z.string().nullable(),
  position: z.coerce.number().int().min(0).max(99),
});

/** Saves to the database, then publishes the channel's list to Meta. */
async function publishAndReport(channel: Channel) {
  try {
    await publishIceBreakers(channel);
    await flash(`Published to ${channelLabel[channel]}.`);
  } catch (error) {
    console.error("[ice-breakers] publish failed", channel, error);
    await flash(`Saved, but publishing to ${channelLabel[channel]} failed. Check the server log, then use “Publish again”.`, "error");
  }
}

export const saveIceBreaker = guarded(async (form: FormData) => {
  await requireAdmin();
  const parsed = iceBreakerSchema.safeParse({
    channel: form.get("channel"),
    question: form.get("question"),
    reply: form.get("reply"),
    linkUrl: form.get("linkUrl") ?? "",
    flowId: form.get("flowId") || null,
    position: form.get("position") || 0,
  });
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
  const data = parsed.data;
  if (!data.flowId && !data.reply) throw new Error("Reply is required (or pick a flow).");

  const id = form.get("id");
  if (typeof id === "string" && id) {
    await db.iceBreaker.update({ where: { id }, data: { ...data, channel: undefined } });
  } else {
    const count = await db.iceBreaker.count({ where: { channel: data.channel } });
    if (count >= MAX_ICE_BREAKERS) throw new Error(`Meta allows ${MAX_ICE_BREAKERS} ice breakers per channel.`);
    await db.iceBreaker.create({ data });
  }
  await publishAndReport(data.channel);
  redirect("/ice-breakers");
});

export const deleteIceBreaker = guarded(async (form: FormData) => {
  await requireAdmin();
  const item = await db.iceBreaker.delete({ where: { id: String(form.get("id")) } });
  await publishAndReport(item.channel);
  redirect("/ice-breakers");
});

export const republishIceBreakers = guarded(async (form: FormData) => {
  await requireAdmin();
  await publishAndReport(channelFrom(form));
  redirect("/ice-breakers");
});

export const createFlow = guarded(async (form: FormData) => {
  await requireAdmin();
  const name = z.string().trim().min(1, "Name is required").max(80).parse(form.get("name"));
  const flow = await db.flow.create({ data: { name, graph: emptyGraph() } });
  await flash("Flow created.");
  redirect(`/flows/${flow.id}`);
});

/** Called from the builder. Refuses to save a graph with problems, since live automations may use it. */
export const saveFlow = guarded(async (id: string, name: string, graph: FlowGraph) => {
  await requireAdmin();
  const cleanName = name.trim().slice(0, 80);
  const clean: FlowGraph = {
    nodes: graph.nodes.map(({ id, type, position, data }) => ({
      id,
      type,
      position: { x: Number(position?.x) || 0, y: Number(position?.y) || 0 },
      data,
    })) as FlowGraph["nodes"],
    edges: graph.edges.map(({ id, source, sourceHandle, target }) => ({ id, source, sourceHandle: sourceHandle ?? null, target })),
  };
  const problems = [...(cleanName ? [] : ["The flow needs a name."]), ...validateGraph(clean)];
  if (problems.length) return { ok: false, problems };
  await db.flow.update({ where: { id }, data: { name: cleanName, graph: clean } });
  return { ok: true, problems: [] };
});

export const deleteFlow = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.flow.delete({ where: { id: String(form.get("id")) } });
  await flash("Flow deleted.");
  redirect("/flows");
});

const packageSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40),
  priceInr: z.coerce.number().int().min(0).max(10_000_000),
  url: z.string().trim().url("Link must be a full URL (https://...)"),
  active: z.boolean(),
  position: z.coerce.number().int().min(0).max(99),
});

export const savePackage = guarded(async (form: FormData) => {
  await requireAdmin();
  const parsed = packageSchema.safeParse({
    name: form.get("name"),
    priceInr: form.get("priceInr"),
    url: form.get("url"),
    active: form.get("active") === "on",
    position: form.get("position") || 0,
  });
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
  const id = form.get("id");
  if (typeof id === "string" && id) await db.package.update({ where: { id }, data: parsed.data });
  else await db.package.create({ data: parsed.data });
  await flash(typeof id === "string" && id ? "Package saved." : "Package added.");
  redirect("/packages");
});

export const deletePackage = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.package.delete({ where: { id: String(form.get("id")) } });
  await flash("Package deleted.");
  redirect("/packages");
});

// ---------- Inbox (phase 4) ----------

/** Reply from the inbox. Counts as you taking over: the bot pauses for HANDOFF_HOURS. */
export const sendReply = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const text = z.string().trim().min(1, "Write a message first").max(1000).parse(form.get("text"));
  const contact = await db.contact.findUniqueOrThrow({ where: { id: contactId } });
  if (!replyWindowOpen(contact)) {
    throw new Error("Meta only allows replies within 24 hours of the person's last message.");
  }
  const client = await getClient(contact.channel);
  await client.sendMessage(contact.dmId ?? contact.externalId, text, undefined, "ADMIN");
  await startHandoff(contact.id);
  await db.contact.update({ where: { id: contact.id }, data: { handoffAskedAt: null, lastReadAt: new Date() } });
  await flash("Reply sent.");
  redirect(`/inbox/${contact.id}`);
});

export const takeOver = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("contactId"));
  await startHandoff(id);
  await flash("You've taken over. The bot is paused for this person.");
  redirect(`/inbox/${id}`);
});

export const handBack = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("contactId"));
  await endHandoff(id);
  await flash("Handed back to the bot.");
  redirect(`/inbox/${id}`);
});

export const addContactTag = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const name = z.string().trim().toLowerCase().min(1).max(40).parse(form.get("tag"));
  const tag = await db.tag.upsert({ where: { name }, create: { name }, update: {} });
  await db.contactTag.upsert({
    where: { contactId_tagId: { contactId, tagId: tag.id } },
    create: { contactId, tagId: tag.id },
    update: {},
  });
  await flash("Tag added.");
  redirect(`/inbox/${contactId}`);
});

export const removeContactTag = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  await db.contactTag.deleteMany({ where: { contactId, tagId: String(form.get("tagId")) } });
  await flash("Tag removed.");
  redirect(`/inbox/${contactId}`);
});

const pushSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

/** Called from the browser after it subscribes. */
export const savePushSubscription = guarded(async (subscription: unknown, userAgent: string) => {
  await requireAdmin();
  const { endpoint, keys } = pushSchema.parse(subscription);
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent: userAgent.slice(0, 300) },
    update: { p256dh: keys.p256dh, auth: keys.auth, userAgent: userAgent.slice(0, 300) },
  });
  return { ok: true };
});

export const removePushSubscription = guarded(async (endpoint: string) => {
  await requireAdmin();
  await db.pushSubscription.deleteMany({ where: { endpoint } });
  return { ok: true };
});

export const sendTestPush = guarded(async () => {
  await requireAdmin();
  return sendPush({ title: "Red Thread", body: "Notifications are working.", url: "/inbox", tag: "test" });
});

// ---------- Sales (phase 5) ----------

export const syncCatalogueNow = guarded(async () => {
  await requireAdmin();
  const r = await syncCatalogue();
  const skipped = r.skipped ? `, skipped ${r.skipped} without an id or name` : "";
  const off = r.deactivated ? `, ${r.deactivated} no longer on the site` : "";
  await flash(`Synced ${r.synced} designs${skipped}${off}.`);
  redirect("/catalogue");
});

export const toggleCarousel = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const item = await db.catalogueItem.findUniqueOrThrow({ where: { id } });
  await db.catalogueItem.update({ where: { id }, data: { showInCarousel: !item.showInCarousel } });
  await flash(item.showInCarousel ? "Removed from the chat carousel." : "Added to the chat carousel.");
  redirect("/catalogue");
});

const stageSchema = z.enum(["LEAD", "PAYMENT_SENT", "PAID", "DETAILS", "IN_PROGRESS", "DELIVERED", "CANCELLED"]);

/** Called from the Kanban board when a card is dropped on another column. */
export const moveOrderStage = guarded(async (orderId: string, stage: string) => {
  await requireAdmin();
  await db.order.update({ where: { id: orderId }, data: { stage: stageSchema.parse(stage) } });
  return { ok: true };
});

export const updateOrder = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const details = Object.fromEntries(
    lines(form.get("details"))
      .map((l) => {
        const i = l.indexOf(":");
        return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ["", ""];
      })
      .filter(([k, v]) => k && v)
      .map(([k, v]) => [k.toLowerCase().replace(/[^a-z0-9_]+/g, "_"), v]),
  );
  const eventDate = String(form.get("eventDate") ?? "");
  const dueAt = String(form.get("dueAt") ?? "");
  const order = await db.order.update({
    where: { id },
    data: {
      stage: stageSchema.parse(form.get("stage")),
      notes: String(form.get("notes") ?? "").trim() || null,
      eventDate: eventDate ? new Date(`${eventDate}T00:00:00Z`) : null,
      // Only change the due date when you typed one (it's set by itself when the details come in).
      ...(dueAt ? { dueAt: new Date(`${dueAt}T00:00:00Z`) } : {}),
      details,
    },
  });
  if (order.eventDate) await setPersonEventDate(order.contactId, order.eventDate);
  await flash("Order saved.");
  redirect(`/orders/${id}?tab=details`);
});

/** Status message to the customer ("Your invite is ready", "Edits done"), inside the 24 h window. */
export const sendOrderMessage = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const text = z.string().trim().min(1, "Write a message first").max(1000).parse(form.get("text"));
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (!replyWindowOpen(order.contact)) {
    throw new Error("Meta only allows messages within 24 hours of the customer's last message.");
  }
  const client = await getClient(order.channel);
  await client.sendMessage(order.contact.dmId ?? order.contact.externalId, text, undefined, "ADMIN");
  await flash("Message sent.");
  redirect(`/orders/${id}`);
});

/** For payments taken outside Cashfree (UPI to your number, cash). */
export const markOrderPaid = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id } });
  await db.order.update({
    where: { id },
    data: {
      paymentStatus: "PAID",
      paidAt: order.paidAt ?? new Date(),
      ...(order.stage === "LEAD" || order.stage === "PAYMENT_SENT" ? { stage: "PAID" as const } : {}),
    },
  });
  // Makes the details form link and starts its reminders; you send the link from the Details tab.
  await afterPaid(id, { sendForm: false });
  await flash("Marked paid. The details form link is ready: send it below.");
  redirect(`/orders/${id}?tab=details`);
});

/** From the inbox: pick a package (or type an amount), create the order + link, send it. */
export const sendPaymentLink = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const contact = await db.contact.findUniqueOrThrow({ where: { id: contactId } });
  if (!replyWindowOpen(contact)) throw new Error("Meta only allows messages within 24 hours of their last message.");

  const packageId = String(form.get("packageId") ?? "");
  let choice: { title: string; amountInr: number; packageId?: string };
  if (packageId) {
    const p = await db.package.findUniqueOrThrow({ where: { id: packageId } });
    choice = { title: p.name, amountInr: p.priceInr, packageId: p.id };
  } else {
    choice = {
      title: z.string().trim().min(1, "Say what the payment is for").max(80).parse(form.get("title")),
      amountInr: z.coerce.number().int().min(1, "Amount must be at least ₹1").parse(form.get("amountInr")),
    };
  }
  const order = await createOrderWithLink({ contact: await withTypedPhone(contact, form.get("phone")), ...choice });
  const client = await getClient(contact.channel);
  await client.sendMessage(
    contact.dmId ?? contact.externalId,
    `Here's your secure payment link for ${order.title} (₹${order.amountInr.toLocaleString("en-IN")}):\n\n${order.paymentLinkUrl}\n\nOrder ${orderLabel(order)}`,
    undefined,
    "ADMIN",
  );
  await flash("Payment link sent.");
  redirect(`/inbox/${contact.id}`);
});

/** New link for an order whose link expired or was cancelled. */
export const renewPaymentLink = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  if (order.paymentStatus === "PAID") throw new Error("This order is already paid.");
  await attachPaymentLink(order, await withTypedPhone(order.contact, form.get("phone")));
  await flash("New payment link created. Send it from the message box below.");
  redirect(`/orders/${id}?tab=quote&renewed=1`);
});

// ---------- WhatsApp templates and broadcasts (phase 6) ----------

export const syncTemplatesNow = guarded(async () => {
  await requireAdmin();
  await flash(`Synced ${await syncTemplates()} templates.`);
  redirect("/broadcasts?tab=templates");
});

export const createTemplate = guarded(async (form: FormData) => {
  await requireAdmin();
  const body = z.string().trim().min(1, "Body is required").max(1024).parse(form.get("body"));
  const count = variableCount([{ type: "BODY", text: body }]);
  const examples = lines(form.get("examples"));
  if (examples.length < count) throw new Error(`Give one example per variable ({{1}}…{{${count}}}), one per line.`);
  await submitTemplate({
    name: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]{1,512}$/, "Name: lowercase letters, digits and _ only")
      .parse(form.get("name")),
    language: z.string().trim().min(2).max(10).parse(form.get("language")),
    category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).parse(form.get("category")),
    body,
    examples: examples.slice(0, count),
    footer: String(form.get("footer") ?? "").trim().slice(0, 60) || undefined,
    quickReplies: lines(form.get("quickReplies")).slice(0, 3).map((q) => q.slice(0, 25)),
  });
  await flash("Sent to Meta for review. Status updates arrive by webhook.");
  redirect("/broadcasts?tab=templates");
});

export const createBroadcast = guarded(async (form: FormData) => {
  await requireAdmin();
  const templateId = String(form.get("templateId"));
  const template = await db.waTemplate.findUniqueOrThrow({ where: { id: templateId } });
  if (template.status !== "APPROVED") throw new Error("Only approved templates can be broadcast.");
  const tag = String(form.get("tag") ?? "").trim().toLowerCase() || null;
  const eventMonth = /^\d{4}-\d{2}$/.test(String(form.get("eventMonth") ?? "")) ? String(form.get("eventMonth")) : null;
  const notOrdered = form.get("notOrdered") === "on";
  const count = variableCount(template.components);
  const variables: VariableSource[] = Array.from({ length: count }, (_, i) => {
    const raw = String(form.get(`var${i + 1}`) ?? "").trim();
    if (raw === "{name}") return { kind: "name" };
    const field = raw.match(/^\{(\w+)\}$/);
    return field ? { kind: "field", field: field[1] } : { kind: "text", value: raw };
  });
  const recipients = await db.contact.count({ where: audienceWhere({ tag, eventMonth, notOrdered }) });
  if (recipients === 0) throw new Error("Nobody in this audience has opted in to WhatsApp offers yet.");
  const when = String(form.get("scheduledAt") ?? "");
  const broadcast = await db.broadcast.create({
    data: {
      name: z.string().trim().min(1, "Name is required").max(80).parse(form.get("name")),
      templateId,
      tag,
      eventMonth,
      notOrdered,
      variables,
      // datetime-local is the admin's local time (India).
      scheduledAt: when ? new Date(`${when}:00+05:30`) : null,
      status: "DRAFT",
      estimatedCostInr: estimateCost(recipients, template.category),
    },
  });
  await flash("Check the cost below, then confirm.", "info");
  redirect(`/broadcasts?review=${broadcast.id}`);
});

/** Confirms a reviewed draft: schedules it, or sends now when no time was set. */
export const confirmBroadcast = guarded(async (form: FormData) => {
  await requireAdmin();
  if (comingLater.broadcasts) redirect("/broadcasts");
  const id = String(form.get("id"));
  const b = await db.broadcast.findUniqueOrThrow({ where: { id } });
  if (b.status !== "DRAFT") redirect("/broadcasts");
  const now = !b.scheduledAt || b.scheduledAt <= new Date();
  await db.broadcast.update({ where: { id }, data: { status: "SCHEDULED", scheduledAt: b.scheduledAt ?? new Date() } });
  if (now) after(() => processBroadcasts(50_000).catch((e) => console.error("[broadcast] send failed", e)));
  await flash(now ? "Sending now." : "Broadcast scheduled.");
  redirect("/broadcasts");
});

export const cancelBroadcast = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  await db.broadcast.updateMany({
    where: { id, status: { in: ["DRAFT", "SCHEDULED", "SENDING"] } },
    data: { status: "CANCELLED", finishedAt: new Date() },
  });
  await flash("Broadcast cancelled.");
  redirect("/broadcasts");
});

/** For consent given in chat (or withdrawn): you are responsible for having it. */
export const setMarketingOptIn = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const on = form.get("on") === "1";
  await db.contact.update({ where: { id: contactId }, data: { marketingOptInAt: on ? new Date() : null } });
  await flash(on ? "Marked as opted in to offers." : "Marked as opted out of offers.");
  redirect(`/inbox/${contactId}`);
});

/** Comment log: run a failed webhook event again now. */
export const retryWebhookEvent = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const result = await retryEvent(id);
  if (result?.status === "FAILED") await flash("Retried, and it failed again. The reason is below.", "error");
  else await flash("Retried: it went through this time.");
  redirect("/comments");
});

/** Comment log: you've dealt with it by hand; stop showing it. */
export const dismissWebhookEvent = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  await db.webhookEvent.updateMany({
    where: { id, status: "FAILED" },
    data: { status: "IGNORED", nextAttemptAt: null, error: "Dismissed by you" },
  });
  await flash("Dismissed.");
  redirect("/comments");
});

// Content (phase 9) -----------------------------------------------------------------------------

/** Content: copy the latest posts and reels from Instagram and Facebook, with captions and pictures. */
export const importRecentPosts = guarded(async () => {
  await requireAdmin();
  const results = await Promise.all(
    (["INSTAGRAM", "FACEBOOK"] as const).map(async (channel) => {
      const { items, error } = await loadRecentMedia(channel, 30);
      for (const m of items) {
        await ensurePost(channel, m.id, {
          label: m.label,
          caption: m.caption,
          url: m.permalink,
          thumbnail: m.thumbnail,
          postedAt: new Date(m.date),
        });
      }
      return { channel, count: items.length, error };
    }),
  );
  await matchKitPosts();
  const imported = results.reduce((n, r) => n + r.count, 0);
  const failed = results.filter((r) => r.error).map((r) => r.channel.toLowerCase());
  const trouble = failed.length ? ` Couldn't reach ${failed.join(" and ")}: check its connection in Settings.` : "";
  await flash(`Imported ${imported} recent posts.${trouble}`, failed.length ? "error" : "success");
  redirect("/content");
});

/** Content: a new creative, optionally starting with one post (named after its caption). */
export const createCreative = guarded(async (form: FormData) => {
  await requireAdmin();
  const postId = String(form.get("postId") ?? "") || null;
  const post = postId ? await db.post.findUnique({ where: { id: postId } }) : null;
  const typed = String(form.get("name") ?? "").trim();
  const name = typed || (post ? postTitle(post) : "New creative");
  const creative = await db.creative.create({ data: { name: name.slice(0, 80) } });
  if (post) await db.post.update({ where: { id: post.id }, data: { creativeId: creative.id } });
  await flash("Creative created.");
  redirect(post ? "/content" : `/content/${creative.id}`);
});

/** Content: put a post in a creative (or take it out with an empty creativeId). */
export const assignPost = guarded(async (form: FormData) => {
  await requireAdmin();
  const postId = String(form.get("postId"));
  const creativeId = String(form.get("creativeId") ?? "") || null;
  await db.post.update({ where: { id: postId }, data: { creativeId } });
  await flash(creativeId ? "Added to the creative." : "Removed from the creative.");
  const back = String(form.get("back") ?? "/content");
  redirect(back.startsWith("/content") ? back : "/content");
});

export const updateCreative = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const notes = String(form.get("notes") ?? "").slice(0, 2000);
  if (!name) throw new Error("Give the creative a name.");
  await db.creative.update({ where: { id }, data: { name, notes } });
  await flash("Creative saved.");
  redirect(`/content/${id}`);
});

/** Deletes the creative; its posts stay, ungrouped, with their numbers. */
export const deleteCreative = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.creative.delete({ where: { id: String(form.get("id")) } });
  await flash("Creative deleted.");
  redirect("/content");
});

/** Codes people could type by accident in a normal message. */
const COMMON_WORDS = new Set(["HI", "HELLO", "HEY", "PRICE", "RATE", "LINK", "INFO", "DESIGN", "DESIGNS", "YES", "NO", "OK", "OKAY", "STOP", "START", "HUMAN", "AGENT", "THANKS", "PLEASE", "INVITE", "WEDDING", "CODE"]);

/** Codes: your own code (a flyer, an ad, a collaboration). */
export const createCustomCode = guarded(async (form: FormData) => {
  await requireAdmin();
  const code = cleanCode(String(form.get("code") ?? ""));
  const label = String(form.get("label") ?? "").trim().slice(0, 80);
  const flowId = String(form.get("flowId") ?? "") || null;
  if (code.length < 3 || code.length > 16) throw new Error("A code needs 3 to 16 letters and numbers.");
  if (COMMON_WORDS.has(code) || (!/\d/.test(code) && code.length < 5)) {
    throw new Error("That's a word people type anyway. Add a number, or use at least 5 letters.");
  }
  try {
    await db.sourceCode.create({ data: { code, kind: "CUSTOM", label, flowId } });
  } catch (error) {
    if (isUniqueViolation(error)) throw new Error("That code is already used.");
    throw error;
  }
  await flash(`Code ${code} added.`);
  redirect("/content/codes");
});

export const deleteCustomCode = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.sourceCode.deleteMany({ where: { id: String(form.get("id")), kind: "CUSTOM" } });
  await flash("Code deleted.");
  redirect("/content/codes");
});

/** Codes: which flow a code starts (empty = the default code flow). */
export const setCodeFlow = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const flowId = String(form.get("flowId") ?? "") || null;
  await db.sourceCode.update({ where: { id }, data: { flowId } });
  await flash("Saved.");
  redirect("/content/codes");
});

export const setDefaultCodeFlow = guarded(async (form: FormData) => {
  await requireAdmin();
  await setSetting("codeFlowId", String(form.get("flowId") ?? "") || null);
  await flash("Saved.");
  redirect("/content/codes");
});

/** Conversation: "Same person as…". */
export const joinPerson = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const otherId = String(form.get("otherId") ?? "");
  if (otherId && otherId !== contactId) {
    await joinContacts(contactId, otherId);
    await flash("Joined as one person.");
  }
  redirect(`/inbox/${contactId}`);
});

/** Conversation: "Not the same person". */
export const separatePerson = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  await separateContact(String(form.get("separateId") ?? contactId));
  await flash("Separated.");
  redirect(`/inbox/${contactId}`);
});

// YouTube (phase 10): everything happens when you press a button. ------------------------------

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

export const refreshYouTubeAction = guarded(async () => {
  await requireAdmin();
  let failure: string | null = null;
  try {
    await refreshYouTube();
    await matchKitPosts();
  } catch (error) {
    console.error("[youtube] refresh failed", error);
    failure = errorText(error);
  }
  await flash(failure ?? "YouTube refreshed.", failure ? "error" : "success");
  redirect(failure ? `/youtube?error=${encodeURIComponent(failure)}` : "/youtube?refreshed=1");
});

/** The toast after posting replies. */
async function reportReplies(r: { sent: number; failed: number; noQuota: number }) {
  const parts = [`Posted ${r.sent} ${r.sent === 1 ? "reply" : "replies"}.`];
  if (r.failed) parts.push(`${r.failed} failed (the reason is on each one).`);
  if (r.noQuota) parts.push(`${r.noQuota} not sent: not enough quota left today.`);
  await flash(parts.join(" "), r.failed || r.noQuota ? "error" : "success");
}

/** Review list: sends the ticked replies, with your edits. */
export const sendYouTubeReplies = guarded(async (form: FormData) => {
  await requireAdmin();
  const ids = form.getAll("send").map(String);
  if (ids.length === 0) throw new Error("Tick at least one reply first.");
  const items = ids.map((id) => ({ id, text: String(form.get(`text_${id}`) ?? "").trim() || undefined }));
  await reportReplies(await sendReplies(items));
  redirect("/youtube");
});

/** Review list: "Skip" (no reply). Bound to the comment's ID (`skipYouTubeReply.bind(null, id)`). */
export const skipYouTubeReply = guarded(async (id: string) => {
  await requireAdmin();
  await db.comment.updateMany({
    where: { id, channel: "YOUTUBE", publicReplyId: null },
    data: { skipReason: "skipped" },
  });
  await flash("Skipped. No reply will be posted.");
  redirect("/youtube");
});

/** Recent comments: your own reply to any comment. */
export const replyYouTubeComment = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const text = z.string().trim().min(1, "Write a reply first").max(1000).parse(form.get("text"));
  await reportReplies(await sendReplies([{ id, text }]));
  redirect("/youtube");
});

/** Removes the saved Google sign-in (and asks Google to revoke it). Posts, comments and numbers stay. */
export const disconnectYouTube = guarded(async () => {
  await requireAdmin();
  const account = await db.account.findUnique({ where: { channel: "YOUTUBE" } });
  if (account?.refreshToken) {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: account.refreshToken }),
    }).catch(() => {});
  }
  await db.account.deleteMany({ where: { channel: "YOUTUBE" } });
  await flash("YouTube disconnected. Your posts, comments and numbers stay.");
  redirect("/youtube");
});

// Leads and follow-ups (phase 11) ---------------------------------------------------------------

/** Where to go back to after a Today / conversation action (only paths inside the app). */
function backTo(form: FormData, fallback: string) {
  const back = String(form.get("back") ?? "");
  return back.startsWith("/") && !back.startsWith("//") ? back : fallback;
}

/** "Snooze": hidden from Today for `days` (a new message from them brings them back sooner). */
export const snoozeContact = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const days = Math.min(30, Math.max(1, Number(form.get("days")) || 1));
  await db.contact.update({ where: { id: contactId }, data: { snoozedUntil: new Date(Date.now() + days * 86_400_000) } });
  await flash(`Snoozed for ${days} ${days === 1 ? "day" : "days"}.`);
  redirect(backTo(form, `/inbox/${contactId}`));
});

export const unsnoozeContact = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  await db.contact.update({ where: { id: contactId }, data: { snoozedUntil: null } });
  await flash("Unsnoozed.");
  redirect(backTo(form, `/inbox/${contactId}`));
});

/** "Mark lost" with a reason. Stops their follow-ups; a new message from them clears it. */
export const markLost = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  const reason = String(form.get("reason") ?? "other");
  await db.contact.update({
    where: { id: contactId },
    data: { lostAt: new Date(), lostReason: reason in LOST_REASONS ? reason : "other" },
  });
  await stopFollowUps(contactId, "lost");
  await flash("Marked lost.");
  redirect(backTo(form, `/inbox/${contactId}`));
});

export const unmarkLost = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  await db.contact.update({ where: { id: contactId }, data: { lostAt: null, lostReason: null } });
  await flash("No longer marked lost.");
  redirect(backTo(form, `/inbox/${contactId}`));
});

export const stopContactFollowUps = guarded(async (form: FormData) => {
  await requireAdmin();
  const contactId = String(form.get("contactId"));
  await stopFollowUps(contactId, "stopped_by_you");
  await flash("Follow-ups stopped.");
  redirect(backTo(form, `/inbox/${contactId}`));
});

export const completeTask = guarded(async (form: FormData) => {
  await requireAdmin();
  await db.task.updateMany({ where: { id: String(form.get("id")), doneAt: null }, data: { doneAt: new Date() } });
  await flash("Marked done.");
  redirect(backTo(form, "/"));
});

/** Sequences: switch one on or off (bound to its ID). Turning off stops its active follow-ups at their next step. */
export const toggleSequence = guarded(async (id: string) => {
  await requireAdmin();
  const seq = await db.sequence.findUniqueOrThrow({ where: { id } });
  if (comingLater.followUps && !seq.active) redirect("/sequences");
  await db.sequence.update({ where: { id }, data: { active: !seq.active } });
  await flash(seq.active ? "Sequence turned off." : "Sequence turned on.");
  redirect("/sequences");
});

/** Sequence editor: name and steps (rows with no text and no template are dropped). */
export const saveSequence = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id"));
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) throw new Error("Give the sequence a name.");
  const steps: { delayHours: number; text: string; templateId: string | null; templateParams: string[] }[] = [];
  for (let i = 0; i < MAX_SEQUENCE_STEPS; i++) {
    const text = String(form.get(`text_${i}`) ?? "").trim().slice(0, 1000);
    const templateId = String(form.get(`template_${i}`) ?? "") || null;
    if (!text && !templateId) continue;
    const delayHours = Math.min(24 * 30, Math.max(1, Math.round(Number(form.get(`delay_${i}`)) || 1)));
    steps.push({ delayHours, text, templateId, templateParams: lines(form.get(`params_${i}`)) });
  }
  await db.$transaction([
    db.sequence.update({ where: { id }, data: { name } }),
    db.sequenceStep.deleteMany({ where: { sequenceId: id } }),
    ...steps.map((s, position) => db.sequenceStep.create({ data: { ...s, sequenceId: id, position } })),
  ]);
  await flash("Saved. Changes apply to people already in it at their next step.");
  redirect(`/sequences/${id}`);
});
