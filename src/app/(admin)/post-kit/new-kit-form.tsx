"use client";

import { useActionState, useState } from "react";
import { createKitAction, type KitFormState } from "@/app/post-kit-actions";
import { FileUpload } from "@/components/file-upload";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { PLATFORM_ORDER, PLATFORMS } from "@/lib/post-platforms";

export function NewKitForm({ storage, aiCost }: { storage: "blob" | "local" | null; aiCost: string | null }) {
  const [state, action, pending] = useActionState<KitFormState, FormData>(createKitAction, {});
  // Kept here, not in the inputs, so nothing typed is lost if the form comes back with an error.
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [offer, setOffer] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([...PLATFORM_ORDER]);

  return (
    <form action={action} className="space-y-4">
      {storage ? (
        <FileUpload
          endpoint="/api/upload"
          mode={storage}
          kind="post"
          name="video"
          accept="video/*,image/*"
          label="Upload the video"
        />
      ) : (
        <p className="text-xs text-neutral-500">Video uploads need BLOB_READ_WRITE_TOKEN. You can still make the texts.</p>
      )}
      <Field label="Name" hint="What people would call it. Used in titles, e.g. “Royal Rajasthani Wedding Invitation”.">
        <input name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className={inputClass} />
      </Field>
      <Field
        label="What's in the video?"
        hint={
          aiCost
            ? "Occasion, style, colours, song, who it's for. AI can't watch the video, so it only knows what you write here. Add “in Hinglish” if you want that."
            : "One or two sentences customers would like to read: they go into the captions as you write them."
        }
      >
        <textarea name="about" value={about} onChange={(e) => setAbout(e.target.value)} required maxLength={1500} rows={4} className={inputClass} />
      </Field>
      <Field label="Price or offer to mention (optional)" hint="Only what's true today, e.g. “Starts at ₹299”.">
        <input name="offer" value={offer} onChange={(e) => setOffer(e.target.value)} maxLength={200} className={inputClass} />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Where will you post it?</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {PLATFORM_ORDER.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="platforms"
                value={p}
                checked={platforms.includes(p)}
                onChange={(e) => setPlatforms((now) => (e.target.checked ? [...now, p] : now.filter((x) => x !== p)))}
                className="h-4 w-4 accent-red-700"
              />
              {PLATFORMS[p].label}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button className={buttonClass} disabled={pending}>
          {pending ? "Writing the texts…" : "Make the Post Kit"}
        </button>
        <span className="text-xs text-neutral-500">
          {aiCost ? `Written by AI, about ${aiCost} each time.` : "Uses standard texts. Add ANTHROPIC_API_KEY to have AI write them."}
        </span>
      </div>
    </form>
  );
}
