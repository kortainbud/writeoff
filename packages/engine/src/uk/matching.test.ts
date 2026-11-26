import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { Dec } from "@writeoff/shared";
import { matchUk, type Acquisition, type Disposal } from "./matching";

// HMRC Cryptoassets Manual worked examples CRYPTO22251–22256. HMRC rounds to whole pounds in its
// tables; the engine keeps exact values (rounding happens only on the return), so where HMRC shows
// a rounded figure the exact value is asserted with HMRC's figure noted alongside.

const acq = (id: string, day: string, qty: number, cost: number | string): Acquisition => ({ id, day, qty: BigInt(qty), cost: new Dec(cost) });
const disp = (id: string, day: string, qty: number, proceeds: number | string): Disposal => ({
  id,
  day,
  qty: BigInt(qty),
  proceeds: new Dec(proceeds),
  extraCosts: new Dec(0),
});
const str = (d: Dec) => d.toString();

describe("HMRC CRYPTO22251: basic Section 104 pool", () => {
  it("Victoria: gain £258,000, pool 100 / £84,000", () => {
    const r = matchUk([acq("a1", "2020-01-01", 100, 1000), acq("a2", "2020-09-18", 50, 125000)], [disp("d1", "2020-12-01", 50, 300000)]);
    expect(str(r.disposals[0]!.gain)).toBe("258000");
    expect(r.disposals[0]!.matches).toMatchObject([{ rule: "s104", qty: 50n }]);
    expect(r.pool.qty).toBe(100n);
    expect(str(r.pool.cost)).toBe("84000");
  });
});

describe("HMRC CRYPTO22252: same-day rule", () => {
  it("Martyn: two same-day disposals are one; gain £462.50 (HMRC £462), pool 5,100 / £562.50 (HMRC £562)", () => {
    const r = matchUk(
      [acq("pool", "2020-01-01", 5000, 500), acq("a1", "2020-06-23", 1600, 1000)],
      [disp("morning", "2020-06-23", 1000, 800), disp("evening", "2020-06-23", 500, 600)],
    );
    const total = r.disposals.reduce((a, d) => a.plus(d.gain), new Dec(0));
    expect(str(total)).toBe("462.5");
    expect(r.disposals.every((d) => d.matches.every((m) => m.rule === "same_day"))).toBe(true);
    expect(r.pool.qty).toBe(5100n);
    expect(str(r.pool.cost)).toBe("562.5");
  });
});

describe("HMRC CRYPTO22253: 30-day rule", () => {
  it("Rachel: gains £165 and £20; pool 2,200 / £1,060", () => {
    const r = matchUk(
      [acq("pool", "2020-01-01", 2000, 1000), acq("a21", "2020-04-21", 700, 175), acq("a28", "2020-04-28", 500, 100), acq("a01", "2020-05-01", 500, 150)],
      [disp("d31", "2020-03-31", 1000, 400), disp("d20", "2020-04-20", 500, 150)],
    );
    const byId = Object.fromEntries(r.disposals.map((d) => [d.id, d]));
    expect(str(byId.d31!.gain)).toBe("165");
    expect(byId.d31!.matches.map((m) => [m.acquisitionDay, m.qty])).toEqual([
      ["2020-04-21", 700n],
      ["2020-04-28", 300n],
    ]);
    expect(str(byId.d20!.gain)).toBe("20");
    expect(r.pool.qty).toBe(2200n);
    expect(str(r.pool.cost)).toBe("1060");
  });
});

describe("HMRC CRYPTO22254: same-day rule with Section 104 pool", () => {
  it("Daniel: gain £79.50 (HMRC £79), pool 7,500 / £937.50 (HMRC £937)", () => {
    const d = "2020-01-31";
    const r = matchUk(
      [acq("pool", "2019-06-01", 8000, 1000), acq("b1", d, 4000, 320), acq("b2", d, 1000, 75), acq("b3", d, 1000, 70), acq("b4", d, 500, 35)],
      [disp("s1", d, 5000, 500), disp("s2", d, 2000, 142)],
    );
    const total = r.disposals.reduce((a, x) => a.plus(x.gain), new Dec(0));
    expect(str(total)).toBe("79.5");
    expect(r.pool.qty).toBe(7500n);
    expect(str(r.pool.cost)).toBe("937.5");
  });
});

describe("HMRC CRYPTO22255: 30-day rule with Section 104 pool", () => {
  it("Melanie: gain £92,500, pool 10,500 / £150,000", () => {
    const r = matchUk([acq("pool", "2020-01-01", 14000, 200000), acq("b", "2020-09-11", 500, 17500)], [disp("s", "2020-08-30", 4000, 160000)]);
    expect(str(r.disposals[0]!.gain)).toBe("92500");
    expect(r.disposals[0]!.matches.map((m) => [m.rule, m.qty])).toEqual([
      ["thirty_day", 500n],
      ["s104", 3500n],
    ]);
    expect(r.pool.qty).toBe(10500n);
    expect(str(r.pool.cost)).toBe("150000");
  });
});

describe("HMRC CRYPTO22256: same-day, 30-day and pool together", () => {
  it("Gulferaz: gains £15,000 and £10,000; 7 Aug loss from a pool of 110,000 / £345,000", () => {
    const r = matchUk(
      [acq("pool", "2020-01-01", 100000, 300000), acq("j31", "2020-07-31", 10000, 45000), acq("a06", "2020-08-06", 50000, 225000)],
      [disp("d31", "2020-07-31", 30000, 150000), disp("d05", "2020-08-05", 20000, 100000), disp("d07", "2020-08-07", 100000, 150000)],
    );
    const byId = Object.fromEntries(r.disposals.map((d) => [d.id, d]));
    expect(str(byId.d31!.gain)).toBe("15000");
    expect(byId.d31!.matches.map((m) => [m.rule, m.qty])).toEqual([
      ["same_day", 10000n],
      ["thirty_day", 20000n],
    ]);
    expect(str(byId.d05!.gain)).toBe("10000");
    // 7 Aug: 100,000 from a pool of 110,000 costing £345,000 → cost £313,636.36…, loss £163,636.36…
    expect(byId.d07!.matches).toMatchObject([{ rule: "s104", qty: 100000n }]);
    expect(byId.d07!.gain.toFixed(2)).toBe("-163636.36");
    expect(r.pool.qty).toBe(10000n);
    expect(r.pool.cost.toFixed(2)).toBe("31363.64");
  });
});

describe("edge cases", () => {
  it("does not match acquisitions more than 30 days later, or earlier ones under the 30-day rule", () => {
    const r = matchUk([acq("before", "2020-01-01", 10, 10), acq("late", "2020-03-02", 10, 1000)], [disp("d", "2020-01-31", 10, 50)]);
    expect(r.disposals[0]!.matches).toMatchObject([{ rule: "s104", qty: 10n }]);
    // 31 Jan + 30 days = 1 Mar; 2 Mar is outside.
  });

  it("matches on day 30 exactly, and across a tax-year boundary", () => {
    const r = matchUk([acq("pool", "2020-01-01", 10, 10), acq("d30", "2020-05-05", 10, 70)], [disp("d", "2020-04-05", 10, 100)]);
    expect(r.disposals[0]!.matches).toMatchObject([{ rule: "thirty_day", qty: 10n, acquisitionDay: "2020-05-05" }]);
  });

  it("flags selling more than we can see bought, at £0 cost", () => {
    const r = matchUk([acq("a", "2020-01-01", 5, 50)], [disp("d", "2020-02-01", 8, 80)]);
    expect(r.disposals[0]!.shortfallQty).toBe(3n);
    expect(str(r.disposals[0]!.gain)).toBe("30");
  });

  it("removes holdings sent to the user's own account without a gain, keeping average cost", () => {
    const r = matchUk([acq("a", "2020-01-01", 100, 1000)], [disp("d", "2020-03-01", 50, 1000)], [{ id: "out", day: "2020-02-01", qty: 50n }]);
    expect(str(r.removedCost)).toBe("500");
    // The remaining 50 keep the £10 average cost: sale of 50 for £1,000 → cost £500, gain £500.
    expect(r.disposals[0]!.shortfallQty).toBe(0n);
    expect(str(r.disposals[0]!.gain)).toBe("500");
  });
});

describe("regressions", () => {
  it("gives byte-identical results whatever the input order (fast-check seed 96644600)", () => {
    const d = "2025-01-01";
    const acqs = [acq("a1", d, 1, 3)];
    const disps = [disp("d0", d, 1, 0), disp("d2", d, 1, 0), disp("d3", d, 272112, 0)];
    const total = (r: ReturnType<typeof matchUk>) => r.disposals.reduce((s, x) => s.plus(x.gain), new Dec(0)).toString();
    expect(total(matchUk(acqs, [...disps].reverse()))).toBe(total(matchUk(acqs, disps)));
  });
});

describe("invariants (property tests, BLUEPRINT §12.3)", () => {
  const day = (n: number) => new Date(Date.UTC(2025, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);
  const op = fc.record({
    kind: fc.constantFrom("buy", "sell"),
    day: fc.integer({ min: 0, max: 120 }),
    qty: fc.integer({ min: 1, max: 1_000_000 }),
    value: fc.integer({ min: 0, max: 100_000 }),
  });

  it("matched quantity + shortfall = sold quantity; pool never negative; cost conserved", () => {
    fc.assert(
      fc.property(fc.array(op, { minLength: 1, maxLength: 60 }), (ops) => {
        const acqs = ops.flatMap((o, i) => (o.kind === "buy" ? [acq(`a${i}`, day(o.day), o.qty, o.value)] : []));
        const disps = ops.flatMap((o, i) => (o.kind === "sell" ? [disp(`d${i}`, day(o.day), o.qty, o.value)] : []));
        const r = matchUk(acqs, disps);
        let matchedCost = new Dec(0);
        for (const d of r.disposals) {
          const matched = d.matches.reduce((a, m) => a + m.qty, 0n);
          // Proportional allocation can lose at most one base unit per match to integer division.
          expect(d.qty - matched - d.shortfallQty).toBeGreaterThanOrEqual(0n);
          expect(d.qty - matched - d.shortfallQty).toBeLessThanOrEqual(BigInt(d.matches.length));
          matchedCost = matchedCost.plus(d.matches.reduce((a, m) => a.plus(m.cost), new Dec(0)));
        }
        expect(r.pool.qty >= 0n).toBe(true);
        expect(r.pool.cost.gte(-1e-18)).toBe(true);
        // Every £ of acquisition cost is either matched to a disposal or still in the pool.
        const totalCost = acqs.reduce((a, x) => a.plus(x.cost), new Dec(0));
        expect(matchedCost.plus(r.pool.cost).minus(totalCost).abs().lt(1e-12)).toBe(true);
        // Quantity conservation: bought = matched + pool (when nothing is oversold).
        const bought = acqs.reduce((a, x) => a + x.qty, 0n);
        const shortfall = r.disposals.reduce((a, d) => a + d.shortfallQty, 0n);
        if (shortfall === 0n) {
          const sold = disps.reduce((a, x) => a + x.qty, 0n);
          expect(bought - sold).toBe(r.pool.qty);
        }
      }),
      { numRuns: 1_000 },
    );
  });

  it("is deterministic and independent of input order", () => {
    fc.assert(
      fc.property(fc.array(op, { minLength: 1, maxLength: 40 }), fc.integer(), (ops, seed) => {
        const acqs = ops.flatMap((o, i) => (o.kind === "buy" ? [acq(`a${i}`, day(o.day), o.qty, o.value)] : []));
        const disps = ops.flatMap((o, i) => (o.kind === "sell" ? [disp(`d${i}`, day(o.day), o.qty, o.value)] : []));
        const shuffle = <T>(xs: T[]) => xs.map((x, i) => [((i + 1) * (seed | 1)) % 9973, x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
        const a = matchUk(acqs, disps);
        const b = matchUk(shuffle(acqs), shuffle(disps));
        const total = (r: typeof a) => r.disposals.reduce((s, d) => s.plus(d.gain), new Dec(0)).toString();
        expect(total(b)).toBe(total(a));
        expect(b.pool.qty).toBe(a.pool.qty);
      }),
      { numRuns: 500 },
    );
  });
});
