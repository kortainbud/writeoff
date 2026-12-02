import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@writeoff/engine", "@writeoff/shared", "@writeoff/db"],
  poweredByHeader: false,
  // Lets a production build run beside `next dev` without sharing .next (local checks only).
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default config;
