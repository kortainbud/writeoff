import { Dec, dayKey, fromBaseUnits, ukTaxYear, UK_TIMEZONE } from "@writeoff/shared";
import { SOL, type ClassifiedEvent } from "../classify";
import type { PriceLookup, PricedValue } from "../price";
import { matchFifo } from "../fifo";
import { matchUk, type Acquisition, type Disposal, type DisposalResult, type Removal } from "./matching";

/**
 * TAX-UK-001/002 · Turns classified, priced events into acquisitions and disposals per asset and
 * runs UK matching for each asset, including the quote-asset pools (SOL, USDC…; BLUEPRINT G-19).
 *
 * [ADVISER] Defaults below follow BLUEPRINT D-15–D-17 and are all switchable:
 * - fees (network, priority, Jito tip, registered platform) are allowable costs of the trade they
 *   belong to, AND the SOL spent on them is itself a disposal of SOL;
 * - SOL arriving from outside the user's wallets is an acquisition at market value;
 * - tokens arriving from outside are acquisitions at £0 and flagged;
 * - assets sent out to unknown addresses leave the pool without a disposal and are flagged.
 */

/** How the user (or a default) says a transfer to/from an address should be treated. */
export type TransferTreatment =
  | "own_account" // out: still theirs (e.g. their exchange) → leaves the pool, no disposal
  | "burn" // out: destroyed → disposal for £0
  | "payment" // out: paid/sold to someone → disposal at market value
  | "market_value" // in: acquisition at market value (e.g. bought on an exchange)
  | "zero_cost"; // in: airdrop/gift with no cost

export interface UkOptions {
  feesAsAllowableCost: boolean;
  feesAsSolDisposals: boolean;
  inboundSolAtMarketValue: boolean;
  /** Keyed `${"in"|"out"}:${counterparty}`. */
  transferDecisions?: ReadonlyMap<string, TransferTreatment>;
  /** Addresses whose incoming transfers are burns (destroyed tokens). */
  burnAddresses?: ReadonlySet<string>;
  /**
   * "uk" (default): HMRC share-matching, UK calendar days, UK tax years.
   * "fifo": gains-and-losses mode for other countries (see ../fifo.ts): first in, first out,
   * UTC calendar days, calendar-year periods. Money is in whatever currency the PriceLookup's
   * FX rate converts to.
   */
  method?: "uk" | "fifo";
}

const dayOf = (at: number, o: UkOptions) => dayKey(new Date(at * 1000), o.method === "fifo" ? "UTC" : UK_TIMEZONE);
const periodOf = (day: string, o: UkOptions) => (o.method === "fifo" ? day.slice(0, 4) : ukTaxYear(new Date(`${day}T12:00:00Z`)));

export const DEFAULT_UK_OPTIONS: UkOptions = {
  feesAsAllowableCost: true,
  feesAsSolDisposals: true,
  inboundSolAtMarketValue: true,
};

export interface PricedEvent {
  event: ClassifiedEvent;
  price: PricedValue;
}

export type FlagKind =
  | "unpriced_trade"
  | "inbound_token_zero_cost"
  | "inbound_sol_unpriced"
  | "outbound_unknown"
  | "fee_unpriced"
  | "sold_more_than_bought"
  | "unknown_event";

export interface Flag {
  kind: FlagKind;
  signature: string;
  asset?: string;
}

export interface UkDisposal extends DisposalResult {
  asset: string;
  signature: string;
  taxYear: string;
  /** "token" for memecoins etc.; "quote" for SOL/stablecoin disposals made to pay for trades. */
  assetRole: "token" | "quote";
}

export interface UkResult {
  disposals: UkDisposal[];
  pools: Map<string, { qty: bigint; cost: Dec }>;
  flags: Flag[];
}

const ZERO = new Dec(0);

function solGbp(lamports: bigint, at: number, prices: PriceLookup, o: UkOptions = DEFAULT_UK_OPTIONS): Dec | undefined {
  const p = prices.solUsdAt(at);
  const fx = prices.usdPerUnitOn(dayOf(at, o));
  if (!p || !fx) return undefined;
  return fromBaseUnits(lamports, 9).mul(p.close).div(fx.rate);
}

function stableGbp(raw: bigint, decimals: number, at: number, prices: PriceLookup, o: UkOptions = DEFAULT_UK_OPTIONS): Dec | undefined {
  const fx = prices.usdPerUnitOn(dayOf(at, o));
  return fx ? fromBaseUnits(raw, decimals).div(fx.rate) : undefined;
}

export function computeUk(
  items: PricedEvent[],
  prices: PriceLookup,
  stableMints: ReadonlySet<string>,
  options: UkOptions = DEFAULT_UK_OPTIONS,
): UkResult {
  const acqs = new Map<string, Acquisition[]>();
  const disps = new Map<string, (Disposal & { signature: string; role: "token" | "quote" })[]>();
  const removals = new Map<string, Removal[]>();
  const flags: Flag[] = [];
  const push = <T>(m: Map<string, T[]>, k: string, v: T) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  let seq = 0;
  const id = (sig: string, tag: string) => `${sig}:${tag}:${seq++}`;

  const quoteValue = (asset: string, raw: bigint, decimals: number, at: number): Dec | undefined =>
    asset === SOL ? solGbp(raw, at, prices, options) : stableMints.has(asset) ? stableGbp(raw, decimals, at, prices, options) : undefined;

  for (const { event: e, price: p } of items) {
    if (e.blockTime === null) continue;
    const at = e.blockTime;
    const day = dayOf(at, options);
    const sig = e.signature;

    // Fees paid in SOL by the user.
    const feeLamports = e.fees.base + e.fees.priority + e.fees.jitoTip + e.fees.platform;
    let feeGbp = ZERO;
    if (feeLamports > 0n) {
      const v = solGbp(feeLamports, at, prices, options);
      if (v === undefined) flags.push({ kind: "fee_unpriced", signature: sig });
      else {
        feeGbp = v;
        if (options.feesAsSolDisposals) {
          push(disps, SOL, { id: id(sig, "fee"), day, qty: feeLamports, proceeds: v, extraCosts: ZERO, signature: sig, role: "quote" });
        }
      }
    }
    const tradeFee = options.feesAsAllowableCost ? feeGbp : ZERO;

    switch (e.kind) {
      case "buy":
      case "sell": {
        if (p.priceSource === "none" || !p.valueGbp || !e.token || !e.quote) {
          flags.push({ kind: "unpriced_trade", signature: sig, ...(e.token ? { asset: e.token.mint } : {}) });
          break;
        }
        const value = new Dec(p.valueGbp);
        const tokenQty = e.token.raw < 0n ? -e.token.raw : e.token.raw;
        const quoteQty = e.quote.raw < 0n ? -e.quote.raw : e.quote.raw;
        if (e.kind === "buy") {
          push(acqs, e.token.mint, { id: id(sig, "buy"), day, qty: tokenQty, cost: value.plus(tradeFee) });
          push(disps, e.quote.mint, { id: id(sig, "pay"), day, qty: quoteQty, proceeds: value, extraCosts: ZERO, signature: sig, role: "quote" });
        } else {
          push(disps, e.token.mint, { id: id(sig, "sell"), day, qty: tokenQty, proceeds: value, extraCosts: tradeFee, signature: sig, role: "token" });
          push(acqs, e.quote.mint, { id: id(sig, "recv"), day, qty: quoteQty, cost: value });
        }
        // Side legs in quote assets (e.g. fixed SOL refunds in gasless flows): at market value.
        for (const l of e.legs) {
          if (l.mint === e.quote.mint || l.mint === e.token.mint) continue;
          const v = quoteValue(l.mint, l.raw < 0n ? -l.raw : l.raw, l.decimals, at);
          if (v === undefined) {
            // Unpriced side legs: a leftover received costs nothing; a leftover given up goes for nothing
            // (routing leftovers, classifier 0.3.0, and unread transactions the user explained).
            if (l.raw > 0n) push(acqs, l.mint, { id: id(sig, "side"), day, qty: l.raw, cost: ZERO });
            else push(disps, l.mint, { id: id(sig, "side"), day, qty: -l.raw, proceeds: ZERO, extraCosts: ZERO, signature: sig, role: "token" });
            continue;
          }
          if (l.raw > 0n) push(acqs, l.mint, { id: id(sig, "side"), day, qty: l.raw, cost: v });
          else push(disps, l.mint, { id: id(sig, "side"), day, qty: -l.raw, proceeds: v, extraCosts: ZERO, signature: sig, role: "quote" });
        }
        break;
      }
      case "transfer_in": {
        const decided = e.counterparty ? options.transferDecisions?.get(`in:${e.counterparty}`) : undefined;
        for (const l of e.legs) {
          if (l.raw <= 0n) continue;
          const wantValue = decided ? decided === "market_value" : options.inboundSolAtMarketValue;
          const v = wantValue ? quoteValue(l.mint, l.raw, l.decimals, at) : undefined;
          if (v !== undefined) push(acqs, l.mint, { id: id(sig, "in"), day, qty: l.raw, cost: v });
          else {
            push(acqs, l.mint, { id: id(sig, "in"), day, qty: l.raw, cost: ZERO });
            if (!decided) flags.push({ kind: l.mint === SOL ? "inbound_sol_unpriced" : "inbound_token_zero_cost", signature: sig, asset: l.mint });
          }
        }
        break;
      }
      case "transfer_out": {
        const cp = e.counterparty;
        const decided =
          (cp ? options.transferDecisions?.get(`out:${cp}`) : undefined) ?? (cp && options.burnAddresses?.has(cp) ? "burn" : undefined);
        for (const l of e.legs) {
          if (l.raw >= 0n) continue;
          const qty = -l.raw;
          if (decided === "burn") {
            push(disps, l.mint, { id: id(sig, "burn"), day, qty, proceeds: ZERO, extraCosts: ZERO, signature: sig, role: l.mint === SOL || stableMints.has(l.mint) ? "quote" : "token" });
          } else if (decided === "payment") {
            const v = quoteValue(l.mint, qty, l.decimals, at);
            if (v === undefined) flags.push({ kind: "unpriced_trade", signature: sig, asset: l.mint });
            push(disps, l.mint, { id: id(sig, "pay-out"), day, qty, proceeds: v ?? ZERO, extraCosts: ZERO, signature: sig, role: l.mint === SOL || stableMints.has(l.mint) ? "quote" : "token" });
          } else {
            push(removals, l.mint, { id: id(sig, "out"), day, qty });
            if (!decided) flags.push({ kind: "outbound_unknown", signature: sig, asset: l.mint });
          }
        }
        break;
      }
      case "swap_token_token":
        flags.push({ kind: "unpriced_trade", signature: sig, ...(e.token ? { asset: e.token.mint } : {}) });
        break;
      case "unknown":
        flags.push({ kind: "unknown_event", signature: sig });
        break;
      default:
        // failed (fee handled above), self_transfer, rent_deposit, rent_refund, no_change: no CGT event.
        break;
    }
  }

  const disposals: UkDisposal[] = [];
  const pools = new Map<string, { qty: bigint; cost: Dec }>();
  for (const asset of new Set([...acqs.keys(), ...disps.keys(), ...removals.keys()])) {
    const ds = disps.get(asset) ?? [];
    const meta = new Map(ds.map((d) => [d.id, d]));
    const r = (options.method === "fifo" ? matchFifo : matchUk)(acqs.get(asset) ?? [], ds, removals.get(asset) ?? []);
    pools.set(asset, r.pool);
    for (const d of r.disposals) {
      const m = meta.get(d.id)!;
      if (d.shortfallQty > 0n) flags.push({ kind: "sold_more_than_bought", signature: m.signature, asset });
      disposals.push({ ...d, asset, signature: m.signature, taxYear: periodOf(d.day, options), assetRole: m.role });
    }
  }
  disposals.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return { disposals, pools, flags };
}
