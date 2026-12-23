"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";

export type UploadedFile = { url: string; name: string; contentType: string; size: number };

type Props = {
  /** Upload route: /api/upload (you) or /api/f/<token>/upload (customer). */
  endpoint: string;
  mode: "blob" | "local";
  kind: "photo" | "proof" | "final" | "post";
  /** Hidden input carrying the uploaded files as JSON, read by the form's server action. */
  name: string;
  accept: string;
  label: string;
  multiple?: boolean;
  maxFiles?: number;
  /** Photos from phones are often 5–10 MB: shrink them to about 2400 px before uploading. */
  shrinkImages?: boolean;
  className?: string;
};

const MAX_SIDE = 2400;

async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 1_500_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // HEIC and other formats the browser can't draw go up as they are.
  }
}

/**
 * Pick files, upload them straight away, and hand the results to the surrounding form. The form can't be sent
 * while an upload is running.
 */
export function FileUpload({ endpoint, mode, kind, name, accept, label, multiple, maxFiles = 10, shrinkImages, className }: Props) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const guard = useRef<HTMLInputElement>(null);

  useEffect(() => {
    guard.current?.setCustomValidity(busy ? "Wait for the upload to finish." : "");
  }, [busy]);

  async function send(file: File): Promise<UploadedFile> {
    if (mode === "blob") {
      const blob = await upload(`${kind}/${file.name}`, file, {
        access: "public",
        handleUploadUrl: endpoint,
        clientPayload: JSON.stringify({ kind }),
        multipart: file.size > 20 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setBusy(`Uploading ${file.name}: ${Math.round(percentage)}%`),
      });
      return { url: blob.url, name: file.name, contentType: blob.contentType, size: file.size };
    }
    const body = new FormData();
    body.set("kind", kind);
    body.set("file", file);
    const res = await fetch(endpoint, { method: "POST", body });
    const json = (await res.json()) as UploadedFile & { error?: string };
    if (!res.ok) throw new Error(json.error ?? "Upload failed");
    return json;
  }

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const room = (multiple ? maxFiles : 1) - (multiple ? files.length : 0);
    const chosen = Array.from(list).slice(0, Math.max(0, room));
    if (chosen.length < list.length) setError(`Up to ${maxFiles} files.`);
    const done: UploadedFile[] = [];
    for (const [i, original] of chosen.entries()) {
      setBusy(`Uploading ${i + 1} of ${chosen.length}…`);
      try {
        const file = shrinkImages ? await shrink(original) : original;
        done.push(await send(file));
      } catch (e) {
        setError(`${original.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setFiles((prev) => (multiple ? [...prev, ...done] : done.slice(-1)));
    setBusy(null);
  }

  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <input type="hidden" name={name} value={JSON.stringify(files)} />
      <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-dashed border-neutral-400 bg-surface px-3 py-2 text-sm hover:bg-neutral-50">
        {label}
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          disabled={Boolean(busy)}
          onChange={(e) => {
            void pick(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {/* Blocks sending the form while a file is still uploading. */}
      {/* Not readOnly: read-only inputs skip validation, and this one must fail it while busy. */}
      <input ref={guard} aria-hidden tabIndex={-1} className="sr-only" value={busy ?? "ok"} onChange={() => {}} />
      {busy && <p className="text-xs text-neutral-600">{busy}</p>}
      {error && <p className="text-xs text-accent">{error}</p>}
      {files.length > 0 && (
        <ul className="space-y-1 text-xs">
          {files.map((f) => (
            <li key={f.url} className="flex items-center gap-2">
              <span className="truncate text-neutral-700">✓ {f.name}</span>
              <span className="text-neutral-400">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
              <button
                type="button"
                onClick={() => setFiles((prev) => prev.filter((x) => x.url !== f.url))}
                className="text-neutral-500 underline hover:text-accent"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
