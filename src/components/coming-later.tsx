import type { ReactNode } from "react";
import { Notice } from "@/components/ui";

/** Note at the top of a parked feature's screen (see lib/coming-later.ts). */
export function ComingLater({ children }: { children: ReactNode }) {
  return (
    <Notice tone="warning">
      <p className="font-semibold">Coming later</p>
      <p>{children}</p>
    </Notice>
  );
}
