import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PendingAnchor } from "@/components/pending";
import { resolveBioCode } from "@/lib/bio";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Red Thread · Digital invitations",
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
            className="flex w-full items-center justify-center gap-2 rounded-full bg-red-700 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <WhatsAppIcon />
            Chat with us on WhatsApp
          </PendingAnchor>
        ) : (
          <p className="rounded-xl border border-red-100 bg-surface px-4 py-3 text-center text-sm text-neutral-600">
            WhatsApp chat is coming soon.
          </p>
        )}
        {hasSite && (
          <PendingAnchor
            href={`/go/site?${q}`}
            className="flex w-full items-center justify-center rounded-full border border-red-200 bg-surface px-5 py-3 text-base font-medium text-accent-strong transition hover:bg-red-50"
          >
            See all designs on our site
          </PendingAnchor>
        )}
        <p className="text-center text-xs text-neutral-500">
          Delivered on WhatsApp · Custom designs in 3–5 working days
        </p>
      </div>

      {designs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-center text-sm font-medium tracking-wide text-accent-strong/70 uppercase">A few of our designs</h2>
          <div className="grid grid-cols-2 gap-3">
            {designs.map((d) => (
              <PendingAnchor
                overlay
                key={d.id}
                href={hasWhatsApp ? `/go/wa?${q}&d=${encodeURIComponent(d.id)}` : "#"}
                className="group block overflow-hidden rounded-xl border border-red-100 bg-surface shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.imageUrl!}
                  alt={d.name}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover transition group-hover:scale-[1.02]"
                />
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-medium text-neutral-900">{d.name}</p>
                  <p className="text-xs text-neutral-500">
                    {[d.occasion, d.priceInr ? `₹${d.priceInr.toLocaleString("en-IN")}` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </PendingAnchor>
            ))}
          </div>
          {hasWhatsApp && <p className="text-center text-xs text-neutral-500">Tap a design to ask about it on WhatsApp.</p>}
        </section>
      )}
    </div>
  );
}

/** Public link-in-bio page. /go?c=YT42 carries a post's code through to WhatsApp. */
export default function BioPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-red-50 via-white to-white">
      <main className="mx-auto max-w-md px-4 pt-12 pb-16">
        <header className="mb-8 space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-700 text-xl font-semibold text-white shadow-sm">
            RT
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Red Thread</h1>
          <p className="text-sm text-neutral-600">Digital wedding and occasion invitations, designed for you.</p>
        </header>
        <Suspense fallback={<div className="h-40" />}>
          <Bio searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
