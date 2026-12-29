import { z } from "zod";
import type { PostPlatform } from "@/generated/prisma/client";
import { hasCode, isPlatform, PLATFORMS, type DraftText } from "@/lib/post-platforms";

/**
 * A Post Kit written somewhere else (by an AI chat, say) and pasted in as JSON. Codes don't exist until the kit is
 * made, so the text says {code}, {keyword} and {link}, and they're filled in then. Nothing is cut to fit: a text
 * that doesn't work is refused with the reason. Pure functions only, so the browser can use them too.
 */
export class KitJsonError extends Error {}

export type PastedKit = { name: string; about: string; offer: string; posts: Map<PostPlatform, DraftText> };

function words(field: string, max: number) {
  const error = `"${field}" must be text of 1 to ${max} characters.`;
  return z.string({ error }).trim().min(1, error).max(max, error);
}

const kitShape = z.object(
  {
    name: words("name", 80),
    about: words("about", 1500),
    offer: z.string({ error: `"offer" must be text.` }).trim().max(200, `"offer" can be 200 characters at most.`).default(""),
    platforms: z.record(z.string(), z.unknown(), { error: `"platforms" is missing.` }),
  },
  { error: "The JSON must be one object with name, about, offer and platforms." },
);

const postShape = z.strictObject({ title: z.string().default(""), caption: z.string() });

export function parseKitJson(raw: string): PastedKit {
  // Chats often wrap JSON in a ``` block.
  const text = raw.trim().replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/, "");
  if (!text) throw new KitJsonError("Paste the JSON first.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new KitJsonError("That isn't valid JSON. Copy the whole block again, from the first { to the last }.");
  }
  const kit = kitShape.safeParse(data);
  if (!kit.success) throw new KitJsonError(kit.error.issues[0].message);

  const posts = new Map<PostPlatform, DraftText>();
  for (const [key, value] of Object.entries(kit.data.platforms)) {
    const platform = key.trim().toUpperCase();
    if (!isPlatform(platform)) throw new KitJsonError(`"${key}" isn't a platform Post Kit can add.`);
    if (posts.has(platform)) throw new KitJsonError(`"${platform}" is in the JSON twice.`);
    const { label, titleMax } = PLATFORMS[platform];
    const post = postShape.safeParse(value);
    if (!post.success) throw new KitJsonError(`${label}: it needs a "caption", and may only have "title" besides.`);
    const title = post.data.title.replace(/\s+/g, " ").trim();
    const caption = post.data.caption.replace(/\r\n/g, "\n").trim();
    if (!caption) throw new KitJsonError(`${label}: the caption is empty.`);
    if (titleMax && !title) throw new KitJsonError(`${label}: it needs a "title".`);
    if (!titleMax && title) throw new KitJsonError(`${label}: it has no title box. Move the title into the caption.`);
    posts.set(platform, { title, caption });
  }
  if (posts.size === 0) throw new KitJsonError(`"platforms" is empty.`);
  const { name, about, offer } = kit.data;
  return { name, about, offer, posts };
}

/** Puts the real code, keyword and link into one platform's text, and makes sure it still fits. */
export function fillKitText(
  platform: PostPlatform,
  text: DraftText,
  values: { code: string; keyword: string; link: string | null },
): DraftText {
  const { label, titleMax, captionMax } = PLATFORMS[platform];
  const fill = (source: string) =>
    source.replace(/\{([^{}\n]*)\}/g, (found, name: string) => {
      const key = name.trim().toLowerCase();
      if (key === "code") return values.code;
      if (key === "keyword") return values.keyword;
      if (key !== "link") throw new KitJsonError(`${label}: ${found} isn't something the app can fill in.`);
      if (!values.link) throw new KitJsonError(`${label}: take out {link}. The app has no public address to link to yet.`);
      return values.link;
    });
  const title = fill(text.title);
  let caption = fill(text.caption);
  if (!hasCode(caption, values.code)) caption += `\n\nWhatsApp code: ${values.code}`;
  if (title.length > titleMax) throw new KitJsonError(`${label}: the title is ${title.length} characters, and ${titleMax} is the most.`);
  if (caption.length > captionMax) {
    throw new KitJsonError(`${label}: the caption is ${caption.length} characters with the code, and ${captionMax} is the most.`);
  }
  return { title, caption };
}

/** What to give an AI chat, along with a few words about the video, so it replies with JSON this file accepts. */
export function kitJsonPrompt(platforms: PostPlatform[], hasLink: boolean) {
  const shape = platforms.map((p) => `    "${p}": ${PLATFORMS[p].titleMax ? '{ "title": "", "caption": "" }' : '{ "caption": "" }'}`);
  const notes = platforms.map((p) => {
    const { captionMax, titleMax, ai, linkInText } = PLATFORMS[p];
    const limits = `caption up to ${captionMax} characters${titleMax ? `, title up to ${titleMax}` : ""}`;
    // Platforms without a title box have no "title" field to leave empty.
    return `- ${p} (${limits}${hasLink && linkInText ? ", may use {link}" : ""}): ${ai.replace(" Empty title.", "")}`;
  });
  const section = (heading: string, lines: string[]) => [heading, ...lines].join("\n");

  return [
    "Write social media text for one short video. The business is Red Thread, in India, selling digital wedding and event invitations.",
    section("WRITE LIKE A PERSON", [
      "- Sound like a small business owner talking to a family, not an advertisement.",
      "- Short sentences and everyday words. Contractions are fine.",
      '- No words like "elevate", "unleash", "unlock", "stunning", "seamless", "cherished" or "look no further".',
      '- No em dashes, no "not just X, it\'s Y", no lists of three adjectives.',
      "- At most two emoji.",
      "- English, unless I ask for another language or a platform's note says Hinglish.",
    ]),
    section("GET VIEWS", [
      "- The first line must stop the scroll: a question, a relatable moment or the occasion. Under 60 characters.",
      '- Use the words people actually search, such as the occasion, style, community and "invitation video".',
      "- One clear action per post: comment, send it to someone, or message us.",
      "- Where it fits, invite people to share it with someone who has a function coming up.",
      "- A few exact hashtags, never a long pile. Follow each platform's note below.",
      "- Write each platform differently. Never copy one caption to another.",
    ]),
    section("RULES", [
      "- Use only facts I give you. Never invent a price, discount, delivery time, review or order count.",
      "- Every caption says how to order and includes {code}, written exactly like that. The app puts in the real code.",
      "- Where people should comment a word to get a DM, write {keyword}, exactly like that.",
      hasLink
        ? "- {link} is our bio page. Use it only where a platform says it may, on its own line. It's about 60 characters long. No other links."
        : "- No links.",
    ]),
    section("PER PLATFORM", notes),
    'Also fill in "name" (what a customer would search for, up to 80 characters), "about" (what\'s in the video, up to 1500) and "offer" (a price or offer to mention, up to 200, or empty).',
    "Reply with only this JSON in one code block, filled in. Don't add or remove fields.",
    ["{", '  "name": "",', '  "about": "",', '  "offer": "",', '  "platforms": {', shape.join(",\n"), "  }", "}"].join("\n"),
    section("THE VIDEO", ["Occasion: ", "Style and colours: ", "Song or language: ", "Who it's for: ", "Price or offer (leave blank if none): "]),
  ].join("\n\n");
}
