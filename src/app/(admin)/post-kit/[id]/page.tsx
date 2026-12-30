import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { deleteKitAction } from "@/app/post-kit-actions";
import { InfoButton } from "@/components/info-button";
import { Card, Loading, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { PostPlatform } from "@/generated/prisma/client";
import { aiConfigured } from "@/lib/ai";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { codeResults, commentKeyword, publicLink } from "@/lib/post-kit";
import { PLATFORM_ORDER } from "@/lib/post-platforms";
import { fileKind } from "@/lib/storage";
import { KitPosts, OpenAll, type KitPostView } from "./kit-posts";
import { ActionForm, SubmitButton } from "@/components/pending";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ ai?: string; new?: string }>;

/** Vercel Blob needs ?download=1 to save instead of play; local files use the link's download attribute. */
const downloadUrl = (url: string) => (url.startsWith("https://") ? `${url}?download=1` : url);

async function Kit({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const kit = await db.postKit.findUnique({ where: { id }, include: { posts: { include: { code: true } } } });
  if (!kit) notFound();
  const [results, instagram, facebook] = await Promise.all([
    codeResults(kit.posts.map((p) => p.codeId)),
    commentKeyword("INSTAGRAM"),
    commentKeyword("FACEBOOK"),
  ]);

  const posts: KitPostView[] = [...kit.posts]
    .sort((a, b) => PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform))
    .map((p) => ({
      id: p.id,
      platform: p.platform,
      title: p.title,
      caption: p.caption,
      code: p.code.code,
      version: p.updatedAt.toISOString(),
      postedAt: p.postedAt && formatDateTime(p.postedAt),
      url: p.url,
      linked: Boolean(p.postId),
      link: publicLink(p.code.code),
      people: results.get(p.codeId)?.people ?? 0,
      paid: results.get(p.codeId)?.paid ?? 0,
    }));
  const left = posts.filter((p) => !p.postedAt);

  const uncovered = (channel: string, keyword: string) =>
    `No automation answers “${keyword}” comments on all ${channel} posts yet. Add one under Automations, or reply by hand.`;
  const notes: Partial<Record<PostPlatform, string>> = {
    ...(!instagram.covered && { INSTAGRAM: uncovered("Instagram", instagram.keyword) }),
    ...(!facebook.covered && { FACEBOOK: uncovered("Facebook", facebook.keyword) }),
    ...(!publicLink("BIO") && {
      PINTEREST: "There's no link to give Pinterest yet: your app isn't on a public address. Use your website's or Instagram's link for now.",
    }),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/post-kit" className="text-sm text-neutral-600 hover:underline">
          ← Post Kit
        </Link>
        <h1 className="text-xl font-semibold break-words">{kit.name}</h1>
        <InfoButton help={help.postKit} />
      </div>

      {(sp.ai || sp.new) && (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {sp.ai ? "AI wrote the texts. Read each one before you post: check names, prices and promises." : "Your texts are ready. Read and adjust each one before you post."}
        </p>
      )}

      <Card className="flex flex-col gap-5 sm:flex-row">
        {kit.videoUrl && (
          <div className="shrink-0 space-y-2">
            {fileKind(kit.videoUrl) === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={kit.videoUrl} alt="" className="max-h-72 rounded-lg" />
            ) : (
              <video src={kit.videoUrl} controls playsInline preload="metadata" className="max-h-72 max-w-full rounded-lg bg-black" />
            )}
            <a href={downloadUrl(kit.videoUrl)} download={kit.videoName ?? true} className={`${secondaryButtonClass} text-xs`}>
              Download the file
            </a>
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-4">
          {left.length > 0 ? (
            <>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-neutral-700">
                <li>Open all the upload pages. They open in this browser, so use the one where you&apos;re signed in.</li>
                <li>Pick a platform&apos;s icon below. On its upload page, add the video file from your computer and paste the text.</li>
                <li>Check it, press Post there, then come back, paste the link and press “I&apos;ve posted it”. The next platform opens.</li>
              </ol>
              <OpenAll platforms={left.map((p) => p.platform)} />
            </>
          ) : (
            <p className="text-sm text-neutral-700">
              Posted everywhere in this kit. Reply to comments for the next 10 to 15 minutes: early buyers are the easiest to win.
            </p>
          )}
          <p className="text-sm break-words whitespace-pre-wrap text-neutral-600">{kit.about}</p>
          {kit.offer && <p className="text-sm text-neutral-600">Offer: {kit.offer}</p>}
          {kit.creativeId && (
            <Link href={`/content/${kit.creativeId}`} className="inline-block text-sm text-accent-strong hover:underline">
              See its results on Content
            </Link>
          )}
        </div>
      </Card>

      <KitPosts posts={posts} ai={aiConfigured()} notes={notes} />

      <ActionForm action={deleteKitAction}>
        <input type="hidden" name="id" value={kit.id} />
        <SubmitButton className="text-sm text-accent hover:underline">Delete this kit (posts you&apos;ve published and their codes keep working)</SubmitButton>
      </ActionForm>
    </div>
  );
}

export default function PostKitDetailPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading />}>
      <Kit params={params} searchParams={searchParams} />
    </Suspense>
  );
}
