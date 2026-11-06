import { readLocalFile, typeFromName } from "@/lib/storage";

/** Development only: files saved in .uploads/ when there's no Vercel Blob token. Production returns 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const file = await readLocalFile(path);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": typeFromName(path[path.length - 1]), "Cache-Control": "private, max-age=3600" },
  });
}
