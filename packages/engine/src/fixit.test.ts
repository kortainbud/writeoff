import { describe, expect, it } from "vitest";
import { SOL, type ClassifiedEvent } from "./classify";
import { createPriceLookup } from "./price";
import { buildFixit, decisionsFromAnswers } from "./fixit";
import { computeUk } from "./uk/build";

const t0 = Date.parse("2025-07-14T10:00:00Z") / 1000;
const noFees = { base: 0n, priority: 0n, jitoTip: 0n, platform: 0n };
function e(kind: ClassifiedEvent["kind"], i: number, o: Partial<ClassifiedEvent> = {}): ClassifiedEvent {
  return { signature: `s${i}`, slot: i, blockTime: t0 + i, kind, legs: [], fees: noFees, rent: 0n, feePaidByOther: false, rentFundedByOther: false, classifierVersion: "t", ...o };
}
const leg = (mint: string, raw: bigint, decimals = 6) => ({ wallet: "W", mint, raw, decimals });

describe("buildFixit", () => {
  it("groups transfers by direction and address, biggest first", () => {
    const events = [
      e("transfer_out", 1, { counterparty: "X", legs: [leg("M", -5n)] }),
      e("transfer_out", 2, { counterparty: "X", legs: [leg("M", -7n)] }),
      e("transfer_out", 3, { counterparty: "Y", legs: [leg("M", -1n)] }),
      e("transfer_in", 4, { counterparty: "X", legs: [leg("N", 3n)] }),
    ];
    const items = buildFixit(events, []);
    expect(items.map((i) => [i.groupKey, i.count])).toEqual([
      ["out:X", 2],
      ["in:X", 1],
      ["out:Y", 1],
    ]);
    expect(items[0]!.payload.amounts).toEqual({ M: "-12" });
    expect(items[0]!.payload.choices.map((c) => c.id)).toContain("burn");
  });

  it("auto-resolves small SOL-only arrivals but asks about large ones (G-01)", () => {
    const items = buildFixit(
      [
        e("transfer_in", 1, { counterparty: "Small", legs: [leg(SOL, 100_000_000n, 9)] }),
        e("transfer_in", 2, { counterparty: "Big", legs: [leg(SOL, 40_000_000_000n, 9)] }),
      ],
      [],
    );
    expect(Object.fromEntries(items.map((i) => [i.groupKey, i.autoDefault]))).toEqual({ "in:Small": true, "in:Big": false });
  });

  it("turns engine flags into per-transaction or per-asset items, de-duplicated", () => {
    const items = buildFixit([], [
      { kind: "unknown_event", signature: "u1" },
      { kind: "unpriced_trade", signature: "p1", asset: "M" },
      { kind: "sold_more_than_bought", signature: "a", asset: "M" },
      { kind: "sold_more_than_bought", signature: "b", asset: "M" },
      { kind: "outbound_unknown", signature: "o", asset: "M" },
    ]);
    expect(items.map((i) => [i.kind, i.groupKey, i.count])).toEqual([
      ["sold_more_than_bought", "M", 2],
      ["unpriced_trade", "p1", 1],
      ["unknown_event", "u1", 1],
    ]);
  });

  it("applies answers: 'burn' becomes a £0 disposal, 'own exchange' a removal", () => {
    const prices = createPriceLookup(new Map(), [{ date: "2025-07-14", rate: "1.25" }]);
    const events = [
      e("transfer_in", 1, { counterparty: "Src", legs: [leg("M", 10n)] }),
      e("transfer_out", 2, { counterparty: "Burner", legs: [leg("M", -4n)] }),
      e("transfer_out", 3, { counterparty: "Cex", legs: [leg("M", -3n)] }),
    ];
    const items = buildFixit(events, []);
    const decisions = decisionsFromAnswers(
      items.map((i) => ({ groupKey: i.groupKey, choiceId: i.groupKey === "out:Burner" ? "burn" : i.groupKey === "in:Src" ? "gift" : "own_exchange", choices: i.payload.choices })),
    );
    expect(Object.fromEntries(decisions)).toEqual({ "in:Src": "zero_cost", "out:Burner": "burn", "out:Cex": "own_account" });
    const r = computeUk(
      events.map((ev) => ({ event: ev, price: { priceSource: "none" as const } })),
      prices,
      new Set(),
      { feesAsAllowableCost: true, feesAsSolDisposals: true, inboundSolAtMarketValue: true, transferDecisions: decisions },
    );
    expect(r.disposals).toHaveLength(1);
    expect(r.disposals[0]).toMatchObject({ asset: "M", qty: 4n });
    expect(r.disposals[0]!.proceeds.toString()).toBe("0");
    expect(r.pools.get("M")?.qty).toBe(3n);
    expect(r.flags).toHaveLength(0); // every transfer was answered
  });

  it("treats registered burn addresses as burns without asking", () => {
    const prices = createPriceLookup(new Map(), []);
    const ev = [e("transfer_in", 1, { counterparty: "Src", legs: [leg("M", 5n)] }), e("transfer_out", 2, { counterparty: "1nc1", legs: [leg("M", -5n)] })];
    const r = computeUk(ev.map((x) => ({ event: x, price: { priceSource: "none" as const } })), prices, new Set(), {
      feesAsAllowableCost: true,
      feesAsSolDisposals: true,
      inboundSolAtMarketValue: true,
      burnAddresses: new Set(["1nc1"]),
    });
    expect(r.disposals[0]?.proceeds.toString()).toBe("0");
    expect(r.flags.map((f) => f.kind)).toEqual(["inbound_token_zero_cost"]);
  });

  it("prices 'paid to someone' for SOL, flags it for tokens, and handles address-less transfers", () => {
    const minute = Math.floor(t0 / 60) * 60;
    const prices = createPriceLookup(new Map([[minute, { close: "100", source: "coinbase" }]]), [{ date: "2025-07-14", rate: "1.25" }]);
    const events = [
      e("transfer_in", 0, { counterparty: "Cex", legs: [leg(SOL, 2_000_000_000n, 9), leg("M", 10n)] }),
      e("transfer_out", 1, { counterparty: "Shop", legs: [leg(SOL, -1_000_000_000n, 9), leg("M", -2n)] }),
      e("transfer_out", 2, { legs: [leg("M", -1n)], blockTime: null }),
      e("transfer_in", 3, { counterparty: "Cex", legs: [leg("N", 4n), leg("M", -1n)] }),
    ];
    const items = buildFixit(events, []);
    expect(items.map((i) => i.groupKey)).toContain("out:tx:s2");
    const decisions = new Map([["out:Shop", "payment" as const], ["in:Cex", "market_value" as const]]);
    const r = computeUk(events.map((ev) => ({ event: ev, price: { priceSource: "none" as const } })), prices, new Set(), {
      feesAsAllowableCost: true,
      feesAsSolDisposals: true,
      inboundSolAtMarketValue: true,
      transferDecisions: decisions,
    });
    const sol = r.disposals.find((d) => d.asset === SOL)!;
    expect(sol.proceeds.toString()).toBe("80"); // 1 SOL × $100 ÷ 1.25
    expect(r.flags.filter((f) => f.kind === "unpriced_trade").map((f) => f.asset)).toEqual(["M"]);
    expect(r.pools.get("N")?.cost.toString()).toBe("0"); // tokens can't be valued from a transfer
  });
});
