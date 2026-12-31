import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PendingAnchor } from "@/components/pending";
import { resolveBioCode } from "@/lib/bio";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ThreadLoader } from "@/components/loading";
import { publicButton, PublicShell } from "@/components/public-shell";

export const metadata: Metadata = {
  title: "Red Thread, digital invitations",
  description: "Wedding and occasion e-invites, designed for you. Chat with us on WhatsApp.",
};

type SearchParams = Promise<{ c?: string }>;

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 fill-current">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

async function Bio({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { c } = await searchParams;
  const [code, designs] = await Promise.all([
    resolveBioCode(c),
    db.catalogueItem.findMany({
      where: { active: true, showInCarousel: true, imageUrl: { not: null } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      take: 6,
      select: { id: true, name: true, occasion: true, imageUrl: true, priceInr: true },
    }),
  ]);
  const hasWhatsApp = Boolean(env().WHATSAPP_DISPLAY_NUMBER);
  const hasSite = Boolean(env().SITE_URL);
  const q = `c=${encodeURIComponent(code.code)}`;

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        {hasWhatsApp ? (
          <PendingAnchor
            href={`/go/wa?${q}`}
            className={publicButton}
          >
            <WhatsAppIcon />
            Chat with us on WhatsApp
          </PendingAnchor>
        ) : (
          <p className="rounded-lg border border-neutral-200 bg-surface px-4 py-3 text-center text-sm text-neutral-600">
            WhatsApp chat is coming soon.
          </p>
        )}
        {hasSite && (
          <PendingAnchor
            href={`/go/site?${q}`}
            className="flex w-full items-center justify-center min-h-12 rounded-lg border border-neutral-300 bg-surface px-5 py-3 text-base font-medium transition-colors hover:border-neutral-400 hover:bg-neutral-100"
          >
            See all designs on our site
          </PendingAnchor>
        )}
        <p className="text-sm text-neutral-600">
          Sent to you on WhatsApp. Custom designs take 3 to 5 working days.
        </p>
      </div>

      {designs.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-semibold">A few of our designs</h2>
            {hasWhatsApp && <p className="text-sm text-neutral-600">Tap one to ask about it on WhatsApp.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {designs.map((d) => (
              <PendingAnchor
                overlay
                key={d.id}
                href={hasWhatsApp ? `/go/wa?${q}&d=${encodeURIComponent(d.id)}` : "#"}
                className="group block overflow-hidden rounded-xl border border-neutral-200 bg-surface transition-colors hover:border-neutral-400"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.imageUrl!}
                  alt={d.name}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover"
                />
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-medium text-neutral-900">{d.name}</p>
                  <p className="text-xs text-neutral-500">
                    {[d.occasion, d.priceInr ? `₹${d.priceInr.toLocaleString("en-IN")}` : null].filter(Boolean).join(", ")}
                  </p>
                </div>
              </PendingAnchor>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Public link-in-bio page. /go?c=YT42 carries a post's code through to WhatsApp. */
export default function BioPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PublicShell title="Invitations for your wedding, made for you" subtitle="Video and digital invites for weddings and family occasions.">
      <Suspense fallback={<ThreadLoader label="Fetching our designs" />}>
        <Bio searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
