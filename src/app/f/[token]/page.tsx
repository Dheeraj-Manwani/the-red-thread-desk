import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DetailsForm } from "@/app/f/[token]/details-form";
import { PublicShell } from "@/components/public-shell";
import { db } from "@/lib/db";
import { LANGUAGES } from "@/lib/fulfilment";
import { orderLabel } from "@/lib/orders";
import { storageMode } from "@/lib/storage";
import { ThreadLoader } from "@/components/loading";

export const metadata: Metadata = { title: "Invite details, Red Thread", robots: { index: false, follow: false } };

type Params = Promise<{ token: string }>;

const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "";

/** The customer's details form, from the link sent after payment. Public: the token is the key. */
async function Form({ params }: { params: Params }) {
  await connection();
  const { token } = await params;
  const order = await db.order.findUnique({
    where: { formToken: token },
    include: { contact: true, _count: { select: { files: true } } },
  });
  if (!order || order.stage === "CANCELLED") notFound();

  if (order.stage === "DELIVERED") {
    return (
      <p className="rounded-xl border border-neutral-200 bg-surface p-5 text-base">
        Your invite for order {orderLabel(order)} has been delivered. For any change, message us in the chat.
      </p>
    );
  }
  const details = (order.details ?? {}) as Record<string, string>;
  const fields = (order.contact.fields ?? {}) as Record<string, string>;
  const defaults: Record<string, string> = {
    couple_names: details.couple_names ?? fields.couple_names ?? "",
    event_date: iso(order.eventDate ?? order.contact.eventDate),
    family_names: details.family_names ?? "",
    venue: details.venue ?? fields.venue ?? "",
    maps_link: details.maps_link ?? "",
    ceremonies: details.ceremonies ?? "",
    language: details.language ?? fields.language ?? "",
    music: details.music ?? "",
    notes: details.notes ?? "",
  };
  return (
    <DetailsForm
      token={token}
      defaults={defaults}
      languages={LANGUAGES}
      storage={storageMode()}
      photosSoFar={order._count.files}
      alreadySent={Boolean(order.detailsAt)}
    />
  );
}

export default function DetailsPage({ params }: { params: Params }) {
  return (
    <PublicShell title="Your invite details" subtitle="A few details so we can design your invite. About 5 minutes.">
      <Suspense fallback={<ThreadLoader label="Opening your form" />}>
        <Form params={params} />
      </Suspense>
    </PublicShell>
  );
}
