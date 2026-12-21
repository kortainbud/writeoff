import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { disposals } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun, tokenMeta } from "@/lib/queries";

/** Per-token schedule for a tax year (UI-TOK index, report schedule). Memecoins only. */
const Query = z.object({ year: z.string().regex(/^\d{4}(-\d{2})?$/) });

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const { year } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const run = await currentRun(userId);
  if (!run) return ok({ items: [] });
  const rows = await db
    .select({
      asset: disposals.asset,
      sales: sql<number>`count(*)::int`,
      proceeds: sql<string>`sum(${disposals.proceedsGbp})::text`,
      cost: sql<string>`sum(${disposals.costGbp})::text`,
      gain: sql<string>`sum(${disposals.gainGbp})::text`,
    })
    .from(disposals)
    .where(and(eq(disposals.calcRunId, run.id), eq(disposals.taxYear, year), eq(disposals.assetRole, "token")))
    .groupBy(disposals.asset)
    .orderBy(sql`sum(${disposals.gainGbp}) desc`);
  const meta = await tokenMeta(rows.map((r) => r.asset));
  return ok({
    items: rows.map((r) => ({ mint: r.asset, ...(meta[r.asset] ?? { symbol: null, name: null, iconUrl: null }), sales: r.sales, proceedsGbp: dec(r.proceeds), costGbp: dec(r.cost), gainGbp: dec(r.gain) })),
  });
});
