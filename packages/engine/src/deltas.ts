import { AppError } from "@writeoff/shared";
import { accountKeys, WSOL_MINT, type RawTokenBalance, type RawTx } from "./raw-tx";

/**
 * ENG-001 · Balance-delta extraction (BLUEPRINT §5.2).
 *
 * Only accounts that belong to the user are read: the user's wallets (system accounts)
 * and token accounts whose `owner` is one of those wallets. Everything is integer base units.
 *
 * - `native`: lamport change of each user wallet's system account (includes the network fee
 *   when the wallet paid it).
 * - `tokens`: raw token change per (owner wallet, mint). wSOL is reported under WSOL_MINT here;
 *   `solTotal` folds it into SOL.
 * - `rent`: lamport change of user-owned token accounts, excluding wrapped SOL. This is the
 *   rent-deposit sub-ledger (ENG-003): money parked in the user's own token accounts, not lost.
 * - `solTotal`: native + wrapped SOL change across all user wallets (rent excluded).
 */
export interface TxDeltas {
  signature: string;
  slot: number;
  blockTime: number | null;
  failed: boolean;
  feeLamports: bigint;
  feePayer: string;
  userPaidFee: boolean;
  native: Map<string, bigint>;
  tokens: Map<string, Map<string, TokenDelta>>;
  rent: Map<string, bigint>;
  solTotal: bigint;
}

export interface TokenDelta {
  raw: bigint;
  decimals: number;
}

interface TokenAccountState {
  owner: string;
  mint: string;
  decimals: number;
  pre: bigint;
  post: bigint;
}

export function extractDeltas(tx: RawTx, userWallets: ReadonlySet<string>): TxDeltas {
  const meta = tx.meta;
  const signature = tx.transaction.signatures[0];
  if (!meta || !signature) {
    throw new AppError("INVARIANT_VIOLATION", "transaction has no meta or signature");
  }
  const keys = accountKeys(tx);
  if (meta.preBalances.length !== keys.length || meta.postBalances.length !== keys.length) {
    throw new AppError("INVARIANT_VIOLATION", "balance arrays do not match account keys", {
      signature,
    });
  }

  const native = new Map<string, bigint>();
  keys.forEach((key, i) => {
    if (!userWallets.has(key)) return;
    const d = BigInt(meta.postBalances[i]!) - BigInt(meta.preBalances[i]!);
    native.set(key, (native.get(key) ?? 0n) + d);
  });

  // Token accounts owned by user wallets, keyed by account index.
  const accounts = new Map<number, TokenAccountState>();
  const collect = (list: RawTokenBalance[] | null | undefined, side: "pre" | "post") => {
    for (const b of list ?? []) {
      if (!b.owner || !userWallets.has(b.owner)) continue;
      const existing = accounts.get(b.accountIndex) ?? {
        owner: b.owner,
        mint: b.mint,
        decimals: b.uiTokenAmount.decimals,
        pre: 0n,
        post: 0n,
      };
      existing[side] = BigInt(b.uiTokenAmount.amount);
      accounts.set(b.accountIndex, existing);
    }
  };
  collect(meta.preTokenBalances, "pre");
  collect(meta.postTokenBalances, "post");

  const tokens = new Map<string, Map<string, TokenDelta>>();
  const rent = new Map<string, bigint>();
  let wrappedSol = 0n;

  for (const [index, acct] of accounts) {
    const tokenDelta = acct.post - acct.pre;
    if (tokenDelta !== 0n) {
      const byMint = tokens.get(acct.owner) ?? new Map<string, TokenDelta>();
      const prev = byMint.get(acct.mint);
      byMint.set(acct.mint, { raw: (prev?.raw ?? 0n) + tokenDelta, decimals: acct.decimals });
      tokens.set(acct.owner, byMint);
    }
    const lamportDelta = BigInt(meta.postBalances[index]!) - BigInt(meta.preBalances[index]!);
    // A wSOL account's lamports = rent + wrapped amount; only the remainder is rent.
    const isWsol = acct.mint === WSOL_MINT;
    if (isWsol) wrappedSol += tokenDelta;
    const rentDelta = isWsol ? lamportDelta - tokenDelta : lamportDelta;
    if (rentDelta !== 0n) rent.set(acct.owner, (rent.get(acct.owner) ?? 0n) + rentDelta);
  }

  let nativeTotal = 0n;
  for (const d of native.values()) nativeTotal += d;

  const feePayer = keys[0]!;
  return {
    signature,
    slot: tx.slot,
    blockTime: tx.blockTime,
    failed: meta.err !== null && meta.err !== undefined,
    feeLamports: BigInt(meta.fee),
    feePayer,
    userPaidFee: userWallets.has(feePayer),
    native,
    tokens,
    rent,
    solTotal: nativeTotal + wrappedSol,
  };
}
