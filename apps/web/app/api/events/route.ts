import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { ukTaxYearBounds } from "@writeoff/shared";
import { disposals, eventLegs, events } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun } from "@/lib/queries";

/**
 * Trades table (UI-TRD, BLUEPRINT §10.2 GET /api/events). Cursor pagination, newest first.
 * Each row carries its legs and, for sales, the gain and matching rules from the current run.
 */
const Query = z.object({
  year: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  kind: z.string().optional(), // comma-separated event kinds
  mint: z.string().max(64).optional(),
  cursor: z.string().optional(), // "<epochMs>_<id>"
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = [eq(events.userId, userId)];
  if (q.year) {
    const { start, end } = ukTaxYearBounds(q.year);
    where.push(gte(events.blockTime, start), lt(events.blockTime, end));
  }
  if (q.kind) where.push(inArray(events.kind, q.kind.split(",") as (typeof events.kind.enumValues)[number][]));
  if (q.mint) {
    where.push(sql`exists (select 1 from ${eventLegs} l where l.event_id = ${events.id} and l.mint = ${q.mint})`);
  }
  if (q.cursor) {
    const [ms, id] = q.cursor.split("_");
    const at = new Date(Number(ms));
    if (id && !Number.isNaN(at.getTime())) {
      where.push(or(lt(events.blockTime, at), and(eq(events.blockTime, at), lt(events.id, id)))!);
    }
  }
  const rows = await db
    .select()
    .from(events)
    .where(and(...where))
    .orderBy(desc(events.blockTime), desc(events.id))
    .limit(q.limit + 1);
  const page = rows.slice(0, q.limit);
  const ids = page.map((r) => r.id);
  const legs = ids.length ? await db.select().from(eventLegs).where(inArray(eventLegs.eventId, ids)) : [];
  const run = await currentRun(userId);
  const sigs = page.map((r) => r.signature);
  const gains =
    run && sigs.length
      ? await db
          .select({ signature: disposals.signature, asset: disposals.asset, role: disposals.assetRole, gain: disposals.gainGbp, matches: disposals.matches })
          .from(disposals)
          .where(and(eq(disposals.calcRunId, run.id), inArray(disposals.signature, sigs)))
      : [];

  const last = page[page.length - 1];
  return ok({
    items: page.map((e) => {
      const g = gains.filter((x) => x.signature === e.signature && x.role === "token");
      return {
        id: e.id,
        signature: e.signature,
        blockTime: e.blockTime,
        kind: e.kind,
        quoteMint: e.quoteMint,
        quoteAmountRaw: e.quoteAmountRaw,
        valueGbp: dec(e.valueGbp),
        valueUsd: dec(e.valueUsd),
        priceSource: e.priceSource,
        fees: { base: e.feeBase, priority: e.feePriority, jitoTip: e.jitoTip, platform: e.platformFee },
        legs: legs.filter((l) => l.eventId === e.id).map((l) => ({ mint: l.mint, amountRaw: l.amountRaw, decimals: l.decimals })),
        gainGbp: g.length ? g.reduce((a, x) => a + Number(x.gain), 0).toFixed(2) : null,
        rules: [...new Set(g.flatMap((x) => (x.matches as { rule: string }[]).map((m) => m.rule)))],
      };
    }),
    nextCursor: rows.length > q.limit && last?.blockTime ? `${last.blockTime.getTime()}_${last.id}` : null,
  });
});
