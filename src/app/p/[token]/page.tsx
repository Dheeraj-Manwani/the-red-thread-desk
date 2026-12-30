import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { answerProof } from "@/app/public-actions";
import { PublicShell, publicButton, publicInput } from "@/components/public-shell";
import type { Proof } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { orderLabel } from "@/lib/orders";
import { fileKind, isStoredUrl } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/pending";

export const metadata: Metadata = { title: "Your invite preview · Red Thread", robots: { index: false, follow: false } };

type Params = Promise<{ token: string }>;
type SearchParams = Promise<{ answered?: string }>;

function PreviewFile({ proof }: { proof: Proof }) {
  // Files we stored show right here; links (Google Drive, YouTube, Canva) open on their own site.
  if (isStoredUrl(proof.url)) {
    const kind = fileKind(proof.url);
    if (kind === "image") {
      // eslint-disable-next-line @next/next/no-img-element -- customer uploads, any size or host
      return <img src={proof.url} alt={`Invite preview, version ${proof.version}`} className="w-full rounded-xl border border-red-100" />;
    }
    if (kind === "video") {
      return <video src={proof.url} controls playsInline preload="metadata" className="w-full rounded-xl border border-red-100 bg-black" />;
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
      <p className="text-center text-sm text-neutral-600">
        Order {orderLabel(order)} · version {proof.version}
      </p>
      {superseded && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
          There&apos;s a newer version.{" "}
          <Link href={`/p/${latest.token}`} className="font-medium underline">
            See version {latest.version}
          </Link>
        </p>
      )}
      <PreviewFile proof={proof} />
      {proof.note && (
        <p className="rounded-xl border border-red-100 bg-surface px-4 py-3 text-sm text-neutral-700">
          <span className="font-medium">What&apos;s new: </span>
          {proof.note}
        </p>
      )}

      {open ? (
        <div className="space-y-3 rounded-2xl border border-red-100 bg-surface p-5 shadow-sm">
          <p className="text-center text-sm text-neutral-700">Happy with it?</p>
          <ActionForm action={answerProof.bind(null, token, "approve")}>
            <SubmitButton className={publicButton}>Approve this version</SubmitButton>
          </ActionForm>
          <details className="group">
            <summary className="cursor-pointer list-none text-center text-sm font-medium text-accent-strong underline">
              Ask for changes
            </summary>
            <ActionForm action={answerProof.bind(null, token, "changes")} className="mt-3 space-y-3">
              <textarea
                name="comment"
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
        <p className="rounded-2xl border border-green-200 bg-green-50 p-5 text-center text-sm text-green-900">
          {answered === "approve" ? "Thank you! " : ""}You approved this version
          {proof.respondedAt ? ` on ${formatDateTime(proof.respondedAt)}` : ""}. We&apos;ll send the final invite in the
          chat soon. 💌
        </p>
      ) : proof.status === "CHANGES" ? (
        <div className="space-y-2 rounded-2xl border border-red-100 bg-surface p-5 text-center text-sm text-neutral-700">
          <p>{answered === "changes" ? "Got it, thank you! " : ""}You asked for these changes:</p>
          <p className="whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-left">{proof.comment}</p>
          {!superseded && <p>We&apos;ll send a new version in the chat.</p>}
        </div>
      ) : null}

      {earlier.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-center text-xs font-medium tracking-wide text-neutral-500 uppercase">Earlier versions</h2>
          <ul className="space-y-1 text-sm">
            {earlier.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-lg border border-neutral-200 bg-surface px-3 py-2">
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
      <Suspense fallback={<div className="h-64" />}>
        <Preview params={params} searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
