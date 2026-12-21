/**
 * Running queued imports, shared by the long-lived worker (main.ts) and the web app's /api/worker function.
 * Any number of runners can work side by side: a job is claimed atomically, and one user never has two
 * jobs running at once.
 */
import { sql } from "drizzle-orm";
import { createHeliusClient, createTokenBucket, SupabaseRawStore } from "@writeoff/chain";
import type { createDb } from "@writeoff/db";
import type { ImportDeps } from "./import";

export { runImport } from "./import";

type Db = ReturnType<typeof createDb>["db"];

const MAX_ATTEMPTS = 3;
/** A running job silent for this long is treated as dead (jobs report in every minute). */
export const STALE_MINUTES = 4;

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

export function importDeps(db: Db, log: (m: string) => void = () => {}): ImportDeps {
  return {
    db,
    store: new SupabaseRawStore(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY")),
    helius: createHeliusClient({ apiKey: env("HELIUS_API_KEY"), limiter: createTokenBucket(Number(process.env.HELIUS_RPS ?? 50)) }),
    log,
  };
}

/**
 * Atomically claim a job: the given one, or the oldest available. Available means queued, or running but
 * silent (crash, deploy, time limit). Imports resume from the last stored page.
 */
export async function claimJob(db: Db, jobId?: string): Promise<{ id: string; userId: string } | null> {
  const silent = sql.raw(`now() - interval '${STALE_MINUTES} minutes'`);
  await db.execute(sql`
    update import_jobs set status = 'failed', error = 'gave up after repeated interruptions', finished_at = now()
    where status = 'running' and attempts >= ${MAX_ATTEMPTS}
      and coalesce(heartbeat_at, started_at, created_at) < ${silent}`);
  return db.transaction(async (tx) => {
    // One claim at a time, so two jobs of the same user can't both start.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('writeoff:claim'))`);
    const rows = await tx.execute<{ id: string; user_id: string }>(sql`
      update import_jobs set status = 'running', started_at = coalesce(started_at, now()), heartbeat_at = now(), attempts = attempts + 1
      where id = (
        select j.id from import_jobs j
        where (j.status = 'queued'
           or (j.status = 'running' and j.attempts < ${MAX_ATTEMPTS}
               and coalesce(j.heartbeat_at, j.started_at, j.created_at) < ${silent}))
          ${jobId ? sql`and j.id = ${jobId}` : sql``}
          and not exists (
            select 1 from import_jobs o
            where o.user_id = j.user_id and o.id <> j.id and o.status = 'running'
              and coalesce(o.heartbeat_at, o.started_at, o.created_at) >= ${silent})
        order by j.created_at
        for update skip locked
        limit 1
      )
      returning id, user_id`);
    const r = rows[0];
    return r ? { id: r.id, userId: r.user_id } : null;
  });
}

/**
 * Privacy policy: free previews (anonymous accounts) are deleted after 30 days without a visit. Deletes a
 * few at a time; paid or signed-in accounts are never touched. Returns how many were removed.
 */
export async function purgeOldPreviews(db: Db, limit = 5): Promise<number> {
  const rows = await db.execute<{ id: string }>(sql`
    select a.id from auth.users a
    where a.is_anonymous
      and greatest(a.created_at, coalesce(a.last_sign_in_at, a.created_at)) < now() - interval '30 days'
      and not exists (select 1 from auth.sessions s where s.user_id = a.id and greatest(s.created_at, coalesce(s.updated_at, s.created_at)) > now() - interval '30 days')
      and not exists (select 1 from public.import_jobs j where j.user_id = a.id and j.created_at > now() - interval '30 days')
      and not exists (select 1 from public.purchases p where p.user_id = a.id)
    limit ${limit}`);
  for (const { id } of rows) {
    await db.transaction(async (tx) => {
      // Legs first by user (indexed); the rest cascades from the account.
      await tx.execute(sql`delete from public.event_legs where user_id = ${id}`);
      await tx.execute(sql`delete from auth.users where id = ${id} and is_anonymous`);
    });
  }
  return rows.length;
}
