import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { allowedType, putFile, storageMode, uploadRules, type UploadKind } from "@/lib/storage";

/**
 * Shared by the upload routes. Two shapes of request:
 *  - Vercel Blob (production): JSON from `upload()` in the browser asking for a short-lived token; the file then
 *    goes straight from the browser to Blob, so big videos never pass through our server (Vercel caps requests
 *    at 4.5 MB).
 *  - Local (development): the file itself as multipart form data, saved to .uploads/.
 * `kinds` lists what this route accepts; the caller has already checked who is asking.
 */
export async function uploadResponse(request: Request, kinds: UploadKind[]) {
  const mode = storageMode();
  if (!mode) return Response.json({ error: "File storage isn't set up (BLOB_READ_WRITE_TOKEN)." }, { status: 503 });

  if (mode === "blob") {
    const body = (await request.json()) as HandleUploadBody;
    try {
      const result = await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async (_pathname, clientPayload) => {
          const kind = (JSON.parse(clientPayload ?? "{}") as { kind?: UploadKind }).kind;
          if (!kind || !kinds.includes(kind)) throw new Error("This upload isn't allowed here.");
          const rule = uploadRules[kind];
          return { allowedContentTypes: [...rule.types], maximumSizeInBytes: rule.maxBytes, addRandomSuffix: true };
        },
      });
      return Response.json(result);
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "Upload refused" }, { status: 400 });
    }
  }

  const form = await request.formData();
  const kind = String(form.get("kind")) as UploadKind;
  const file = form.get("file");
  if (!kinds.includes(kind) || !(file instanceof File)) return Response.json({ error: "Bad upload" }, { status: 400 });
  const rule = uploadRules[kind];
  const type = file.type || "application/octet-stream";
  if (!allowedType(kind, type)) return Response.json({ error: `${file.name}: this kind of file isn't allowed.` }, { status: 400 });
  if (file.size > rule.maxBytes) {
    return Response.json({ error: `${file.name} is over ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` }, { status: 400 });
  }
  const stored = await putFile(kind, file.name, Buffer.from(await file.arrayBuffer()), type);
  return Response.json(stored);
}
