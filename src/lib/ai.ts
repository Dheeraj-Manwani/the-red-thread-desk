import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fitDraft, PLATFORM_ORDER, type DraftInput, type DraftText } from "@/lib/post-platforms";
import type { PostPlatform } from "@/generated/prisma/client";

/** Intents the inbox can act on. Automations pick which ones they answer. */
export const INTENTS = ["price", "designs", "order_status", "human", "greeting", "other"] as const;
export type Intent = (typeof INTENTS)[number];

export const intentLabels: Record<Intent, string> = {
  price: "Asks about price / packages",
  designs: "Wants to see designs",
  order_status: "Asks about their order",
  human: "Wants to talk to a person",
  greeting: "Just says hi",
  other: "Anything else",
};

/** US$ per million tokens [input, output]. Unknown models are priced high so the cap errs on the safe side. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
const UNKNOWN_PRICE: [number, number] = [10, 50];

const Result = z.object({
  intent: z.enum(INTENTS),
  language: z.enum(["english", "hindi", "hinglish", "other"]),
});

const SYSTEM = `You sort Instagram, Facebook and WhatsApp DMs sent to Red Thread, an Indian business selling digital wedding and event invitations (packages from ₹299 to ₹5,999).
Messages are in English, Hindi (Devanagari) or Hinglish (Hindi in Latin letters), often short, with typos and emoji.
Pick one intent:
- price: asks what something costs or about packages ("kitne ka hai", "price?", "rate batao", "charges kya hai")
- designs: wants to see designs, samples, templates or a catalogue ("designs dikhao", "sample bhejo", "wedding card options")
- order_status: already ordered or paid and asks about progress, delivery or changes ("mera invite kab milega", "order status", "edit karna hai")
- human: wants a person, a call, or is upset ("call me", "kisi se baat karni hai", "reply nahi aa raha")
- greeting: only a greeting or thanks ("hi", "hello ji", "namaste", "thank you")
- other: anything else
Also report the message's language.`;

const monthKey = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(new Date());

export function aiConfigured() {
  return Boolean(env().ANTHROPIC_API_KEY);
}

export async function aiSpendThisMonth() {
  const r = await db.aiUsage.aggregate({ _sum: { costUsd: true }, _count: true, where: { month: monthKey() } });
  return { costUsd: r._sum.costUsd ?? 0, calls: r._count };
}

let client: Anthropic | undefined;

function anthropic() {
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 1, timeout: 20_000 });
  return client;
}

type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  iterations?: object[] | null;
};

/** Adds one call to the month's spend, at the dearest price among the models that worked on it. */
async function recordUsage(purpose: string, model: string, usage: Usage) {
  const models = [env().AI_MODEL, ...(usage.iterations ?? []).flatMap((i) => ("model" in i && i.model ? [String(i.model)] : []))];
  const [inPrice, outPrice] = models.map((m) => PRICES[m] ?? UNKNOWN_PRICE).reduce((max, p) => (p[0] > max[0] ? p : max), [0, 0]);
  const inputTokens = usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const outputTokens = usage.output_tokens;
  await db.aiUsage.create({
    data: {
      month: monthKey(),
      purpose,
      model,
      inputTokens,
      outputTokens,
      costUsd: (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000,
    },
  });
}

function logFailure(what: string, error: unknown) {
  if (error instanceof Anthropic.RateLimitError) console.warn("[ai] rate limited");
  else if (error instanceof Anthropic.APIError) console.warn("[ai] API error", error.status, error.message);
  else console.warn(`[ai] ${what} failed`, error);
}

/**
 * Classifies one DM. Returns null when AI is off, the month's cap is reached, the text is too short,
 * or the model declined. Never throws for API errors: the message then just goes to the inbox.
 */
export async function classifyIntent(text: string): Promise<{ intent: Intent; language: string } | null> {
  const e = env();
  const message = text.trim();
  if (!e.ANTHROPIC_API_KEY || message.length < 2) return null;
  const { costUsd } = await aiSpendThisMonth();
  if (costUsd >= e.AI_MONTHLY_CAP_USD) return null;

  try {
    const response = await anthropic().beta.messages.parse({
      model: e.AI_MODEL,
      max_tokens: 1024,
      system: SYSTEM,
      messages: [{ role: "user", content: message.slice(0, 1000) }],
      // Classification: low effort keeps thinking (and cost) small.
      output_config: { effort: "low", format: betaZodOutputFormat(Result) },
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    await recordUsage("intent", response.model, response.usage);

    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    return response.parsed_output;
  } catch (error) {
    logFailure("intent", error);
    return null;
  }
}

// Post Kit captions ------------------------------------------------------------------------------

const Captions = z.object({
  posts: z.array(z.object({ platform: z.enum(PLATFORM_ORDER), title: z.string(), caption: z.string() })),
});

const CAPTION_SYSTEM = `You write social media text for Red Thread, an Indian business selling digital wedding and event invitations.
You get the owner's notes about one video and a list of platforms. Write the text for each platform listed, and only those.

Rules for all platforms:
- Use only facts from the notes. Never invent a price, discount, delivery time, customer name, review or number of orders. If no offer is given, don't mention price amounts.
- Warm, plain and short, the way a small Indian business talks to families. English unless the notes ask for Hindi or Hinglish. At most two emoji.
- Include the platform's code exactly as given, in the line that says how to order.
- No links except one given to you for that platform.

Per platform:
- INSTAGRAM: strong first line of under 60 characters (it's all people see before "more"). Ask them to comment the keyword to get details by DM, or to WhatsApp the code (link in bio). 3 to 5 relevant hashtags at the end. Empty title.
- YOUTUBE: title under 70 characters with words people search for (occasion, community or style, "invitation video"). Two or three line description. To order: tap the link on the channel page and send the code on WhatsApp. End with 2 or 3 hashtags including #shorts.
- FACEBOOK: friendly, for parents and relatives too. No hashtags. If a link is given, put it on its own line. Empty title.
- PINTEREST: title under 90 characters and a description under 400 characters, both full of natural search words (occasion, colours, style). No hashtags.
- WHATSAPP_STATUS: one or two short lines to people who already know the business, ending with asking them to reply with the code. Empty title.`;

/** Rough price of writing one kit's captions, shown next to the button (US$). */
export function captionCostUsd() {
  const [inPrice, outPrice] = PRICES[env().AI_MODEL] ?? UNKNOWN_PRICE;
  return (1_500 * inPrice + 2_000 * outPrice) / 1_000_000;
}

/**
 * Captions for the given platforms, or null when AI is off, over the month's cap, or fails; the caller then uses
 * its templates. A platform the model skipped is missing from the result.
 */
export async function writeCaptions(inputs: { platform: PostPlatform; draft: DraftInput }[]): Promise<Map<PostPlatform, DraftText> | null> {
  const e = env();
  if (!e.ANTHROPIC_API_KEY || inputs.length === 0) return null;
  const { costUsd } = await aiSpendThisMonth();
  if (costUsd >= e.AI_MONTHLY_CAP_USD) return null;
  const { name, about, offer } = inputs[0].draft;
  const platforms = inputs
    .map(({ platform, draft }) => `- ${platform}: code ${draft.code}, keyword ${draft.keyword}${draft.link && platform === "FACEBOOK" ? `, link ${draft.link}` : ""}`)
    .join("\n");
  try {
    const response = await anthropic().beta.messages.parse(
      {
        model: e.AI_MODEL,
        max_tokens: 6000,
        system: CAPTION_SYSTEM,
        messages: [
          { role: "user", content: `Video name: ${name}\nNotes: ${about}\nOffer to mention: ${offer || "none"}\n\nPlatforms:\n${platforms}` },
        ],
        output_config: { effort: "low", format: betaZodOutputFormat(Captions) },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { timeout: 60_000 },
    );
    await recordUsage("captions", response.model, response.usage);
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    const result = new Map<PostPlatform, DraftText>();
    for (const { platform, draft } of inputs) {
      const written = response.parsed_output.posts.find((p) => p.platform === platform);
      if (written?.caption.trim()) result.set(platform, fitDraft(platform, written, draft.code));
    }
    return result;
  } catch (error) {
    logFailure("captions", error);
    return null;
  }
}
