import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createCustomCode, deleteCustomCode, setCodeFlow, setDefaultCodeFlow } from "@/app/actions";
import { Badge, buttonClass, Card, dangerButtonClass, Field, inputClass, Loading, Notice, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { bioLink, whatsappText, whatsappUrl } from "@/lib/bio";
import { channelLabel } from "@/lib/channels";
import { postTitle, peopleCount } from "@/lib/content";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/pending";
import { CopyField } from "@/components/copy-field";

const kindLabel = { POST: "post", BIO: "bio page", CUSTOM: "yours" } as const;

async function Codes() {
  await connection();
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
      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">Your link-in-bio page</h2>
        <p className="text-sm text-neutral-600">
          Put this link in your Instagram bio and on your YouTube channel page. People see a few designs and a
          “Chat with us on WhatsApp” button that types the code for them.
        </p>
        <CopyField value={bioLink("BIO")} label="Link for your bio" />
        <div className="flex flex-wrap gap-2">
          <a href="/go" target="_blank" rel="noreferrer" className={secondaryButtonClass}>
            Open the page
          </a>
        </div>
        {!hasNumber && (
          <Notice tone="warning">
            The WhatsApp button doesn&apos;t work yet: your WhatsApp number hasn&apos;t been added. Whoever set up the app can
            add it as WHATSAPP_DISPLAY_NUMBER.
          </Notice>
        )}
        {bio && (
          <p className="text-xs text-neutral-500">
            {clicksBy(bio.id, "WHATSAPP")} taps on WhatsApp, {clicksBy(bio.id, "SITE")} on your site.{" "}
            {peopleCount(peopleBy.get(bio.id) ?? 0)} sent the code.
          </p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">When a code arrives</h2>
        <p className="text-sm text-neutral-600">
          The app notes where the person came from. If they aren&apos;t already in a flow, it starts the code&apos;s own flow,
          or this one for codes without their own. With no flow, the message goes on to your keyword automations and
          the Inbox as usual.
        </p>
        <ActionForm action={setDefaultCodeFlow} className="flex flex-wrap gap-2">
          <select name="flowId" defaultValue={defaultFlowId ?? ""} className={`${inputClass} w-72!`}>
            <option value="">No default flow</option>
            {flows.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <SubmitButton className={buttonClass}>Save</SubmitButton>
        </ActionForm>
      </Card>

      <Card flush className="overflow-x-auto">
        <h2 className="px-4 pt-4 pb-2 text-lg font-semibold sm:px-5">All codes</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>For</th>
              <th className="num">People</th>
              <th className="num">Bio taps</th>
              <th>Starts flow</th>
              <th>Links</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => {
              const wa = whatsappUrl(c.code);
              return (
                <tr key={c.id}>
                  <td>
                    <span className="font-semibold">{c.code}</span>
                    <div>
                      <Badge>{kindLabel[c.kind]}</Badge>
                    </div>
                  </td>
                  <td className="max-w-56 break-words">
                    {c.post ? (
                      <>
                        {channelLabel[c.post.channel]}: {postTitle(c.post)}
                        {c.post.creativeId && (
                          <Link href={`/content/${c.post.creativeId}`} className="block text-xs text-accent-strong hover:underline">
                            Open the video
                          </Link>
                        )}
                      </>
                    ) : (
                      c.label || "–"
                    )}
                  </td>
                  <td className="num">{peopleBy.get(c.id) ?? 0}</td>
                  <td className="num">{clicksBy(c.id, "WHATSAPP") + clicksBy(c.id, "SITE")}</td>
                  <td>
                    <ActionForm action={setCodeFlow} className="flex gap-1">
                      <input type="hidden" name="id" value={c.id} />
                      <select name="flowId" defaultValue={c.flowId ?? ""} className={`${inputClass} w-40!`}>
                        <option value="">Default</option>
                        {flows.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                      <SubmitButton className={secondaryButtonClass}>Set</SubmitButton>
                    </ActionForm>
                  </td>
                  <td className="w-72 space-y-1">
                    <CopyField value={bioLink(c.code)} />
                    {wa && <CopyField value={wa} />}
                    {!wa && <p className="text-xs text-neutral-500">Message: {whatsappText(c.code)}</p>}
                    {c.kind === "CUSTOM" && (
                      <ActionForm action={deleteCustomCode}>
                        <input type="hidden" name="id" value={c.id} />
                        <SubmitButton
                          className={dangerButtonClass}
                          confirm={{ title: `Delete ${c.code}?`, body: "Links with this code stop counting people.", action: "Delete code" }}
                        >
                          Delete code
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">Add your own code</h2>
        <p className="text-sm text-neutral-600">
          For things that aren&apos;t posts: a flyer at a wedding fair, a collaboration, an ad. Print or share its link,
          and you&apos;ll see how many people it brought.
        </p>
        <ActionForm action={createCustomCode} className="grid gap-3 sm:grid-cols-[10rem_1fr_14rem_auto] sm:items-end">
          <Field label="Code">
            <input name="code" placeholder="MELA25" className={`${inputClass} uppercase`} required maxLength={16} />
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
          <SubmitButton className={buttonClass}>Add code</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

export default function CodesPage() {
  return (
    <>
      <PageTitle title="Codes and bio link" help={help.codes} back={{ href: "/content", label: "Content" }} />
      <Suspense fallback={<Loading shape="table" />}>
        <Codes />
      </Suspense>
    </>
  );
}
