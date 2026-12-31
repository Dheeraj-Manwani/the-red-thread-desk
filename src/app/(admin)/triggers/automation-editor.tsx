"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { saveTrigger } from "@/app/actions";
import { buttonClass, Card, Field, inputClass, Notice } from "@/components/ui";
import type { Channel, TriggerKind } from "@/generated/prisma/client";
import { isCatchAll } from "@/lib/engine/triggers";
import { lines, list } from "@/lib/matching";
import type { MediaItem } from "@/lib/media";
import { ActionForm, SubmitButton } from "@/components/pending";

/** Everything the form starts with: a saved automation, or the defaults for its type. */
export type AutomationValues = {
  id?: string;
  name: string;
  active: boolean;
  scope: string;
  flowId: string | null;
  intents: string[];
  mediaIds: string[];
  keywords: string[];
  excludeWords: string[];
  publicReplies: string[];
  dmText: string;
  dmButtonText: string;
  followGate: boolean;
  followPromptText: string;
  followButtonText: string;
  linkUrl: string;
  linkMessage: string;
  oncePerPerson: boolean;
  priority: number;
  autoReply: boolean;
};

type Props = {
  initial: AutomationValues;
  channel: Channel;
  kind: TriggerKind;
  media: MediaItem[];
  mediaError: string | null;
  flows: { id: string; name: string }[];
  intentOptions: { value: string; label: string }[];
  ai: boolean;
};

/**
 * The page is kept in memory after you leave it, so once an automation is saved the form starts afresh for the next
 * one. A half-filled form you haven't saved stays as you left it.
 */
export function AutomationEditor(props: Props) {
  const [round, setRound] = useState(0);
  const saved = useRef(false);
  useLayoutEffect(
    () => () => {
      if (saved.current) {
        saved.current = false;
        setRound((r) => r + 1);
      }
    },
    [],
  );
  return <Editor key={round} {...props} onSave={(sent) => (saved.current = sent)} />;
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <Card className="space-y-4">
      <h2 className="flex items-center gap-3 text-lg leading-snug font-semibold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-kumkum text-sm text-white tabular-nums" aria-hidden>
          {number}
        </span>
        {title}
      </h2>
      {children}
    </Card>
  );
}

/** A choice shown as a card you can tap. */
function Choice({ name, value, checked, onChange, title, hint }: { name: string; value: string; checked: boolean; onChange: () => void; title: string; hint: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-2 rounded-lg border-2 px-3 py-2 text-sm has-focus-visible:ring-3 has-focus-visible:ring-red-500/40 ${checked ? "border-kumkum bg-neutral-100" : "border-neutral-200"}`}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  );
}

function Bubble({ mine, children }: { mine?: boolean; children: ReactNode }) {
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <p
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs whitespace-pre-wrap break-words ${mine ? "rounded-br-sm bg-green-100" : "rounded-bl-sm border border-neutral-300 bg-surface"}`}
      >
        {children}
      </p>
    </div>
  );
}

const TapButton = ({ children }: { children: ReactNode }) => (
  <div className="flex justify-end">
    <span className="rounded-lg border border-neutral-400 px-3 py-1 text-xs font-medium">{children}</span>
  </div>
);

const Caption = ({ children }: { children: ReactNode }) => <p className="text-center text-xs text-neutral-500">{children}</p>;

function Editor({ initial, channel, kind, media, mediaError, flows, intentOptions, ai, onSave }: Props & { onSave: (sent: boolean) => void }) {
  const isDm = kind === "DM_KEYWORD";
  const isStory = kind === "STORY_REPLY";
  const isComment = kind === "COMMENT";
  const isYouTube = channel === "YOUTUBE";
  const isInstagram = channel === "INSTAGRAM";
  const thing = isDm ? "message" : isStory ? "story reply" : "comment";
  const video = isYouTube ? "video" : "post";

  const knownIds = new Set(media.map((m) => m.id));
  const [scope, setScope] = useState(initial.scope);
  const [picked, setPicked] = useState(() => initial.mediaIds.filter((id) => knownIds.has(id)));
  const [extraIds, setExtraIds] = useState(() => initial.mediaIds.filter((id) => !knownIds.has(id)).join("\n"));
  // A saved automation with no words and no intents is a catch-all. New ones start with it off.
  const [catchAll, setCatchAll] = useState(() => Boolean(initial.id) && isCatchAll(initial));
  const [keywords, setKeywords] = useState(initial.keywords);
  const [word, setWord] = useState("");
  const [intents, setIntents] = useState(initial.intents);
  const [publicReplies, setPublicReplies] = useState(initial.publicReplies.join("\n"));
  const [flowId, setFlowId] = useState(initial.flowId ?? "");
  const [dmText, setDmText] = useState(initial.dmText);
  const [dmButtonText, setDmButtonText] = useState(initial.dmButtonText);
  const [followGate, setFollowGate] = useState(initial.followGate);
  const [followPromptText, setFollowPromptText] = useState(initial.followPromptText);
  const [followButtonText, setFollowButtonText] = useState(initial.followButtonText);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl);
  const [linkMessage, setLinkMessage] = useState(initial.linkMessage);
  const [problem, setProblem] = useState("");

  const flow = flows.find((f) => f.id === flowId);
  // A word typed but not yet added still counts.
  const allKeywords = [...new Set([...keywords, ...list(word)])];
  // A catch-all reply to a DM or story can be just a message.
  const linkOptional = catchAll && !isComment;
  const noLink = linkOptional && !linkUrl.trim();

  function addWord() {
    setKeywords(allKeywords);
    setWord("");
  }
  function onWordKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addWord();
    }
  }

  // The same rules the server checks, said here so a mistake doesn't end on an error page.
  function findProblem() {
    const chosen = picked.length + list(extraIds).length;
    if (isComment && scope === "POSTS" && chosen === 0) return `Step 1: pick at least one ${video}, or choose all ${video}s.`;
    if (!catchAll && allKeywords.length === 0 && intents.length === 0) return `Step ${wordsStep}: add at least one word, or turn on Catch all.`;
    if (isYouTube && lines(publicReplies).length === 0) return "Write at least one reply to post on YouTube.";
    return "";
  }
  function onSubmit(event: FormEvent) {
    const found = findProblem();
    setProblem(found);
    if (found) event.preventDefault();
    else onSave(true);
  }

  // What the preview shows.
  const keyword = allKeywords.find((k) => !k.includes("*")) ?? allKeywords[0]?.replaceAll("*", "") ?? "price";
  const sample = catchAll ? "Lovely work!" : `${keyword}?`;
  const name = isInstagram ? "@priya" : "Priya";
  const reply = (lines(publicReplies)[0] ?? "").replaceAll("{username}", name).replaceAll("{code}", "YT7");
  const askToFollow = isInstagram && followGate;

  // Story replies and DMs have no posts to pick, so their two steps are numbered from 1.
  const wordsStep = isComment ? 2 : 1;
  const advancedOpen = initial.excludeWords.length > 0 || initial.priority !== 0 || initial.mediaIds.some((id) => !knownIds.has(id));

  return (
    <ActionForm action={saveTrigger} onSubmit={onSubmit} onFail={() => onSave(false)} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="keywords" value={catchAll ? "" : allKeywords.join("\n")} />

      <div className="min-w-0 space-y-4">
        {isComment && (
          <Step number={1} title={isYouTube ? "Which videos?" : "Which posts?"}>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
              <Choice name="scope" value="POSTS" checked={scope === "POSTS"} onChange={() => setScope("POSTS")} title={`Chosen ${video}s`} hint="You tick them below." />
              <Choice name="scope" value="ALL_POSTS" checked={scope === "ALL_POSTS"} onChange={() => setScope("ALL_POSTS")} title={`All ${video}s`} hint="Old and new ones." />
              <Choice name="scope" value="DEFAULT" checked={scope === "DEFAULT"} onChange={() => setScope("DEFAULT")} title="All the others" hint={`${video === "video" ? "Videos" : "Posts"} with no automation of their own.`} />
            </div>
            {/* Hidden, not removed: the ticks are kept if you change your mind. */}
            <div hidden={scope !== "POSTS"} className="space-y-2">
              {mediaError && (
                <Notice tone="warning">
                  Couldn&apos;t load your {video}s: {mediaError}
                </Notice>
              )}
              {media.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {media.map((m) => {
                    const on = picked.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        title={m.caption}
                        className={`relative block cursor-pointer overflow-hidden rounded-lg border-2 text-xs has-focus-visible:ring-3 has-focus-visible:ring-red-500/40 ${on ? "border-kumkum" : "border-transparent"}`}
                      >
                        <input
                          type="checkbox"
                          name="mediaIds"
                          value={m.id}
                          checked={on}
                          onChange={(e) => setPicked((now) => (e.target.checked ? [...now, m.id] : now.filter((id) => id !== m.id)))}
                          aria-label={`${m.label}, ${m.date}: ${m.caption?.slice(0, 60) ?? "no caption"}`}
                          className="sr-only"
                        />
                        {m.thumbnail ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.thumbnail} alt="" className="aspect-square w-full object-cover" />
                        ) : (
                          <span className="block aspect-square w-full overflow-hidden bg-neutral-100 p-2 text-neutral-600">
                            {m.caption?.slice(0, 80) ?? "Text post"}
                          </span>
                        )}
                        <span className="block truncate px-1 py-0.5 text-neutral-500">
                          {m.label}, {m.date}
                        </span>
                        {on && (
                          <span className="absolute top-1 right-1 rounded-full bg-kumkum p-0.5 text-white" aria-hidden>
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
              <p className="text-xs text-neutral-500">
                {media.length
                  ? `${picked.length} ticked. An older ${video} that isn't here can be added under More options.`
                  : !mediaError && `No ${video}s found yet. Choose “All ${video}s”, or add one by ID under More options.`}
              </p>
            </div>
          </Step>
        )}

        <Step
          number={wordsStep}
          title={
            catchAll
              ? `Which ${isStory ? "story replies" : `${thing}s`}?`
              : isDm
                ? "What words should it answer?"
                : isStory
                  ? "What words in a story reply?"
                  : "What words do people comment?"
          }
        >
          <label className="flex cursor-pointer items-start justify-between gap-3">
            <span>
              <span className="block text-sm font-medium">Answer everything (catch all)</span>
              <span id="catch-all-hint" className="block text-xs text-neutral-500">
                {isDm
                  ? "Answer any message that no other automation, AI intent or ongoing conversation took."
                  : isStory
                    ? "Answer every text reply that no other story automation took. Emoji-only reactions are skipped."
                    : `Answer every ${thing} that no keyword automation took.`}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              name="catchAll"
              checked={catchAll}
              onChange={(e) => setCatchAll(e.target.checked)}
              aria-label="Answer everything (catch all)"
              aria-describedby="catch-all-hint"
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-neutral-300 transition-colors peer-checked:bg-green-700 peer-focus-visible:ring-3 peer-focus-visible:ring-red-500/40 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
            />
          </label>
          {catchAll ? (
            (isDm || isStory || isYouTube) && (
              <Notice tone="warning">
                {isYouTube
                  ? "Every new comment gets a reply, complaints included. Keep your review on, and list words to skip under More options."
                  : "This also answers messages meant for you, like complaints or “congrats!”. List words to skip under More options."}
              </Notice>
            )
          ) : (
            <>
            <div className="space-y-2">
              {keywords.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {keywords.map((k) => (
                    <li key={k}>
                      <button
                        type="button"
                        onClick={() => setKeywords((now) => now.filter((x) => x !== k))}
                        aria-label={`Remove ${k}`}
                        className="flex items-center gap-1 rounded-md border border-neutral-300 bg-neutral-100 py-1 pr-2 pl-3 text-sm hover:border-red-500"
                      >
                        {k} <X className="h-3.5 w-3.5 text-neutral-500" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <input
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  onKeyDown={onWordKey}
                  onBlur={addWord}
                  aria-label="Add a word"
                  aria-describedby="words-hint"
                  placeholder="Type a word and press Enter"
                  className={inputClass}
                />
              </div>
              <p id="words-hint" className="text-xs text-neutral-500">
                English, Hindi or Hinglish. kitn* also catches kitna, kitne and kitni.
              </p>
            </div>
            {(isDm || isYouTube) && (
              <fieldset className="space-y-1 text-sm">
                <legend className="font-medium">Also answer when the AI reads it as</legend>
                <div className="flex flex-wrap gap-3">
                  {intentOptions.map((i) => (
                    <label key={i.value} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        name="intents"
                        value={i.value}
                        checked={intents.includes(i.value)}
                        onChange={(e) => setIntents((now) => (e.target.checked ? [...now, i.value] : now.filter((x) => x !== i.value)))}
                      />
                      {i.label}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-neutral-500">
                  {ai ? "Used only when no word matched. Each check costs a little AI money." : "AI is off, so these do nothing for now. See Settings."}
                </p>
              </fieldset>
            )}
            </>
          )}
        </Step>

        <Step number={wordsStep + 1} title="What do they get back?">
          {isComment && (
            <Field
              label={isYouTube ? "Replies posted under their comment" : "Reply posted under their comment (optional)"}
              hint={
                isYouTube
                  ? "One per line; one is picked at random. {username} is their name, {code} the Short's code. Links in Shorts comments usually can't be tapped, so send people to your channel page."
                  : `One per line; one is picked at random, so replies don't look copied. {username} becomes ${isInstagram ? "@their_handle" : "their name"}.`
              }
            >
              <textarea name="publicReplies" rows={3} value={publicReplies} onChange={(e) => setPublicReplies(e.target.value)} className={inputClass} />
            </Field>
          )}
          {isYouTube ? (
            <>
              <input type="hidden" name="linkMessage" value={initial.linkMessage} />
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="autoReply" defaultChecked={initial.autoReply} className="mt-1" />
                <span>
                  Send replies when I press Refresh, without checking them
                  <span className="block text-xs text-neutral-500">
                    Off: replies wait on the YouTube screen until you send them.
                  </span>
                </span>
              </label>
            </>
          ) : (
            <>
              {flows.length > 0 ? (
                <Field label="How to answer" hint="A flow is a longer conversation you build on the Flows screen.">
                  <select name="flowId" value={flowId} onChange={(e) => setFlowId(e.target.value)} className={inputClass}>
                    <option value="">A message, then a link</option>
                    {flows.map((f) => (
                      <option key={f.id} value={f.id}>
                        Flow: {f.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <input type="hidden" name="flowId" value="" />
              )}
              <Field label="Private message" hint={flow ? "Used only if the flow would otherwise start without a message." : undefined}>
                <textarea name="dmText" rows={3} required={!flow} maxLength={1000} value={dmText} onChange={(e) => setDmText(e.target.value)} className={inputClass} />
              </Field>
              <div hidden={Boolean(flow)} className="space-y-4">
                {isComment && (
                  <Field label="Button under the message" hint="They tap it to get the link. 20 characters at most.">
                    <input name="dmButtonText" maxLength={20} required={!flow} value={dmButtonText} onChange={(e) => setDmButtonText(e.target.value)} className={inputClass} />
                  </Field>
                )}
                <Field
                  label={linkOptional ? "Link to send (optional)" : "Link to send"}
                  hint={linkOptional ? "Leave empty to send only the message." : "Sent as a short tracked link, so you can see who tapped it."}
                >
                  <input name="linkUrl" type="url" required={!flow && !linkOptional} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" className={inputClass} />
                </Field>
                {/* Hidden, not removed: the words are kept if you add a link. */}
                <div hidden={noLink}>
                  <Field label="Words before the link">
                    <textarea name="linkMessage" rows={2} required={!flow && !noLink} maxLength={900} value={linkMessage} onChange={(e) => setLinkMessage(e.target.value)} className={inputClass} />
                  </Field>
                </div>
                {noLink ? null : isInstagram ? (
                  <div className="space-y-3 rounded-lg border border-neutral-200 p-3">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input type="checkbox" name="followGate" checked={followGate} onChange={(e) => setFollowGate(e.target.checked)} />
                      Ask them to follow you first
                    </label>
                    <div hidden={!followGate} className="grid gap-3 sm:grid-cols-2">
                      <Field label="If they don't follow you">
                        <textarea name="followPromptText" rows={2} required={!flow && followGate} value={followPromptText} onChange={(e) => setFollowPromptText(e.target.value)} className={inputClass} />
                      </Field>
                      <Field label="Button to check again" hint="20 characters at most.">
                        <input name="followButtonText" maxLength={20} required={!flow && followGate} value={followButtonText} onChange={(e) => setFollowButtonText(e.target.value)} className={inputClass} />
                      </Field>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">Facebook can&apos;t check who follows you, so everyone gets the link.</p>
                )}
              </div>
            </>
          )}
        </Step>

        <details open={advancedOpen} className="rounded-xl border border-neutral-200 bg-surface p-4 sm:p-5">
          <summary className="cursor-pointer text-base font-semibold">More options</summary>
          <div className="mt-4 space-y-4">
            {!isComment && catchAll && <input type="hidden" name="scope" value="DEFAULT" />}
            {!isComment && !catchAll && (
              <Field label="When to use this one">
                <select name="scope" value={scope} onChange={(e) => setScope(e.target.value)} className={inputClass}>
                  <option value="ALL_POSTS">{isDm ? "Every message that matches" : "Every story that matches"}</option>
                  <option value="DEFAULT">Only when no other automation matched</option>
                </select>
              </Field>
            )}
            {!isStory && isComment && (
              <Field
                label={isYouTube ? "Other video IDs" : "Older posts, by ID"}
                hint={isYouTube ? "The part after /shorts/ or v= in the link. One per line." : "One per line. Only needed for posts not shown in step 1."}
              >
                <textarea name="extraMediaIds" rows={2} value={extraIds} onChange={(e) => setExtraIds(e.target.value)} className={inputClass} />
              </Field>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="oncePerPerson" defaultChecked={initial.oncePerPerson} />
              Answer each person only once per {isDm ? "automation" : isStory ? "story" : video}
            </label>
            <Field label={`Ignore ${thing === "story reply" ? "story replies" : `${thing}s`} containing`} hint="Words, one per line.">
              <textarea name="excludeWords" rows={2} defaultValue={initial.excludeWords.join("\n")} className={inputClass} />
            </Field>
            {!catchAll && (
              <Field label="Priority" hint="Only matters when two automations match the same thing: the higher number wins.">
                <input name="priority" type="number" min={-100} max={100} defaultValue={initial.priority} className={`${inputClass} w-28!`} />
              </Field>
            )}
          </div>
        </details>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6">
        <Card className="space-y-2 bg-neutral-50">
          <h2 className="text-lg leading-snug font-semibold">What they&apos;ll see</h2>
          {isComment ? (
            <>
              <Caption>Comment on your {video}</Caption>
              <Bubble>priya: {sample}</Bubble>
              {reply && <Bubble mine>{reply}</Bubble>}
            </>
          ) : (
            <>
              <Caption>{isStory ? "Reply to your story" : "Message to you"}</Caption>
              <Bubble>{sample}</Bubble>
            </>
          )}
          {!isYouTube && (
            <>
              {isComment && <Caption>Private message</Caption>}
              {dmText.trim() && <Bubble mine>{dmText}</Bubble>}
              {flow ? (
                <Caption>Then the flow “{flow.name}” takes over.</Caption>
              ) : (
                <>
                  {isComment && (
                    <>
                      <TapButton>{dmButtonText || "…"}</TapButton>
                      <Caption>They tap the button</Caption>
                    </>
                  )}
                  {askToFollow && !noLink && (
                    <>
                      <Caption>Only if they don&apos;t follow you</Caption>
                      <Bubble mine>{followPromptText}</Bubble>
                      <TapButton>{followButtonText || "…"}</TapButton>
                      <Caption>Once they follow</Caption>
                    </>
                  )}
                  {!noLink && (
                    <Bubble mine>
                      {linkMessage}
                      {"\n\n"}
                      <span className="underline">{linkUrl ? "(your link, shortened)" : "(add a link)"}</span>
                    </Bubble>
                  )}
                </>
              )}
            </>
          )}
        </Card>
      </aside>

      <Card className="space-y-4 lg:col-start-1">
        <Field label="Name this automation" hint="Only you see it.">
          <input
            name="name"
            defaultValue={initial.name}
            required
            className={inputClass}
            placeholder={isStory ? "Story replies – Diwali offer" : isDm ? "Price questions" : isYouTube ? "Shorts – price questions" : "Wedding reel – Nov"}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={initial.active} />
          Turn it on
        </label>
        {problem && (
          <div role="alert">
            <Notice tone="error">{problem}</Notice>
          </div>
        )}
        <SubmitButton className={buttonClass}>Save automation</SubmitButton>
      </Card>
    </ActionForm>
  );
}
