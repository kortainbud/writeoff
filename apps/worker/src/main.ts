/**
 * Worker process (BLUEPRINT §6.3). Claims queued import jobs with FOR UPDATE SKIP LOCKED, so any
 * number of worker machines can run side by side without double-processing a job.
 *
 * ADR-004 (revised 26 Nov 2026): the queue is the `import_jobs` table itself rather than pg-boss.
 * Every unit of work (first import, refresh, recalculation after a fix-it answer) is an import job:
 * the fetch step is incremental, so a "recalculate" costs ~1 Helius call per wallet.
 *
 *   pnpm --filter @writeoff/worker start
 */
import { sql } from "drizzle-orm";
import { createHeliusClient, createTokenBucket, SupabaseRawStore } from "@writeoff/chain";
import { createDb } from "@writeoff/db";
import { runImport } from "./import";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

const { db, close } = createDb(undefined, { max: 8 });
const deps = {
  db,
  store: new SupabaseRawStore(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY")),
  helius: createHeliusClient({ apiKey: env("HELIUS_API_KEY"), limiter: createTokenBucket(Number(process.env.HELIUS_RPS ?? 50)) }),
  log: (m: string) => console.log(m),
};
const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2);
const log = (m: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg: m, ...extra }));

const MAX_ATTEMPTS = 3;

/**
 * Atomically claim the oldest queued job, or a running job whose worker went silent (no heartbeat
 * for 10 minutes: crash, deploy, network loss). Imports resume from the last stored page.
 * Jobs that have already been attempted MAX_ATTEMPTS times are failed instead of retried forever.
 */
async function claim(): Promise<string | null> {
  await db.execute(sql`
    update import_jobs set status = 'failed', error = 'gave up after repeated interruptions', finished_at = now()
    where status = 'running' and attempts >= ${MAX_ATTEMPTS}
      and coalesce(heartbeat_at, started_at, created_at) < now() - interval '10 minutes'`);
  const rows = await db.execute<{ id: string }>(sql`
    update import_jobs set status = 'running', started_at = coalesce(started_at, now()), heartbeat_at = now(), attempts = attempts + 1
    where id = (
      select id from import_jobs
      where status = 'queued'
         or (status = 'running' and attempts < ${MAX_ATTEMPTS}
             and coalesce(heartbeat_at, started_at, created_at) < now() - interval '10 minutes')
      order by created_at
      for update skip locked
      limit 1
    )
    returning id`);
  return rows[0]?.id ?? null;
}

let stopping = false;
async function loop(slot: number) {
  while (!stopping) {
    const id = await claim().catch((e: unknown) => {
      log("claim failed", { slot, error: String(e) });
      return null;
    });
    if (!id) {
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    const t0 = performance.now();
    log("job started", { slot, jobId: id });
    try {
      const r = await runImport(deps, id);
      log("job done", { slot, jobId: id, ms: Math.round(performance.now() - t0), tx: r.transactions, trades: r.trades, fixitOpen: r.calc.fixitOpen, stepsMs: r.timingsMs });
    } catch (e) {
      log("job failed", { slot, jobId: id, error: e instanceof Error ? e.message : String(e) });
    }
  }
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    log("stopping after current jobs");
    stopping = true;
  });
}
log("worker started", { concurrency });
await Promise.all(Array.from({ length: concurrency }, (_, i) => loop(i)));
await close();
