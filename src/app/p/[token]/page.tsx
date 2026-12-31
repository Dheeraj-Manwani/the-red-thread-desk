import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { answerProof } from "@/app/public-actions";
import { publicButton, publicInput, PublicShell } from "@/components/public-shell";
import type { Proof } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { orderLabel } from "@/lib/orders";
import { fileKind, isStoredUrl } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/pending";
import { Notice } from "@/components/ui";
import { ThreadLoader } from "@/components/loading";

export const metadata: Metadata = { title: "Your invite preview, Red Thread", robots: { index: false, follow: false } };

type Params = Promise<{ token: string }>;
type SearchParams = Promise<{ answered?: string }>;

function PreviewFile({ proof }: { proof: Proof }) {
  // Files we stored show right here; links (Google Drive, YouTube, Canva) open on their own site.
  if (isStoredUrl(proof.url)) {
    const kind = fileKind(proof.url);
    if (kind === "image") {
      // eslint-disable-next-line @next/next/no-img-element -- customer uploads, any size or host
      return <img src={proof.url} alt={`Invite preview, version ${proof.version}`} className="w-full rounded-xl border border-neutral-200" />;
    }
    if (kind === "video") {
      return <video src={proof.url} controls playsInline preload="metadata" className="w-full rounded-xl border border-neutral-200 bg-black" />;
    }
  }
  return (
    <a href={proof.url} target="_blank" rel="noreferrer" className={publicButton}>
      Open the preview
    </a>
  );
}

/** Earlier versions only: one still "sent" was replaced before anyone answered it. */
const statusText: Record<string, string> = {
  APPROVED: "Approved",
  CHANGES: "Changes asked",
  SENT: "Replaced",
};

async function Preview({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const [{ token }, { answered }] = await Promise.all([params, searchParams]);
  const proof = await db.proof.findUnique({
    where: { token },
    include: { order: { include: { proofs: { orderBy: { version: "asc" } } } } },
  });
  if (!proof || proof.order.stage === "CANCELLED") notFound();
  const { order } = proof;
  const latest = order.proofs[order.proofs.length - 1];
  const superseded = latest.id !== proof.id;
  const open = proof.status === "SENT" && !superseded && order.stage !== "DELIVERED";
  const earlier = order.proofs.filter((p) => p.version < proof.version);

  return (
    <div className="space-y-5">
      <p className="-mt-5 text-base text-neutral-600">
        Version {proof.version} for order {orderLabel(order)}
      </p>
      {superseded && (
        <Notice tone="warning">
          There&apos;s a newer version.{" "}
          <Link href={`/p/${latest.token}`} className="font-medium underline">
            See version {latest.version}
          </Link>
        </Notice>
      )}
      <PreviewFile proof={proof} />
      {proof.note && (
        <p className="rounded-xl border border-neutral-200 bg-surface px-4 py-3 text-sm text-neutral-700">
          <span className="font-medium">What&apos;s new: </span>
          {proof.note}
        </p>
      )}

      {open ? (
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-surface p-5">
          <div>
            <h2 className="text-xl font-semibold">Happy with it?</h2>
            <p className="text-sm text-neutral-600">Check the names, date, time and venue before you approve.</p>
          </div>
          <ActionForm action={answerProof.bind(null, token, "approve")}>
            <SubmitButton
              className={publicButton}
              confirm={{ title: "Approve this version?", body: "We'll make your final invite from it.", action: "Yes, approve", keep: "Not yet" }}
            >
              Approve this version
            </SubmitButton>
          </ActionForm>
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center rounded-lg border border-neutral-300 text-base font-medium transition-colors hover:border-neutral-400 hover:bg-neutral-100">
              Ask for changes
            </summary>
            <ActionForm action={answerProof.bind(null, token, "changes")} className="mt-4 space-y-3">
              <textarea
                name="comment"
                aria-label="What should change?"
                required
                rows={4}
                maxLength={2000}
                placeholder="What should change? For example: make the names bigger, change the venue time to 7 pm."
                className={publicInput}
              />
              <SubmitButton className={publicButton}>Send changes</SubmitButton>
            </ActionForm>
          </details>
        </div>
      ) : proof.status === "APPROVED" ? (
        <p className="rounded-xl bg-green-100 p-5 text-base text-green-900">
          {answered === "approve" ? "Thank you! " : ""}You approved this version
          {proof.respondedAt ? ` on ${formatDateTime(proof.respondedAt)}` : ""}. We&apos;ll send the final invite in the
          chat soon.
        </p>
      ) : proof.status === "CHANGES" ? (
        <div className="space-y-2 rounded-xl border border-neutral-200 bg-surface p-5 text-base">
          <p>{answered === "changes" ? "Got it, thank you! " : ""}You asked for these changes:</p>
          <p className="whitespace-pre-wrap rounded-lg bg-neutral-100 p-3">{proof.comment}</p>
          {!superseded && <p>We&apos;ll send a new version in the chat.</p>}
        </div>
      ) : null}

      {earlier.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Earlier versions</h2>
          <ul className="space-y-1 text-sm">
            {earlier.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-lg border border-neutral-200 bg-surface px-3 py-3">
                <Link href={`/p/${p.token}`} className="text-accent-strong hover:underline">
                  Version {p.version}
                </Link>
                <span className="text-xs text-neutral-500">{statusText[p.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function ProofPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <PublicShell title="Your invite preview">
      <Suspense fallback={<ThreadLoader label="Opening your invite" />}>
        <Preview params={params} searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
