import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { classify, SOL, type ClassifyContext } from "./classify";
import { WSOL_MINT, type RawTokenBalance, type RawTx } from "./raw-tx";

const W = "WalletAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const W2 = "WalletBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const RELAYER = "RelayerAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const ATA = "TokenAcctAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const ATA2 = "TokenAcctBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const POOL = "PoolVaultAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const TIP = "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5";
const FEEACCT = "PlatformFeeAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const MEME = "MemeMintAAAAAAAAAAAAAAAAAAAAAAAAAAAAAApump";
const MEME2 = "MemeMintBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBpump";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const RENT = 2_039_280;
const SOLL = 1_000_000_000;

const ctx = (wallets: string[] = [W]): ClassifyContext => ({
  userWallets: new Set(wallets),
  jitoTipAccounts: new Set([TIP]),
  platformFeeAccounts: new Set([FEEACCT]),
  quoteMints: new Set([USDC]),
});

const tb = (accountIndex: number, owner: string, mint: string, amount: bigint | number, decimals = 6): RawTokenBalance => ({
  accountIndex,
  owner,
  mint,
  uiTokenAmount: { amount: String(amount), decimals },
});

function tx(p: {
  keys: string[];
  pre: number[];
  post: number[];
  fee?: number;
  err?: unknown;
  preTok?: RawTokenBalance[];
  postTok?: RawTokenBalance[];
}): RawTx {
  return {
    slot: 1,
    blockTime: 1_750_000_000,
    transaction: { signatures: ["sig"], message: { accountKeys: p.keys } },
    meta: {
      err: p.err ?? null,
      fee: p.fee ?? 5_000,
      preBalances: p.pre,
      postBalances: p.post,
      preTokenBalances: p.preTok ?? [],
      postTokenBalances: p.postTok ?? [],
    },
  };
}

/** A SOL buy: user pays `amount` to the pool, plus fee, optional tip, platform fee and ATA rent. */
function buyTx(o: { amount: number; fee: number; tip: number; platform: number; newAccount: boolean; tokens: bigint }) {
  const rent = o.newAccount ? RENT : 0;
  const start = 100 * SOLL;
  return tx({
    keys: [W, ATA, POOL, TIP, FEEACCT],
    pre: [start, o.newAccount ? 0 : RENT, 500 * SOLL, 10, 10],
    post: [start - o.amount - o.fee - o.tip - o.platform - rent, RENT, 500 * SOLL + o.amount, 10 + o.tip, 10 + o.platform],
    fee: o.fee,
    preTok: o.newAccount ? [] : [tb(1, W, MEME, 0n)],
    postTok: [tb(1, W, MEME, o.tokens)],
  });
}

describe("classify (ENG-002/003/004)", () => {
  it("splits a SOL buy into price, network fee, priority fee, Jito tip, platform fee and rent", () => {
    const e = classify(buyTx({ amount: 1.5 * SOLL, fee: 105_000, tip: 1_000_000, platform: 15_000_000, newAccount: true, tokens: 1_000_000n }), ctx());
    expect(e.kind).toBe("buy");
    expect(e.quote).toMatchObject({ mint: SOL, raw: -1_500_000_000n });
    expect(e.token).toMatchObject({ mint: MEME, raw: 1_000_000n });
    expect(e.fees).toEqual({ base: 5_000n, priority: 100_000n, jitoTip: 1_000_000n, platform: 15_000_000n });
    expect(e.rent).toBe(BigInt(RENT));
  });

  it("never lets fees, tips or rent leak into the trade price (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50 * SOLL }),
        fc.integer({ min: 5_000, max: 5_000_000 }),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 0, max: 50_000_000 }),
        fc.boolean(),
        fc.bigInt({ min: 1n, max: 10n ** 15n }),
        (amount, fee, tip, platform, newAccount, tokens) => {
          const e = classify(buyTx({ amount, fee, tip, platform, newAccount, tokens }), ctx());
          expect(e.kind).toBe("buy");
          expect(e.quote?.raw).toBe(-BigInt(amount));
          const f = e.fees;
          expect(f.base + f.priority).toBe(BigInt(fee));
          expect(f.jitoTip).toBe(BigInt(tip));
          expect(f.platform).toBe(BigInt(platform));
        },
      ),
      { numRuns: 2_000 },
    );
  });

  it("classifies a sell for SOL", () => {
    const e = classify(
      tx({
        keys: [W, ATA, POOL],
        pre: [1 * SOLL, RENT, 500 * SOLL],
        post: [1 * SOLL + 2 * SOLL - 5_000, RENT, 498 * SOLL],
        preTok: [tb(1, W, MEME, 1_000_000n)],
        postTok: [tb(1, W, MEME, 0n)],
      }),
      ctx(),
    );
    expect(e.kind).toBe("sell");
    expect(e.quote?.raw).toBe(2n * BigInt(SOLL));
    expect(e.token?.raw).toBe(-1_000_000n);
  });

  it("treats wSOL proceeds as SOL", () => {
    const e = classify(
      tx({
        keys: [W, ATA, ATA2, POOL],
        pre: [1 * SOLL, RENT, RENT, 500 * SOLL],
        post: [1 * SOLL - 5_000, RENT, RENT + 3 * SOLL, 497 * SOLL],
        preTok: [tb(1, W, MEME, 500n), tb(2, W, WSOL_MINT, 0n, 9)],
        postTok: [tb(1, W, MEME, 0n), tb(2, W, WSOL_MINT, 3n * BigInt(SOLL), 9)],
      }),
      ctx(),
    );
    expect(e).toMatchObject({ kind: "sell", quote: { mint: SOL, raw: 3n * BigInt(SOLL) }, rent: 0n });
  });

  it("keeps only the fee from a failed transaction", () => {
    const e = classify(tx({ keys: [W, POOL], pre: [SOLL, SOLL], post: [SOLL - 90_000, SOLL], fee: 90_000, err: { InstructionError: [1, "Custom"] } }), ctx());
    expect(e.kind).toBe("failed");
    expect(e.legs).toEqual([]);
    expect(e.fees.base + e.fees.priority).toBe(90_000n);
  });

  it("handles a gasless USDC buy: relayer pays fee and rent, small SOL refund is a side leg", () => {
    const e = classify(
      tx({
        keys: [RELAYER, W, ATA, ATA2, POOL],
        pre: [10 * SOLL, 5_000_000, RENT, 0, 0],
        post: [10 * SOLL - 5_000 - RENT - 1_488_440, 5_000_000 + 1_488_440, RENT, RENT, 0],
        preTok: [tb(2, W, USDC, 20_000_000n)],
        postTok: [tb(2, W, USDC, 10_000_000n), tb(3, W, MEME, 600_000_000_000n)],
      }),
      ctx(),
    );
    expect(e.kind).toBe("buy");
    expect(e.quote).toMatchObject({ mint: USDC, raw: -10_000_000n });
    expect(e.feePaidByOther).toBe(true);
    expect(e.rentFundedByOther).toBe(true);
    expect(e.rent).toBe(0n);
    expect(e.fees.base + e.fees.priority).toBe(0n);
    expect(e.legs.find((l) => l.mint === SOL)?.raw).toBe(1_488_440n);
  });

  it("treats SOL → USDC as buying USDC with SOL", () => {
    const e = classify(
      tx({
        keys: [W, ATA, POOL],
        pre: [10 * SOLL, RENT, 0],
        post: [9 * SOLL - 5_000, RENT, SOLL],
        preTok: [tb(1, W, USDC, 0n)],
        postTok: [tb(1, W, USDC, 150_000_000n)],
      }),
      ctx(),
    );
    expect(e).toMatchObject({ kind: "buy", token: { mint: USDC }, quote: { mint: SOL, raw: -1_000_000_000n } });
  });

  it("classifies token → token with no quote leg", () => {
    const e = classify(
      tx({
        keys: [W, ATA, ATA2],
        pre: [SOLL, RENT, RENT],
        post: [SOLL - 5_000, RENT, RENT],
        preTok: [tb(1, W, MEME, 100n), tb(2, W, MEME2, 0n)],
        postTok: [tb(1, W, MEME, 0n), tb(2, W, MEME2, 900n)],
      }),
      ctx(),
    );
    expect(e).toMatchObject({ kind: "swap_token_token", token: { mint: MEME2, raw: 900n } });
  });

  it("nets moves between the user's own wallets to a self-transfer", () => {
    const e = classify(tx({ keys: [W, W2], pre: [5 * SOLL, SOLL], post: [3 * SOLL - 5_000, 3 * SOLL] }), ctx([W, W2]));
    expect(e.kind).toBe("self_transfer");
  });

  it("records closing a token account as a rent refund", () => {
    const e = classify(
      tx({ keys: [W, ATA], pre: [SOLL, RENT], post: [SOLL + RENT - 5_000, 0], preTok: [tb(1, W, MEME, 0n)] }),
      ctx(),
    );
    expect(e).toMatchObject({ kind: "rent_refund", rent: -BigInt(RENT) });
  });

  it("classifies one-way moves as transfers and untouched balances as no_change", () => {
    const out = classify(
      tx({ keys: [W, ATA, ATA2], pre: [SOLL, RENT, RENT], post: [SOLL - 5_000, RENT, RENT], preTok: [tb(1, W, MEME, 500n), tb(2, "Someone", MEME, 0n)], postTok: [tb(1, W, MEME, 0n), tb(2, "Someone", MEME, 500n)] }),
      ctx(),
    );
    expect(out.kind).toBe("transfer_out");
    expect(out.counterparty).toBe("Someone");
    const solIn = classify(tx({ keys: [W, "Exchange1"], pre: [SOLL, 50 * SOLL], post: [3 * SOLL, 48 * SOLL - 5_000], fee: 5_000 }), ctx());
    expect(solIn).toMatchObject({ kind: "transfer_in", counterparty: "Exchange1" });
    const none = classify(tx({ keys: [RELAYER, POOL, W], pre: [SOLL, 0, SOLL], post: [SOLL - 5_000, 5_000, SOLL] }), ctx());
    expect(none.kind).toBe("no_change");
  });

  it("treats USDC → SOL as selling USDC for SOL", () => {
    const e = classify(
      tx({
        keys: [W, ATA, POOL],
        pre: [SOLL, RENT, 9 * SOLL],
        post: [2 * SOLL - 5_000, RENT, 8 * SOLL],
        preTok: [tb(1, W, USDC, 150_000_000n)],
        postTok: [tb(1, W, USDC, 0n)],
      }),
      ctx(),
    );
    expect(e).toMatchObject({ kind: "sell", token: { mint: USDC, raw: -150_000_000n }, quote: { mint: SOL } });
  });

  it("leaves ambiguous multi-token trades as unknown for the fix-it queue", () => {
    const e = classify(
      tx({
        keys: [W, ATA, ATA2, POOL],
        pre: [10 * SOLL, RENT, RENT, 0],
        post: [9 * SOLL - 5_000, RENT, RENT, SOLL],
        preTok: [tb(1, W, MEME, 0n), tb(2, W, MEME2, 0n)],
        postTok: [tb(1, W, MEME, 10n), tb(2, W, MEME2, 20n)],
      }),
      ctx(),
    );
    expect(e.kind).toBe("unknown");
  });

  it("reads a routed buy with a sliver of the routing token left over as a buy (0.3.0)", () => {
    const V1 = "VaultOneAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    const V2 = "VaultTwoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    const e = classify(
      tx({
        keys: [W, ATA, ATA2, POOL, V1, V2],
        pre: [10 * SOLL, RENT, RENT, 0, RENT, RENT],
        post: [9 * SOLL - 5_000, RENT, RENT, SOLL, RENT, RENT],
        preTok: [tb(1, W, MEME, 0n), tb(2, W, MEME2, 0n), tb(4, POOL, MEME2, 735_111_563n), tb(5, POOL, MEME, 821_883_604n)],
        postTok: [tb(1, W, MEME, 9_841_678n), tb(2, W, MEME2, 2_333n), tb(4, POOL, MEME2, 784_449_918n), tb(5, POOL, MEME, 812_041_926n)],
      }),
      ctx(),
    );
    expect(e.kind).toBe("buy");
    expect(e.token).toMatchObject({ mint: MEME, raw: 9_841_678n });
    expect(e.legs.find((l) => l.mint === MEME2)?.raw).toBe(2_333n); // kept as a side leg
  });

  it("still asks when two tokens really were bought together", () => {
    const e = classify(
      tx({
        keys: [W, ATA, ATA2, POOL],
        pre: [10 * SOLL, RENT, RENT, 0],
        post: [9 * SOLL - 5_000, RENT, RENT, SOLL],
        preTok: [tb(1, W, MEME, 0n), tb(2, W, MEME2, 0n), tb(3, POOL, MEME, 100n), tb(3, POOL, MEME2, 100n)],
        postTok: [tb(1, W, MEME, 50n), tb(2, W, MEME2, 50n), tb(3, POOL, MEME, 50n), tb(3, POOL, MEME2, 50n)],
      }),
      ctx(),
    );
    expect(e.kind).toBe("unknown");
  });

  it("reads jsonParsed-style account keys", () => {
    const t = buyTx({ amount: SOLL, fee: 5_000, tip: 0, platform: 0, newAccount: false, tokens: 5n });
    t.transaction.message.accountKeys = t.transaction.message.accountKeys.map((k) => ({ pubkey: typeof k === "string" ? k : k.pubkey }));
    expect(classify(t, ctx()).kind).toBe("buy");
  });

  it("refuses a transaction without meta", () => {
    const t = buyTx({ amount: SOLL, fee: 5_000, tip: 0, platform: 0, newAccount: false, tokens: 5n });
    expect(() => classify({ ...t, meta: null }, ctx())).toThrow(/no meta/);
  });
});
