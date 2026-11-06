import { cleanCode } from "@/lib/attribution";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

/** The code a /go link carries (?c=YT42), or BIO when it's missing or unknown. */
export async function resolveBioCode(raw: string | null | undefined) {
  const wanted = raw ? cleanCode(raw) : "";
  const found = wanted ? await db.sourceCode.findUnique({ where: { code: wanted } }) : null;
  if (found) return found;
  return db.sourceCode.upsert({
    where: { code: "BIO" },
    create: { code: "BIO", kind: "BIO", label: "Link-in-bio page" },
    update: {},
  });
}

/** The message their WhatsApp opens with. The code at the end tells us where they came from. */
export function whatsappText(code: string, design?: string) {
  const ask = design ? `I like the “${design}” design.` : "I'd like to see invite designs.";
  return `Hi Red Thread! ${ask} (Code ${code})`;
}

export function whatsappUrl(code: string, design?: string) {
  const number = env().WHATSAPP_DISPLAY_NUMBER?.replace(/\D/g, "");
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(whatsappText(code, design))}`;
}

export function siteUrl(code: string) {
  const site = env().SITE_URL;
  if (!site) return null;
  const url = new URL(site);
  url.searchParams.set("ref", code);
  return url.toString();
}

/** The public link for a code: /go?c=YT42 (BIO is the plain /go). */
export function bioLink(code: string) {
  const base = env().APP_URL.replace(/\/$/, "");
  return code === "BIO" ? `${base}/go` : `${base}/go?c=${code}`;
}
