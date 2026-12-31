"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** The Red Thread mark: a loop of thread. In the menu, its loose end runs down to the screen you're on. */
export function ThreadMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <circle cx="14" cy="14" r="11.5" fill="none" stroke="#b5132e" strokeWidth="4.5" />
      <circle cx="14" cy="14" r="11.5" fill="none" stroke="#f2b11c" strokeWidth="4.5" strokeDasharray="1.8 7.23" strokeDashoffset="3" />
    </svg>
  );
}

/**
 * Wraps a menu and runs the thread from its start to the current link (aria-current="page"), ending in a knot. When
 * you go somewhere else, the thread runs on or pulls back to it. `where` is the current address, so it knows to look.
 */
export function ThreadTrail({
  where,
  axis = "y",
  from = 0,
  className = "",
  children,
}: {
  where: string;
  axis?: "x" | "y";
  /** Where the thread starts, in px from the top (or left). */
  from?: number;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [end, setEnd] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const link = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link) return setEnd(null);
      const a = el.getBoundingClientRect();
      const b = link.getBoundingClientRect();
      setEnd(axis === "y" ? b.top - a.top + b.height / 2 : b.left - a.left + b.width / 2);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [where, axis]);

  const size = Math.max(0, (end ?? from) - from);
  return (
    <div ref={box} className={`relative ${className}`}>
      {axis === "y" ? (
        <span aria-hidden className="pointer-events-none absolute left-[15px] w-1 transition-[height] duration-300 ease-out" style={{ top: from, height: size }}>
          <span className="thread-y absolute inset-0 rounded-b-full" />
          {end !== null && <Knot className="-bottom-[5px] -left-[3px]" />}
        </span>
      ) : (
        <span aria-hidden className="pointer-events-none absolute -top-[3px] h-1 transition-[width] duration-300 ease-out" style={{ left: from, width: size }}>
          <span className="thread-x absolute inset-0 rounded-r-full" />
          {end !== null && <Knot className="-top-[3px] -right-[5px]" />}
        </span>
      )}
      {children}
    </div>
  );
}

const Knot = ({ className }: { className: string }) => (
  <span className={`absolute h-2.5 w-2.5 rounded-full border-2 border-kumkum bg-haldi ${className}`} />
);
