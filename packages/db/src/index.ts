import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * from "./schema";
export { schema };

/**
 * Server/worker-only database client. Uses DATABASE_URL (the Postgres role bypasses RLS),
 * so never import this into browser code; user-facing reads go through Supabase with RLS.
 */
export function createDb(url: string = process.env.DATABASE_URL ?? "", opts: { max?: number } = {}) {
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: opts.max ?? 10, prepare: false });
  return { db: drizzle(client, { schema }), close: () => client.end() };
}
