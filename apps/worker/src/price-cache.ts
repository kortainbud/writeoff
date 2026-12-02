/**
 * Shared price cache (BLUEPRINT PRC-002): SOL/USD minutes and USD/GBP days, fetched once and
 * stored in Postgres for every user. Only the windows that contain needed minutes are fetched.
 */
import { and, gte, lte } from "drizzle-orm";
import {
  COINBASE_SOL_USD_START,
  COINBASE_WINDOW_SECONDS,
  createTokenBucket,
  fetchBinanceSolUsdt,
  fetchBoeUsdPerGbp,
  fetchEcbUsdPerUnit,
  fetchCoinbaseSolUsd,
  type MinutePrice,
} from "@writeoff/chain";
import { fxRatesDaily, priceSolUsdMinute, type createDb } from "@writeoff/db";

type Db = ReturnType<typeof createDb>["db"];

const coinbaseLimiter = createTokenBucket(5);
const binanceLimiter = createTokenBucket(5);
const boeLimiter = createTokenBucket(1);
const ecbLimiter = createTokenBucket(1);

export async function loadSolMinutes(db: Db, fromSec: number, toSec: number) {
  const rows = await db
    .select()
    .from(priceSolUsdMinute)
    .where(and(gte(priceSolUsdMinute.minute, new Date(fromSec * 1000)), lte(priceSolUsdMinute.minute, new Date(toSec * 1000))));
  return new Map(rows.map((r) => [Math.floor(r.minute.getTime() / 1000), { close: r.close, source: r.source }]));
}

async function insertMinutes(db: Db, prices: MinutePrice[]) {
  for (let i = 0; i < prices.length; i += 10_000) {
    const batch = prices.slice(i, i + 10_000).map((p) => ({ minute: new Date(p.minute * 1000), close: p.close, source: p.source }));
    if (batch.length) await db.insert(priceSolUsdMinute).values(batch).onConflictDoNothing();
  }
}

/**
 * Makes sure every needed minute (or one within the 5 minutes before it) is cached.
 * Returns how many provider requests were made.
 */
export async function ensureSolMinutes(db: Db, epochSecs: number[], log: (m: string) => void = () => {}) {
  if (epochSecs.length === 0) return 0;
  const minutes = [...new Set(epochSecs.map((s) => Math.floor(s / 60) * 60))].sort((a, b) => a - b);
  const cached = await loadSolMinutes(db, minutes[0]! - 300, minutes[minutes.length - 1]!);
  const covered = (m: number) => [0, 1, 2, 3, 4, 5].some((b) => cached.has(m - b * 60));
  const missing = minutes.filter((m) => !covered(m));
  // Group missing minutes into provider windows.
  const windows = new Set(missing.map((m) => Math.floor(m / COINBASE_WINDOW_SECONDS) * COINBASE_WINDOW_SECONDS));
  let requests = 0;
  let done = 0;
  const pending: MinutePrice[] = [];
  const fetchWindow = async (start: number) => {
    let prices: MinutePrice[] = [];
    if (start + COINBASE_WINDOW_SECONDS > COINBASE_SOL_USD_START) {
      prices = await fetchCoinbaseSolUsd(start, { limiter: coinbaseLimiter });
      requests++;
    }
    if (prices.length === 0) {
      // Fallback: Binance (also covers minutes before Coinbase listed SOL).
      prices = await fetchBinanceSolUsdt(start, { limiter: binanceLimiter });
      requests++;
    }
    for (const p of prices) cached.set(p.minute, { close: p.close, source: p.source });
    pending.push(...prices);
    if (++done % 100 === 0) log(`  price windows ${done}/${windows.size}`);
  };
  // 5 requests in flight; the token buckets keep each provider at ≤5 requests/second.
  const queue = [...windows].sort((a, b) => a - b);
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let w = queue.shift(); w !== undefined; w = queue.shift()) await fetchWindow(w);
    }),
  );
  await insertMinutes(db, pending);
  // Second pass: Binance for any minute still uncovered (Coinbase gaps inside a window).
  const stillMissing = minutes.filter((m) => !covered(m));
  const binanceWindows = new Set(stillMissing.map((m) => Math.floor(m / 60_000) * 60_000));
  for (const start of binanceWindows) {
    const prices = await fetchBinanceSolUsdt(start, { limiter: binanceLimiter });
    requests++;
    await insertMinutes(db, prices);
    for (const p of prices) cached.set(p.minute, { close: p.close, source: p.source });
  }
  return requests;
}

/**
 * Daily "USD per 1 unit" rates for the calculation currency: GBP from the Bank of England (pair
 * USDGBP), other ECB currencies from the ECB (pair USD<CUR>), USD needs none.
 */
export async function ensureFx(db: Db, fromSec: number, toSec: number, currency = "GBP") {
  // Fetch a little before the first day so weekends/holidays at the start have a previous rate.
  const from = new Date((fromSec - 10 * 86_400) * 1000);
  const to = new Date(toSec * 1000);
  if (currency === "USD") return 0;
  if (currency !== "GBP") {
    const ecb = await fetchEcbUsdPerUnit(currency, from, to, { limiter: ecbLimiter });
    if (ecb.length) {
      await db
        .insert(fxRatesDaily)
        .values(ecb.map((r) => ({ date: r.date, pair: `USD${currency}`, rate: r.usdPerUnit, source: "ecb_exr" })))
        .onConflictDoNothing();
    }
    return ecb.length;
  }
  const rows = await fetchBoeUsdPerGbp(from, to, { limiter: boeLimiter });
  if (rows.length) {
    await db
      .insert(fxRatesDaily)
      .values(rows.map((r) => ({ date: r.date, pair: "USDGBP", rate: r.usdPerGbp, source: "boe_xudluss" })))
      .onConflictDoNothing();
  }
  return rows.length;
}

export async function loadFx(db: Db, fromSec: number, toSec: number, currency = "GBP") {
  const from = new Date((fromSec - 10 * 86_400) * 1000).toISOString().slice(0, 10);
  const to = new Date(toSec * 1000).toISOString().slice(0, 10);
  if (currency === "USD") {
    // 1 USD per USD on every day in range (keeps the lookup's 7-day gap rule satisfied).
    const out: { date: string; rate: string }[] = [];
    for (let d = Date.parse(from); d <= Date.parse(to) + 86_400_000; d += 86_400_000) out.push({ date: new Date(d).toISOString().slice(0, 10), rate: "1" });
    return out;
  }
  const pair = `USD${currency}`;
  const rows = await db.select().from(fxRatesDaily).where(and(gte(fxRatesDaily.date, from), lte(fxRatesDaily.date, to)));
  return rows.filter((r) => r.pair === pair).map((r) => ({ date: r.date, rate: r.rate }));
}
