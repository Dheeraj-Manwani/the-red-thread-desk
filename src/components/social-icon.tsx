import { AtSign, Gamepad2, Ghost, Globe, MessageCircle, Music2, Pin, Send, type LucideIcon } from "lucide-react";
import type { PlatformKey } from "@/lib/socials";

/** lucide has no brand logos, so the main ones are simple line drawings here; the rest use a close lucide icon. */
const drawn: Partial<Record<PlatformKey, React.ReactNode>> = {
  instagram: (
    <>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </>
  ),
  facebook: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />,
  youtube: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="4" />
      <path d="m10 15 5-3-5-3z" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3Z" />
      <path d="M9 8.5c-.6 2.8 3.2 6.9 6.3 6.5l.7-1.7-2-1-1 .9c-1-.4-1.8-1.2-2.2-2.2l.9-1-1-2z" />
    </>
  ),
  linkedin: (
    <>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </>
  ),
  x: <path d="M4 4l16 16M20 4 4 20" />,
};

const lucide: Partial<Record<PlatformKey, LucideIcon>> = {
  threads: AtSign,
  tiktok: Music2,
  pinterest: Pin,
  telegram: Send,
  snapchat: Ghost,
  discord: Gamepad2,
  reddit: MessageCircle,
};

export function SocialIcon({ platform, className = "h-5 w-5" }: { platform: PlatformKey; className?: string }) {
  const paths = drawn[platform];
  if (!paths) {
    const Icon = lucide[platform] ?? Globe;
    return <Icon className={`shrink-0 ${className}`} aria-hidden />;
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      {paths}
    </svg>
  );
}
