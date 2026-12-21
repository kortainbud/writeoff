import { and, asc, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@writeoff/shared";
import { importJobs } from "@writeoff/db";
import { claimJob, importDeps, purgeOldPreviews, runImport } from "@writeoff/worker/runner";
import { body, ok, route } from "@/lib/api";
import { db } from "@/lib/db";
import { isWorkerCall, kick } from "@/lib/kick";

/**
 * Runs one import. Called only by the app itself (lib/kick.ts), never by browsers. Answers straight away and
 * works in the background. If the time limit cuts a long import short, the progress check starts it again
 * and it resumes from the last stored page.
 */
export const maxDuration = 300;

const Job = z.object({ jobId: z.uuid() });
const log = (msg: string, extra: Record<string, unknown>) => console.log(JSON.stringify({ msg, ...extra }));

export const POST = route(async (req) => {
  if (!isWorkerCall(req)) throw new AppError("FORBIDDEN", "Not allowed");
  const { jobId } = await body(req, Job);
  const job = await claimJob(db, jobId);
  if (!job) return ok({ started: false });
  after(async () => {
    const t0 = performance.now();
    try {
      const r = await runImport(importDeps(db), job.id);
      log("job done", { jobId: job.id, ms: Math.round(performance.now() - t0), tx: r.transactions, trades: r.trades, stepsMs: r.timingsMs });
    } catch (e) {
      console.error(JSON.stringify({ msg: "job failed", jobId: job.id, error: e instanceof Error ? e.message : String(e) }));
    }
    // Answers or wallets that came in while this ran are waiting in a follow-up job.
    const [next] = await db
      .select({ id: importJobs.id })
      .from(importJobs)
      .where(and(eq(importJobs.userId, job.userId), eq(importJobs.status, "queued")))
      .orderBy(asc(importJobs.createdAt))
      .limit(1);
    if (next) await kick(next.id);
    const purged = await purgeOldPreviews(db).catch((e: unknown) => (console.error(JSON.stringify({ msg: "purge failed", error: String(e) })), 0));
    if (purged) log("old previews deleted", { purged });
  });
  return ok({ started: true }, 202);
});
