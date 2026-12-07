import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The LinkedIn CSV (up to 4 MB; Vercel allows 4.5 MB per request) is sent through server actions: raise the default 1 MB limit.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
