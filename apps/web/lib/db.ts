import "server-only";
import { createDb } from "@writeoff/db";

// One pool per server instance (survives hot reload in dev).
const g = globalThis as unknown as { __writeoffDb?: ReturnType<typeof createDb> };
g.__writeoffDb ??= createDb(process.env.DATABASE_URL, { max: 5 });

/** Server-only Postgres access. Every query MUST filter by the session user's id. */
export const db = g.__writeoffDb.db;
