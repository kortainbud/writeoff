import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { currentPeriod, periodBounds, viewMode } from "@writeoff/shared";
import { disposals, events, fixitItems, yearSummaries } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun, tokenMeta } from "@/lib/queries";

/**
 * Dashboard data (UI-DSH, BLUEPRINT §10.2 GET /api/summary). Figures are decimal strings.
 * `year` defaults to the latest tax year with disposals, else the current UK tax year.
 */
export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const url = new URL(req.url);
  // Independent reads in parallel: each one is a database round trip.
  const [run, [openFixits]] = await Promise.all([
    currentRun(userId),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(fixitItems)
      .where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, "open"))),
  ]);
  if (!run) return ok({ ready: false, fixitOpen: openFixits?.n ?? 0 });

  const years = await db.select().from(yearSummaries).where(eq(yearSummaries.calcRunId, run.id)).orderBy(desc(yearSummaries.taxYear));
  const year = url.searchParams.get("year") ?? years[0]?.taxYear ?? currentPeriod({ method: run.jurisdiction === "UK" ? "uk" : run.jurisdiction === "US" ? "us" : "fifo" });
  const s = years.find((y) => y.taxYear === year);
  const { start, end } = periodBounds(year, run.jurisdiction);

  // Cumulative realised P&L by day, gains by token and fees: three independent reads in parallel.
  const [daily, byToken, [fees]] = await Promise.all([
    db
      .select({ day: disposals.day, net: sql<string>`sum(${disposals.gainGbp})::text` })
      .from(disposals)
      .where(and(eq(disposals.calcRunId, run.id), eq(disposals.taxYear, year)))
      .groupBy(disposals.day)
      .orderBy(disposals.day),
    db
      .select({ asset: disposals.asset, gain: sql<string>`sum(${disposals.gainGbp})::text`, sales: sql<number>`count(*)::int` })
      .from(disposals)
      .where(and(eq(disposals.calcRunId, run.id), eq(disposals.taxYear, year), eq(disposals.assetRole, "token")))
      .groupBy(disposals.asset),
    // Saved with the calculation; only runs from before that was added need the slow sum.
    s?.feesLamports ? [{ lamports: s.feesLamports }] : db
      .select({
        lamports: sql<string>`coalesce(sum(${events.feeBase} + ${events.feePriority} + ${events.jitoTip} + ${events.platformFee}), 0)::text`,
      })
      .from(events)
      .where(and(eq(events.userId, userId), gte(events.blockTime, start), lt(events.blockTime, end))),
  ]);
  let running = 0;
  // Display-only series: floats are fine here (never used for a tax figure).
  const pnlSeries = daily.map((d) => {
    running += Number(d.net);
    return { day: d.day, cumulative: running.toFixed(2) };
  });
  // Biggest winners and losers by token (memecoins only, not SOL/stablecoins).
  const sorted = byToken.sort((a, b) => Number(b.gain) - Number(a.gain));

  const winners = sorted.slice(0, 5).filter((t) => Number(t.gain) > 0);
  const losers = sorted.slice(-5).reverse().filter((t) => Number(t.gain) < 0);
  const meta = await tokenMeta([...winners, ...losers].map((t) => t.asset));
  const withMeta = (t: (typeof sorted)[number]) => ({ ...t, gain: dec(t.gain), ...(meta[t.asset] ?? { symbol: null, name: null, iconUrl: null }) });

  return ok({
    ready: true,
    calcRunId: run.id,
    /** "uk" = HMRC tax figures; "us" = IRS figures; "pnl" = gains and losses only (FIFO, calendar year). */
    mode: viewMode(run.jurisdiction),
    currency: run.currency,
    engineVersion: run.engineVersion,
    year,
    years: years.map((y) => y.taxYear),
    fixitOpen: openFixits?.n ?? 0,
    figures: s
      ? {
          estimateLowGbp: dec(s.estimateLowGbp),
          estimateHighGbp: dec(s.estimateHighGbp),
          netGbp: dec(s.netGbp),
          netTokensGbp: dec(s.netTokensGbp),
          netQuoteGbp: dec(s.netQuoteGbp),
          gainsGbp: dec(s.gainsGbp),
          lossesGbp: dec(s.lossesGbp),
          proceedsGbp: dec(s.proceedsGbp),
          costsGbp: dec(s.costsGbp),
          terms: s.terms ?? null,
          disposals: s.disposals,
          swaps: s.swaps,
          autoPricedPct: dec(s.autoPricedPct),
          feesLamports: fees?.lamports ?? "0",
        }
      : null,
    pnlSeries,
    // Sorting/sign tests only; the figures themselves stay decimal strings.
    winners: winners.map(withMeta),
    losers: losers.map(withMeta),
  });
});
