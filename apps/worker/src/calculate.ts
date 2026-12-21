/**
 * Tax calculation + fix-it queue, persisted (BLUEPRINT TAX-UK-*, UI-FIX, REP-004 groundwork).
 * Called at the end of an import and after every fix-it answer. Replaces the user's current run.
 */
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { Dec, taxYearFor } from "@writeoff/shared";
import {
  applyEventDecisions,
  BURN_ADDRESSES,
  buildFixit,
  CLASSIFIER_VERSION,
  computeUk,
  decisionsFromAnswers,
  DEFAULT_UK_OPTIONS,
  eventDecisionsFromAnswers,
  ENGINE_VERSION,
  estimateUkTax,
  priceEvent,
  QUOTE_MINTS,
  summariseTerms,
  summariseUk,
  UK_TAX_PARAMETERS,
  type ClassifiedEvent,
  type FixitChoice,
  type PriceLookup,
} from "@writeoff/engine";
import { calcRuns, disposals, fixitItems, poolBalances, users, yearSummaries, type createDb } from "@writeoff/db";
import { UK_MODE, type CalcMode } from "./mode";

type Db = ReturnType<typeof createDb>["db"];
const STABLES = new Set(QUOTE_MINTS.keys());
const TRADES = new Set(["buy", "sell", "swap_token_token"]);

export interface CalcResult {
  calcRunId: string;
  disposals: number;
  fixitOpen: number;
  years: Array<{ taxYear: string; net: string; estimateLow?: string; estimateHigh?: string }>;
}

const json = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x instanceof Dec ? x.toString() : x)));

/** Runs UK rules, US rules or gains-and-losses mode (FIFO) depending on `mode` (see ./mode.ts). */
export async function calculateUk(db: Db, userId: string, classified: ClassifiedEvent[], prices: PriceLookup, mode: CalcMode = UK_MODE): Promise<CalcResult> {
  // Decisions from answered fix-it items.
  const answered = await db
    .select()
    .from(fixitItems)
    .where(and(eq(fixitItems.userId, userId), inArray(fixitItems.status, ["answered", "defaulted"])));
  const answers = answered
    .filter((i) => i.answer && typeof (i.answer as { choiceId?: unknown }).choiceId === "string")
    .map((i) => ({
      kind: i.kind,
      groupKey: i.groupKey,
      choiceId: (i.answer as { choiceId: string }).choiceId,
      choices: ((i.payload as { choices?: FixitChoice[] }).choices ?? []) as FixitChoice[],
    }));
  const decisions = decisionsFromAnswers(answers);
  // Unread transactions the user explained become buys or sells before pricing.
  const eventDecisions = eventDecisionsFromAnswers(answers);
  const events = applyEventDecisions(classified, eventDecisions);
  const options = { ...DEFAULT_UK_OPTIONS, transferDecisions: decisions, burnAddresses: BURN_ADDRESSES, method: mode.method };

  const priced = events.map((e) => ({ event: e, price: priceEvent(e, prices, STABLES, mode.timeZone) }));
  const result = computeUk(priced, prices, STABLES, options);
  const summaries = summariseUk(result.disposals);
  const terms = mode.method === "us" ? summariseTerms(result.disposals) : undefined;
  const yearOf = (at: Date) => (mode.method === "fifo" ? at.toISOString().slice(0, 4) : taxYearFor(at, mode.method === "us" ? "US" : "UK"));

  // Swaps and auto-pricing by tax year.
  const perYear = new Map<string, { swaps: number; priced: number }>();
  const feesPerYear = new Map<string, bigint>();
  for (const { event, price } of priced) {
    if (event.blockTime !== null) {
      const fy = yearOf(new Date(event.blockTime * 1000));
      feesPerYear.set(fy, (feesPerYear.get(fy) ?? 0n) + event.fees.base + event.fees.priority + event.fees.jitoTip + event.fees.platform);
    }
    if (!TRADES.has(event.kind) || event.blockTime === null) continue;
    const y = yearOf(new Date(event.blockTime * 1000));
    const s = perYear.get(y) ?? { swaps: 0, priced: 0 };
    s.swaps++;
    if (price.priceSource !== "none") s.priced++;
    perYear.set(y, s);
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  const bf = user?.bfLossesGbp ? new Dec(user.bfLossesGbp) : undefined;

  const fixDrafts = buildFixit(events, result.flags);

  return db.transaction(async (tx) => {
    const [run] = await tx
      .insert(calcRuns)
      .values({ userId, jurisdiction: mode.jurisdiction, currency: mode.currency, engineVersion: ENGINE_VERSION, classifierVersion: CLASSIFIER_VERSION, options: json({ ...options, transferDecisions: Object.fromEntries(decisions), eventDecisions: Object.fromEntries(eventDecisions), burnAddresses: [...BURN_ADDRESSES] }) })
      .returning({ id: calcRuns.id });
    const runId = run!.id;

    const rows = result.disposals.map((d) => ({
      userId,
      calcRunId: runId,
      signature: d.signature,
      asset: d.asset,
      assetRole: d.assetRole,
      day: d.day,
      taxYear: d.taxYear,
      quantityRaw: d.qty.toString(),
      proceedsGbp: d.proceeds.toFixed(),
      costGbp: d.cost.toFixed(),
      gainGbp: d.gain.toFixed(),
      shortfallRaw: d.shortfallQty.toString(),
      matches: json(d.matches.map((m) => ({ rule: m.rule, qty: m.qty, cost: m.cost, acquisitionDay: m.acquisitionDay }))),
    }));
    for (let i = 0; i < rows.length; i += 2000) await tx.insert(disposals).values(rows.slice(i, i + 2000));

    const pools = [...result.pools].filter(([, p]) => p.qty !== 0n);
    for (let i = 0; i < pools.length; i += 2000) {
      await tx.insert(poolBalances).values(
        pools.slice(i, i + 2000).map(([asset, p]) => ({ userId, calcRunId: runId, asset, quantityRaw: p.qty.toString(), costGbp: p.cost.toFixed() })),
      );
    }

    const years: CalcResult["years"] = [];
    for (const [taxYear, s] of summaries) {
      const params = mode.method === "uk" ? UK_TAX_PARAMETERS.get(taxYear) : undefined;
      const est = params ? estimateUkTax(s.net, params, bf ? { broughtForwardLosses: bf } : {}) : undefined;
      const py = perYear.get(taxYear) ?? { swaps: 0, priced: 0 };
      await tx.insert(yearSummaries).values({
        userId,
        calcRunId: runId,
        taxYear,
        disposals: s.disposals,
        disposalDays: s.disposalDays,
        swaps: py.swaps,
        proceedsGbp: s.proceeds.toFixed(),
        costsGbp: s.costs.toFixed(),
        gainsGbp: s.gains.toFixed(),
        lossesGbp: s.losses.toFixed(),
        netGbp: s.net.toFixed(),
        netTokensGbp: s.netTokens.toFixed(),
        netQuoteGbp: s.netQuote.toFixed(),
        estimateLowGbp: est?.low.toFixed() ?? null,
        estimateHighGbp: est?.high.toFixed() ?? null,
        autoPricedPct: py.swaps ? new Dec(py.priced).div(py.swaps).mul(100).toFixed(4) : null,
        terms: terms ? json(terms.get(taxYear)) : null,
        feesLamports: (feesPerYear.get(taxYear) ?? 0n).toString(),
      });
      years.push({ taxYear, net: s.net.toFixed(2), ...(est ? { estimateLow: est.low.toFixed(2), estimateHigh: est.high.toFixed(2) } : {}) });
    }

    // Fix-it queue: refresh payloads, keep existing answers.
    for (let i = 0; i < fixDrafts.length; i += 1000) {
      await tx
        .insert(fixitItems)
        .values(
          fixDrafts.slice(i, i + 1000).map((d) => ({
            userId,
            kind: d.kind,
            groupKey: d.groupKey,
            status: d.autoDefault ? ("defaulted" as const) : ("open" as const),
            payload: json({ ...d.payload, count: d.count }),
            ...(d.autoDefault ? { answer: { choiceId: d.payload.defaultChoice, by: "default" } } : {}),
          })),
        )
        .onConflictDoUpdate({
          target: [fixitItems.userId, fixitItems.kind, fixitItems.groupKey],
          set: { payload: sql`excluded.payload` },
        });
    }

    // Unanswered questions this run no longer raises (e.g. a transaction the reader can now read) go away.
    // Answered ones stay: they are the user's record and still feed the calculation.
    const current = new Set(fixDrafts.map((d) => `${d.kind}|${d.groupKey}`));
    const openRows = await tx
      .select({ id: fixitItems.id, kind: fixitItems.kind, groupKey: fixitItems.groupKey })
      .from(fixitItems)
      .where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, "open")));
    const stale = openRows.filter((r) => !current.has(`${r.kind}|${r.groupKey}`)).map((r) => r.id);
    for (let i = 0; i < stale.length; i += 1000) await tx.delete(fixitItems).where(inArray(fixitItems.id, stale.slice(i, i + 1000)));

    // Make this run current; drop superseded runs (no reports pin them yet).
    // One current run per user, whatever the rule set (switching country replaces the old run).
    await tx.update(calcRuns).set({ isCurrent: false }).where(eq(calcRuns.userId, userId));
    await tx.update(calcRuns).set({ isCurrent: true, status: "done" }).where(eq(calcRuns.id, runId));
    await tx.delete(calcRuns).where(and(eq(calcRuns.userId, userId), ne(calcRuns.id, runId)));

    const open = fixDrafts.filter((d) => !d.autoDefault && !answered.some((a) => a.kind === d.kind && a.groupKey === d.groupKey)).length;
    return { calcRunId: runId, disposals: rows.length, fixitOpen: open, years: years.sort((a, b) => (a.taxYear < b.taxYear ? -1 : 1)) };
  });
}
