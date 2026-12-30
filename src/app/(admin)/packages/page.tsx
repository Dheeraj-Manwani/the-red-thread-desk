import { Suspense } from "react";
import { connection } from "next/server";
import { deletePackage, savePackage } from "@/app/actions";
import { Badge, buttonClass, Card, Field, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Package } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { QUICK_REPLY_LIMIT } from "@/lib/flows/graph";
import { ActionForm, SubmitButton } from "@/components/pending";

function PackageFields({ item }: { item?: Package }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_5rem]">
        <Field label="Name" hint="Short: the button shows name + price in 20 characters.">
          <input name="name" defaultValue={item?.name} maxLength={40} required className={inputClass} placeholder="Gold" />
        </Field>
        <Field label="Price (₹)">
          <input name="priceInr" type="number" min={0} defaultValue={item?.priceInr} required className={inputClass} />
        </Field>
        <Field label="Order">
          <input name="position" type="number" min={0} defaultValue={item?.position ?? 0} className={inputClass} />
        </Field>
      </div>
      <Field label="Link">
        <input name="url" type="url" defaultValue={item?.url} required className={inputClass} placeholder="https://..." />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={item?.active ?? true} /> Show in the package picker
      </label>
    </>
  );
}

async function PackageList() {
  await connection();
  const items = await db.package.findMany({ orderBy: [{ position: "asc" }, { priceInr: "asc" }] });
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">
        Used by the package picker in flows ({QUICK_REPLY_LIMIT} buttons max). Phase 5 will sync these from the Red Thread
        site.
      </p>
      {items.map((p) => (
        <Card key={p.id}>
          <details>
            <summary className="cursor-pointer text-sm">
              <span className="font-medium">{p.name}</span> · ₹{p.priceInr.toLocaleString("en-IN")}{" "}
              {!p.active && <Badge>hidden</Badge>}
            </summary>
            <ActionForm action={savePackage} className="mt-3 space-y-3">
              <PackageFields item={p} />
              <SubmitButton className={buttonClass}>Save</SubmitButton>
            </ActionForm>
            <ActionForm action={deletePackage} className="mt-2">
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton className={`${secondaryButtonClass} text-accent`}>Delete</SubmitButton>
            </ActionForm>
          </details>
        </Card>
      ))}
      <Card>
        <ActionForm action={savePackage} className="space-y-3">
          <h2 className="font-medium">Add a package</h2>
          <PackageFields />
          <SubmitButton className={buttonClass}>Add package</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

export default function PackagesPage() {
  return (
    <>
      <PageTitle title="Packages" help={help.packages} />
      <Suspense fallback={<Loading />}>
        <PackageList />
      </Suspense>
    </>
  );
}
