import { defineConfig } from "drizzle-kit";

// Generate:  pnpm --filter @writeoff/db generate   (writes SQL to ./migrations for review)
// Apply:     pnpm --filter @writeoff/db migrate    (dev/staging only; production goes through the
//            approved release pipeline, BLUEPRINT §14). `drizzle-kit push` is blocked by the repo hook.
export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  schemaFilter: ["public"],
  entities: { roles: { provider: "supabase" } },
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
