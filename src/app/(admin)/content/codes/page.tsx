import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createCustomCode, deleteCustomCode, setCodeFlow, setDefaultCodeFlow } from "@/app/actions";
import { Badge, buttonClass, Card, Field, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { bioLink, whatsappText, whatsappUrl } from "@/lib/bio";
import { channelLabel } from "@/lib/channels";
import { postTitle } from "@/lib/content";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";

type SearchParams = Promise<{ error?: string; added?: string; saved?: string }>;

const errors: Record<string, string> = {
  length: "A code needs 3 to 16 letters or digits.",
  common: "That could appear in a normal message. Use a digit (DIWALI25) or a longer, unusual word.",
  taken: "That code is already used.",
};

const kindLabel = { POST: "post", BIO: "bio page", CUSTOM: "yours" } as const;

function Copyable({ value }: { value: string }) {
  return (
    <input
      readOnly
      value={value}
      className={`${inputClass} py-1 font-mono text-xs`}
      aria-label="Link to copy"
    />
  );
}

async function Codes({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const [codes, flows, defaultFlowId, people, clicks] = await Promise.all([
    db.sourceCode.findMany({
      include: { post: true },
      orderBy: [{ kind: "asc" }, { createdAt: "desc" }],
      take: 200,
    }),
    db.flow.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getSetting("codeFlowId"),
    db.$queryRaw<{ id: string; n: number }[]>`
      SELECT "codeId" AS "id", COUNT(DISTINCT "personId")::int AS n FROM "Touch"
      WHERE "codeId" IS NOT NULL GROUP BY "codeId"`,
    db.$queryRaw<{ id: string; target: string; n: number }[]>`
      SELECT "codeId" AS "id", "target"::text AS "target", COUNT(*)::int AS n FROM "CodeClick" GROUP BY 1, 2`,
  ]);
  const peopleBy = new Map(people.map((r) => [r.id, r.n]));
  const clicksBy = (id: string, target: string) => clicks.find((c) => c.id === id && c.target === target)?.n ?? 0;
  const bio = codes.find((c) => c.kind === "BIO");
  const hasNumber = Boolean(env().WHATSAPP_DISPLAY_NUMBER);

  return (
    <div className="space-y-6">
      {sp.error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-accent-strong">{errors[sp.error] ?? "Couldn't save."}</p>
      )}
      {(sp.added || sp.saved) && (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">Saved.</p>
      )}

      <Card className="space-y-3">
        <h2 className="font-medium">Your link-in-bio page</h2>
        <p className="text-sm text-neutral-600">
          Put this link in your Instagram bio and on your YouTube channel page. People see a few designs and a
          “Chat with us on WhatsApp” button that types the code for them.
        </p>
        <Copyable value={bioLink("BIO")} />
        <div className="flex flex-wrap gap-2">
          <a href="/go" target="_blank" rel="noreferrer" className={secondaryButtonClass}>
            Open the page
          </a>
        </div>
        {!hasNumber && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Set WHATSAPP_DISPLAY_NUMBER in .env (digits with country code, e.g. 919876543210) so the WhatsApp button
            works. Set SITE_URL to show “See all designs on our site”.
          </p>
        )}
        {bio && (
          <p className="text-xs text-neutral-500">
            {clicksBy(bio.id, "WHATSAPP")} WhatsApp taps · {clicksBy(bio.id, "SITE")} site taps · {peopleBy.get(bio.id) ?? 0}{" "}
            people sent the code
          </p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">When a code arrives</h2>
        <p className="text-sm text-neutral-600">
          The app notes where the person came from. If they aren&apos;t already in a flow, it starts the code&apos;s own flow,
          or this one for codes without their own. With no flow, the message goes on to your keyword automations and
          the Inbox as usual.
        </p>
        <form action={setDefaultCodeFlow} className="flex flex-wrap gap-2">
          <select name="flowId" defaultValue={defaultFlowId ?? ""} className={`${inputClass} w-72`}>
            <option value="">No default flow</option>
            {flows.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button className={buttonClass}>Save</button>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <h2 className="px-4 pt-4 font-medium">All codes</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Code</th>
              <th className="px-3 py-2 text-left font-medium">For</th>
              <th className="px-3 py-2 text-right font-medium">People</th>
              <th className="px-3 py-2 text-right font-medium">Bio taps</th>
              <th className="px-3 py-2 text-left font-medium">Starts flow</th>
              <th className="px-3 py-2 text-left font-medium">Links</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => {
              const wa = whatsappUrl(c.code);
              return (
                <tr key={c.id} className="border-b border-neutral-100 align-top last:border-0">
                  <td className="px-3 py-2">
                    <span className="font-mono font-semibold">{c.code}</span>
                    <div>
                      <Badge>{kindLabel[c.kind]}</Badge>
                    </div>
                  </td>
                  <td className="max-w-56 px-3 py-2 break-words">
                    {c.post ? (
                      <>
                        {channelLabel[c.post.channel]} · {postTitle(c.post)}
                        {c.post.creativeId && (
                          <Link href={`/content/${c.post.creativeId}`} className="block text-xs text-accent-strong hover:underline">
                            Open creative
                          </Link>
                        )}
                      </>
                    ) : (
                      c.label || "–"
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{peopleBy.get(c.id) ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{clicksBy(c.id, "WHATSAPP") + clicksBy(c.id, "SITE")}</td>
                  <td className="px-3 py-2">
                    <form action={setCodeFlow} className="flex gap-1">
                      <input type="hidden" name="id" value={c.id} />
                      <select name="flowId" defaultValue={c.flowId ?? ""} className={`${inputClass} w-40 py-1 text-xs`}>
                        <option value="">Default</option>
                        {flows.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                      <button className={`${secondaryButtonClass} py-1 text-xs`}>Set</button>
                    </form>
                  </td>
                  <td className="w-72 space-y-1 px-3 py-2">
                    <Copyable value={bioLink(c.code)} />
                    {wa && <Copyable value={wa} />}
                    {!wa && <p className="text-xs text-neutral-500">Message: {whatsappText(c.code)}</p>}
                    {c.kind === "CUSTOM" && (
                      <form action={deleteCustomCode}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="text-xs text-accent hover:underline">Delete code</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Add your own code</h2>
        <p className="text-sm text-neutral-600">
          For things that aren&apos;t posts: a flyer at a wedding fair, a collaboration, an ad. Print or share its link,
          and you&apos;ll see how many people it brought.
        </p>
        <form action={createCustomCode} className="grid gap-3 sm:grid-cols-[10rem_1fr_14rem_auto] sm:items-end">
          <Field label="Code">
            <input name="code" placeholder="MELA25" className={`${inputClass} font-mono uppercase`} required maxLength={16} />
          </Field>
          <Field label="What it's for">
            <input name="label" placeholder="Flyer at the Diwali wedding fair" className={inputClass} maxLength={80} />
          </Field>
          <Field label="Starts flow">
            <select name="flowId" defaultValue="" className={inputClass}>
              <option value="">Default</option>
              {flows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
          <button className={buttonClass}>Add code</button>
        </form>
      </Card>
    </div>
  );
}

export default function CodesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/content" className="text-neutral-600 hover:underline">
          ← Content
        </Link>
      </p>
      <PageTitle title="Codes and bio link" help={help.codes} />
      <Suspense fallback={<Loading />}>
        <Codes searchParams={searchParams} />
      </Suspense>
    </>
  );
}
