import type { Dec } from "@writeoff/shared";
import { dayKey, fromBaseUnits, UK_TIMEZONE } from "@writeoff/shared";
import { SOL, type ClassifiedEvent } from "./classify";

/**
 * PRC-001 · Trade-side pricing (BLUEPRINT §5.2). Pure: price lookups are passed in.
 * value (USD) = quote amount × quote/USD at the block's minute; GBP = USD ÷ (USD per £1) for the
 * UK calendar day (latest Bank of England rate on or before that day).
 * Never returns a guessed price: if a lookup is missing, the event is unpriced with a reason.
 */

export type PriceSource = "trade_sol" | "trade_usdc" | "none";

export interface PriceLookup {
  /** SOL/USD close for the minute containing `epochSec`, or the nearest earlier minute within 5 min. */
  solUsdAt(epochSec: number): { close: string; source: string } | undefined;
  /**
   * USD per 1 unit of the calculation currency (GBP for UK rules) on or before the given date
   * (YYYY-MM-DD). The `*Gbp` fields below and in the database hold amounts in that currency.
   */
  usdPerUnitOn(date: string): { rate: string; date: string } | undefined;
}

export interface PricedValue {
  priceSource: PriceSource;
  valueUsd?: string;
  valueGbp?: string;
  solUsd?: string;
  usdPerGbp?: string;
  /** Why the event couldn't be priced automatically (goes to the fix-it queue). */
  reason?: "no_quote_leg" | "sol_price_missing" | "fx_missing" | "no_block_time" | "not_a_trade";
}

const TRADES = new Set(["buy", "sell", "swap_token_token"]);

/** `timeZone` picks the calendar day for the FX rate: UK days for UK rules, UTC in gains-and-losses mode. */
export function priceEvent(e: ClassifiedEvent, prices: PriceLookup, stableMints: ReadonlySet<string>, timeZone: string = UK_TIMEZONE): PricedValue {
  if (!TRADES.has(e.kind)) return { priceSource: "none", reason: "not_a_trade" };
  if (!e.quote) return { priceSource: "none", reason: "no_quote_leg" };
  if (e.blockTime === null) return { priceSource: "none", reason: "no_block_time" };

  const amount = fromBaseUnits(e.quote.raw < 0n ? -e.quote.raw : e.quote.raw, e.quote.decimals);
  let usd: Dec;
  let source: PriceSource;
  let solUsd: string | undefined;
  if (e.quote.mint === SOL) {
    const p = prices.solUsdAt(e.blockTime);
    if (!p) return { priceSource: "none", reason: "sol_price_missing" };
    usd = amount.mul(p.close);
    solUsd = p.close;
    source = "trade_sol";
  } else if (stableMints.has(e.quote.mint)) {
    usd = amount; // USDC/USDT/USD1 taken as $1.00 (BLUEPRINT ADR-009)
    source = "trade_usdc";
  } else {
    return { priceSource: "none", reason: "no_quote_leg" };
  }

  const ukDate = dayKey(new Date(e.blockTime * 1000), timeZone);
  const fx = prices.usdPerUnitOn(ukDate);
  if (!fx) return { priceSource: "none", reason: "fx_missing" };
  const gbp = usd.div(fx.rate);
  return {
    priceSource: source,
    valueUsd: usd.toFixed(),
    valueGbp: gbp.toFixed(),
    ...(solUsd !== undefined ? { solUsd } : {}),
    usdPerGbp: fx.rate,
  };
}

/** In-memory lookup over cached rows, implementing the 5-minute and previous-business-day rules. */
export function createPriceLookup(
  solMinutes: ReadonlyMap<number, { close: string; source: string }>,
  fxDays: ReadonlyArray<{ date: string; rate: string }>,
): PriceLookup {
  const sortedFx = [...fxDays].sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    solUsdAt(epochSec) {
      const minute = Math.floor(epochSec / 60) * 60;
      for (let back = 0; back <= 5; back++) {
        const p = solMinutes.get(minute - back * 60);
        if (p) return p;
      }
      return undefined;
    },
    usdPerUnitOn(ukDate) {
      // Binary search for the latest date ≤ ukDate.
      let lo = 0;
      let hi = sortedFx.length - 1;
      let best: { date: string; rate: string } | undefined;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const row = sortedFx[mid]!;
        if (row.date <= ukDate) {
          best = row;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      // Never reach back more than 7 days (long gaps mean missing data, not a holiday).
      if (!best) return undefined;
      const gapDays = (Date.parse(ukDate) - Date.parse(best.date)) / 86_400_000;
      return gapDays <= 7 ? best : undefined;
    },
  };
}

