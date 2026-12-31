"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "@/components/toast";
import { inputClass, secondaryButtonClass } from "@/components/ui";

/** Copies text and says so on the button for two seconds. */
export function CopyButton({ value, label = "Copy", className = secondaryButtonClass }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        } catch {
          toast("Your browser blocked copying. Select the text and copy it by hand.", "error");
        }
      }}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

/** A link to share: shown in full, with a button that copies it. */
export function CopyField({ value, label = "Link to copy" }: { value: string; label?: string }) {
  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className={`${inputClass} min-w-0 bg-neutral-50 text-xs text-neutral-600`}
      />
      <CopyButton value={value} className={`${secondaryButtonClass} shrink-0`} />
    </div>
  );
}
