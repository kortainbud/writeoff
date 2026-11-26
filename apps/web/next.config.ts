import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@writeoff/engine", "@writeoff/shared", "@writeoff/db"],
  poweredByHeader: false,
};

export default config;
