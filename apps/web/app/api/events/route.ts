import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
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
  cursor: z.string().optional(), // "<epochMs>_<id>"
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = [eq(events.userId, userId)];
  if (q.year) {
    const { start, end } = periodBounds(q.year);
    where.push(gte(events.blockTime, start), lt(events.blockTime, end));
  }
  if (q.kind) where.push(inArray(events.kind, q.kind.split(",") as (typeof events.kind.enumValues)[number][]));
  if (q.mint) {
    where.push(sql`exists (select 1 from ${eventLegs} l where l.event_id = ${events.id} and l.mint = ${q.mint})`);
  }
  if (q.hidden === "0") where.push(eq(events.hidden, false));
  if (q.q) {
    const term = q.q.replace(/[%_\\]/g, "");
    where.push(
      sql`exists (select 1 from ${eventLegs} l left join ${tokens} t on t.mint = l.mint where l.event_id = ${events.id} and (l.mint like ${term + "%"} or t.symbol ilike ${term}))`,
    );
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
    nextCursor: rows.length > q.limit && last?.blockTime ? `${last.blockTime.getTime()}_${last.id}` : null,
  });
});
