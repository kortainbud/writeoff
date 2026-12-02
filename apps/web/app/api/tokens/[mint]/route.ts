import { and, eq, sql } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { disposals, poolBalances } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun, tokenMeta } from "@/lib/queries";

/** One token's story (UI-TOK): totals across all years, per-year gains, what's left in the pool. */
export const GET = route<{ params: Promise<{ mint: string }> }>(async (req, { params }) => {
  const { userId } = await requireUser(req);
  const { mint } = await params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) && mint !== "SOL") throw new AppError("NOT_FOUND", "Token not found");
  const meta = (await tokenMeta([mint]))[mint] ?? { symbol: null, name: null, iconUrl: null };
  const run = await currentRun(userId);
  if (!run) return ok({ mint, ...meta, years: [], pool: null });
  const years = await db
    .select({
      taxYear: disposals.taxYear,
      sales: sql<number>`count(*)::int`,
      proceeds: sql<string>`sum(${disposals.proceedsGbp})::text`,
      cost: sql<string>`sum(${disposals.costGbp})::text`,
      gain: sql<string>`sum(${disposals.gainGbp})::text`,
    })
    .from(disposals)
    .where(and(eq(disposals.calcRunId, run.id), eq(disposals.asset, mint)))
    .groupBy(disposals.taxYear)
    .orderBy(disposals.taxYear);
  const [pool] = await db.select().from(poolBalances).where(and(eq(poolBalances.calcRunId, run.id), eq(poolBalances.asset, mint)));
  return ok({
    mint,
    ...meta,
    years: years.map((y) => ({ taxYear: y.taxYear, sales: y.sales, proceedsGbp: dec(y.proceeds), costGbp: dec(y.cost), gainGbp: dec(y.gain) })),
    pool: pool ? { quantityRaw: pool.quantityRaw, costGbp: dec(pool.costGbp) } : null,
  });
});
