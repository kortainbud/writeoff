import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@writeoff/engine", "@writeoff/shared"],
  poweredByHeader: false,
};

export default config;
