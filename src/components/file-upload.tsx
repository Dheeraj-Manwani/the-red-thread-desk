"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Upload } from "lucide-react";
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
  /** How far the current file is, 0–100. Empty when the upload can't tell. */
  const [percent, setPercent] = useState<number | null>(null);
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
        onUploadProgress: ({ percentage }) => setPercent(Math.round(percentage)),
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
      setBusy(chosen.length > 1 ? `Uploading ${i + 1} of ${chosen.length}: ${original.name}` : `Uploading ${original.name}`);
      setPercent(null);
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
      <label
        aria-busy={Boolean(busy)}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-400 bg-surface px-4 py-3 text-sm font-medium transition-colors hover:border-neutral-500 hover:bg-neutral-100 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent aria-busy:cursor-progress! aria-busy:opacity-60"
      >
        <Upload className="h-4 w-4 text-neutral-500" aria-hidden />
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
      {busy && (
        <div className="space-y-1.5" role="status">
          <p className="flex justify-between gap-3 text-xs text-neutral-600">
            <span className="truncate">{busy}</span>
            {percent !== null && <span className="tabular-nums">{percent}%</span>}
          </p>
          <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-neutral-200">
            {percent === null ? (
              <span className="thread-run block h-full w-1/3 rounded-full" />
            ) : (
              <span className="thread-x block h-full rounded-full transition-[width]" style={{ width: `${percent}%` }} />
            )}
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {files.map((f) => (
            <li key={f.url} className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-green-700" aria-hidden />
              <span className="truncate">{f.name}</span>
              <span className="shrink-0 text-xs text-neutral-500">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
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
