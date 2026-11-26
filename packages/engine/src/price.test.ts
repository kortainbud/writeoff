import { describe, expect, it } from "vitest";
import { createPriceLookup, priceEvent } from "./price";
import { SOL, type ClassifiedEvent } from "./classify";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const stables = new Set([USDC]);
const t = (iso: string) => Date.parse(iso) / 1000;

function ev(p: Partial<ClassifiedEvent> & Pick<ClassifiedEvent, "kind">): ClassifiedEvent {
  return {
    signature: "s",
    slot: 1,
    blockTime: t("2025-07-14T09:12:30Z"),
    legs: [],
    fees: { base: 0n, priority: 0n, jitoTip: 0n, platform: 0n },
    rent: 0n,
    feePaidByOther: false,
    rentFundedByOther: false,
    classifierVersion: "test",
    ...p,
  };
}

const sol = (raw: bigint) => ({ wallet: "W", mint: SOL, raw, decimals: 9 });
const usdc = (raw: bigint) => ({ wallet: "W", mint: USDC, raw, decimals: 6 });
const meme = { wallet: "W", mint: "M", raw: 1000n, decimals: 6 };

const lookup = createPriceLookup(
  new Map([[t("2025-07-14T09:12:00Z"), { close: "180.00", source: "coinbase" }]]),
  [
    { date: "2025-07-11", rate: "1.30" }, // Friday
    { date: "2025-07-14", rate: "1.25" },
    { date: "2025-07-15", rate: "1.20" },
  ],
);

describe("priceEvent (PRC-001)", () => {
  it("matches the blueprint example: 1.5 SOL × $180 ÷ 1.25 = £216", () => {
    const p = priceEvent(ev({ kind: "buy", token: meme, quote: sol(-1_500_000_000n) }), lookup, stables);
    expect(p).toMatchObject({ priceSource: "trade_sol", valueUsd: "270", valueGbp: "216", solUsd: "180.00", usdPerGbp: "1.25" });
  });

  it("prices USDC trades at $1 with no SOL lookup", () => {
    const p = priceEvent(ev({ kind: "sell", token: meme, quote: usdc(10_000_000n) }), lookup, stables);
    expect(p).toMatchObject({ priceSource: "trade_usdc", valueUsd: "10", valueGbp: "8" });
  });

  it("uses the nearest earlier minute within 5 minutes, never later or further", () => {
    const at = (iso: string) => priceEvent(ev({ kind: "buy", token: meme, quote: sol(-1_000_000_000n), blockTime: t(iso) }), lookup, stables);
    expect(at("2025-07-14T09:17:59Z").priceSource).toBe("trade_sol"); // 5 min after
    expect(at("2025-07-14T09:18:00Z")).toMatchObject({ priceSource: "none", reason: "sol_price_missing" });
    expect(at("2025-07-14T09:11:59Z")).toMatchObject({ priceSource: "none", reason: "sol_price_missing" }); // never looks forward
  });

  it("uses the previous business day's FX at weekends, by UK calendar day", () => {
    const weekend = createPriceLookup(new Map([[t("2025-07-13T12:00:00Z"), { close: "100", source: "coinbase" }]]), [{ date: "2025-07-11", rate: "1.25" }]);
    const p = priceEvent(ev({ kind: "buy", token: meme, quote: sol(-1_000_000_000n), blockTime: t("2025-07-13T12:00:10Z") }), weekend, stables);
    expect(p).toMatchObject({ usdPerGbp: "1.25", valueGbp: "80" });
  });

  it("switches FX day at UK midnight, not UTC midnight", () => {
    // 23:30 UTC on 14 Jul = 00:30 BST on 15 Jul → the 15 Jul rate (1.20)
    const p = priceEvent(ev({ kind: "sell", token: meme, quote: usdc(12_000_000n), blockTime: t("2025-07-14T23:30:00Z") }), lookup, stables);
    expect(p).toMatchObject({ usdPerGbp: "1.20", valueGbp: "10" });
  });

  it("refuses to guess: stale FX, token-to-token and non-trades stay unpriced", () => {
    const stale = createPriceLookup(new Map(), [{ date: "2025-06-01", rate: "1.3" }]);
    expect(priceEvent(ev({ kind: "sell", token: meme, quote: usdc(1n) }), stale, stables)).toMatchObject({ reason: "fx_missing" });
    expect(priceEvent(ev({ kind: "swap_token_token", token: meme }), lookup, stables)).toMatchObject({ reason: "no_quote_leg" });
    expect(priceEvent(ev({ kind: "transfer_in" }), lookup, stables)).toMatchObject({ reason: "not_a_trade" });
    expect(priceEvent(ev({ kind: "buy", token: meme, quote: sol(-1n), blockTime: null }), lookup, stables)).toMatchObject({ reason: "no_block_time" });
    expect(priceEvent(ev({ kind: "buy", token: meme, quote: { ...meme, raw: -5n } }), lookup, stables)).toMatchObject({ reason: "no_quote_leg" });
  });
});
