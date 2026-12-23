import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Local uploads (.uploads/) pass through proxy.ts, which cuts bodies off at 10 MB by default. Production sends
    // files straight to Blob, so it keeps the default.
    ...(process.env.NODE_ENV === "development" && { proxyClientMaxBodySize: "500mb" }),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
