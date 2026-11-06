/** Lowercase, Unicode-normalise, drop punctuation and emoji, collapse spaces. Keeps Devanagari marks. */
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s*]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesOne(tokens: string[], joined: string, raw: string): boolean {
  const keyword = normalize(raw);
  if (!keyword) return false;
  if (keyword.includes(" ")) return ` ${joined} `.includes(` ${keyword} `);
  if (keyword.endsWith("*")) {
    const prefix = keyword.slice(0, -1);
    return prefix.length > 0 && tokens.some((t) => t.startsWith(prefix));
  }
  return tokens.includes(keyword);
}

/**
 * Whole-word match against a keyword list. Phrases ("send link") match as phrases,
 * "kitn*" matches kitna/kitne/kitni. An empty list matches any text.
 */
export function matchesKeywords(text: string, keywords: string[]): boolean {
  const list = keywords.filter((k) => k.trim());
  if (list.length === 0) return true;
  const joined = normalize(text).replace(/\*/g, "");
  const tokens = joined.split(" ").filter(Boolean);
  return list.some((k) => matchesOne(tokens, joined, k));
}

export function containsAny(text: string, words: string[]): boolean {
  const list = words.filter((w) => w.trim());
  if (list.length === 0) return false;
  return matchesKeywords(text, list);
}

/** Splits a textarea into trimmed, non-empty lines. */
export function lines(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Like lines(), but commas also separate items. For keywords and IDs. */
export function list(value: FormDataEntryValue | null): string[] {
  return lines(value).flatMap((l) => l.split(",").map((p) => p.trim()).filter(Boolean));
}

/** Asking for a person anywhere in a message. */
const HANDOFF_PHRASES = [
  "real person",
  "talk to someone",
  "speak to someone",
  "talk to a human",
  "speak to a human",
  "talk to human",
  "human agent",
  "live agent",
  "customer care",
  "call me",
  "baat karni hai",
  "baat karna hai",
  "baat karni h",
  "बात करनी है",
];
/** On their own, these only count when the whole message is a short request ("human", "agent please"). */
const HANDOFF_WORDS = new Set(["human", "agent", "insaan", "person", "someone"]);
/** Words that may surround them in such a request ("i want to talk to an agent", "human pls"). */
const REQUEST_FILLER = new Set([
  "a", "an", "the", "to", "with", "i", "me", "my", "want", "need", "would", "like", "can", "could", "you",
  "please", "pls", "plz", "kindly", "talk", "speak", "chat", "connect", "get", "real", "live", "some",
  "hi", "hello", "hey", "sir", "madam", "mam", "maam", "bhai", "ji", "se", "kisi", "chahiye", "hai", "ho", "do",
]);

/**
 * True when the person is asking for a real person. Phrases count anywhere; a lone word like "agent"
 * counts only when every other word is part of the request, so "my travel agent will pay" or
 * "is this made by a human?" don't hand off.
 */
export function wantsPerson(text: string): boolean {
  if (matchesKeywords(text, HANDOFF_PHRASES)) return true;
  const tokens = normalize(text).split(" ").filter(Boolean);
  if (tokens.length === 0 || tokens.length > 10) return false;
  return tokens.some((t) => HANDOFF_WORDS.has(t)) && tokens.every((t) => HANDOFF_WORDS.has(t) || REQUEST_FILLER.has(t));
}
