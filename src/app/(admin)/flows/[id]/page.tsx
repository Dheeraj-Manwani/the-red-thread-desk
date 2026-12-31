import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FlowBuilder } from "@/app/(admin)/flows/[id]/flow-builder";
import { InfoButton } from "@/components/info-button";
import { BackLink, Loading } from "@/components/ui";
import { help } from "@/content/help";
import { db } from "@/lib/db";
import { parseGraph } from "@/lib/flows/graph";

async function Builder({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [flow, packages, tags] = await Promise.all([
    db.flow.findUnique({ where: { id } }),
    db.package.findMany({
      where: { active: true },
      orderBy: [{ position: "asc" }, { priceInr: "asc" }],
      select: { name: true, priceInr: true },
    }),
    db.tag.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);
  if (!flow) notFound();
  return (
    <FlowBuilder
      flowId={flow.id}
      initialName={flow.name}
      initialGraph={parseGraph(flow.graph)}
      packages={packages}
      tags={tags.map((t) => t.name)}
    />
  );
}

export default function FlowPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    // Full width: the canvas needs more room than the 5xl column.
    <div className="w-full">
      <div className="flex items-start justify-between gap-3">
        <BackLink href="/flows" label="Flows" />
        <InfoButton help={help.flowBuilder} />
      </div>
      <Suspense fallback={<Loading shape="canvas" />}>
        <Builder params={params} />
      </Suspense>
    </div>
  );
}
