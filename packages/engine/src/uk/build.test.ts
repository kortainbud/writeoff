import { describe, expect, it } from "vitest";
import { Dec } from "@writeoff/shared";
import { SOL, type ClassifiedEvent } from "../classify";
import { createPriceLookup, priceEvent } from "../price";
import { computeUk, DEFAULT_UK_OPTIONS, type PricedEvent } from "./build";
import { estimateUkTax, summariseUk } from "./summary";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const stables = new Set([USDC]);
const t = (iso: string) => Date.parse(iso) / 1000;
// SOL = $100 every minute we use; $1.25 per £ → 1 SOL = £80.
const minutes = new Map<number, { close: string; source: string }>();
for (const iso of ["2025-07-14T10:00:00Z", "2025-07-14T15:00:00Z", "2025-07-20T10:00:00Z", "2025-09-01T10:00:00Z"]) {
  minutes.set(t(iso), { close: "100", source: "coinbase" });
}
const prices = createPriceLookup(minutes, ["2025-07-14", "2025-07-20", "2025-09-01"].map((date) => ({ date, rate: "1.25" })));
const noFees = { base: 0n, priority: 0n, jitoTip: 0n, platform: 0n };

function ev(kind: ClassifiedEvent["kind"], iso: string, o: Partial<ClassifiedEvent> = {}): PricedEvent {
  const e: ClassifiedEvent = {
    signature: `${kind}-${iso}`,
    slot: 1,
    blockTime: t(iso),
    kind,
    legs: [],
    fees: noFees,
    rent: 0n,
    feePaidByOther: false,
    rentFundedByOther: false,
    classifierVersion: "test",
    ...o,
  };
  return { event: e, price: priceEvent(e, prices, stables) };
}
const leg = (mint: string, raw: bigint, decimals = 6) => ({ wallet: "W", mint, raw, decimals });

describe("computeUk (TAX-UK-001/002)", () => {
  it("a SOL round trip: token gain, SOL disposal at the token's cost, fees as cost and SOL disposals", () => {
    const fees = { base: 5_000n, priority: 95_000n, jitoTip: 0n, platform: 0n }; // 0.0001 SOL = £0.008
    const items = [
      ev("buy", "2025-07-14T10:00:30Z", { token: leg("M", 1000n), quote: leg(SOL, -1_000_000_000n, 9), fees }),
      ev("sell", "2025-07-20T10:00:30Z", { token: leg("M", -1000n), quote: leg(SOL, 2_000_000_000n, 9), fees }),
    ];
    const r = computeUk(items, prices, stables);
    const token = r.disposals.find((d) => d.asset === "M")!;
    // Bought for 1 SOL (£80) + £0.008 fee; sold for 2 SOL (£160) − £0.008 fee → gain £79.984
    expect(token.gain.toString()).toBe("79.984");
    expect(token.matches[0]!.rule).toBe("s104");
    // SOL disposals: 1 SOL paying for the buy + two fee disposals, all at market value.
    const solDisposals = r.disposals.filter((d) => d.asset === SOL);
    expect(solDisposals).toHaveLength(3);
    expect(solDisposals.every((d) => d.assetRole === "quote")).toBe(true);
    // The SOL spent on 14 Jul is matched under the 30-day rule to the SOL received on 20 Jul.
    const buyDay = solDisposals.filter((d) => d.day === "2025-07-14");
    expect(buyDay.every((d) => d.matches.every((m) => m.rule === "thirty_day"))).toBe(true);
    expect(r.flags.filter((f) => f.kind === "sold_more_than_bought")).toHaveLength(0);
  });

  it("buying with USDC disposes of USDC (G-19) and a gasless SOL refund is a SOL acquisition", () => {
    const items = [
      ev("transfer_in", "2025-07-14T10:00:10Z", { legs: [leg(USDC, 100_000_000n)] }), // 100 USDC = £80
      ev("buy", "2025-07-14T15:00:30Z", {
        token: leg("M", 5n),
        quote: leg(USDC, -10_000_000n),
        legs: [leg(USDC, -10_000_000n), leg("M", 5n), leg(SOL, 1_488_440n, 9)],
        feePaidByOther: true,
      }),
    ];
    const r = computeUk(items, prices, stables);
    const usdc = r.disposals.find((d) => d.asset === USDC)!;
    expect(usdc.proceeds.toString()).toBe("8"); // 10 USDC ÷ 1.25
    expect(usdc.gain.toString()).toBe("0"); // same-day at the same FX rate
    expect(r.pools.get(SOL)?.qty).toBe(1_488_440n);
    expect(r.pools.get("M")?.qty).toBe(5n);
  });

  it("flags inbound tokens at £0 and outbound transfers, and skips non-CGT events", () => {
    const items = [
      ev("transfer_in", "2025-07-14T10:00:10Z", { legs: [leg("M", 100n)] }),
      ev("transfer_out", "2025-07-20T10:00:10Z", { legs: [leg("M", -40n)] }),
      ev("self_transfer", "2025-07-20T10:00:20Z"),
      ev("rent_refund", "2025-07-20T10:00:25Z", { rent: -2_039_280n }),
      ev("unknown", "2025-07-20T10:00:26Z"),
    ];
    const r = computeUk(items, prices, stables);
    expect(r.disposals).toHaveLength(0);
    expect(r.pools.get("M")?.qty).toBe(60n);
    expect(r.flags.map((f) => f.kind).sort()).toEqual(["inbound_token_zero_cost", "outbound_unknown", "unknown_event"]);
  });

  it("can switch fee treatments off (adviser options)", () => {
    const fees = { base: 5_000n, priority: 0n, jitoTip: 0n, platform: 0n };
    const items = [ev("buy", "2025-07-14T10:00:30Z", { token: leg("M", 1n), quote: leg(SOL, -1_000_000_000n, 9), fees })];
    const r = computeUk(items, prices, stables, { ...DEFAULT_UK_OPTIONS, feesAsSolDisposals: false });
    expect(r.disposals.filter((d) => d.asset === SOL)).toHaveLength(1);
  });
});

describe("computeUk edge paths", () => {
  it("flags what it can't price instead of guessing", () => {
    const fees = { base: 5_000n, priority: 0n, jitoTip: 0n, platform: 0n };
    const items = [
      // No SOL price at 11:00 → the fee and the trade are unpriced.
      ev("buy", "2025-07-14T11:00:30Z", { token: leg("M", 1n), quote: leg(SOL, -1n, 9), fees }),
      ev("swap_token_token", "2025-07-14T10:00:30Z", { token: leg("N", 1n) }),
      ev("transfer_in", "2025-07-14T11:30:00Z", { legs: [leg(SOL, 5n, 9), leg("M", -1n)] }),
      { ...ev("buy", "2025-07-14T10:00:30Z"), event: { ...ev("buy", "2025-07-14T10:00:30Z").event, blockTime: null } },
    ];
    const kinds = computeUk(items, prices, stables).flags.map((f) => f.kind).sort();
    expect(kinds).toEqual(["fee_unpriced", "inbound_sol_unpriced", "unpriced_trade", "unpriced_trade"]);
  });

  it("values inbound SOL at market value, or at £0 when that option is off", () => {
    const items = [ev("transfer_in", "2025-07-14T10:00:10Z", { legs: [leg(SOL, 1_000_000_000n, 9)] })];
    expect(computeUk(items, prices, stables).pools.get(SOL)?.cost.toString()).toBe("80");
    const off = computeUk(items, prices, stables, { ...DEFAULT_UK_OPTIONS, inboundSolAtMarketValue: false });
    expect(off.pools.get(SOL)?.cost.toString()).toBe("0");
  });

  it("handles outgoing side legs and dust tokens, and flags overselling", () => {
    const items = [
      ev("sell", "2025-07-14T10:00:30Z", {
        token: leg("M", -10n),
        quote: leg(USDC, 8_000_000n),
        legs: [leg("M", -10n), leg(USDC, 8_000_000n), leg(SOL, -1_000_000n, 9), leg("DUST", 3n), leg("M", 0n)],
      }),
      ev("transfer_out", "2025-07-20T10:00:10Z", { legs: [leg("M", 5n)] }),
    ];
    const r = computeUk(items, prices, stables);
    expect(r.disposals.some((d) => d.asset === SOL && d.assetRole === "quote")).toBe(true);
    expect(r.pools.get("DUST")).toMatchObject({ qty: 3n });
    expect(r.flags.some((f) => f.kind === "sold_more_than_bought" && f.asset === "M")).toBe(true);
  });
});

describe("summaries and estimate (TAX-UK-003)", () => {
  it("groups by UK tax year and splits token vs quote gains", () => {
    const items = [
      ev("buy", "2025-07-14T10:00:30Z", { token: leg("M", 10n), quote: leg(SOL, -1_000_000_000n, 9) }),
      ev("sell", "2025-09-01T10:00:30Z", { token: leg("M", -10n), quote: leg(SOL, 3_000_000_000n, 9) }),
    ];
    const s = summariseUk(computeUk(items, prices, stables).disposals).get("2025-26")!;
    expect(s.netTokens.toString()).toBe("160");
    expect(s.disposals).toBe(2);
  });

  it("matches the blueprint example: £20,000 gains, higher rate → £4,080", () => {
    const e = estimateUkTax(new Dec(20000), { annualExemptAmount: "3000", basicRate: "0.18", higherRate: "0.24" }, { basicBandRemaining: new Dec(0) });
    expect(e.low.toString()).toBe("4080");
    expect(e.high.toString()).toBe("4080");
  });

  it("gives a range when the income band is unknown, and splits across the band when known", () => {
    const p = { annualExemptAmount: "3000", basicRate: "0.18", higherRate: "0.24" };
    const range = estimateUkTax(new Dec(13000), p);
    expect([range.low.toString(), range.high.toString()]).toEqual(["1800", "2400"]);
    const split = estimateUkTax(new Dec(13000), p, { basicBandRemaining: new Dec(4000) });
    expect(split.low.toString()).toBe("2160"); // 4,000 × 18% + 6,000 × 24%
  });

  it("uses brought-forward losses only down to the annual exempt amount, and carries net losses", () => {
    const p = { annualExemptAmount: "3000", basicRate: "0.18", higherRate: "0.24" };
    const e = estimateUkTax(new Dec(5000), p, { broughtForwardLosses: new Dec(10000) });
    expect(e.taxableGain.toString()).toBe("0");
    expect(e.lossesCarriedForward.toString()).toBe("8000");
    const loss = estimateUkTax(new Dec(-1200), p);
    expect(loss.lossesCarriedForward.toString()).toBe("1200");
  });
});
