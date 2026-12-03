import { SOL, type ClassifiedEvent, type Leg } from "./classify";
import { QUOTE_MINTS } from "./registry/defaults";
import type { Flag, TransferTreatment } from "./uk/build";

/**
 * UI-FIX · Builds the fix-it queue from classified events and engine flags (BLUEPRINT §4.4).
 * Similar items are grouped so one answer resolves many: transfers by (direction, address),
 * oversold assets by asset, everything else per transaction. Pure and deterministic.
 */

export type FixitKind =
  | "transfer_out" // where did this go?
  | "transfer_in" // where did this come from?
  | "unpriced_trade"
  | "unknown_event"
  | "sold_more_than_bought";

export interface FixitChoice {
  id: string;
  label: string;
  /** What the engine does with this answer. */
  treatment?: TransferTreatment;
  /** Adding the address as one of the user's wallets (re-import + recalculation). */
  linkWallet?: boolean;
  /** Unread transactions: the user says it was a buy or sell of this token, paid for in the quote leg. */
  event?: EventDecision;
}

export interface EventDecision {
  kind: "buy" | "sell";
  mint: string;
}

export interface FixitDraft {
  kind: FixitKind;
  groupKey: string;
  /** Number of transactions this one answer covers. */
  count: number;
  payload: {
    question: string;
    direction?: "in" | "out";
    counterparty?: string;
    signatures: string[];
    /** Net amounts by asset (base units as strings) across the group. */
    amounts: Record<string, string>;
    firstSeen?: number;
    lastSeen?: number;
    choices: FixitChoice[];
    defaultChoice: string;
  };
  /** Small inbound SOL-only groups are auto-resolved with the default (BLUEPRINT G-01). */
  autoDefault: boolean;
}

const OUT_CHOICES: FixitChoice[] = [
  { id: "own_wallet", label: "Another wallet of mine", linkWallet: true },
  { id: "own_exchange", label: "My exchange account", treatment: "own_account" },
  { id: "payment", label: "I paid or sold it to someone", treatment: "payment" },
  { id: "burn", label: "I burned it", treatment: "burn" },
];
const IN_CHOICES: FixitChoice[] = [
  { id: "own_wallet", label: "Another wallet of mine", linkWallet: true },
  { id: "own_exchange", label: "Bought on an exchange", treatment: "market_value" },
  { id: "income", label: "Payment or income", treatment: "market_value" },
  { id: "gift", label: "An airdrop or gift", treatment: "zero_cost" },
];

const ONE_SOL = 1_000_000_000n;

const isQuote = (mint: string) => mint === SOL || QUOTE_MINTS.has(mint);
const short = (mint: string) => `${mint.slice(0, 4)}…${mint.slice(-4)}`;

/** Net amount per asset across the user's wallets. */
function netByMint(legs: Leg[]): Map<string, bigint> {
  const m = new Map<string, bigint>();
  for (const l of legs) m.set(l.mint, (m.get(l.mint) ?? 0n) + l.raw);
  for (const [k, v] of m) if (v === 0n) m.delete(k);
  return m;
}

/**
 * Answers for a transaction the classifier couldn't read, built from what moved: a buy of one of the tokens
 * that arrived when only SOL/stablecoins went out, a sell of one that left when only SOL/stablecoins came
 * in. "Leave it out" (the default) records nothing, which is what happens to an unanswered one.
 */
export function unreadChoices(legs: Leg[]): FixitChoice[] {
  const net = [...netByMint(legs)];
  const tokensIn = net.filter(([m, v]) => !isQuote(m) && v > 0n).map(([m]) => m);
  const tokensOut = net.filter(([m, v]) => !isQuote(m) && v < 0n).map(([m]) => m);
  const quoteIn = net.some(([m, v]) => isQuote(m) && v > 0n);
  const quoteOut = net.some(([m, v]) => isQuote(m) && v < 0n);
  const out: FixitChoice[] = [];
  if (tokensIn.length && !tokensOut.length && quoteOut && !quoteIn) {
    tokensIn.slice(0, 3).forEach((mint, i) => out.push({ id: `buy${i}`, label: `I bought ${short(mint)}`, event: { kind: "buy", mint } }));
  } else if (tokensOut.length && !tokensIn.length && quoteIn && !quoteOut) {
    tokensOut.slice(0, 3).forEach((mint, i) => out.push({ id: `sell${i}`, label: `I sold ${short(mint)}`, event: { kind: "sell", mint } }));
  }
  out.push({ id: "leave", label: "Leave it out of my figures" });
  return out;
}

export function buildFixit(events: ClassifiedEvent[], flags: Flag[], opts: { autoDefaultSolBelow?: bigint } = {}): FixitDraft[] {
  const threshold = opts.autoDefaultSolBelow ?? ONE_SOL;
  const bySig = new Map(events.map((e) => [e.signature, e]));
  const groups = new Map<string, FixitDraft & { amountsBig: Map<string, bigint>; onlySol: boolean }>();

  for (const e of events) {
    if (e.kind !== "transfer_in" && e.kind !== "transfer_out") continue;
    const direction = e.kind === "transfer_in" ? "in" : "out";
    const cp = e.counterparty;
    const groupKey = cp ? `${direction}:${cp}` : `${direction}:tx:${e.signature}`;
    let g = groups.get(groupKey);
    if (!g) {
      g = {
        kind: e.kind,
        groupKey,
        count: 0,
        payload: {
          question: direction === "out" ? "Where did this go?" : "Where did this come from?",
          direction,
          ...(cp ? { counterparty: cp } : {}),
          signatures: [],
          amounts: {},
          choices: direction === "out" ? OUT_CHOICES : IN_CHOICES,
          defaultChoice: "own_exchange",
        },
        autoDefault: false,
        amountsBig: new Map(),
        onlySol: true,
      };
      groups.set(groupKey, g);
    }
    g.count++;
    if (g.payload.signatures.length < 5) g.payload.signatures.push(e.signature);
    if (e.blockTime !== null) {
      g.payload.firstSeen = Math.min(g.payload.firstSeen ?? e.blockTime, e.blockTime);
      g.payload.lastSeen = Math.max(g.payload.lastSeen ?? e.blockTime, e.blockTime);
    }
    for (const l of e.legs) {
      g.amountsBig.set(l.mint, (g.amountsBig.get(l.mint) ?? 0n) + l.raw);
      if (l.mint !== SOL) g.onlySol = false;
    }
  }

  const out: FixitDraft[] = [];
  for (const g of groups.values()) {
    const sol = g.amountsBig.get(SOL) ?? 0n;
    const abs = sol < 0n ? -sol : sol;
    g.payload.amounts = Object.fromEntries([...g.amountsBig].map(([k, v]) => [k, v.toString()]));
    const { amountsBig: _a, onlySol, ...draft } = g;
    void _a;
    out.push({ ...draft, autoDefault: draft.kind === "transfer_in" && onlySol && abs < threshold });
  }

  // Per-transaction and per-asset items from engine flags.
  const seen = new Set<string>();
  for (const f of flags) {
    let kind: FixitKind | undefined;
    let groupKey = f.signature;
    let question = "";
    if (f.kind === "unpriced_trade") {
      kind = "unpriced_trade";
      question = "We couldn't price this trade. What was it worth?";
    } else if (f.kind === "unknown_event") {
      kind = "unknown_event";
      question = "We couldn't tell what this transaction was.";
    } else if (f.kind === "sold_more_than_bought" && f.asset) {
      kind = "sold_more_than_bought";
      groupKey = f.asset;
      question = "You sold more of this than we can see you buying. Is a wallet missing?";
    }
    if (!kind || seen.has(`${kind}|${groupKey}`)) {
      const existing = out.find((d) => d.kind === kind && d.groupKey === groupKey);
      if (existing) {
        existing.count++;
        if (existing.payload.signatures.length < 5 && !existing.payload.signatures.includes(f.signature)) existing.payload.signatures.push(f.signature);
      }
      continue;
    }
    seen.add(`${kind}|${groupKey}`);
    const ev = kind === "unknown_event" ? bySig.get(f.signature) : undefined;
    const choices = ev ? unreadChoices(ev.legs) : [];
    out.push({
      kind,
      groupKey,
      count: 1,
      payload: {
        question: ev && choices.length > 1 ? "We couldn't tell what this transaction was. Was it one of these?" : question,
        signatures: [f.signature],
        amounts: ev ? Object.fromEntries([...netByMint(ev.legs)].map(([k, v]) => [k, v.toString()])) : {},
        ...(ev?.blockTime != null ? { firstSeen: ev.blockTime, lastSeen: ev.blockTime } : {}),
        choices,
        defaultChoice: ev ? "leave" : "",
      },
      autoDefault: false,
    });
  }

  // Biggest groups first: answering the top few resolves most of the queue.
  return out.sort((a, b) => b.count - a.count || (a.groupKey < b.groupKey ? -1 : 1));
}

/** Turns answered fix-it items into engine transfer decisions. */
export function decisionsFromAnswers(
  answers: Array<{ groupKey: string; choiceId: string; choices: FixitChoice[] }>,
): Map<string, TransferTreatment> {
  const m = new Map<string, TransferTreatment>();
  for (const a of answers) {
    const choice = a.choices.find((c) => c.id === a.choiceId);
    if (choice?.treatment && /^(in|out):[^:]+$/.test(a.groupKey)) m.set(a.groupKey, choice.treatment);
  }
  return m;
}

/** Turns answered unread-transaction items into buy/sell decisions, by signature. */
export function eventDecisionsFromAnswers(
  answers: Array<{ kind: string; groupKey: string; choiceId: string; choices: FixitChoice[] }>,
): Map<string, EventDecision> {
  const m = new Map<string, EventDecision>();
  for (const a of answers) {
    if (a.kind !== "unknown_event") continue;
    const choice = a.choices.find((c) => c.id === a.choiceId);
    if (choice?.event) m.set(a.groupKey, choice.event);
  }
  return m;
}

/**
 * Re-reads unread transactions the user has explained: each becomes a buy or sell of the chosen token,
 * priced from the SOL or stablecoin leg like any other trade. Other legs stay as side legs. Pure.
 */
export function applyEventDecisions(events: ClassifiedEvent[], decisions: ReadonlyMap<string, EventDecision>): ClassifiedEvent[] {
  if (!decisions.size) return events;
  return events.map((e) => {
    const d = e.kind === "unknown" ? decisions.get(e.signature) : undefined;
    if (!d) return e;
    const net = netByMint(e.legs);
    const tokenRaw = net.get(d.mint);
    const sign = d.kind === "buy" ? -1n : 1n; // the quote moves the other way to the token
    const quoteMint = [SOL, ...QUOTE_MINTS.keys()].find((m) => (net.get(m) ?? 0n) * sign > 0n);
    if (tokenRaw === undefined || (d.kind === "buy" ? tokenRaw <= 0n : tokenRaw >= 0n) || !quoteMint) return e;
    const leg = (mint: string, raw: bigint): Leg => {
      const first = e.legs.find((l) => l.mint === mint)!;
      return { wallet: first.wallet, mint, raw, decimals: first.decimals };
    };
    return { ...e, kind: d.kind, token: leg(d.mint, tokenRaw), quote: leg(quoteMint, net.get(quoteMint)!) };
  });
}
