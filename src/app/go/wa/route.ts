import { resolveBioCode, whatsappUrl } from "@/lib/bio";
import { isCrawler } from "@/lib/crawler";
import { db } from "@/lib/db";

/** "Chat on WhatsApp" on the bio page: counts the tap for the code, then opens WhatsApp with the code typed in. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = await resolveBioCode(params.get("c"));
  const designId = params.get("d");
  const design = designId
    ? await db.catalogueItem.findFirst({ where: { id: designId, active: true }, select: { name: true } })
    : null;
  const target = whatsappUrl(code.code, design?.name);
  if (!target) return new Response("WhatsApp number not set up yet.", { status: 503 });
  if (!isCrawler(request)) await db.codeClick.create({ data: { codeId: code.id, target: "WHATSAPP" } });
  return Response.redirect(target, 302);
}
