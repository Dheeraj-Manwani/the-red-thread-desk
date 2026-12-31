import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Badge, Card, Empty, Loading, PageTitle } from "@/components/ui";
import { help } from "@/content/help";
import { aiConfigured, captionCostUsd } from "@/lib/ai";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { publicLink } from "@/lib/post-kit";
import { DEFAULT_PLATFORMS, PLATFORMS } from "@/lib/post-platforms";
import { storageMode } from "@/lib/storage";
import { NewKitForm } from "./new-kit-form";

async function Kits() {
  await connection();
  const kits = await db.postKit.findMany({
    include: { posts: { select: { id: true, platform: true, postedAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <Card className="space-y-4">
        <h2 className="text-lg leading-snug font-semibold">New video to post</h2>
        <NewKitForm
          storage={storageMode()}
          aiCost={aiConfigured() ? `US$${captionCostUsd(DEFAULT_PLATFORMS.length).toFixed(2)}` : null}
          hasLink={Boolean(publicLink("BIO"))}
        />
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">Your kits</h2>
        {kits.length === 0 && <Empty title="No kits yet">Fill in the form and your first kit shows up here.</Empty>}
        <ul className="divide-y divide-neutral-100">
          {kits.map((k) => {
            const posted = k.posts.filter((p) => p.postedAt).length;
            return (
              <li key={k.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/post-kit/${k.id}`} className="min-w-0 font-medium break-words text-accent-strong hover:underline">
                    {k.name}
                  </Link>
                  <Badge tone={posted === k.posts.length ? "green" : posted ? "amber" : "grey"}>
                    {posted} of {k.posts.length} posted
                  </Badge>
                </div>
                <p className="text-xs text-neutral-500">
                  Made {formatDateTime(k.createdAt)}.
                  {posted > 0 && posted < k.posts.length && (
                    <>
                      {" "}
                      Still to post:{" "}
                      {k.posts.length - posted > 4
                        ? `${k.posts.length - posted} platforms`
                        : k.posts.filter((p) => !p.postedAt).map((p) => PLATFORMS[p.platform].label).join(", ")}
                    </>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

export default function PostKitPage() {
  return (
    <>
      <PageTitle title="Post Kit" help={help.postKits} />
      <Suspense fallback={<Loading shape="form" />}>
        <Kits />
      </Suspense>
    </>
  );
}
