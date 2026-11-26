import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { calcRuns, importJobs } from "@writeoff/db";
import { db } from "./db";

export async function currentRun(userId: string) {
  const [run] = await db
    .select()
    .from(calcRuns)
    .where(and(eq(calcRuns.userId, userId), eq(calcRuns.jurisdiction, "UK"), eq(calcRuns.isCurrent, true)))
    .orderBy(desc(calcRuns.createdAt))
    .limit(1);
  return run;
}

/** Queue a refresh/recalculation unless one is already waiting or running (1 per user). */
export async function enqueueImport(userId: string): Promise<{ jobId: string; existing: boolean }> {
  const [active] = await db
    .select({ id: importJobs.id })
    .from(importJobs)
    .where(and(eq(importJobs.userId, userId), inArray(importJobs.status, ["queued", "running"])))
    .limit(1);
  if (active) return { jobId: active.id, existing: true };
  const [job] = await db.insert(importJobs).values({ userId }).returning({ id: importJobs.id });
  if (!job) throw new AppError("INTERNAL", "could not create import job");
  return { jobId: job.id, existing: false };
}
