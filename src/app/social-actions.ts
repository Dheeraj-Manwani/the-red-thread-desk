"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { guarded } from "@/lib/action";
import { requireAdmin } from "@/lib/auth";
import { withLock } from "@/lib/locks";
import { getSetting, setSetting } from "@/lib/settings";
import { MAX_SOCIALS, parseSocial, platforms, socialKey } from "@/lib/socials";

export type SocialFormState = { error?: string; message?: string };

export const addSocial = guarded(async (_prev: SocialFormState, form: FormData): Promise<SocialFormState> => {
  await requireAdmin();
  const parsed = parseSocial(String(form.get("url") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const { link } = parsed;

  const error = await withLock("socials", async () => {
    const links = await getSetting("socials");
    if (links.some((l) => socialKey(l.url) === socialKey(link.url))) return "You've already added that link.";
    if (links.length >= MAX_SOCIALS) return `You can add up to ${MAX_SOCIALS} links.`;
    await setSetting("socials", [...links, { id: randomUUID(), ...link }]);
    return null;
  });
  if (error) return { error };

  refresh();
  return { message: `${platforms[link.platform].label} added.` };
});

export const removeSocial = guarded(async (form: FormData) => {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  await withLock("socials", async () => {
    const links = await getSetting("socials");
    await setSetting(
      "socials",
      links.filter((l) => l.id !== id),
    );
  });
  refresh();
  return { message: "Link removed." };
});
