import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { saveSequence } from "@/app/actions";
import { InfoButton } from "@/components/info-button";
import { buttonClass, Card, Field, inputClass, Loading } from "@/components/ui";
import { help } from "@/content/help";
import { bodyText, variableCount } from "@/lib/broadcasts";
import { comingLater } from "@/lib/coming-later";
import { db } from "@/lib/db";
import { MAX_SEQUENCE_STEPS, startLabels } from "@/lib/followups";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ saved?: string }>;

async function Editor({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [sequence, templates] = await Promise.all([
    db.sequence.findUnique({ where: { id }, include: { steps: { orderBy: { position: "asc" } } } }),
    db.waTemplate.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" } }),
  ]);
  if (!sequence) notFound();
  const rows = Array.from({ length: MAX_SEQUENCE_STEPS }, (_, i) => sequence.steps[i] ?? null);

  return (
    <form action={saveSequence} className="space-y-4">
      <input type="hidden" name="id" value={sequence.id} />
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/sequences" className="text-sm text-neutral-600 hover:underline">
          ← Follow-ups
        </Link>
        <h1 className="text-xl font-semibold">{sequence.name}</h1>
        <InfoButton help={help.sequence} />
      </div>
      {sp.saved && <p className="text-sm text-green-700">Saved. Changes apply to people already in it at their next step.</p>}

      <Card className="space-y-3">
        <Field label="Name">
          <input name="name" defaultValue={sequence.name} required maxLength={80} className={inputClass} />
        </Field>
        <p className="text-sm text-neutral-600">
          Starts when: {startLabels[sequence.startsOn].toLowerCase()}. It&apos;s {sequence.active ? "on" : "off"}
          {comingLater.followUps ? ": follow-ups will be enabled in the future." : ": switch it on the Follow-ups screen."}
        </p>
        <p className="text-xs text-neutral-500">
          In messages, {"{name}"} becomes their first name; {"{order}"}, {"{amount}"} and {"{link}"} the order number,
          amount and payment link (payment follow-ups only); {"{form}"} the details form link (details reminders only).
        </p>
      </Card>

      {rows.map((step, i) => (
        <Card key={i} className="space-y-3">
          <h2 className="font-medium">
            Step {i + 1}
            {!step && <span className="ml-2 text-xs font-normal text-neutral-500">(empty: fill in to add a step)</span>}
          </h2>
          <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
            <Field label="Wait (hours)" hint={i === 0 ? "After it starts." : "After the previous step."}>
              <input
                name={`delay_${i}`}
                type="number"
                min={1}
                max={720}
                defaultValue={step?.delayHours ?? 24}
                className={inputClass}
              />
            </Field>
            <Field label="Message" hint="Sent while Meta's 24-hour window is open. Leave empty to remove the step.">
              <textarea name={`text_${i}`} rows={3} maxLength={1000} defaultValue={step?.text ?? ""} className={inputClass} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="WhatsApp template when the window is closed"
              hint="Optional. Without one, the step becomes a task for you on Today. Marketing templates go only to people who opted in to offers."
            >
              <select name={`template_${i}`} defaultValue={step?.templateId ?? ""} className={inputClass}>
                <option value="">No template: make a task for me</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.category.toLowerCase()}, {variableCount(t.components)} blanks): {bodyText(t.components).slice(0, 60)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Template blanks" hint="One line per {{1}}, {{2}}… The same {name}, {order}, {amount}, {link}, {form} work here.">
              <textarea name={`params_${i}`} rows={2} defaultValue={step?.templateParams.join("\n") ?? ""} className={inputClass} placeholder="{name}" />
            </Field>
          </div>
        </Card>
      ))}

      <button className={buttonClass}>Save sequence</button>
    </form>
  );
}

export default function SequencePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading />}>
      <Editor params={params} searchParams={searchParams} />
    </Suspense>
  );
}
