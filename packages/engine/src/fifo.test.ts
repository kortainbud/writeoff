import { describe, expect, it } from "vitest";
import { Dec } from "@writeoff/shared";
import { matchFifo, matchLots } from "./fifo";

const d = (v: number | string) => new Dec(v);
const acq = (id: string, day: string, qty: bigint, cost: number) => ({ id, day, qty, cost: d(cost) });
const disp = (id: string, day: string, qty: bigint, proceeds: number, extra = 0) => ({ id, day, qty, proceeds: d(proceeds), extraCosts: d(extra) });

describe("matchFifo", () => {
  it("uses the oldest buys first, across lots", () => {
    const r = matchFifo(
      [acq("a:buy:1", "2026-01-01", 100n, 10), acq("b:buy:2", "2026-01-05", 100n, 30)],
      [disp("c:sell:3", "2026-02-01", 150n, 60, 1)],
    );
    const x = r.disposals[0]!;
    // 100 @ 0.10 + 50 @ 0.30 = 10 + 15 = 25, plus fee 1
    expect(x.cost.toString()).toBe("26");
    expect(x.gain.toString()).toBe("34");
    expect(x.matches.map((m) => [m.rule, m.qty, m.cost.toString(), m.acquisitionDay])).toEqual([
      ["fifo", 100n, "10", "2026-01-01"],
      ["fifo", 50n, "15", "2026-01-05"],
    ]);
    expect(r.pool.qty).toBe(50n);
    expect(r.pool.cost.toString()).toBe("15");
  });

  it("does not match a sale with a buy later the same day", () => {
    const r = matchFifo([acq("x:buy:2", "2026-03-01", 10n, 5)], [disp("x:sell:1", "2026-03-01", 10n, 8)]);
    expect(r.disposals[0]!.shortfallQty).toBe(10n);
    expect(r.disposals[0]!.cost.toString()).toBe("0");
    expect(r.pool.qty).toBe(10n);
  });

  it("removals take the oldest lots without a disposal", () => {
    const r = matchFifo(
      [acq("a:buy:1", "2026-01-01", 10n, 10), acq("a:buy:2", "2026-01-02", 10n, 20)],
      [disp("a:sell:4", "2026-01-04", 10n, 50)],
      [{ id: "a:out:3", day: "2026-01-03", qty: 10n }],
    );
    expect(r.removedCost.toString()).toBe("10");
    expect(r.disposals[0]!.cost.toString()).toBe("20");
    expect(r.disposals[0]!.gain.toString()).toBe("30");
  });

  it("gives identical results whatever order inputs arrive in", () => {
    const a = [acq("a:buy:1", "2026-01-01", 3n, 1), acq("b:buy:2", "2026-01-01", 7n, 2)];
    const s = [disp("c:sell:3", "2026-01-02", 5n, 9)];
    const one = matchFifo(a, s);
    const two = matchFifo([...a].reverse(), s);
    expect(two.disposals[0]!.cost.toString()).toBe(one.disposals[0]!.cost.toString());
  });
});

describe("matchLots", () => {
  const buys = () => [acq("a:buy:1", "2026-01-01", 100n, 10), acq("a:buy:2", "2026-01-02", 100n, 50), acq("a:buy:3", "2026-01-03", 100n, 20)];

  it("LIFO uses the newest earlier buys first", () => {
    const r = matchLots("lifo", buys(), [disp("a:sell:4", "2026-01-04", 150n, 90)]);
    const x = r.disposals[0]!;
    // 100 @ 0.20 (3 Jan) + 50 @ 0.50 (2 Jan) = 20 + 25
    expect(x.matches.map((m) => [m.rule, m.qty, m.acquisitionDay])).toEqual([
      ["lifo", 100n, "2026-01-03"],
      ["lifo", 50n, "2026-01-02"],
    ]);
    expect(x.cost.toString()).toBe("45");
    expect(r.pool.qty).toBe(150n);
    expect(r.pool.cost.toString()).toBe("35");
  });

  it("HIFO uses the highest cost per unit first", () => {
    const r = matchLots("hifo", buys(), [disp("a:sell:4", "2026-01-04", 150n, 90)]);
    const x = r.disposals[0]!;
    // 100 @ 0.50 (2 Jan) + 50 @ 0.20 (3 Jan) = 50 + 10
    expect(x.matches.map((m) => [m.qty, m.acquisitionDay])).toEqual([
      [100n, "2026-01-02"],
      [50n, "2026-01-03"],
    ]);
    expect(x.cost.toString()).toBe("60");
    expect(r.pool.cost.toString()).toBe("20");
  });

  it("never matches a sale with a later buy, whatever the method", () => {
    for (const m of ["lifo", "hifo"] as const) {
      const r = matchLots(m, [acq("a:buy:1", "2026-01-01", 10n, 1), acq("a:buy:3", "2026-01-03", 10n, 100)], [disp("a:sell:2", "2026-01-02", 10n, 5)]);
      expect(r.disposals[0]!.matches.map((x) => x.acquisitionDay)).toEqual(["2026-01-01"]);
    }
  });

  it("FIFO through matchLots equals matchFifo", () => {
    const a = matchLots("fifo", buys(), [disp("a:sell:4", "2026-01-04", 150n, 90)]);
    const b = matchFifo(buys(), [disp("a:sell:4", "2026-01-04", 150n, 90)]);
    expect(a.disposals[0]!.cost.toString()).toBe(b.disposals[0]!.cost.toString());
  });
});
