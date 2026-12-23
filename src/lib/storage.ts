import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { env } from "@/lib/env";

/**
 * Files: customer photos, proofs, final invites and videos to post.
 *
 * Production uses Vercel Blob (BLOB_READ_WRITE_TOKEN). Files are public but their URLs end in a long random part,
 * so only people given the link can open them. Development without a token keeps files in .uploads/ and serves
 * them from /api/files/. Production without a token refuses uploads instead of losing them.
 */
export type StorageMode = "blob" | "local";

export type StoredFile = { url: string; name: string; contentType: string; size: number };

export function storageMode(): StorageMode | null {
  if (env().BLOB_READ_WRITE_TOKEN) return "blob";
  if (process.env.NODE_ENV !== "production") return "local";
  return null;
}

export const LOCAL_DIR = path.join(process.cwd(), ".uploads");
const LOCAL_PREFIX = "/api/files/";
const BLOB_HOST = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

export const MB = 1024 * 1024;

/** What each kind of upload may be. Videos are common for invites, so proofs and finals allow large files. */
export const uploadRules = {
  photo: { folder: "photos", types: ["image/*"], maxBytes: 15 * MB },
  proof: { folder: "proofs", types: ["image/*", "video/*", "application/pdf"], maxBytes: 200 * MB },
  post: { folder: "posts", types: ["image/*", "video/*"], maxBytes: 500 * MB },
  final: { folder: "final", types: ["image/*", "video/*", "application/pdf", "application/zip"], maxBytes: 500 * MB },
} as const;
export type UploadKind = keyof typeof uploadRules;

export function allowedType(kind: UploadKind, contentType: string) {
  return uploadRules[kind].types.some((t) => (t.endsWith("/*") ? contentType.startsWith(t.slice(0, -1)) : contentType === t));
}

export function safeName(name: string) {
  const clean = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return clean || "file";
}

/** Is this URL a file we stored (not something typed into a form)? */
export function isStoredUrl(url: string) {
  return BLOB_HOST.test(url) || (url.startsWith(LOCAL_PREFIX) && !url.includes(".."));
}

/** Stored files can be relative in development; messages need a full link. */
export function absoluteUrl(url: string) {
  if (/^https?:\/\//.test(url)) return url;
  return `${env().APP_URL.replace(/\/$/, "")}${url}`;
}

export async function putFile(kind: UploadKind, name: string, body: Buffer, contentType: string): Promise<StoredFile> {
  const mode = storageMode();
  if (!mode) throw new Error("File storage isn't set up: add BLOB_READ_WRITE_TOKEN (Vercel > Storage > Blob).");
  const { folder } = uploadRules[kind];
  const file = safeName(name);
  if (mode === "blob") {
    const blob = await put(`${folder}/${file}`, body, { access: "public", addRandomSuffix: true, contentType });
    return { url: blob.url, name, contentType, size: body.length };
  }
  const stored = `${randomBytes(8).toString("hex")}-${file}`;
  await mkdir(path.join(LOCAL_DIR, folder), { recursive: true });
  await writeFile(path.join(LOCAL_DIR, folder, stored), body);
  return { url: `${LOCAL_PREFIX}${folder}/${stored}`, name, contentType, size: body.length };
}

/** Development only: reads a file stored in .uploads/. */
export async function readLocalFile(parts: string[]) {
  if (storageMode() !== "local" || parts.length !== 2 || parts.some((p) => !/^[\w.\-]+$/.test(p) || p.startsWith("."))) {
    return null;
  }
  try {
    return await readFile(path.join(LOCAL_DIR, parts[0], parts[1]));
  } catch {
    return null;
  }
}

const extTypes: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  pdf: "application/pdf",
  zip: "application/zip",
};

/** Content type from a file name or URL, for files we only know by link. */
export function typeFromName(name: string) {
  const ext = name.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  return extTypes[ext] ?? "application/octet-stream";
}

/** How a file should be shown or sent: as a picture, a video, or a document. */
export function fileKind(urlOrType: string): "image" | "video" | "document" {
  const type = /^[a-z]+\/[\w.+-]+$/.test(urlOrType) ? urlOrType : typeFromName(urlOrType);
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  return "document";
}

/** The hidden input FileUpload fills: a JSON list of files. Anything that isn't a file we stored is dropped. */
export function parseUploads(raw: FormDataEntryValue | null): StoredFile[] {
  try {
    const list = JSON.parse(String(raw ?? "[]")) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((f): f is StoredFile => typeof f?.url === "string" && isStoredUrl(f.url))
      .map((f) => ({
        url: f.url,
        name: String(f.name ?? "file").slice(0, 200),
        contentType: String(f.contentType ?? typeFromName(f.url)),
        size: Number(f.size) || 0,
      }));
  } catch {
    return [];
  }
}
