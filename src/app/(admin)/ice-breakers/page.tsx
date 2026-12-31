import { Suspense } from "react";
import { connection } from "next/server";
import { deleteIceBreaker, republishIceBreakers, saveIceBreaker } from "@/app/actions";
import { buttonClass, Card, dangerButtonClass, Field, inputClass, Loading, PageTitle, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import type { Channel, IceBreaker } from "@/generated/prisma/client";
import { channelLabel } from "@/lib/channels";
import { db } from "@/lib/db";
import { listIceBreakers, MAX_ICE_BREAKERS } from "@/lib/engine/icebreakers";
import { ActionForm, SubmitButton } from "@/components/pending";

type FlowOption = { id: string; name: string };

function IceBreakerFields({ channel, item, flows }: { channel: Channel; item?: IceBreaker; flows: FlowOption[] }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="channel" value={channel} />
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <Field label="Question" hint="80 characters max. Shown as a button on a new chat.">
          <input
            name="question"
            defaultValue={item?.question}
            maxLength={80}
            required
            className={inputClass}
            placeholder="What packages do you have?"
          />
        </Field>
        <Field label="Position">
          <input name="position" type="number" min={0} defaultValue={item?.position ?? 0} className={inputClass} />
        </Field>
      </div>
      <Field label="Start a flow" hint="Runs instead of the reply and link below.">
        <select name="flowId" defaultValue={item?.flowId ?? ""} className={inputClass}>
          <option value="">None: send the reply</option>
          {flows.map((f) => (
            <option key={f.id} value={f.id}>
              Flow: {f.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Reply">
        <textarea name="reply" rows={2} defaultValue={item?.reply} className={inputClass} />
      </Field>
      <Field label="Link (optional)" hint="Sent as a tracked short link after the reply.">
        <input name="linkUrl" type="url" defaultValue={item?.linkUrl ?? ""} className={inputClass} placeholder="https://..." />
      </Field>
    </>
  );
}

async function ChannelSection({ channel, flows }: { channel: Channel; flows: FlowOption[] }) {
  const items = await listIceBreakers(channel);
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg leading-snug font-semibold">{channelLabel[channel]}</h2>
        <ActionForm action={republishIceBreakers}>
          <input type="hidden" name="channel" value={channel} />
          <SubmitButton className={secondaryButtonClass}>Publish again</SubmitButton>
        </ActionForm>
      </div>
      {items.length === 0 && <p className="text-sm text-neutral-500">No questions yet. Add the one people ask you most.</p>}
      {items.map((item) => (
        <details key={item.id} className="rounded-lg border border-neutral-200 p-3">
          <summary className="cursor-pointer text-sm font-medium">{item.question}</summary>
          <ActionForm action={saveIceBreaker} className="mt-3 space-y-3">
            <IceBreakerFields channel={channel} item={item} flows={flows} />
            <SubmitButton className={buttonClass}>Save and publish</SubmitButton>
          </ActionForm>
          <ActionForm action={deleteIceBreaker} className="mt-2">
            <input type="hidden" name="id" value={item.id} />
            <SubmitButton
              className={dangerButtonClass}
              confirm={{ title: "Delete this question?", body: "New chats stop showing it.", action: "Delete question" }}
            >
              Delete this question
            </SubmitButton>
          </ActionForm>
        </details>
      ))}
      {items.length < MAX_ICE_BREAKERS && (
        <ActionForm action={saveIceBreaker} className="space-y-3 border-t border-neutral-100 pt-4">
          <h3 className="text-base font-semibold">Add a question</h3>
          <IceBreakerFields channel={channel} flows={flows} />
          <SubmitButton className={buttonClass}>Add and publish</SubmitButton>
        </ActionForm>
      )}
    </Card>
  );
}

async function IceBreakers() {
  await connection();
  const flows = await db.flow.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-4">
      <ChannelSection channel="INSTAGRAM" flows={flows} />
      <ChannelSection channel="FACEBOOK" flows={flows} />
      <ChannelSection channel="WHATSAPP" flows={flows} />
    </div>
  );
}

export default function IceBreakersPage() {
  return (
    <>
      <PageTitle title="Ice breakers" help={help.iceBreakers} />
      <Suspense fallback={<Loading shape="form" />}>
        <IceBreakers />
      </Suspense>
    </>
  );
}
