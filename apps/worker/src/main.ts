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
import { createDb } from "@writeoff/db";
import { claimJob, importDeps, runImport } from "./runner";

const { db, close } = createDb(undefined, { max: 8 });
const deps = importDeps(db, (m) => console.log(m));
const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2);
const log = (m: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg: m, ...extra }));

let stopping = false;
async function loop(slot: number) {
  while (!stopping) {
    const id = await claimJob(db).then((j) => j?.id ?? null).catch((e: unknown) => {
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
