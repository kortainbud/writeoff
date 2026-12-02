import { Dec } from "@writeoff/shared";
import type { Acquisition, Disposal, DisposalResult, Match, MatchResult, PoolSnapshot, Removal } from "./uk/matching";

/**
 * First-in, first-out matching for "gains and losses" mode (countries without verified tax rules;
 * founder decision 2 Dec 2026, BLUEPRINT §2.5 G-24). Not a tax method for any jurisdiction: results
 * are labelled "gains and losses, not tax figures".
 *
 * Each sale uses the oldest remaining buys first. Events are processed in time order: by day,
 * then by the sequence number that build.ts appends to every id (`…:<seq>`), which follows the
 * chronological event order. Quantities are bigint base units; money is Dec; nothing is rounded.
 */

const ZERO = new Dec(0);
const share = (cost: Dec, part: bigint, whole: bigint): Dec =>
  whole === 0n ? ZERO : cost.mul(part.toString()).div(whole.toString());

/** Sequence number build.ts appends to ids; falls back to 0 for hand-written ids. */
function seqOf(id: string): number {
  const n = Number(id.slice(id.lastIndexOf(":") + 1));
  return Number.isFinite(n) ? n : 0;
}

type Ev =
  | { kind: "acq"; item: Acquisition }
  | { kind: "disp"; item: Disposal }
  | { kind: "rem"; item: Removal };

interface Lot {
  id: string;
  day: string;
  qty: bigint; // remaining
  cost: Dec; // remaining
}

export function matchFifo(acquisitions: Acquisition[], disposals: Disposal[], removals: Removal[] = []): MatchResult {
  const events: Ev[] = [
    ...acquisitions.filter((a) => a.qty > 0n).map((item) => ({ kind: "acq" as const, item })),
    ...disposals.filter((d) => d.qty > 0n).map((item) => ({ kind: "disp" as const, item })),
    ...removals.filter((r) => r.qty > 0n).map((item) => ({ kind: "rem" as const, item })),
  ];
  // Same day: acquisitions before disposals only when they came earlier in the event order.
  events.sort((a, b) =>
    a.item.day < b.item.day ? -1 : a.item.day > b.item.day ? 1 : seqOf(a.item.id) - seqOf(b.item.id) || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0),
  );

  const lots: Lot[] = [];
  let head = 0;
  let poolQty = 0n;
  let poolCost = ZERO;
  let removedCost = ZERO;
  const poolHistory: PoolSnapshot[] = [];
  const results: DisposalResult[] = [];

  /** Takes `qty` from the oldest lots. Returns the matches and any quantity with no lot left. */
  const take = (qty: bigint): { matches: Match[]; cost: Dec; short: bigint } => {
    const matches: Match[] = [];
    let cost = ZERO;
    let left = qty;
    while (left > 0n && head < lots.length) {
      const lot = lots[head]!;
      const m = lot.qty < left ? lot.qty : left;
      const c = share(lot.cost, m, lot.qty);
      matches.push({ rule: "fifo", qty: m, cost: c, acquisitionDay: lot.day, acquisitionIds: [lot.id] });
      cost = cost.plus(c);
      lot.qty -= m;
      lot.cost = lot.cost.minus(c);
      left -= m;
      if (lot.qty === 0n) head++;
    }
    poolQty -= qty - left;
    poolCost = poolCost.minus(cost);
    return { matches, cost, short: left };
  };

  for (const ev of events) {
    if (ev.kind === "acq") {
      const a = ev.item;
      lots.push({ id: a.id, day: a.day, qty: a.qty, cost: a.cost });
      poolQty += a.qty;
      poolCost = poolCost.plus(a.cost);
      poolHistory.push({ day: a.day, qty: poolQty, cost: poolCost, change: "add", deltaQty: a.qty, deltaCost: a.cost });
    } else if (ev.kind === "disp") {
      const d = ev.item;
      const { matches, cost, short } = take(d.qty);
      if (d.qty > short) poolHistory.push({ day: d.day, qty: poolQty, cost: poolCost, change: "dispose", deltaQty: -(d.qty - short), deltaCost: cost.neg() });
      const total = cost.plus(d.extraCosts);
      results.push({ id: d.id, day: d.day, qty: d.qty, proceeds: d.proceeds, cost: total, gain: d.proceeds.minus(total), matches, shortfallQty: short });
    } else {
      const r = ev.item;
      const { cost, short } = take(r.qty);
      removedCost = removedCost.plus(cost);
      if (r.qty > short) poolHistory.push({ day: r.day, qty: poolQty, cost: poolCost, change: "remove", deltaQty: -(r.qty - short), deltaCost: cost.neg() });
    }
  }

  results.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return { disposals: results, pool: { qty: poolQty, cost: poolCost }, poolHistory, removedCost };
}
