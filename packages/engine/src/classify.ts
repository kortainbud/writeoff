import { accountKeys, WSOL_MINT, type RawTx } from "./raw-tx";
import { extractDeltas, type TxDeltas } from "./deltas";

/**
 * ENG-002 (fees), ENG-003 (rent), ENG-004 (classification) — BLUEPRINT §5.2.
 * Venue-agnostic: classification depends only on the user's net balance changes, never on which
 * DEX was used. Registries (Jito tip accounts, platform fee accounts, quote assets) are data.
 */

/**
 * 0.3.0: routing leftovers. A token the user gained or lost less than 1% of, while far more of it moved
 * through the same transaction, is a side leg (e.g. a sliver of an aggregator's intermediate token), not a
 * second asset bought or sold.
 */
export const CLASSIFIER_VERSION = "0.3.0";

export type EventKind =
  | "buy"
  | "sell"
  | "swap_token_token"
  | "transfer_in"
  | "transfer_out"
  | "self_transfer"
  | "failed"
  | "rent_deposit"
  | "rent_refund"
  | "no_change"
  | "unknown";

export const SOL = "SOL";

export interface Leg {
  wallet: string;
  /** "SOL" for native + wrapped SOL; otherwise the token mint. */
  mint: string;
  /** Signed base units: positive = received, negative = sent. */
  raw: bigint;
  decimals: number;
}

export interface Fees {
  /** Network base fee the user paid (0 when a relayer paid). */
  base: bigint;
  /** Priority fee the user paid (0 when a relayer paid). */
  priority: bigint;
  /** Jito tips sent from the user's wallets. */
  jitoTip: bigint;
  /** SOL sent to registered platform fee accounts. Unregistered platform cuts stay in the trade leg. */
  platform: bigint;
}

export interface ClassifiedEvent {
  signature: string;
  slot: number;
  blockTime: number | null;
  kind: EventKind;
  /** The non-quote asset bought or sold (buy/sell); the incoming token for token→token swaps. */
  token?: Leg;
  /** What paid or was received: SOL or a registered quote asset (stablecoins). */
  quote?: Leg;
  /** All net legs after removing fees, tips and rent. */
  legs: Leg[];
  fees: Fees;
  /** Lamports moved into (+) or out of (−) the user's own token accounts. Not a gain or loss. */
  rent: bigint;
  /** True when a third party paid the network fee (gasless/relayer flows, BLUEPRINT G-20). */
  feePaidByOther: boolean;
  /** The user's wallet that paid the fees, when one did. */
  feePayer?: string;
  /** True when rent for new token accounts appears to have been funded by the relayer. */
  rentFundedByOther: boolean;
  /**
   * Transfers only: the address on the other side (largest opposite balance change outside the
   * user's wallets, by owner for tokens). Used by the fix-it queue and wallet linking.
   */
  counterparty?: string;
  classifierVersion: string;
}

export interface ClassifyContext {
  userWallets: ReadonlySet<string>;
  jitoTipAccounts: ReadonlySet<string>;
  platformFeeAccounts: ReadonlySet<string>;
  /** Mints that count as the paying side of a trade, e.g. USDC, USDT, USD1. SOL always does. */
  quoteMints: ReadonlySet<string>;
  /** Decimals per quote mint (SOL = 9). */
  quoteDecimals?: ReadonlyMap<string, number>;
}

const BASE_FEE_PER_SIGNATURE = 5_000n;

function tipsAndPlatformFees(tx: RawTx, ctx: ClassifyContext): { jito: bigint; platform: bigint } {
  const meta = tx.meta!;
  const keys = accountKeys(tx);
  let jito = 0n;
  let platform = 0n;
  keys.forEach((k, i) => {
    const d = BigInt(meta.postBalances[i]!) - BigInt(meta.preBalances[i]!);
    if (d <= 0n) return;
    if (ctx.jitoTipAccounts.has(k)) jito += d;
    else if (ctx.platformFeeAccounts.has(k)) platform += d;
  });
  return { jito, platform };
}

function netLegs(d: TxDeltas, solTrade: Map<string, bigint>): Leg[] {
  const legs: Leg[] = [];
  for (const [wallet, sol] of solTrade) if (sol !== 0n) legs.push({ wallet, mint: SOL, raw: sol, decimals: 9 });
  for (const [wallet, byMint] of d.tokens) {
    for (const [mint, t] of byMint) {
      if (mint === WSOL_MINT || t.raw === 0n) continue;
      legs.push({ wallet, mint, raw: t.raw, decimals: t.decimals });
    }
  }
  return legs;
}

/** Sum legs per mint across all user wallets (so self-transfers net out). */
function byMint(legs: Leg[]): Map<string, { raw: bigint; decimals: number }> {
  const m = new Map<string, { raw: bigint; decimals: number }>();
  for (const l of legs) {
    const prev = m.get(l.mint);
    m.set(l.mint, { raw: (prev?.raw ?? 0n) + l.raw, decimals: l.decimals });
  }
  return m;
}

/** The non-user address with the largest opposite movement of `mint` (SOL by account, tokens by owner). */
function counterpartyFor(tx: RawTx, ctx: ClassifyContext, mint: string, direction: 1n | -1n): string | undefined {
  const meta = tx.meta!;
  let best: string | undefined;
  let bestAmt = 0n;
  if (mint === SOL) {
    const keys = accountKeys(tx);
    keys.forEach((k, i) => {
      if (ctx.userWallets.has(k)) return;
      const d = (BigInt(meta.postBalances[i]!) - BigInt(meta.preBalances[i]!)) * -direction;
      if (d > bestAmt) {
        bestAmt = d;
        best = k;
      }
    });
    return best;
  }
  const byOwner = new Map<string, bigint>();
  const add = (list: typeof meta.postTokenBalances, sign: bigint) => {
    for (const b of list ?? []) {
      if (b.mint !== mint || !b.owner || ctx.userWallets.has(b.owner)) continue;
      byOwner.set(b.owner, (byOwner.get(b.owner) ?? 0n) + sign * BigInt(b.uiTokenAmount.amount));
    }
  };
  add(meta.postTokenBalances, 1n);
  add(meta.preTokenBalances, -1n);
  for (const [owner, d] of byOwner) {
    const opposite = d * -direction;
    if (opposite > bestAmt) {
      bestAmt = opposite;
      best = owner;
    }
  }
  return best;
}

/** Largest net movement of each token mint by any single owner outside the user's wallets. */
function outsideMovement(tx: RawTx, ctx: ClassifyContext): Map<string, bigint> {
  const meta = tx.meta!;
  const net = new Map<string, bigint>();
  const add = (list: typeof meta.postTokenBalances, sign: bigint) => {
    for (const b of list ?? []) {
      if (!b.owner || ctx.userWallets.has(b.owner)) continue;
      const k = `${b.mint}|${b.owner}`;
      net.set(k, (net.get(k) ?? 0n) + sign * BigInt(b.uiTokenAmount.amount));
    }
  };
  add(meta.postTokenBalances, 1n);
  add(meta.preTokenBalances, -1n);
  const out = new Map<string, bigint>();
  for (const [k, v] of net) {
    const mint = k.slice(0, k.indexOf("|"));
    const abs = v < 0n ? -v : v;
    if (abs > (out.get(mint) ?? 0n)) out.set(mint, abs);
  }
  return out;
}

/** Below this share of what moved through the transaction, a token leg is a routing leftover. */
const LEFTOVER_PER_CENT = 1n;

export function classify(tx: RawTx, ctx: ClassifyContext): ClassifiedEvent {
  const d = extractDeltas(tx, ctx.userWallets);
  const signatures = BigInt(tx.transaction.signatures.length);
  const base = d.userPaidFee ? (d.feeLamports < BASE_FEE_PER_SIGNATURE * signatures ? d.feeLamports : BASE_FEE_PER_SIGNATURE * signatures) : 0n;
  const priority = d.userPaidFee ? d.feeLamports - base : 0n;
  const { jito, platform } = tipsAndPlatformFees(tx, ctx);
  // Tips and registered platform fees count only if the user's SOL actually went down.
  const userSolOut = [...d.native.values()].reduce((a, b) => a + b, 0n) < 0n;
  const fees: Fees = {
    base,
    priority,
    jitoTip: userSolOut ? jito : 0n,
    platform: userSolOut ? platform : 0n,
  };

  let rent = 0n;
  for (const r of d.rent.values()) rent += r;
  // Gasless flows: when a relayer paid the fee and new token accounts appeared, assume the relayer
  // funded their rent too (BLUEPRINT G-20). That rent is not the user's money.
  const rentFundedByOther = !d.userPaidFee && rent > 0n;

  const base_ = {
    signature: d.signature,
    slot: d.slot,
    blockTime: d.blockTime,
    fees,
    rent: rentFundedByOther ? 0n : rent,
    feePaidByOther: !d.userPaidFee,
    ...(d.userPaidFee ? { feePayer: d.feePayer } : {}),
    rentFundedByOther,
    classifierVersion: CLASSIFIER_VERSION,
  };

  if (d.failed) return { ...base_, kind: "failed", legs: [] };

  // SOL trade leg per wallet = native + wrapped change, with fee, tips, platform fees and
  // user-funded rent added back (they are recorded separately).
  const solTrade = new Map<string, bigint>();
  for (const w of new Set([...d.native.keys(), ...d.tokens.keys()])) {
    const native = d.native.get(w) ?? 0n;
    const wrapped = d.tokens.get(w)?.get(WSOL_MINT)?.raw ?? 0n;
    solTrade.set(w, native + wrapped);
  }
  const payer = d.userPaidFee ? d.feePayer : [...d.native.keys()][0];
  if (payer !== undefined) {
    const addBack = fees.base + fees.priority + fees.jitoTip + fees.platform + (rentFundedByOther ? 0n : rent);
    solTrade.set(payer, (solTrade.get(payer) ?? 0n) + addBack);
  }
  const legs = netLegs(d, solTrade);
  const totals = byMint(legs);
  const nonZero = [...totals.entries()].filter(([, v]) => v.raw !== 0n);

  if (nonZero.length === 0) {
    if (legs.length > 0) return { ...base_, kind: "self_transfer", legs };
    if (rent > 0n && !rentFundedByOther) return { ...base_, kind: "rent_deposit", legs };
    if (rent < 0n) return { ...base_, kind: "rent_refund", legs };
    // Touched the wallet (e.g. listed as an account) but moved none of its balances.
    return { ...base_, kind: "no_change", legs };
  }

  const isQuote = (mint: string) => mint === SOL || ctx.quoteMints.has(mint);
  const asLeg = (mint: string, v: { raw: bigint; decimals: number }): Leg => ({
    wallet: legs.find((l) => l.mint === mint)?.wallet ?? payer ?? "",
    mint,
    raw: v.raw,
    decimals: v.decimals,
  });

  const ins = nonZero.filter(([, v]) => v.raw > 0n);
  const outs = nonZero.filter(([, v]) => v.raw < 0n);
  const allTokenIns = ins.filter(([m]) => !isQuote(m));
  const allTokenOuts = outs.filter(([m]) => !isQuote(m));
  // Routing leftovers (0.3.0): only when more than one token moved, and never all of them.
  let tokenIns = allTokenIns;
  let tokenOuts = allTokenOuts;
  if (allTokenIns.length + allTokenOuts.length > 1) {
    const moved = outsideMovement(tx, ctx);
    const leftover = ([m, v]: (typeof ins)[number]) => {
      const abs = v.raw < 0n ? -v.raw : v.raw;
      return abs * 100n < (moved.get(m) ?? 0n) * LEFTOVER_PER_CENT;
    };
    const keptIns = allTokenIns.filter((x) => !leftover(x));
    const keptOuts = allTokenOuts.filter((x) => !leftover(x));
    if (keptIns.length + keptOuts.length > 0) {
      tokenIns = keptIns;
      tokenOuts = keptOuts;
    }
  }
  const quoteIns = ins.filter(([m]) => isQuote(m));
  const quoteOuts = outs.filter(([m]) => isQuote(m));
  // Prefer SOL as the quote when several quote assets move (e.g. SOL→USDC is "buy USDC with SOL").
  const pickQuote = (l: typeof ins) => l.find(([m]) => m === SOL) ?? l[0];

  // Buy: one token in, paid with a quote asset. Quote assets moving the same way as the token
  // (e.g. a fixed SOL refund in gasless flows) are side legs: kept in `legs`, not part of the price.
  if (tokenIns.length === 1 && tokenOuts.length === 0 && quoteOuts.length >= 1) {
    const q = pickQuote(quoteOuts)!;
    return { ...base_, kind: "buy", token: asLeg(...tokenIns[0]!), quote: asLeg(...q), legs };
  }
  // Sell: one token out, proceeds in a quote asset (side legs as above).
  if (tokenOuts.length === 1 && tokenIns.length === 0 && quoteIns.length >= 1) {
    const q = pickQuote(quoteIns)!;
    return { ...base_, kind: "sell", token: asLeg(...tokenOuts[0]!), quote: asLeg(...q), legs };
  }
  // Quote-for-quote (e.g. SOL → USDC): buying the non-SOL quote asset with SOL.
  if (tokenIns.length === 0 && tokenOuts.length === 0 && quoteIns.length === 1 && quoteOuts.length === 1) {
    const [inM] = quoteIns[0]!;
    const solSide = inM === SOL ? quoteIns[0]! : quoteOuts[0]!;
    const other = inM === SOL ? quoteOuts[0]! : quoteIns[0]!;
    return { ...base_, kind: inM === SOL ? "sell" : "buy", token: asLeg(...other), quote: asLeg(...solSide), legs };
  }
  // Token → token with no quote leg.
  if (tokenIns.length === 1 && tokenOuts.length === 1 && quoteIns.length + quoteOuts.length === 0) {
    return { ...base_, kind: "swap_token_token", token: asLeg(...tokenIns[0]!), legs };
  }
  // Single-direction movements with nothing coming back: transfers (or airdrops/burns, decided later).
  if (outs.length === 0) {
    const cp = counterpartyFor(tx, ctx, ins[0]![0], 1n);
    return { ...base_, kind: "transfer_in", legs, ...(cp ? { counterparty: cp } : {}) };
  }
  if (ins.length === 0) {
    const cp = counterpartyFor(tx, ctx, outs[0]![0], -1n);
    return { ...base_, kind: "transfer_out", legs, ...(cp ? { counterparty: cp } : {}) };
  }
  return { ...base_, kind: "unknown", legs };
}
