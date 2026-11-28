import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: {
    "/**": ["./supabase/**/*", "./node_modules/@electric-sql/pglite/dist/**/*"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
