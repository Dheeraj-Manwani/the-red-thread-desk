"use client";

import { useActionState, useState } from "react";
import { Check } from "lucide-react";
import { createKitAction, type KitFormState } from "@/app/post-kit-actions";
import { FileUpload } from "@/components/file-upload";
import { PlatformIcon, platformGridClass, platformShortName, platformTileClass } from "@/components/platform-icon";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { DEFAULT_PLATFORMS, PLATFORM_GROUPS, PLATFORM_ORDER, PLATFORMS } from "@/lib/post-platforms";

export function NewKitForm({ storage, aiCost }: { storage: "blob" | "local" | null; aiCost: string | null }) {
  const [state, action, pending] = useActionState<KitFormState, FormData>(createKitAction, {});
  // Kept here, not in the inputs, so nothing typed is lost if the form comes back with an error.
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [offer, setOffer] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(DEFAULT_PLATFORMS);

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
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Where will you post it?</legend>
        <div className="flex gap-3 text-xs">
          <button type="button" className="text-accent-strong hover:underline" onClick={() => setPlatforms(DEFAULT_PLATFORMS)}>
            Tick all
          </button>
          <button type="button" className="text-accent-strong hover:underline" onClick={() => setPlatforms([])}>
            Untick all
          </button>
          <span className="text-neutral-500">{platforms.length} ticked</span>
        </div>
        {Object.entries(PLATFORM_GROUPS).map(([group, title]) => (
          <div key={group} className="space-y-1.5">
            <p className="text-xs text-neutral-500">{title}</p>
            <div className={platformGridClass}>
              {PLATFORM_ORDER.filter((p) => PLATFORMS[p].group === group).map((p) => {
                const on = platforms.includes(p);
                return (
                  <label
                    key={p}
                    title={PLATFORMS[p].label}
                    className={`${platformTileClass} cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-red-500/40 ${on ? "border-red-600" : "border-transparent text-neutral-500"}`}
                  >
                    <input
                      type="checkbox"
                      name="platforms"
                      value={p}
                      checked={on}
                      onChange={(e) => setPlatforms((now) => (e.target.checked ? [...now, p] : now.filter((x) => x !== p)))}
                      aria-label={PLATFORMS[p].label}
                      className="sr-only"
                    />
                    <PlatformIcon platform={p} className={on ? "" : "opacity-35 grayscale"} />
                    {on && (
                      <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-red-700 p-0.5 text-white" aria-hidden>
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span aria-hidden>{platformShortName(p)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        {PLATFORM_ORDER.filter((p) => platforms.includes(p) && PLATFORMS[p].warning).map((p) => (
          <p key={p} className="text-xs text-amber-900">
            {PLATFORMS[p].warning}
          </p>
        ))}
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
