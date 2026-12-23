"use client";

import { useActionState, useState } from "react";
import { addSocial, type SocialFormState } from "@/app/social-actions";
import { SocialIcon } from "@/components/social-icon";
import { buttonClass, inputClass } from "@/components/ui";
import { parseSocial, platforms } from "@/lib/socials";

/** Paste a link; shows which platform it was recognised as before you add it. */
export function SocialForm() {
  const [url, setUrl] = useState("");
  const [state, action, pending] = useActionState<SocialFormState & { url?: string }, FormData>(async (prev, form) => {
    const next = await addSocial(prev, form);
    if (!next.error) setUrl("");
    return { ...next, url: String(form.get("url") ?? "") };
  }, {});
  const parsed = url.trim() ? parseSocial(url) : null;
  // An error belongs to the link that was sent; it goes away as soon as you edit it.
  const error = !pending && state.url === url ? state.error : undefined;

  return (
    <form action={action} className="space-y-1.5">
      <div className="flex gap-2">
        <input
          name="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Paste a link, e.g. instagram.com/yourname"
          aria-label="Link to your social profile"
          aria-describedby="social-status"
          className={inputClass}
        />
        <button className={`${buttonClass} shrink-0`} disabled={pending || !url.trim()}>
          {pending ? "Adding…" : "Add link"}
        </button>
      </div>
      <p id="social-status" role="status" className="flex min-h-5 items-center gap-1.5 text-xs text-neutral-500">
        {error ? (
          <span className="text-accent">{error}</span>
        ) : parsed?.ok ? (
          <>
            <SocialIcon platform={parsed.link.platform} className="h-3.5 w-3.5" />
            {platforms[parsed.link.platform].label} · {parsed.link.handle}
          </>
        ) : (
          !url && state.added
        )}
      </p>
    </form>
  );
}
