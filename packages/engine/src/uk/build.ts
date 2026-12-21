import { Dec, dayKey, fromBaseUnits, ukTaxYear, UK_TIMEZONE, US_DEFAULT_TIMEZONE } from "@writeoff/shared";
import { SOL, type ClassifiedEvent } from "../classify";
import type { PriceLookup, PricedValue } from "../price";
import { matchFifo } from "../fifo";
import { matchUs, type Move, type Term } from "../us/lots";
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
   * "us": IRS rules (see ../us/lots.ts): oldest first within each wallet, short- and long-term split, US
   * Eastern calendar days. Swap fees reduce the proceeds of what was given up instead of adding to the cost
   * of what was bought (IRS digital asset FAQ A66, A72).
   */
  method?: "uk" | "fifo" | "us";
}

const dayOf = (at: number, o: UkOptions) => dayKey(new Date(at * 1000), o.method === "us" ? US_DEFAULT_TIMEZONE : o.method === "fifo" ? "UTC" : UK_TIMEZONE);
const periodOf = (day: string, o: UkOptions) => (o.method === "fifo" || o.method === "us" ? day.slice(0, 4) : ukTaxYear(new Date(`${day}T12:00:00Z`)));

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
  /** US only: held for more than one year ("long") or not. */
  term?: Term;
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
  const us = options.method === "us";
  const acqs = new Map<string, (Acquisition & { wallet: string })[]>();
  const disps = new Map<string, (Disposal & { signature: string; role: "token" | "quote"; wallet: string })[]>();
  const removals = new Map<string, (Removal & { wallet: string })[]>();
  const moves = new Map<string, Move[]>();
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

  /**
   * US lots live in a wallet, but a trade is booked in one wallet per asset. When its balances changed in
   * several of the user's wallets, move the difference between them so each wallet ends with what it holds.
   */
  const settle = (e: ClassifiedEvent, day: string, mint: string, booked?: { wallet: string; raw: bigint }) => {
    if (!us) return;
    const diff = new Map<string, bigint>();
    for (const l of e.legs) if (l.mint === mint) diff.set(l.wallet, (diff.get(l.wallet) ?? 0n) + l.raw);
    if (booked) diff.set(booked.wallet, (diff.get(booked.wallet) ?? 0n) - booked.raw);
    const from = [...diff].filter(([, v]) => v < 0n).map(([w, v]) => ({ w, left: -v }));
    const to = [...diff].filter(([, v]) => v > 0n).map(([w, v]) => ({ w, left: v }));
    for (const f of from) {
      for (const t of to) {
        const qty = f.left < t.left ? f.left : t.left;
        if (qty <= 0n) continue;
        push(moves, mint, { id: id(e.signature, "move"), day, qty, from: f.w, to: t.w });
        f.left -= qty;
        t.left -= qty;
      }
    }
  };

  for (const { event: e, price: p } of items) {
    if (e.blockTime === null) continue;
    const at = e.blockTime;
    const day = dayOf(at, options);
    const sig = e.signature;
    const feeWallet = e.feePayer ?? e.legs[0]?.wallet ?? "";

    // Fees paid in SOL by the user.
    const feeLamports = e.fees.base + e.fees.priority + e.fees.jitoTip + e.fees.platform;
    let feeGbp = ZERO;
    if (feeLamports > 0n) {
      const v = solGbp(feeLamports, at, prices, options);
      if (v === undefined) flags.push({ kind: "fee_unpriced", signature: sig });
      else {
        feeGbp = v;
        if (options.feesAsSolDisposals) {
          push(disps, SOL, { id: id(sig, "fee"), day, qty: feeLamports, proceeds: v, extraCosts: ZERO, signature: sig, role: "quote", wallet: feeWallet });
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
        // US: the fee comes off the proceeds of whatever was given up, never below zero.
        const offProceeds = us ? Dec.min(tradeFee, value) : ZERO;
        const given = { proceeds: value.minus(offProceeds), extraCosts: tradeFee.minus(offProceeds) };
        const tw = e.token.wallet;
        const qw = e.quote.wallet;
        // Coins leave a wallet only once they are in it: settle before a disposal, after an acquisition.
        if (e.kind === "buy") {
          settle(e, day, e.quote.mint, { wallet: qw, raw: -quoteQty });
          push(disps, e.quote.mint, { id: id(sig, "pay"), day, qty: quoteQty, ...(us ? given : { proceeds: value, extraCosts: ZERO }), signature: sig, role: "quote", wallet: qw });
          push(acqs, e.token.mint, { id: id(sig, "buy"), day, qty: tokenQty, cost: us ? value : value.plus(tradeFee), wallet: tw });
          settle(e, day, e.token.mint, { wallet: tw, raw: tokenQty });
        } else {
          settle(e, day, e.token.mint, { wallet: tw, raw: -tokenQty });
          push(disps, e.token.mint, { id: id(sig, "sell"), day, qty: tokenQty, ...(us ? given : { proceeds: value, extraCosts: tradeFee }), signature: sig, role: "token", wallet: tw });
          push(acqs, e.quote.mint, { id: id(sig, "recv"), day, qty: quoteQty, cost: value, wallet: qw });
          settle(e, day, e.quote.mint, { wallet: qw, raw: quoteQty });
        }
        // Side legs in quote assets (e.g. fixed SOL refunds in gasless flows): at market value.
        for (const l of e.legs) {
          if (l.mint === e.quote.mint || l.mint === e.token.mint) continue;
          const v = quoteValue(l.mint, l.raw < 0n ? -l.raw : l.raw, l.decimals, at);
          if (v === undefined) {
            // Unpriced side legs: a leftover received costs nothing; a leftover given up goes for nothing
            // (routing leftovers, classifier 0.3.0, and unread transactions the user explained).
            if (l.raw > 0n) push(acqs, l.mint, { id: id(sig, "side"), day, qty: l.raw, cost: ZERO, wallet: l.wallet });
            else push(disps, l.mint, { id: id(sig, "side"), day, qty: -l.raw, proceeds: ZERO, extraCosts: ZERO, signature: sig, role: "token", wallet: l.wallet });
            continue;
          }
          if (l.raw > 0n) push(acqs, l.mint, { id: id(sig, "side"), day, qty: l.raw, cost: v, wallet: l.wallet });
          else push(disps, l.mint, { id: id(sig, "side"), day, qty: -l.raw, proceeds: v, extraCosts: ZERO, signature: sig, role: "quote", wallet: l.wallet });
        }
        break;
      }
      case "transfer_in": {
        const decided = e.counterparty ? options.transferDecisions?.get(`in:${e.counterparty}`) : undefined;
        for (const l of e.legs) {
          if (l.raw <= 0n) continue;
          const wantValue = decided ? decided === "market_value" : options.inboundSolAtMarketValue;
          const v = wantValue ? quoteValue(l.mint, l.raw, l.decimals, at) : undefined;
          if (v !== undefined) push(acqs, l.mint, { id: id(sig, "in"), day, qty: l.raw, cost: v, wallet: l.wallet });
          else {
            push(acqs, l.mint, { id: id(sig, "in"), day, qty: l.raw, cost: ZERO, wallet: l.wallet });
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
            push(disps, l.mint, { id: id(sig, "burn"), day, qty, proceeds: ZERO, extraCosts: ZERO, signature: sig, role: l.mint === SOL || stableMints.has(l.mint) ? "quote" : "token", wallet: l.wallet });
          } else if (decided === "payment") {
            const v = quoteValue(l.mint, qty, l.decimals, at);
            if (v === undefined) flags.push({ kind: "unpriced_trade", signature: sig, asset: l.mint });
            push(disps, l.mint, { id: id(sig, "pay-out"), day, qty, proceeds: v ?? ZERO, extraCosts: ZERO, signature: sig, role: l.mint === SOL || stableMints.has(l.mint) ? "quote" : "token", wallet: l.wallet });
          } else {
            push(removals, l.mint, { id: id(sig, "out"), day, qty, wallet: l.wallet });
            if (!decided) flags.push({ kind: "outbound_unknown", signature: sig, asset: l.mint });
          }
        }
        break;
      }
      case "self_transfer":
        for (const mint of new Set(e.legs.map((l) => l.mint))) settle(e, day, mint);
        break;
      case "swap_token_token":
        flags.push({ kind: "unpriced_trade", signature: sig, ...(e.token ? { asset: e.token.mint } : {}) });
        break;
      case "unknown":
        flags.push({ kind: "unknown_event", signature: sig });
        break;
      default:
        // failed (fee handled above), rent_deposit, rent_refund, no_change: no CGT event.
        break;
    }
  }

  const disposals: UkDisposal[] = [];
  const pools = new Map<string, { qty: bigint; cost: Dec }>();
  for (const asset of new Set([...acqs.keys(), ...disps.keys(), ...removals.keys()])) {
    const ds = disps.get(asset) ?? [];
    const meta = new Map(ds.map((d) => [d.id, d]));
    const a = acqs.get(asset) ?? [];
    const out = removals.get(asset) ?? [];
    const r: { disposals: (DisposalResult & { term?: Term })[]; pool: { qty: bigint; cost: Dec } } =
      us ? matchUs(a, ds, out, moves.get(asset)) : (options.method === "fifo" ? matchFifo : matchUk)(a, ds, out);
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
