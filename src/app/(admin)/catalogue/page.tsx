import { Suspense } from "react";
import { connection } from "next/server";
import { syncCatalogueNow, toggleCarousel } from "@/app/actions";
import { Badge, buttonClass, Card, Empty, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/pending";

async function Catalogue() {
  await connection();
  const items = await db.catalogueItem.findMany({ orderBy: [{ active: "desc" }, { position: "asc" }, { name: "asc" }] });
  const lastSync = items.reduce<Date | null>((d, i) => (i.syncedAt && (!d || i.syncedAt > d) ? i.syncedAt : d), null);
  const configured = Boolean(process.env.CATALOGUE_URL);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ActionForm action={syncCatalogueNow}>
          <SubmitButton className={buttonClass} disabled={!configured}>
            Sync from the site
          </SubmitButton>
        </ActionForm>
        <span className="text-sm text-neutral-600">
          {configured ? lastSync ? `Last synced ${formatDateTime(lastSync)}. It also syncs by itself every night.` : "Not synced yet." : "Your website's design list isn't connected yet. See Settings."}
        </span>
      </div>
      {items.length === 0 ? (
        <Empty title="No designs yet">Press Sync from the site to bring in your designs. The bot shows them in chats.</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((d) => (
            <Card key={d.id} className={`flex flex-col gap-3 p-3 ${d.active ? "" : "opacity-60"}`} flush>
              {d.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.imageUrl} alt={d.name} className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-neutral-100 text-xs text-neutral-500">
                  No image
                </div>
              )}
              <div className="flex-1 space-y-1 text-sm">
                <p className="font-medium">{d.name}</p>
                <p className="text-neutral-600">
                  {d.priceInr ? `₹${d.priceInr.toLocaleString("en-IN")}` : "No price"}
                  {d.occasion ? `, ${d.occasion}` : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  {!d.active && <Badge>Not on your site</Badge>}
                  {d.showInCarousel && d.active && <Badge tone="green">Shown in chats</Badge>}
                  {d.previewUrl && (
                    <a href={d.previewUrl} target="_blank" rel="noreferrer" className="text-xs font-medium text-accent-strong hover:underline">
                      Preview
                    </a>
                  )}
                </div>
              </div>
              <ActionForm action={toggleCarousel}>
                <input type="hidden" name="id" value={d.id} />
                <SubmitButton className={`${secondaryButtonClass} w-full`}>
                  {d.showInCarousel ? "Hide from chats" : "Show in chats"}
                </SubmitButton>
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CataloguePage() {
  return (
    <>
      <PageTitle title="Catalogue" help={help.catalogue} />
      <Suspense fallback={<Loading shape="cards" />}>
        <Catalogue />
      </Suspense>
    </>
  );
}
