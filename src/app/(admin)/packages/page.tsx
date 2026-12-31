import { Suspense } from "react";
import { connection } from "next/server";
import { deletePackage, savePackage } from "@/app/actions";
import { Badge, buttonClass, Card, dangerButtonClass, Empty, Field, inputClass, Loading, PageTitle } from "@/components/ui";
import { help } from "@/content/help";
import type { Package } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ActionForm, SubmitButton } from "@/components/pending";

function PackageFields({ item }: { item?: Package }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_5rem]">
        <Field label="Name" hint="Short: the button shows name + price in 20 characters.">
          <input name="name" defaultValue={item?.name} maxLength={40} required className={inputClass} placeholder="Gold" />
        </Field>
        <Field label="Price in ₹">
          <input name="priceInr" type="number" min={0} defaultValue={item?.priceInr} required className={inputClass} />
        </Field>
        <Field label="Position">
          <input name="position" type="number" min={0} defaultValue={item?.position ?? 0} className={inputClass} />
        </Field>
      </div>
      <Field label="Link">
        <input name="url" type="url" defaultValue={item?.url} required className={inputClass} placeholder="https://..." />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={item?.active ?? true} /> Offer it in chats
      </label>
    </>
  );
}

async function PackageList() {
  await connection();
  const items = await db.package.findMany({ orderBy: [{ position: "asc" }, { priceInr: "asc" }] });
  return (
    <div className="space-y-4">
      {items.length === 0 && <Empty title="No packages yet">Add your first one below. The bot offers them as buttons in chats.</Empty>}
      {items.map((p) => (
        <Card key={p.id}>
          <details>
            <summary className="cursor-pointer">
              <span className="font-semibold">{p.name}</span>
              <span className="ml-3 text-neutral-600 tabular-nums">₹{p.priceInr.toLocaleString("en-IN")}</span>{" "}
              {!p.active && <Badge>Hidden</Badge>}
            </summary>
            <ActionForm action={savePackage} className="mt-4 space-y-4">
              <PackageFields item={p} />
              <SubmitButton className={buttonClass}>Save changes</SubmitButton>
            </ActionForm>
            <ActionForm action={deletePackage} className="mt-2">
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton
                className={dangerButtonClass}
                confirm={{ title: `Delete ${p.name}?`, body: "Orders already made keep it. To stop offering it for now, untick “Offer it in chats” instead.", action: "Delete package" }}
              >
                Delete this package
              </SubmitButton>
            </ActionForm>
          </details>
        </Card>
      ))}
      <Card>
        <ActionForm action={savePackage} className="space-y-4">
          <h2 className="text-lg leading-snug font-semibold">Add a package</h2>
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
      <Suspense fallback={<Loading shape="form" />}>
        <PackageList />
      </Suspense>
    </>
  );
}
