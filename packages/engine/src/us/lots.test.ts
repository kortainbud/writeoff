import { describe, expect, it } from "vitest";
import { Dec, modeFor, periodBounds, currentPeriod, viewMode, US_MODE } from "@writeoff/shared";
import type { ClassifiedEvent, Leg } from "../classify";
import { createPriceLookup, priceEvent } from "../price";
import { computeUk, DEFAULT_UK_OPTIONS } from "../uk/build";
import { matchUs, summariseTerms, termOf } from "./lots";

const d = (v: number | string) => new Dec(v);
const acq = (n: number, day: string, qty: bigint, cost: number, wallet = "A") => ({ id: `a:buy:${n}`, day, qty, cost: d(cost), wallet });
const disp = (n: number, day: string, qty: bigint, proceeds: number, extra = 0, wallet = "A") => ({ id: `s:sell:${n}`, day, qty, proceeds: d(proceeds), extraCosts: d(extra), wallet });

describe("termOf", () => {
  it.each([
    ["2025-01-15", "2025-01-15", "short"],
    ["2025-01-15", "2026-01-15", "short"], // exactly one year
    ["2025-01-15", "2026-01-16", "long"],
    ["2024-02-29", "2025-02-28", "short"],
    ["2024-02-29", "2025-03-01", "long"],
    ["2024-02-28", "2025-02-28", "short"],
    ["2024-02-28", "2025-03-01", "long"],
    ["2023-02-28", "2024-02-29", "short"], // counting starts 1 March
    ["2023-02-28", "2024-03-01", "long"],
    ["2024-12-31", "2025-12-31", "short"],
    ["2024-12-31", "2026-01-01", "long"],
  ])("bought %s, sold %s: %s", (a, s, t) => expect(termOf(a, s)).toBe(t));
});

describe("matchUs", () => {
  it("never uses another wallet's buys", () => {
    const r = matchUs([acq(1, "2025-01-01", 10n, 10, "A"), acq(2, "2025-01-02", 10n, 50, "B")], [disp(3, "2025-02-01", 10n, 60, 0, "B")]);
    expect(r.disposals[0]!.gain.toString()).toBe("10");
    expect(r.pool.qty).toBe(10n);
    expect(r.pool.cost.toString()).toBe("10");
  });

  it("keeps the date and cost of coins moved between own wallets, and uses them by original date", () => {
    // B bought in March; A's January coins arrive in B in April and are still sold first.
    const r = matchUs(
      [acq(1, "2025-01-01", 10n, 10, "A"), acq(2, "2025-03-01", 10n, 50, "B")],
      [disp(4, "2026-02-01", 15n, 150, 0, "B")],
      [],
      [{ id: "m:move:3", day: "2025-04-01", qty: 10n, from: "A", to: "B" }],
    );
    expect(r.disposals.map((x) => [x.term, x.qty, x.proceeds.toString(), x.cost.toString(), x.gain.toString()])).toEqual([
      ["short", 5n, "50", "25", "25"],
      ["long", 10n, "100", "10", "90"],
    ]);
  });

  it("splits one sale into short and long parts that add up exactly", () => {
    const r = matchUs([acq(1, "2024-01-01", 1n, 1), acq(2, "2025-06-01", 2n, 1)], [disp(3, "2025-07-01", 3n, 10, 1)]);
    expect(r.disposals.map((x) => x.term)).toEqual(["short", "long"]);
    expect(r.disposals.reduce((a, x) => a.plus(x.proceeds), d(0)).toString()).toBe("10");
    expect(r.disposals.reduce((a, x) => a.plus(x.cost), d(0)).toString()).toBe("3");
    expect(r.disposals.reduce((a, x) => a + x.qty, 0n)).toBe(3n);
  });

  it("treats units with no buy on record as short-term with no cost", () => {
    const r = matchUs([acq(1, "2024-01-01", 4n, 4)], [disp(2, "2025-06-01", 10n, 100)]);
    expect(r.disposals.map((x) => [x.term, x.qty, x.shortfallQty, x.cost.toString()])).toEqual([
      ["short", 6n, 6n, "0"],
      ["long", 4n, 0n, "4"],
    ]);
  });

  it("does not use a later buy, and coins sent away take their cost with them", () => {
    const r = matchUs(
      [acq(1, "2025-01-01", 5n, 5), acq(2, "2025-01-02", 5n, 20), acq(5, "2025-01-05", 5n, 1)],
      [disp(4, "2025-01-04", 5n, 30)],
      [{ id: "o:out:3", day: "2025-01-03", qty: 5n, wallet: "A" }],
    );
    expect(r.disposals[0]!.cost.toString()).toBe("20");
    expect(r.pool.qty).toBe(5n);
  });

  it("stays correct across thousands of lots", () => {
    const n = 3000;
    const r = matchUs(
      Array.from({ length: n }, (_, i) => acq(i, "2025-01-01", 2n, 2)),
      Array.from({ length: n }, (_, i) => disp(n + i, "2025-01-02", 1n, 3)),
    );
    expect(r.disposals.reduce((a, x) => a.plus(x.gain), d(0)).toString()).toBe(String(2 * n));
    expect(r.pool.qty).toBe(BigInt(n));
    expect(r.pool.cost.toString()).toBe(String(n));
  });
});

describe("US mode end to end", () => {
  const T = "Token1111111111111111111111111111111111111";
  const at = (iso: string) => Date.parse(iso) / 1000;
  const days: { date: string; rate: string }[] = [];
  for (let t = Date.UTC(2024, 11, 1); t < Date.UTC(2026, 3, 1); t += 86_400_000) days.push({ date: new Date(t).toISOString().slice(0, 10), rate: "1" });
  const minutes = new Map<number, { close: string; source: string }>();
  const leg = (wallet: string, mint: string, raw: bigint): Leg => ({ wallet, mint, raw, decimals: mint === "SOL" ? 9 : 6 });
  const ev = (sig: string, iso: string, kind: ClassifiedEvent["kind"], legs: Leg[], fee = 0n, feePayer = "A"): ClassifiedEvent => {
    minutes.set(Math.floor(at(iso) / 60) * 60, { close: "100", source: "test" });
    const token = legs.find((l) => l.mint === T);
    const quote = legs.find((l) => l.mint === "SOL");
    return {
      signature: sig, slot: 1, blockTime: at(iso), kind, legs, rent: 0n, feePaidByOther: false, rentFundedByOther: false, feePayer, classifierVersion: "t",
      fees: { base: fee, priority: 0n, jitoTip: 0n, platform: 0n },
      ...(kind === "buy" || kind === "sell" ? { token: token!, quote: quote! } : {}),
    };
  };
  const run = (events: ClassifiedEvent[]) => {
    const prices = createPriceLookup(minutes, days);
    return computeUk(events.map((event) => ({ event, price: priceEvent(event, prices, new Set(), US_MODE.timeZone) })), prices, new Set(), { ...DEFAULT_UK_OPTIONS, method: "us" });
  };
  const S = 1_000_000_000n;

  it("takes swap fees off proceeds, not onto cost, and splits by wallet and term", () => {
    const events = [
      ev("in", "2025-01-02T12:00:00Z", "transfer_in", [leg("A", "SOL", 10n * S)]), // 10 SOL at $100
      ev("buy", "2025-01-03T12:00:00Z", "buy", [leg("A", T, 1000n), leg("A", "SOL", -1n * S)], S / 100n), // $100, $1 fee
      ev("move", "2025-06-01T12:00:00Z", "self_transfer", [leg("A", T, -1000n), leg("B", T, 1000n)]),
      ev("sell", "2026-02-01T12:00:00Z", "sell", [leg("B", T, -1000n), leg("B", "SOL", 3n * S)], S / 100n, "A"), // $300, $1 fee
    ];
    const r = run(events);
    const token = r.disposals.filter((x) => x.asset === T);
    expect(token).toHaveLength(1);
    expect(token[0]).toMatchObject({ term: "long", taxYear: "2026", shortfallQty: 0n });
    expect(token[0]!.proceeds.toString()).toBe("299");
    expect(token[0]!.cost.toString()).toBe("100");
    // The SOL paid for the token: $100 less the $1 fee, cost $100.
    const pay = r.disposals.find((x) => x.asset === "SOL" && x.signature === "buy" && x.qty === S)!;
    expect(pay.gain.toString()).toBe("-1");
    expect(r.flags.filter((f) => f.kind === "sold_more_than_bought")).toEqual([]);

    const t = summariseTerms(r.disposals);
    expect(t.get("2026")!.long.gain.toString()).toBe("199");
    expect(t.get("2025")!.short.gain.toString()).toBe("-1");
  });

  it("moves coins first when a sale's tokens sat in a different wallet from the one booked", () => {
    const r = run([
      ev("b2", "2025-01-04T12:00:00Z", "buy", [leg("A", T, 600n), leg("B", T, 400n), leg("A", "SOL", -S)]),
      ev("s2", "2025-01-05T12:00:00Z", "sell", [leg("A", T, -600n), leg("B", T, -400n), leg("A", "SOL", S)]),
    ].map((e) => ({ ...e, ...(e.token ? { token: { ...e.token, raw: e.token.raw > 0n ? 1000n : -1000n } } : {}) })));
    const sale = r.disposals.filter((x) => x.asset === T);
    expect(sale).toHaveLength(1);
    expect(sale[0]!.shortfallQty).toBe(0n);
    expect(sale[0]!.gain.toString()).toBe("0");
  });

  it("puts a sale late on New Year's Eve in the US in the old year", () => {
    const r = run([ev("nye", "2026-01-01T03:00:00Z", "sell", [leg("A", T, -10n), leg("A", "SOL", S)])]);
    expect(r.disposals[0]).toMatchObject({ day: "2025-12-31", taxYear: "2025" });
    const { start, end } = periodBounds("2025", "US");
    expect([start.toISOString(), end.toISOString()]).toEqual(["2025-01-01T05:00:00.000Z", "2026-01-01T05:00:00.000Z"]);
    expect(currentPeriod(US_MODE, new Date("2026-01-01T03:00:00Z"))).toBe("2025");
  });

  it("is what US users get, always in dollars", () => {
    expect(modeFor("US", "GBP")).toBe(US_MODE);
    expect(["UK", "US", "INTL"].map((j) => viewMode(j as never))).toEqual(["uk", "us", "pnl"]);
  });
});
