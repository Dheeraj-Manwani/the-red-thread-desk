"use client";

import { useEffect } from "react";
import Link from "next/link";
import { buttonClass, Empty, secondaryButtonClass } from "@/components/ui";

/** A screen that couldn't load: says so in plain words, and the menu keeps working around it. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert">
      <Empty
        title="This screen didn't load"
        action={
          <>
            <button type="button" className={buttonClass} onClick={retry}>
              Try again
            </button>
            <Link href="/" className={secondaryButtonClass}>
              Go to Today
            </Link>
          </>
        }
      >
        Nothing you saved is lost. If it keeps happening, check your internet, then Settings for anything marked Needed.
      </Empty>
    </div>
  );
}
