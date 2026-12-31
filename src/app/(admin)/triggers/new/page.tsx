import { Suspense } from "react";
import { connection } from "next/server";
import { Loading, PageTitle, TabLink, Tabs } from "@/components/ui";
import { help } from "@/content/help";
import { TriggerForm } from "@/app/(admin)/triggers/trigger-form";
import { triggerTypes, type TriggerTypeKey as TypeKey } from "@/app/(admin)/triggers/trigger-types";

async function NewTrigger({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await connection();
  const { type } = await searchParams;
  const key: TypeKey = type && type in triggerTypes ? (type as TypeKey) : "ig-comment";
  const { channel, kind } = triggerTypes[key];
  return (
    <>
      <Tabs label="What it answers" className="mb-6">
        {(Object.keys(triggerTypes) as TypeKey[]).map((k) => (
          <TabLink key={k} href={`/triggers/new?type=${k}`} active={k === key}>
            {triggerTypes[k].label}
          </TabLink>
        ))}
      </Tabs>
      <TriggerForm key={key} channel={channel} kind={kind} />
    </>
  );
}

export default function NewTriggerPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  return (
    <>
      <PageTitle title="New automation" help={help.automationNew} back={{ href: "/triggers", label: "Automations" }} />
      <Suspense fallback={<Loading shape="form" />}>
        <NewTrigger searchParams={searchParams} />
      </Suspense>
    </>
  );
}
