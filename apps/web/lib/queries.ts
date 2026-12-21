import "server-only";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { after } from "next/server";
import { AppError } from "@writeoff/shared";
import { calcRuns, importJobs, tokens } from "@writeoff/db";
import { db } from "./db";
import { isStuck, kick } from "./kick";

export async function currentRun(userId: string) {
  const [run] = await db
    .select()
    .from(calcRuns)
    .where(and(eq(calcRuns.userId, userId), eq(calcRuns.isCurrent, true)))
    .orderBy(desc(calcRuns.createdAt))
    .limit(1);
  return run;
}

/** Most imports and recalculations one account can start in an hour. */
const JOBS_PER_HOUR = 120;

/**
 * Queue a refresh/recalculation and start it. Joins a job that is still waiting. If one is already running
 * it may have read the wallets and answers before this change, so a follow-up is queued behind it.
 */
export async function enqueueImport(userId: string): Promise<{ jobId: string; existing: boolean }> {
  const [active] = await db
    .select({ id: importJobs.id })
    .from(importJobs)
    .where(and(eq(importJobs.userId, userId), eq(importJobs.status, "queued")))
    .limit(1);
  if (active) {
    after(() => kick(active.id));
    return { jobId: active.id, existing: true };
  }
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(importJobs)
    .where(and(eq(importJobs.userId, userId), gte(importJobs.createdAt, new Date(Date.now() - 3_600_000))));
  if ((recent?.n ?? 0) >= JOBS_PER_HOUR) throw new AppError("RATE_LIMITED", "That's a lot of recalculating. Wait a few minutes, then try again.");
  const [job] = await db.insert(importJobs).values({ userId }).returning({ id: importJobs.id });
  if (!job) throw new AppError("INTERNAL", "could not create import job");
  after(() => kick(job.id));
  return { jobId: job.id, existing: false };
}

export interface TokenMeta {
  symbol: string | null;
  name: string | null;
  iconUrl: string | null;
  decimals?: number | null;
}

/** Display metadata for mints (shared `tokens` table, filled by the worker). "SOL" is native SOL. */
export async function tokenMeta(mints: string[]): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {};
  const wanted = [...new Set(mints)].filter((m) => m !== "SOL");
  for (let i = 0; i < wanted.length; i += 5000) {
    const rows = await db
      .select({ mint: tokens.mint, symbol: tokens.symbol, name: tokens.name, iconUrl: tokens.iconUrl, decimals: tokens.decimals })
      .from(tokens)
      .where(inArray(tokens.mint, wanted.slice(i, i + 5000)));
    for (const r of rows) out[r.mint] = { symbol: r.symbol, name: r.name, iconUrl: r.iconUrl, decimals: r.decimals };
  }
  if (mints.includes("SOL")) out.SOL = { symbol: "SOL", name: "Solana", iconUrl: null, decimals: 9 };
  return out;
}

/** The user's queued or running import, if any (drives "Recalculating" states). */
export async function activeJob(userId: string) {
  const [job] = await db
    .select({ id: importJobs.id, status: importJobs.status, stage: importJobs.stage, createdAt: importJobs.createdAt, startedAt: importJobs.startedAt, heartbeatAt: importJobs.heartbeatAt })
    .from(importJobs)
    .where(and(eq(importJobs.userId, userId), inArray(importJobs.status, ["queued", "running"])))
    .orderBy(importJobs.createdAt)
    .limit(1);
  if (!job) return null;
  if (isStuck(job)) after(() => kick(job.id));
  return { id: job.id, status: job.status, stage: job.stage };
}
