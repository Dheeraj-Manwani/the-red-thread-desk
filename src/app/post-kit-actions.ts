"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { guarded } from "@/lib/action";
import { requireAdmin } from "@/lib/auth";
import { flash } from "@/lib/flash";
import { db } from "@/lib/db";
import { KitJsonError, parseKitJson } from "@/lib/kit-json";
import { createPostKit, deletePostKit, markKitPosted, redraftKitPost, undoKitPosted } from "@/lib/post-kit";
import { hasCode, isPlatform, PLATFORMS, validPostLink } from "@/lib/post-platforms";
import { parseUploads } from "@/lib/storage";

export type KitFormState = { error?: string; message?: string };

const kitSchema = z.object({
  name: z.string().trim().min(1, "Give the video a name.").max(80),
  about: z.string().trim().min(1, "Say what's in the video: the captions are written from it.").max(1500),
  offer: z.string().trim().max(200),
});

export const createKitAction = guarded(async (_prev: KitFormState, form: FormData): Promise<KitFormState> => {
  await requireAdmin();
  const json = form.get("json");
  if (json !== null) return createFromJson(String(json), form);
  const parsed = kitSchema.safeParse({ name: form.get("name"), about: form.get("about"), offer: form.get("offer") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const platforms = form.getAll("platforms").filter(isPlatform);
  if (platforms.length === 0) return { error: "Pick at least one platform." };
  const [video] = parseUploads(form.get("video"));
  const { id, byAi } = await createPostKit({ ...parsed.data, platforms, videoUrl: video?.url, videoName: video?.name });
  await flash("Post Kit made.");
  redirect(`/post-kit/${id}?${byAi ? "ai" : "new"}=1`);
});

/** The kit gets the platforms that are in the JSON, whatever is ticked. Not exported: the caller checks the login. */
async function createFromJson(json: string, form: FormData): Promise<KitFormState> {
  let id: string;
  try {
    const { posts, ...words } = parseKitJson(json);
    const [video] = parseUploads(form.get("video"));
    ({ id } = await createPostKit({ ...words, platforms: [...posts.keys()], written: posts, videoUrl: video?.url, videoName: video?.name }));
  } catch (error) {
    if (error instanceof KitJsonError) return { error: error.message };
    throw error;
  }
  await flash("Post Kit made.");
  redirect(`/post-kit/${id}?new=1`);
}

/** One form per platform; the button pressed says what to do. Edits to the text are saved whichever it is. */
export const kitPostAction = guarded(async (_prev: KitFormState, form: FormData): Promise<KitFormState> => {
  await requireAdmin();
  const id = String(form.get("id"));
  const intent = String(form.get("intent"));
  const row = await db.kitPost.findUnique({ where: { id }, include: { code: true } });
  if (!row) return { error: "This kit was deleted." };
  const info = PLATFORMS[row.platform];
  const done = (state: KitFormState): KitFormState => {
    revalidatePath(`/post-kit/${row.kitId}`);
    return state;
  };

  if (intent === "undo") {
    await undoKitPosted(id);
    return done({ message: "Moved back to not posted." });
  }
  if (intent === "redraft") {
    const byAi = await redraftKitPost(id);
    return done({ message: byAi ? "Written again by AI. Read it before you post." : "Reset to the standard text." });
  }

  const title = String(form.get("title") ?? "").trim();
  const caption = String(form.get("caption") ?? "").replace(/\r\n/g, "\n").trim();
  if (!caption) return { error: `The ${info.captionLabel.toLowerCase()} is empty.` };
  if (caption.length > info.captionMax) return { error: `${info.captionLabel}: ${info.captionMax} characters at most.` };
  if (title.length > info.titleMax) return { error: `Title: ${info.titleMax} characters at most.` };
  const url = String(form.get("url") ?? "").trim();
  if (intent === "posted" && url && !validPostLink(row.platform, url)) {
    return { error: `That doesn't look like your ${info.label} link. It should start like ${info.linkExample}` };
  }

  await db.kitPost.update({ where: { id }, data: { title: info.titleMax ? title : "", caption } });
  if (intent === "posted") {
    await markKitPosted(id, url || null);
    return done({ message: `${info.label} is marked as posted.` });
  }
  return done({
    message: hasCode(caption, row.code.code) ? "Saved." : `Saved, but the code ${row.code.code} isn't in the text, so you won't see who came from this post.`,
  });
});

export const deleteKitAction = guarded(async (form: FormData) => {
  await requireAdmin();
  await deletePostKit(String(form.get("id")));
  await flash("Post Kit deleted.");
  redirect("/post-kit");
});
