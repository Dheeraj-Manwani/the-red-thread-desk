import type { Channel } from "@/generated/prisma/client";
import { getAccount } from "@/lib/account";
import { db } from "@/lib/db";
import { findBySender } from "@/lib/engine/contacts";
import { facebook } from "@/lib/facebook";
import { GraphApiError, type CarouselCard, type IceBreakerAction, type QuickReply, type SendResult } from "@/lib/graph";
import { recordMessage } from "@/lib/inbox";
import { instagram } from "@/lib/instagram";
import { fileKind } from "@/lib/storage";
import { carouselAsList, interactiveBody, whatsapp } from "@/lib/whatsapp";

export const channelLabel = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  WHATSAPP: "WhatsApp",
  YOUTUBE: "YouTube",
} as const satisfies Record<Channel, string>;

export type SendSource = "BOT" | "ADMIN";

/** "link": send the caption and the link as text (files WhatsApp won't take, or links to other sites). */
export type FileSendKind = "image" | "video" | "document" | "link";

/** WhatsApp's limits: images 5 MB, videos 16 MB, documents 100 MB. Bigger files go as a link. */
export function fileSendKind(url: string, size: number | null | undefined): FileSendKind {
  const kind = fileKind(url);
  if (size == null) return kind;
  if (size > 100 * 1024 * 1024) return "link";
  if (kind === "image" && size > 5 * 1024 * 1024) return "document";
  if (kind === "video" && size > 16 * 1024 * 1024) return "document";
  return kind;
}

/** What the engine needs from a channel. Instagram and Facebook Messenger share the Send API shape. */
export type ChannelClient = {
  channel: Channel;
  /** Our own IG user ID or Page ID. */
  externalId: string;
  username: string | null;
  /** Can we check whether someone follows us? Instagram only. */
  canCheckFollow: boolean;
  /** Returns the person's DM ID (IGSID / PSID) when the API reports it. */
  privateReply(commentId: string, text: string, quickReplies?: QuickReply[]): Promise<{ recipientId?: string }>;
  sendMessage(recipientId: string, text: string, quickReplies?: QuickReply[], source?: SendSource): Promise<void>;
  sendCarousel(recipientId: string, cards: CarouselCard[]): Promise<void>;
  /**
   * A file by public link. WhatsApp sends the file itself (up to 16 MB for videos, 100 MB for documents);
   * Instagram and Messenger get the caption with the link.
   */
  sendFile(recipientId: string, url: string, caption: string, opts?: { as?: FileSendKind; source?: SendSource }): Promise<void>;
  replyToComment(commentId: string, text: string): Promise<string>;
  /** true / false, or null when we could not check (no consent yet, or an API error). */
  checkFollow(userId: string): Promise<boolean | null>;
  setIceBreakers(actions: IceBreakerAction[]): Promise<void>;
};

type Api = {
  sendFile?(recipientId: string, url: string, caption: string, kind: "image" | "video" | "document"): Promise<SendResult>;
  privateReply(commentId: string, text: string, quickReplies?: QuickReply[]): Promise<SendResult>;
  sendMessage(recipientId: string, text: string, quickReplies?: QuickReply[]): Promise<SendResult>;
  sendCarousel(recipientId: string, cards: CarouselCard[]): Promise<SendResult>;
  replyToComment(commentId: string, text: string): Promise<{ id: string }>;
  checkFollow(userId: string): Promise<boolean | null>;
  setIceBreakers(actions: IceBreakerAction[]): Promise<unknown>;
};

function instagramApi(token: string, id: string): Api {
  return {
    privateReply: (commentId, text, qr) => instagram.privateReply(token, id, commentId, text, qr),
    sendMessage: (recipientId, text, qr) => instagram.sendMessage(token, id, recipientId, text, qr),
    sendCarousel: (recipientId, cards) => instagram.sendCarousel(token, id, recipientId, cards),
    replyToComment: (commentId, text) => instagram.replyToComment(token, commentId, text),
    async checkFollow(userId) {
      try {
        const profile = await instagram.userProfile(token, userId);
        return profile.is_user_follow_business ?? null;
      } catch (error) {
        if (error instanceof GraphApiError) {
          console.warn("[follow-check]", error.code, error.subcode, error.message);
          return null;
        }
        throw error;
      }
    },
    setIceBreakers: (actions) => instagram.setIceBreakers(token, id, actions),
  };
}

function facebookApi(token: string, id: string): Api {
  return {
    privateReply: (commentId, text, qr) => facebook.privateReply(token, id, commentId, text, qr),
    sendMessage: (psid, text, qr) => facebook.sendMessage(token, id, psid, text, qr),
    sendCarousel: (psid, cards) => facebook.sendCarousel(token, id, psid, cards),
    replyToComment: (commentId, text) => facebook.replyToComment(token, commentId, text),
    checkFollow: async () => null,
    setIceBreakers: (actions) => facebook.setIceBreakers(token, actions),
  };
}

function whatsappApi(token: string, phoneId: string): Api {
  const noComments = async (): Promise<never> => {
    throw new Error("WhatsApp has no comments.");
  };
  const sent = (r: { messages?: { id: string }[] }) => ({ message_id: r.messages?.[0]?.id });
  return {
    privateReply: noComments,
    replyToComment: noComments,
    sendMessage: async (to, text, qr) => sent(await whatsapp.send(token, phoneId, to, interactiveBody(text, qr))),
    sendCarousel: async (to, cards) => sent(await whatsapp.send(token, phoneId, to, carouselAsList(cards))),
    sendFile: async (to, url, caption, kind) => {
      const filename = decodeURIComponent(url.split("?")[0].split("/").pop() ?? "invite");
      return sent(await whatsapp.sendMedia(token, phoneId, to, kind, url, caption, filename));
    },
    checkFollow: async () => null,
    setIceBreakers: (actions) => whatsapp.setPrompts(token, phoneId, actions),
  };
}

/** Logging must never break a send that already went out. */
async function logOutbound(
  channel: Channel,
  contactId: string | undefined | null,
  text: string,
  quickReplies: QuickReply[] | undefined,
  mid: string | undefined,
  source: SendSource,
) {
  if (!contactId) return;
  try {
    await recordMessage({
      channel,
      contactId,
      direction: "OUT",
      source,
      text,
      buttons: quickReplies?.map((q) => q.title) ?? [],
      mid,
    });
  } catch (error) {
    console.error("[inbox] could not log outgoing message", error);
  }
}

export async function getClient(channel: Channel): Promise<ChannelClient> {
  // YouTube has no private messages: replies go out from the YouTube screen (src/lib/youtube-sync.ts).
  if (channel === "YOUTUBE") throw new Error("YouTube has no direct messages. Reply to comments on the YouTube screen.");
  const account = await getAccount(channel);
  const api =
    channel === "INSTAGRAM"
      ? instagramApi(account.accessToken, account.externalId)
      : channel === "FACEBOOK"
        ? facebookApi(account.accessToken, account.externalId)
        : whatsappApi(account.accessToken, account.externalId);

  return {
    channel,
    externalId: account.externalId,
    username: account.username,
    canCheckFollow: channel === "INSTAGRAM",
    async privateReply(commentId, text, quickReplies) {
      const res = await api.privateReply(commentId, text, quickReplies);
      const comment = await db.comment.findUnique({ where: { channel_commentId: { channel, commentId } } });
      await logOutbound(channel, comment?.contactId, text, quickReplies, res.message_id, "BOT");
      return { recipientId: res.recipient_id };
    },
    async sendMessage(recipientId, text, quickReplies, source = "BOT") {
      const res = await api.sendMessage(recipientId, text, quickReplies);
      const contact = await findBySender(channel, recipientId);
      await logOutbound(channel, contact?.id, text, quickReplies, res.message_id, source);
    },
    async sendCarousel(recipientId, cards) {
      const res = await api.sendCarousel(recipientId, cards);
      const contact = await findBySender(channel, recipientId);
      const text = `[carousel] ${cards.map((c) => c.title).join(" · ")}`;
      await logOutbound(channel, contact?.id, text, undefined, res.message_id, "BOT");
    },
    async sendFile(recipientId, url, caption, { as = fileKind(url), source = "BOT" } = {}) {
      const asLink = !api.sendFile || as === "link";
      const text = asLink ? [caption, url].filter(Boolean).join("\n\n") : caption;
      const res = asLink ? await api.sendMessage(recipientId, text) : await api.sendFile!(recipientId, url, caption, as);
      const contact = await findBySender(channel, recipientId);
      await logOutbound(channel, contact?.id, asLink ? text : `[file] ${caption}\n${url}`, undefined, res.message_id, source);
    },
    async replyToComment(commentId, text) {
      return (await api.replyToComment(commentId, text)).id;
    },
    checkFollow: (userId) => api.checkFollow(userId),
    async setIceBreakers(actions) {
      await api.setIceBreakers(actions);
    },
  };
}
