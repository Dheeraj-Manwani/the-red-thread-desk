import type { ReactNode } from "react";
import { Badge, Card } from "@/components/ui";

/** Note at the top of a parked feature's screen (see lib/coming-later.ts). */
export function ComingLater({ children }: { children: ReactNode }) {
  return (
    <Card className="space-y-2">
      <Badge tone="amber">Coming later</Badge>
      <p className="text-sm text-neutral-700">{children}</p>
    </Card>
  );
}
