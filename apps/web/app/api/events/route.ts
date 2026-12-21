import { and, asc, desc, eq, gt, gte, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { Dec, periodBounds } from "@writeoff/shared";
import { disposals, eventLegs, events, tokens } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun, tokenMeta } from "@/lib/queries";

/**
 * Trades table (UI-TRD, BLUEPRINT §10.2 GET /api/events). Cursor pagination, newest first.
 * Each row carries its legs and, for sales, the gain and matching rules from the current run.
 */
const Query = z.object({
  year: z.string().regex(/^\d{4}(-\d{2})?$/).optional(), // "2025-26" UK tax year or "2026" calendar year
  kind: z.string().optional(), // comma-separated event kinds
  mint: z.string().max(64).optional(),
  q: z.string().trim().max(64).optional(), // ticker or contract address (prefix)
  hidden: z.enum(["0", "1"]).default("0"), // spam and dust stay in the audit trail, hidden by default
  wallet: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // inclusive, UTC day
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // inclusive, UTC day
  result: z.enum(["gain", "loss"]).optional(), // sales with a realised gain / loss
  priced: z.enum(["auto", "none"]).optional(), // auto-priced, or no price found
  sort: z.enum(["newest", "oldest", "gain_desc", "gain_asc", "value_desc"]).default("newest"),
  cursor: z.string().optional(), // newest/oldest: "<epochMs>_<id>"; other sorts: row offset
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = [eq(events.userId, userId)];
  const run = await currentRun(userId);
  // Realised gain per transaction (token disposals only), for gain sorting and the gain/loss filter.
  const gainSql = run
    ? sql<string | null>`(select sum(d.gain_gbp) from ${disposals} d where d.calc_run_id = ${run.id} and d.signature = ${events.signature} and d.asset_role = 'token')`
    : sql<string | null>`null::numeric`;
  if (q.year) {
    const { start, end } = periodBounds(q.year, run?.jurisdiction);
    where.push(gte(events.blockTime, start), lt(events.blockTime, end));
  }
  if (q.kind) where.push(inArray(events.kind, q.kind.split(",") as (typeof events.kind.enumValues)[number][]));
  if (q.mint) {
    where.push(sql`exists (select 1 from ${eventLegs} l where l.event_id = ${events.id} and l.mint = ${q.mint})`);
  }
  if (q.hidden === "0") where.push(eq(events.hidden, false));
  if (q.wallet) where.push(eq(events.walletId, q.wallet));
  if (q.from) where.push(gte(events.blockTime, new Date(`${q.from}T00:00:00Z`)));
  if (q.to) where.push(lt(events.blockTime, new Date(new Date(`${q.to}T00:00:00Z`).getTime() + 86_400_000)));
  if (q.priced === "none") where.push(eq(events.priceSource, "none"));
  if (q.priced === "auto") where.push(sql`${events.priceSource} <> 'none'`);
  if (q.result === "gain") where.push(sql`${gainSql} > 0`);
  if (q.result === "loss") where.push(sql`${gainSql} < 0`);
  if (q.q) {
    const term = q.q.replace(/[%_\\]/g, "");
    where.push(
      sql`exists (select 1 from ${eventLegs} l left join ${tokens} t on t.mint = l.mint where l.event_id = ${events.id} and (l.mint like ${term + "%"} or t.symbol ilike ${term}))`,
    );
  }
  const byTime = q.sort === "newest" || q.sort === "oldest";
  if (q.cursor && byTime) {
    const [ms, id] = q.cursor.split("_");
    const at = new Date(Number(ms));
    if (id && !Number.isNaN(at.getTime())) {
      where.push(
        q.sort === "oldest"
          ? or(gt(events.blockTime, at), and(eq(events.blockTime, at), gt(events.id, id)))!
          : or(lt(events.blockTime, at), and(eq(events.blockTime, at), lt(events.id, id)))!,
      );
    }
  }
  const offset = byTime ? 0 : Math.max(0, Number(q.cursor ?? 0) || 0);
  const order =
    q.sort === "oldest"
      ? [asc(events.blockTime), asc(events.id)]
      : q.sort === "gain_desc"
        ? [sql`${gainSql} desc nulls last`, desc(events.id)]
        : q.sort === "gain_asc"
          ? [sql`${gainSql} asc nulls last`, desc(events.id)]
          : q.sort === "value_desc"
            ? [sql`${events.valueGbp} desc nulls last`, desc(events.id)]
            : [desc(events.blockTime), desc(events.id)];
  const rows = await db
    .select()
    .from(events)
    .where(and(...where))
    .orderBy(...order)
    .limit(q.limit + 1)
    .offset(offset);
  const page = rows.slice(0, q.limit);
  const ids = page.map((r) => r.id);
  const legs = ids.length ? await db.select().from(eventLegs).where(inArray(eventLegs.eventId, ids)) : [];
  const sigs = page.map((r) => r.signature);
  const gains =
    run && sigs.length
      ? await db
          .select({ signature: disposals.signature, asset: disposals.asset, role: disposals.assetRole, gain: disposals.gainGbp, matches: disposals.matches })
          .from(disposals)
          .where(and(eq(disposals.calcRunId, run.id), inArray(disposals.signature, sigs)))
      : [];

  const meta = await tokenMeta([...new Set(legs.map((l) => l.mint))]);
  const last = page[page.length - 1];
  return ok({
    items: page.map((e) => {
      const g = gains.filter((x) => x.signature === e.signature && x.role === "token");
      return {
        id: e.id,
        signature: e.signature,
        blockTime: e.blockTime,
        kind: e.kind,
        venue: e.venue,
        walletId: e.walletId,
        quoteMint: e.quoteMint,
        quoteAmountRaw: e.quoteAmountRaw,
        valueGbp: dec(e.valueGbp),
        valueUsd: dec(e.valueUsd),
        priceSource: e.priceSource,
        fees: { base: e.feeBase, priority: e.feePriority, jitoTip: e.jitoTip, platform: e.platformFee },
        legs: legs.filter((l) => l.eventId === e.id).map((l) => ({ mint: l.mint, amountRaw: l.amountRaw, decimals: l.decimals })),
        gainGbp: g.length ? g.reduce((a, x) => a.plus(x.gain), new Dec(0)).toFixed() : null,
        rules: [...new Set(g.flatMap((x) => (x.matches as { rule: string }[]).map((m) => m.rule)))],
      };
    }),
    tokens: meta,
    nextCursor:
      rows.length <= q.limit ? null : byTime ? (last?.blockTime ? `${last.blockTime.getTime()}_${last.id}` : null) : String(offset + q.limit),
  });
});
