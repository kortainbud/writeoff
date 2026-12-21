import { describe, expect, it } from "vitest";
import { base58Decode, base58Encode } from "@writeoff/shared";
import { buildTransfer, pays, payUrl, tokenAmount, USDC, type ChainTx, type Payment } from "./solana";

const addr = (n: number) => base58Encode(new Uint8Array(32).fill(n));
const [PAYER, US, REF, HASH, SRC, DST] = [1, 2, 3, 4, 5, 6].map(addr) as [string, string, string, string, string, string];
const sol: Payment = { token: "SOL", amountRaw: 1_234_500_000n, recipient: US, reference: REF };
const usdc: Payment = { token: "USDC", amountRaw: 38_860_000n, recipient: US, reference: REF };

describe("base58Encode", () => {
  it("reverses base58Decode, including leading zeros", () => {
    for (const a of [USDC, "11111111111111111111111111111111", "So11111111111111111111111111111111111111112"]) expect(base58Encode(base58Decode(a)!)).toBe(a);
  });
});

describe("tokenAmount", () => {
  it("converts pounds and always rounds up", () => {
    expect(tokenAmount(2900, "1.34", "USDC")).toBe(38_860_000n);
    expect(tokenAmount(2900, "1.33333", "USDC")).toBe(38_670_000n); // 38.66657
    expect(tokenAmount(2900, "1.34", "SOL", "150")).toBe(259_100_000n); // 0.259066…
  });
});

describe("payUrl", () => {
  it("is a Solana Pay transfer request", () => {
    expect(payUrl(usdc, "Standard, 2025/26")).toBe(`solana:${US}?amount=38.86&spl-token=${USDC}&reference=${REF}&label=Writeoff&message=Standard%2C%202025%2F26`);
    expect(payUrl(sol, "x")).toContain("amount=1.2345&reference=");
  });
});

describe("buildTransfer", () => {
  it("is one SOL transfer of the exact amount", () => {
    const b = buildTransfer(sol, PAYER, HASH);
    expect([...b.slice(65, 69)]).toEqual([1, 0, 2, 4]);
    const ix = b.slice(69 + 4 * 32 + 32);
    expect([...ix.slice(0, 7)]).toEqual([1, 3, 3, 0, 1, 2, 12]);
    expect(new DataView(ix.buffer, ix.byteOffset + 7).getUint32(0, true)).toBe(2);
    expect(new DataView(ix.buffer, ix.byteOffset + 11).getBigUint64(0, true)).toBe(sol.amountRaw);
    expect(ix.length).toBe(19);
  });
  it("is one checked USDC transfer", () => {
    const b = buildTransfer(usdc, PAYER, HASH, { source: SRC, destination: DST });
    const ix = b.slice(69 + 6 * 32 + 32);
    expect([...ix.slice(0, 10)]).toEqual([1, 5, 5, 1, 3, 2, 0, 4, 10, 12]);
    expect(ix[ix.length - 1]).toBe(6);
  });
  it("refuses to pay ourselves or to build USDC without accounts", () => {
    expect(() => buildTransfer(sol, US, HASH)).toThrow();
    expect(() => buildTransfer(usdc, PAYER, HASH)).toThrow();
  });
});

describe("pays", () => {
  const tx = (got: bigint, o: { err?: unknown; ref?: string } = {}): ChainTx => ({
    blockTime: 1,
    transaction: { message: { accountKeys: [PAYER, US, o.ref ?? REF].map((pubkey) => ({ pubkey })) } },
    meta: { err: o.err ?? null, preBalances: [9e9, 1000, 0], postBalances: [0, 1000 + Number(got), 0] },
  });
  const tok = (owner: string, mint: string, pre: string, post: string): ChainTx => ({
    ...tx(0n),
    meta: { err: null, preBalances: [], postBalances: [], preTokenBalances: [{ mint, owner, uiTokenAmount: { amount: pre } }], postTokenBalances: [{ mint, owner, uiTokenAmount: { amount: post } }] },
  });
  it("accepts the full amount or more", () => {
    expect(pays(tx(sol.amountRaw), sol)).toBe(true);
    expect(pays(tx(sol.amountRaw + 1n), sol)).toBe(true);
    expect(pays(tok(US, USDC, "5", "38860005"), usdc)).toBe(true);
  });
  it("rejects short, failed, unrelated and wrong-token payments", () => {
    expect(pays(null, sol)).toBe(false);
    expect(pays(tx(sol.amountRaw - 1n), sol)).toBe(false);
    expect(pays(tx(sol.amountRaw, { err: { x: 1 } }), sol)).toBe(false);
    expect(pays(tx(sol.amountRaw, { ref: SRC }), sol)).toBe(false);
    expect(pays(tx(sol.amountRaw), { ...sol, recipient: DST })).toBe(false);
    expect(pays(tok(US, USDC, "0", "38859999"), usdc)).toBe(false);
    expect(pays(tok(US, SRC, "0", "38860000"), usdc)).toBe(false); // look-alike token
    expect(pays(tok(PAYER, USDC, "0", "38860000"), usdc)).toBe(false); // someone else received it
    expect(pays(tx(sol.amountRaw), usdc)).toBe(false);
  });
});
