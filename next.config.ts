import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // El CSV de LinkedIn (hasta 4 MB; Vercel admite 4,5 MB por petición) viaja en server actions: subir el límite por defecto de 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
