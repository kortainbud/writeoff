import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@writeoff/engine", "@writeoff/shared", "@writeoff/db"],
  poweredByHeader: false,
  // The crypto and memecoin tax calculators were merged into one product (3 Dec 2026).
  async redirects() {
    return [{ source: "/products/crypto-tax-calculator", destination: "/products/memecoin-tax-calculator", permanent: true }];
  },
  // Lets a production build run beside `next dev` without sharing .next (local checks only).
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default config;
