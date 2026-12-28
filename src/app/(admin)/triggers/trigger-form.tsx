import { AutomationEditor } from "@/app/(admin)/triggers/automation-editor";
import type { Channel, Trigger, TriggerKind } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { aiConfigured, INTENTS, intentLabels } from "@/lib/ai";
import { loadRecentMedia } from "@/lib/media";

const defaults = {
  name: "",
  active: true,
  scope: "POSTS",
  flowId: null as string | null,
  intents: [] as string[],
  mediaIds: [] as string[],
  keywords: ["link", "लिंक", "price", "kitn*", "rate", "details"],
  excludeWords: [] as string[],
  publicReplies: ["Sent you a DM {username} 💌", "Check your DMs {username}!", "Link is in your DMs {username} ✨"],
  dmText: "Hi! Thanks for your comment on Red Thread. Tap below and we'll send you the link.",
  dmButtonText: "Send me the link",
  followGate: true,
  followPromptText: "Follow us first, then tap the button below and the link is yours.",
  followButtonText: "I've followed",
  linkUrl: "",
  linkMessage: "Here's your link:",
  oncePerPerson: true,
  priority: 0,
  autoReply: false,
};

const youtubeDefaults = {
  ...defaults,
  scope: "ALL_POSTS",
  keywords: ["price", "kitn*", "rate", "cost", "details", "order", "link"],
  publicReplies: [
    "Thank you {username}! 💌 Prices and samples on WhatsApp: tap the link on our channel page and send code {code}.",
    "Thanks {username}! Message us on WhatsApp with code {code} (link on our channel page) for prices and designs.",
    "So glad you like it {username}! WhatsApp us code {code} from the link on our channel page and we'll share prices.",
  ],
  dmText: "",
  followGate: false,
};

const storyDefaults = {
  ...defaults,
  scope: "ALL_POSTS",
  keywords: [] as string[],
  publicReplies: [] as string[],
  dmText: "Thanks for replying to our story! 💌",
};

/** Loads what the form needs: your posts, your flows and the values to start from. */
export async function TriggerForm({
  trigger,
  channel,
  kind,
}: {
  trigger?: Trigger;
  channel: Channel;
  kind: TriggerKind;
}) {
  const isDm = kind === "DM_KEYWORD";
  // Story replies and DM keywords work the same way: a message, no posts to pick.
  const isStory = kind === "STORY_REPLY" || isDm;
  const initial =
    trigger ??
    (channel === "YOUTUBE"
      ? youtubeDefaults
      : isDm
        ? {
            ...storyDefaults,
            dmText: "Thanks for your message! 💌",
            keywords: ["price", "kitn*", "rate"],
          }
        : isStory
          ? storyDefaults
          : defaults);
  const [{ items: media, error }, flows] = await Promise.all([
    isStory ? { items: [], error: null } : loadRecentMedia(channel),
    db.flow.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <AutomationEditor
      initial={initial}
      channel={channel}
      kind={kind}
      media={media}
      mediaError={error}
      flows={flows}
      intentOptions={INTENTS.filter((i) => i !== "human" && i !== "other").map((i) => ({ value: i, label: intentLabels[i] }))}
      ai={aiConfigured()}
    />
  );
}
