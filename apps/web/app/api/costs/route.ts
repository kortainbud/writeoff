import { and, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { periodBounds } from "@writeoff/shared";
import { events } from "@writeoff/db";
import { ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun } from "@/lib/queries";

/**
 * Cost analysis: what trading cost in fees for the year, by type and by month, in lamports (exact).
 * Failed transactions are counted separately: they only ever cost their fee. Display-only; the tax
 * figures use the per-trade fees already in the calculation.
 */
const Query = z.object({ year: z.string().regex(/^\d{4}(-\d{2})?$/) });
const TRADES = sql`${events.kind} in ('buy', 'sell', 'swap_token_token')`;

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const { year } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { start, end } = periodBounds(year, (await currentRun(userId))?.jurisdiction);
  const where = and(eq(events.userId, userId), gte(events.blockTime, start), lt(events.blockTime, end));
  const sums = {
    base: sql<string>`coalesce(sum(${events.feeBase}), 0)::text`,
    priority: sql<string>`coalesce(sum(${events.feePriority}), 0)::text`,
    jitoTip: sql<string>`coalesce(sum(${events.jitoTip}), 0)::text`,
    platform: sql<string>`coalesce(sum(${events.platformFee}), 0)::text`,
  };
  const [[total], months, [counts]] = await Promise.all([
    db.select(sums).from(events).where(where),
    db
      .select({ month: sql<string>`to_char(${events.blockTime} at time zone 'UTC', 'YYYY-MM')`, ...sums })
      .from(events)
      .where(where)
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({
        trades: sql<number>`count(*) filter (where ${TRADES})::int`,
        failed: sql<number>`count(*) filter (where ${events.kind} = 'failed')::int`,
        failedFees: sql<string>`coalesce(sum(${events.feeBase} + ${events.feePriority} + ${events.jitoTip}) filter (where ${events.kind} = 'failed'), 0)::text`,
        tradeFees: sql<string>`coalesce(sum(${events.feeBase} + ${events.feePriority} + ${events.jitoTip} + ${events.platformFee}) filter (where ${TRADES}), 0)::text`,
      })
      .from(events)
      .where(where),
  ]);
  return ok({ year, total, months, ...counts });
});
