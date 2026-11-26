import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/worker/src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["packages/engine/src/**"],
      thresholds: { branches: 90 },
    },
  },
});
