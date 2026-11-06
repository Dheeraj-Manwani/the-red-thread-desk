import { resolveBioCode, siteUrl } from "@/lib/bio";
import { isCrawler } from "@/lib/crawler";
import { db } from "@/lib/db";

/** "See all designs" on the bio page: counts the tap, then opens the Red Thread site with ?ref=<code>. */
export async function GET(request: Request) {
  const code = await resolveBioCode(new URL(request.url).searchParams.get("c"));
  const target = siteUrl(code.code);
  if (!target) return new Response("Site link not set up yet.", { status: 503 });
  if (!isCrawler(request)) await db.codeClick.create({ data: { codeId: code.id, target: "SITE" } });
  return Response.redirect(target, 302);
}
