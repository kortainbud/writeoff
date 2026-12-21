import { Dec } from "@writeoff/shared";
import type { Acquisition, Disposal, DisposalResult, Match, Removal } from "../uk/matching";

/**
 * US lot matching (IRS digital asset FAQ, updated 15 Dec 2025; Form 8949 instructions 2025).
 *
 * - Lots are kept wallet by wallet. Without a specific identification made before the sale, units leave a
 *   wallet earliest-acquired first, "regardless of the date on which any such units were transferred into
 *   the wallet" (A86). So a coin moved between the user's own wallets keeps its original date and cost (A81).
 * - Long-term means held for more than one year, counting from the day after acquisition (A50).
 * - Units with no buy on record have no cost and no date, so they are treated as short-term.
 *
 * The same wallet-by-wallet order is used for years before 2025, when it was optional.
 */

const ZERO = new Dec(0);
export type Term = "short" | "long";

/** Moves units of one asset between the user's own wallets. Not a disposal. */
export interface Move {
  id: string;
  day: string;
  qty: bigint;
  from: string;
  to: string;
}
type InWallet<T> = T & { wallet: string };

interface Lot {
  id: string;
  day: string;
  seq: number; // acquisition order; travels with the lot
  qty: bigint;
  cost: Dec;
}

const seqOf = (id: string) => Number(id.slice(id.lastIndexOf(":") + 1));

/** Days are YYYY-MM-DD, so text order is date order (and 29 Feb + 1 year correctly lands before 1 Mar). */
export function termOf(acquired: string, sold: string): Term {
  const start = new Date(`${acquired}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1);
  const s = start.toISOString().slice(0, 10);
  return sold >= `${Number(s.slice(0, 4)) + 1}${s.slice(4)}` ? "long" : "short";
}

/** One wallet's lots of one asset, earliest acquired first. */
class Lots {
  private items: Lot[] = [];
  private head = 0;
  add(l: Lot): void {
    let lo = this.head;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid]!.seq <= l.seq) lo = mid + 1;
      else hi = mid;
    }
    if (lo === this.items.length) this.items.push(l);
    else this.items.splice(lo, 0, l);
  }
  /** Takes up to `qty`, oldest first, each part with its share of the lot's cost. */
  take(qty: bigint): { parts: Lot[]; short: bigint } {
    const parts: Lot[] = [];
    let left = qty;
    while (left > 0n && this.head < this.items.length) {
      const lot = this.items[this.head]!;
      if (lot.qty <= left) {
        parts.push(lot);
        left -= lot.qty;
        this.head++;
      } else {
        const cost = lot.cost.mul(left.toString()).div(lot.qty.toString());
        parts.push({ ...lot, qty: left, cost });
        lot.qty -= left;
        lot.cost = lot.cost.minus(cost);
        left = 0n;
      }
    }
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return { parts, short: left };
  }
  remaining(): Lot[] {
    return this.items.slice(this.head);
  }
}

export interface UsDisposalResult extends DisposalResult {
  term: Term;
}

/**
 * Matches one asset. A sale that used both short- and long-term lots comes back as two results, because
 * Form 8949 reports them in different parts; their quantities, proceeds and costs add up to the sale.
 */
export function matchUs(
  acquisitions: InWallet<Acquisition>[],
  disposals: InWallet<Disposal>[],
  removals: InWallet<Removal>[] = [],
  moves: Move[] = [],
): { disposals: UsDisposalResult[]; pool: { qty: bigint; cost: Dec } } {
  const events = [
    ...acquisitions.map((item) => ({ kind: "acq" as const, seq: seqOf(item.id), item })),
    ...disposals.map((item) => ({ kind: "disp" as const, seq: seqOf(item.id), item })),
    ...removals.map((item) => ({ kind: "rem" as const, seq: seqOf(item.id), item })),
    ...moves.map((item) => ({ kind: "move" as const, seq: seqOf(item.id), item })),
  ].filter((e) => e.item.qty > 0n);
  events.sort((a, b) => a.seq - b.seq);

  const wallets = new Map<string, Lots>();
  const lotsIn = (w: string) => {
    let l = wallets.get(w);
    if (!l) wallets.set(w, (l = new Lots()));
    return l;
  };
  const results: UsDisposalResult[] = [];

  for (const ev of events) {
    if (ev.kind === "acq") {
      const a = ev.item;
      lotsIn(a.wallet).add({ id: a.id, day: a.day, seq: ev.seq, qty: a.qty, cost: a.cost });
    } else if (ev.kind === "move") {
      const to = lotsIn(ev.item.to);
      for (const p of lotsIn(ev.item.from).take(ev.item.qty).parts) to.add({ ...p });
    } else if (ev.kind === "rem") {
      lotsIn(ev.item.wallet).take(ev.item.qty);
    } else {
      const d = ev.item;
      const { parts, short } = lotsIn(d.wallet).take(d.qty);
      const groups: Record<Term, Lot[]> = { short: [], long: [] };
      for (const p of parts) groups[termOf(p.day, d.day)].push(p);
      const qtyOf = (t: Term) => groups[t].reduce((a, p) => a + p.qty, t === "short" ? short : 0n);
      const longQty = qtyOf("long");
      // The short-term row takes what the long-term one leaves, so the two always sum exactly.
      const longPart = (v: Dec) => (longQty === d.qty ? v : v.mul(longQty.toString()).div(d.qty.toString()));
      for (const term of ["short", "long"] as const) {
        const qty = qtyOf(term);
        if (qty === 0n) continue;
        const of = (v: Dec) => (term === "long" ? longPart(v) : v.minus(longQty === 0n ? ZERO : longPart(v)));
        const matches: Match[] = groups[term].map((p) => ({ rule: "fifo", qty: p.qty, cost: p.cost, acquisitionDay: p.day, acquisitionIds: [p.id] }));
        const proceeds = of(d.proceeds);
        const cost = matches.reduce((a, m) => a.plus(m.cost), ZERO).plus(of(d.extraCosts));
        results.push({ id: d.id, day: d.day, qty, proceeds, cost, gain: proceeds.minus(cost), matches, shortfallQty: term === "short" ? short : 0n, term });
      }
    }
  }

  let qty = 0n;
  let cost = ZERO;
  for (const l of wallets.values()) for (const r of l.remaining()) {
    qty += r.qty;
    cost = cost.plus(r.cost);
  }
  return { disposals: results, pool: { qty, cost } };
}

/** Schedule D style totals: one set for short-term sales, one for long-term. */
export interface TermTotals {
  disposals: number;
  proceeds: Dec;
  cost: Dec;
  gain: Dec;
}

export function summariseTerms(disposals: { taxYear: string; term?: Term | undefined; proceeds: Dec; cost: Dec; gain: Dec }[]): Map<string, Record<Term, TermTotals>> {
  const out = new Map<string, Record<Term, TermTotals>>();
  const empty = (): TermTotals => ({ disposals: 0, proceeds: ZERO, cost: ZERO, gain: ZERO });
  for (const d of disposals) {
    let y = out.get(d.taxYear);
    if (!y) out.set(d.taxYear, (y = { short: empty(), long: empty() }));
    const t = y[d.term ?? "short"];
    t.disposals++;
    t.proceeds = t.proceeds.plus(d.proceeds);
    t.cost = t.cost.plus(d.cost);
    t.gain = t.gain.plus(d.gain);
  }
  return out;
}
