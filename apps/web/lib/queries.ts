import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { calcRuns, importJobs, tokens } from "@writeoff/db";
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
    .select({ id: importJobs.id, status: importJobs.status, stage: importJobs.stage })
    .from(importJobs)
    .where(and(eq(importJobs.userId, userId), inArray(importJobs.status, ["queued", "running"])))
    .orderBy(desc(importJobs.createdAt))
    .limit(1);
  return job ?? null;
}
