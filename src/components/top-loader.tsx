"use client";

import { useEffect } from "react";
import NextTopLoader, { useTopLoader } from "nextjs-toploader";

/**
 * The thread pulled across the top of the screen while a page loads. It starts by itself on every link; code that
 * navigates with router.push calls `start()` from useTopLoader first. Mounted once, in the root layout.
 */
export function TopLoader() {
  return (
    <NextTopLoader
      color="var(--thread-x)"
      height={4}
      shadow={false}
      showSpinner={false}
      showForHashAnchor={false}
      zIndex={100}
      template='<div class="bar" role="bar"></div>'
    />
  );
}

/**
 * Next shows a page's frame at once and fills it in as the data arrives. The bar would stop at the frame, so every
 * page loader holds it until the real content takes its place.
 */
export function HoldTopLoader() {
  const { start, done } = useTopLoader();
  useEffect(() => {
    start();
    return () => {
      done();
    };
    // Once per loader: the functions are new on every render but always do the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
