import { describe, expect, it } from "vitest";
import { extractDeltas } from "./deltas";
import { WSOL_MINT, type RawTokenBalance, type RawTx } from "./raw-tx";

// Synthetic transactions shaped like RPC `json` encoding. Real mainnet fixtures replace these in
// Phase 1 (BLUEPRINT §12.2); these pin down the arithmetic.
const W = "WalletAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const W2 = "WalletBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const ATA = "TokenAcctAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const POOL = "PoolVaultAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const MINT = "MemeMintAAAAAAAAAAAAAAAAAAAAAAAAAAAAAApump";
const RENT = 2_039_280;
const SOL = 1_000_000_000;

function tb(accountIndex: number, owner: string, mint: string, amount: bigint | number, decimals = 6): RawTokenBalance {
  return { accountIndex, owner, mint, uiTokenAmount: { amount: String(amount), decimals } };
}

function tx(p: {
  keys: string[];
  pre: number[];
  post: number[];
  fee?: number;
  err?: unknown;
  preTok?: RawTokenBalance[];
  postTok?: RawTokenBalance[];
  loaded?: { writable: string[]; readonly: string[] };
}): RawTx {
  return {
    slot: 1,
    blockTime: 1_750_000_000,
    transaction: { signatures: ["sig1"], message: { accountKeys: p.keys } },
    meta: {
      err: p.err ?? null,
      fee: p.fee ?? 5_000,
      preBalances: p.pre,
      postBalances: p.post,
      preTokenBalances: p.preTok ?? [],
      postTokenBalances: p.postTok ?? [],
      loadedAddresses: p.loaded ?? null,
    },
  };
}

const user = new Set([W]);

describe("extractDeltas (ENG-001)", () => {
  it("splits a buy into SOL out, tokens in and a rent deposit", () => {
    const fee = 15_000;
    const d = extractDeltas(
      tx({
        keys: [W, ATA, POOL],
        pre: [10 * SOL, 0, 100 * SOL],
        post: [10 * SOL - 1.5 * SOL - RENT - fee, RENT, 101.5 * SOL],
        fee,
        postTok: [tb(1, W, MINT, 1_000_000n)],
      }),
      user,
    );
    expect(d.native.get(W)).toBe(-(1_500_000_000n + BigInt(RENT) + BigInt(fee)));
    expect(d.rent.get(W)).toBe(BigInt(RENT));
    expect(d.tokens.get(W)?.get(MINT)).toEqual({ raw: 1_000_000n, decimals: 6 });
    expect(d.userPaidFee).toBe(true);
    // Conservation: SOL that really left the user = trade leg + fee; rent stays the user's.
    expect(d.solTotal + d.rent.get(W)!).toBe(-(1_500_000_000n + BigInt(fee)));
  });

  it("treats wrapped SOL as SOL and keeps its rent separate", () => {
    const d = extractDeltas(
      tx({
        keys: [W, ATA, POOL],
        pre: [5 * SOL, RENT + 1 * SOL, 50 * SOL],
        post: [5 * SOL - 5_000, RENT + 3 * SOL, 48 * SOL],
        preTok: [tb(1, W, WSOL_MINT, 1n * BigInt(SOL), 9)],
        postTok: [tb(1, W, WSOL_MINT, 3n * BigInt(SOL), 9)],
      }),
      user,
    );
    expect(d.rent.get(W)).toBeUndefined();
    expect(d.solTotal).toBe(2n * BigInt(SOL) - 5_000n);
  });

  it("records a token-account close as a rent refund, not a gain", () => {
    const d = extractDeltas(
      tx({
        keys: [W, ATA],
        pre: [1 * SOL, RENT],
        post: [1 * SOL + RENT - 5_000, 0],
        preTok: [tb(1, W, MINT, 0n)],
        postTok: [],
      }),
      user,
    );
    expect(d.rent.get(W)).toBe(-BigInt(RENT));
    expect(d.tokens.get(W)).toBeUndefined();
    expect(d.solTotal + d.rent.get(W)!).toBe(-5_000n);
  });

  it("keeps only the fee from a failed transaction", () => {
    const d = extractDeltas(
      tx({ keys: [W, POOL], pre: [1 * SOL, 9 * SOL], post: [1 * SOL - 80_000, 9 * SOL], fee: 80_000, err: { InstructionError: [2, "Custom"] } }),
      user,
    );
    expect(d.failed).toBe(true);
    expect(d.solTotal).toBe(-80_000n);
    expect(d.feeLamports).toBe(80_000n);
  });

  it("ignores accounts that are not the user's and reads loaded (v0) addresses", () => {
    const d = extractDeltas(
      tx({
        keys: [W2, POOL],
        loaded: { writable: [ATA], readonly: [] },
        pre: [3 * SOL, 9 * SOL, RENT],
        post: [2 * SOL, 10 * SOL - 5_000, RENT],
        preTok: [tb(2, W, MINT, 500n)],
        postTok: [tb(2, W, MINT, 0n)],
      }),
      user,
    );
    // Only the token account owned by W is read; W2 and the pool are someone else's.
    expect(d.native.size).toBe(0);
    expect(d.tokens.get(W)?.get(MINT)?.raw).toBe(-500n);
    expect(d.userPaidFee).toBe(false);
  });

  it("nets a self-transfer between two user wallets to zero", () => {
    const both = new Set([W, W2]);
    const d = extractDeltas(
      tx({ keys: [W, W2], pre: [5 * SOL, 1 * SOL], post: [3 * SOL - 5_000, 3 * SOL] }),
      both,
    );
    expect(d.native.get(W)).toBe(-2_000_005_000n);
    expect(d.native.get(W2)).toBe(2_000_000_000n);
    expect(d.solTotal).toBe(-5_000n);
  });

  it("refuses malformed input instead of guessing", () => {
    expect(() => extractDeltas(tx({ keys: [W, POOL], pre: [1], post: [1, 2] }), user)).toThrow(
      /balance arrays/,
    );
  });
});
