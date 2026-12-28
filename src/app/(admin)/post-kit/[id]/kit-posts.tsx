"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { kitPostAction, type KitFormState } from "@/app/post-kit-actions";
import { PlatformIcon, platformGridClass, platformShortName, platformTileClass } from "@/components/platform-icon";
import { Badge, buttonClass, Card, inputClass, secondaryButtonClass } from "@/components/ui";
import type { PostPlatform } from "@/generated/prisma/client";
import { hasCode, PLATFORM_GROUPS, PLATFORMS } from "@/lib/post-platforms";

export type KitPostView = {
  id: string;
  platform: PostPlatform;
  title: string;
  caption: string;
  code: string;
  /** Changes with every save, so the fields start again from what's stored. */
  version: string;
  postedAt: string | null;
  url: string | null;
  /** Connected to the platform's own post, so its comments count too. */
  linked: boolean;
  /** For platforms with a link box. */
  link: string | null;
  people: number;
  paid: number;
};

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`${secondaryButtonClass} gap-1.5 py-1 text-xs`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 2500);
      }}
    >
      {state === "done" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Select it and press Ctrl+C" : label}</span>
    </button>
  );
}

/**
 * Opens the upload pages still to do, one group at a time so it isn't twenty tabs at once. Browsers allow one tab per
 * click until you allow pop-ups for the app.
 */
export function OpenAll({ platforms }: { platforms: PostPlatform[] }) {
  const [blocked, setBlocked] = useState(0);
  const open = (urls: string[]) => {
    let failed = 0;
    for (const url of urls) {
      // Not "noopener": that always returns null, and we couldn't tell a blocked tab from an open one.
      const tab = window.open(url, "_blank");
      if (tab) tab.opener = null;
      else failed++;
    }
    setBlocked(failed);
  };
  const groups = Object.entries(PLATFORM_GROUPS).flatMap(([group, title]) => {
    // WhatsApp Status and Channel share a page: open it once.
    const urls = [...new Set(platforms.filter((p) => PLATFORMS[p].group === group).flatMap((p) => PLATFORMS[p].uploadUrl ?? []))];
    return urls.length ? [{ group, title, urls }] : [];
  });
  const phoneOnly = platforms.filter((p) => !PLATFORMS[p].uploadUrl).map((p) => PLATFORMS[p].label);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {groups.map(({ group, title, urls }, i) => (
          <button key={group} type="button" className={`${i === 0 ? buttonClass : secondaryButtonClass} gap-2`} onClick={() => open(urls)}>
            <ExternalLink className="h-4 w-4" />
            Open {title.toLowerCase()} ({urls.length})
          </button>
        ))}
      </div>
      {phoneOnly.length > 0 && <p className="text-xs text-neutral-500">Post from your phone: {phoneOnly.join(", ")}.</p>}
      {blocked > 0 && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Your browser blocked {blocked} {blocked === 1 ? "tab" : "tabs"}. Click the pop-up icon at the end of the address
          bar, choose “Always allow”, then press the button again. Or open them one by one below.
        </p>
      )}
    </div>
  );
}

function PostedCard({ post }: { post: KitPostView }) {
  const info = PLATFORMS[post.platform];
  const [state, action, pending] = useActionState<KitFormState, FormData>(kitPostAction, {});
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <PlatformIcon platform={post.platform} />
        <h3 className="font-medium">{info.label}</h3>
        <Badge tone="amber">{post.code}</Badge>
        <Badge tone="green">Posted {post.postedAt}</Badge>
      </div>
      <p className="text-sm text-neutral-700">
        {post.people} {post.people === 1 ? "person" : "people"} sent {post.code} · {post.paid} paid{" "}
        {post.paid === 1 ? "order" : "orders"}
      </p>
      {info.channel && (
        <p className="text-xs text-neutral-500">
          {post.linked
            ? "Connected: its comments and orders show on Content too."
            : post.platform === "YOUTUBE"
              ? "Not connected yet. Undo and paste the video's link to count its comments."
              : "Not connected yet. Press “Import recent posts” on Content in a few minutes to count its comments."}
        </p>
      )}
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={post.id} />
        {post.url && (
          <a href={post.url} target="_blank" rel="noreferrer" className={`${secondaryButtonClass} gap-1.5`}>
            <ExternalLink className="h-3.5 w-3.5" /> See the post
          </a>
        )}
        <button name="intent" value="undo" disabled={pending} className="text-xs text-neutral-500 underline hover:text-accent">
          Undo “posted”
        </button>
        {state.error && <span className="text-xs text-accent">{state.error}</span>}
      </form>
    </Card>
  );
}

function DraftCard({ post, ai, note }: { post: KitPostView; ai: boolean; note?: string }) {
  const info = PLATFORMS[post.platform];
  const [state, action, pending] = useActionState<KitFormState, FormData>(kitPostAction, {});
  // What the fields hold, and which saved version they started from. A new version replaces them.
  const [fields, setFields] = useState({ version: post.version, title: post.title, caption: post.caption });
  const [url, setUrl] = useState("");
  if (fields.version !== post.version) {
    setFields({ version: post.version, title: post.title, caption: post.caption });
  }
  const { title, caption } = fields;
  const changed = title !== post.title || caption !== post.caption;

  return (
    <Card>
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={post.id} />
        <div className="flex flex-wrap items-center gap-2">
          <PlatformIcon platform={post.platform} />
          <h3 className="font-medium">{info.label}</h3>
          <Badge tone="amber">{post.code}</Badge>
          {info.uploadUrl ? (
            <a href={info.uploadUrl} target="_blank" rel="noreferrer" className={`${secondaryButtonClass} ml-auto gap-1.5 py-1 text-xs`}>
              <ExternalLink className="h-3.5 w-3.5" /> Open upload page
            </a>
          ) : (
            <span className="ml-auto text-xs text-neutral-500">Phone app</span>
          )}
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-600">
          {info.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {[info.warning, note].map(
          (text) =>
            text && (
              <p key={text} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {text}
              </p>
            ),
        )}

        {info.titleMax > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`title-${post.id}`} className="text-sm font-medium">
                Title
              </label>
              <CopyButton text={title} label="Copy title" />
            </div>
            <input
              id={`title-${post.id}`}
              name="title"
              value={title}
              maxLength={info.titleMax}
              onChange={(e) => setFields({ ...fields, title: e.target.value })}
              className={inputClass}
            />
          </div>
        )}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`caption-${post.id}`} className="text-sm font-medium">
              {info.captionLabel}
            </label>
            <CopyButton text={caption} label={`Copy ${info.captionLabel.toLowerCase()}`} />
          </div>
          <textarea
            id={`caption-${post.id}`}
            name="caption"
            value={caption}
            rows={info.captionMax <= 700 ? 5 : 8}
            maxLength={info.captionMax}
            onChange={(e) => setFields({ ...fields, caption: e.target.value })}
            className={inputClass}
          />
          <p className="flex justify-between text-xs text-neutral-500">
            <span className={hasCode(caption, post.code) ? "" : "text-accent"}>
              {hasCode(caption, post.code) ? "" : `Put ${post.code} back in, or you won't see who came from this post.`}
            </span>
            <span className="tabular-nums">
              {caption.length} / {info.captionMax}
            </span>
          </p>
        </div>
        {info.linkBox && post.link && (
          <div className="flex items-center gap-2">
            <input readOnly value={post.link} aria-label="Link to add to the post" className={`${inputClass} py-1 font-mono text-xs`} />
            <CopyButton text={post.link} label="Copy link" />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button name="intent" value="save" disabled={pending || !changed} className={secondaryButtonClass}>
            Save text
          </button>
          <button
            name="intent"
            value="redraft"
            disabled={pending}
            className={secondaryButtonClass}
            onClick={(e) => {
              if (changed && !window.confirm("This replaces the text you've edited. Carry on?")) e.preventDefault();
            }}
          >
            {ai ? "Rewrite with AI" : "Reset to standard text"}
          </button>
          {pending ? (
            <span className="text-xs text-neutral-500">Working…</span>
          ) : changed ? (
            <span className="text-xs text-neutral-500">Unsaved changes</span>
          ) : (
            state.note && <span className="text-xs text-green-700">{state.note}</span>
          )}
        </div>

        <div className="space-y-2 border-t border-neutral-100 pt-4">
          {info.hosts.length > 0 && (
            <label className="block space-y-1">
              <span className="text-sm font-medium">Link to the post</span>
              <input
                name="url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={info.linkExample}
                className={inputClass}
              />
              {info.channel && (
                <span className="block text-xs text-neutral-500">Lets the app count this post&apos;s comments and orders.</span>
              )}
            </label>
          )}
          <button name="intent" value="posted" disabled={pending} className={buttonClass}>
            I&apos;ve posted it
          </button>
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-accent">
            {state.error}
          </p>
        )}
      </form>
    </Card>
  );
}

/** The platform to do after this one: the next one not posted, going round to the start. */
function nextLeft(posts: KitPostView[], id: string) {
  const at = posts.findIndex((p) => p.id === id);
  return [...posts.slice(at + 1), ...posts.slice(0, at)].find((p) => !p.postedAt);
}

/**
 * Every platform in the kit as an icon, and one panel for the one you're on. All the panels stay mounted, so text you
 * haven't saved is still there when you come back to a platform.
 */
export function KitPosts({ posts, ai, notes }: { posts: KitPostView[]; ai: boolean; notes: Partial<Record<PostPlatform, string>> }) {
  const first = posts.find((p) => !p.postedAt) ?? posts[0];
  const [selection, setSelection] = useState({ id: first?.id, posted: Boolean(first?.postedAt), justPosted: "" });
  const panel = useRef<HTMLDivElement>(null);
  const current = posts.find((p) => p.id === selection.id) ?? first;

  // Once the open platform is marked posted, move on to the next one.
  if (current && Boolean(current.postedAt) !== selection.posted) {
    const next = current.postedAt ? nextLeft(posts, current.id) : undefined;
    setSelection({
      id: (next ?? current).id,
      posted: next ? false : Boolean(current.postedAt),
      justPosted: current.postedAt ? PLATFORMS[current.platform].label : "",
    });
  }

  useEffect(() => {
    if (selection.justPosted) panel.current?.scrollIntoView({ block: "nearest" });
  }, [selection.justPosted, selection.id]);

  if (!current) return null;
  const done = posts.filter((p) => p.postedAt);

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="space-y-2">
          <p className="flex justify-between gap-2 text-sm">
            <span className="font-medium">Pick where to post</span>
            <span className="text-neutral-500 tabular-nums">
              {done.length} of {posts.length} posted
            </span>
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
            <div className="h-full bg-green-600 transition-[width]" style={{ width: `${(done.length / posts.length) * 100}%` }} />
          </div>
        </div>
        {Object.entries(PLATFORM_GROUPS).map(([group, title]) => {
          const inGroup = posts.filter((p) => PLATFORMS[p.platform].group === group);
          if (inGroup.length === 0) return null;
          return (
            <section key={group} className="space-y-1">
              <h2 className="text-xs text-neutral-500">{title}</h2>
              <div className={platformGridClass}>
                {inGroup.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === current.id}
                    aria-label={`${PLATFORMS[p.platform].label}, ${p.postedAt ? "posted" : "not posted"}`}
                    className={`${platformTileClass} ${p.id === current.id ? "border-red-600 bg-neutral-100" : "border-transparent"}`}
                    onClick={() => {
                      setSelection({ id: p.id, posted: Boolean(p.postedAt), justPosted: "" });
                      // On a phone the panel is below the icons.
                      panel.current?.scrollIntoView({ block: "nearest" });
                    }}
                  >
                    <PlatformIcon platform={p.platform} />
                    {p.postedAt && (
                      <span className="absolute top-1 left-1/2 ml-2 rounded-full border border-green-200 bg-green-50 p-0.5 text-green-800" aria-hidden>
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span>{platformShortName(p.platform)}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </Card>

      <div ref={panel} className="scroll-mt-20 space-y-2">
        <p role="status" className="text-sm text-green-700 empty:hidden">
          {selection.justPosted && `${selection.justPosted} is marked as posted.`}
        </p>
        {posts.map((p) => (
          <div key={p.id} hidden={p.id !== current.id}>
            {p.postedAt ? <PostedCard post={p} /> : <DraftCard post={p} ai={ai} note={notes[p.platform]} />}
          </div>
        ))}
      </div>

      {done.length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-sm font-medium">Results so far</h2>
          <ul className="divide-y divide-neutral-100 text-sm">
            {done.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-2">
                <PlatformIcon platform={p.platform} className="scale-75" />
                <span className="min-w-0 flex-1">{PLATFORMS[p.platform].label}</span>
                <span className="text-right text-neutral-600 tabular-nums">
                  {p.people} {p.people === 1 ? "person" : "people"} · {p.paid} paid
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
