import { Dec } from "@writeoff/shared";

/**
 * TAX-UK-001 · UK share-matching for one cryptoasset (BLUEPRINT §5.2; HMRC CRYPTO22200).
 * Order: (1) same-day, (2) acquisitions in the next 30 days (earliest first), (3) Section 104 pool.
 * All acquisitions on one UK day are one acquisition; all disposals on one UK day are one disposal
 * (CRYPTO22252, CRYPTO22254). Day keys are UK calendar dates (YYYY-MM-DD).
 *
 * Quantities are integer base units (bigint); money is Dec. Nothing is rounded here.
 * [ADVISER] the rule order and day aggregation follow HMRC's manual; sign-off pending.
 */

export interface Acquisition {
  id: string;
  day: string;
  qty: bigint;
  cost: Dec;
}

export interface Disposal {
  id: string;
  day: string;
  qty: bigint;
  proceeds: Dec;
  /** Incidental costs of this disposal (fees), deducted in full. */
  extraCosts: Dec;
}

/** Holdings that leave without a disposal (e.g. sent to the user's own exchange account, G-02). */
export interface Removal {
  id: string;
  day: string;
  qty: bigint;
}

/** UK share-matching rules, plus "fifo" for gains-and-losses mode (see ../fifo.ts). */
export type MatchRule = "same_day" | "thirty_day" | "s104" | "fifo" | "lifo" | "hifo";

export interface Match {
  rule: MatchRule;
  qty: bigint;
  cost: Dec;
  /** The matched acquisition day (same-day / 30-day). */
  acquisitionDay?: string;
  acquisitionIds?: string[];
}

export interface DisposalResult {
  id: string;
  day: string;
  qty: bigint;
  proceeds: Dec;
  cost: Dec;
  gain: Dec;
  matches: Match[];
  /** Quantity sold that we can't find an acquisition for (cost £0, needs the user). */
  shortfallQty: bigint;
}

export interface PoolSnapshot {
  day: string;
  qty: bigint;
  cost: Dec;
  change: "add" | "dispose" | "remove";
  deltaQty: bigint;
  deltaCost: Dec;
}

export interface MatchResult {
  disposals: DisposalResult[];
  pool: { qty: bigint; cost: Dec };
  poolHistory: PoolSnapshot[];
  removedCost: Dec;
}

const ZERO = new Dec(0);
const share = (cost: Dec, part: bigint, whole: bigint): Dec =>
  whole === 0n ? ZERO : cost.mul(part.toString()).div(whole.toString());

function dayNumber(day: string): number {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86_400_000;
}

interface DayAcq {
  day: string;
  ids: string[];
  qty: bigint; // remaining
  cost: Dec; // remaining
}

interface DayDisp {
  day: string;
  items: Disposal[];
  qty: bigint;
  remaining: bigint;
  matches: Match[];
}

const byDayThenId = <T extends { day: string; id: string }>(a: T, b: T) =>
  a.day < b.day ? -1 : a.day > b.day ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export function matchUk(acquisitionsIn: Acquisition[], disposalsIn: Disposal[], removalsIn: Removal[] = []): MatchResult {
  // Canonical order so results are byte-identical whatever order the inputs arrive in
  // (decimal sums depend on addition order in the last digits).
  const acquisitions = [...acquisitionsIn].sort(byDayThenId);
  const disposals = [...disposalsIn].sort(byDayThenId);
  const removals = [...removalsIn].sort(byDayThenId);
  const acqByDay = new Map<string, DayAcq>();
  for (const a of acquisitions) {
    if (a.qty <= 0n) continue;
    const d = acqByDay.get(a.day) ?? { day: a.day, ids: [], qty: 0n, cost: ZERO };
    d.ids.push(a.id);
    d.qty += a.qty;
    d.cost = d.cost.plus(a.cost);
    acqByDay.set(a.day, d);
  }
  const dispByDay = new Map<string, DayDisp>();
  for (const x of disposals) {
    if (x.qty <= 0n) continue;
    const d = dispByDay.get(x.day) ?? { day: x.day, items: [], qty: 0n, remaining: 0n, matches: [] };
    d.items.push(x);
    d.qty += x.qty;
    d.remaining += x.qty;
    dispByDay.set(x.day, d);
  }

  // (1) Same day.
  for (const [day, disp] of dispByDay) {
    const acq = acqByDay.get(day);
    if (!acq || acq.qty === 0n) continue;
    const m = acq.qty < disp.remaining ? acq.qty : disp.remaining;
    const cost = share(acq.cost, m, acq.qty);
    disp.matches.push({ rule: "same_day", qty: m, cost, acquisitionDay: day, acquisitionIds: acq.ids });
    disp.remaining -= m;
    acq.qty -= m;
    acq.cost = acq.cost.minus(cost);
  }

  // (2) 30 days: disposals in date order take the earliest acquisitions 1–30 days later.
  const acqDays = [...acqByDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
  for (const disp of [...dispByDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1))) {
    if (disp.remaining === 0n) continue;
    const dn = dayNumber(disp.day);
    for (const acq of acqDays) {
      if (disp.remaining === 0n) break;
      const an = dayNumber(acq.day);
      if (an <= dn) continue;
      if (an > dn + 30) break;
      if (acq.qty === 0n) continue;
      const m = acq.qty < disp.remaining ? acq.qty : disp.remaining;
      const cost = share(acq.cost, m, acq.qty);
      disp.matches.push({ rule: "thirty_day", qty: m, cost, acquisitionDay: acq.day, acquisitionIds: acq.ids });
      disp.remaining -= m;
      acq.qty -= m;
      acq.cost = acq.cost.minus(cost);
    }
  }

  // (3) Section 104 pool, swept in date order: additions, then disposals, then removals each day.
  const days = [...new Set([...acqByDay.keys(), ...dispByDay.keys(), ...removals.map((r) => r.day)])].sort();
  const removalsByDay = new Map<string, Removal[]>();
  for (const r of removals) {
    const list = removalsByDay.get(r.day);
    if (list) list.push(r);
    else removalsByDay.set(r.day, [r]);
  }
  let poolQty = 0n;
  let poolCost = ZERO;
  let removedCost = ZERO;
  const poolHistory: PoolSnapshot[] = [];
  const shortfall = new Map<string, bigint>();

  for (const day of days) {
    const acq = acqByDay.get(day);
    if (acq && acq.qty > 0n) {
      poolQty += acq.qty;
      poolCost = poolCost.plus(acq.cost);
      poolHistory.push({ day, qty: poolQty, cost: poolCost, change: "add", deltaQty: acq.qty, deltaCost: acq.cost });
    }
    const disp = dispByDay.get(day);
    if (disp && disp.remaining > 0n) {
      const m = poolQty < disp.remaining ? poolQty : disp.remaining;
      if (m > 0n) {
        const cost = share(poolCost, m, poolQty);
        disp.matches.push({ rule: "s104", qty: m, cost });
        poolQty -= m;
        poolCost = poolCost.minus(cost);
        poolHistory.push({ day, qty: poolQty, cost: poolCost, change: "dispose", deltaQty: -m, deltaCost: cost.neg() });
      }
      if (disp.remaining > m) shortfall.set(day, disp.remaining - m);
      disp.remaining = 0n;
    }
    for (const r of removalsByDay.get(day) ?? []) {
      const m = poolQty < r.qty ? poolQty : r.qty;
      if (m === 0n) continue;
      const cost = share(poolCost, m, poolQty);
      poolQty -= m;
      poolCost = poolCost.minus(cost);
      removedCost = removedCost.plus(cost);
      poolHistory.push({ day, qty: poolQty, cost: poolCost, change: "remove", deltaQty: -m, deltaCost: cost.neg() });
    }
  }

  // Allocate each day's matches to its individual disposals in proportion to quantity.
  const results: DisposalResult[] = [];
  for (const disp of dispByDay.values()) {
    const dayShort = shortfall.get(disp.day) ?? 0n;
    for (const item of disp.items) {
      const matches = disp.matches.map((m) => ({ ...m, qty: (m.qty * item.qty) / disp.qty, cost: share(m.cost, item.qty, disp.qty) }));
      const cost = matches.reduce((a, m) => a.plus(m.cost), ZERO).plus(item.extraCosts);
      results.push({
        id: item.id,
        day: disp.day,
        qty: item.qty,
        proceeds: item.proceeds,
        cost,
        gain: item.proceeds.minus(cost),
        matches,
        shortfallQty: (dayShort * item.qty) / disp.qty,
      });
    }
  }
  results.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return { disposals: results, pool: { qty: poolQty, cost: poolCost }, poolHistory, removedCost };
}
