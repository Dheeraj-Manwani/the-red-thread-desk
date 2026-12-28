import { SocialIcon } from "@/components/social-icon";
import type { Channel } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";

const platform = { INSTAGRAM: "instagram", FACEBOOK: "facebook", WHATSAPP: "whatsapp", YOUTUBE: "youtube" } as const;

/** Where someone wrote from, as a round icon. The name is there for screen readers and on hover. */
export function ChannelIcon({ channel, className = "h-9 w-9" }: { channel: Channel; className?: string }) {
  return (
    <span title={channelLabel[channel]} className={`flex shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-600 ${className}`}>
      <SocialIcon platform={platform[channel]} />
      <span className="sr-only">{channelLabel[channel]}</span>
    </span>
  );
}
