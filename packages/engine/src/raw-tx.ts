/**
 * The subset of a Solana transaction (RPC `json` encoding, as returned by Helius
 * `getTransactionsForAddress` with full transactions) that the engine reads.
 * [VERIFY] field shapes against a live Helius response in the Phase 0 spike.
 */

export interface RawTokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  programId?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

export interface RawTx {
  slot: number;
  blockTime: number | null;
  transaction: {
    signatures: string[];
    message: {
      /** Static account keys. Strings in `json` encoding, objects in `jsonParsed`. */
      accountKeys: Array<string | { pubkey: string }>;
    };
  };
  meta: {
    err: unknown;
    fee: number;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: RawTokenBalance[] | null;
    postTokenBalances?: RawTokenBalance[] | null;
    /** Address-lookup-table accounts (v0 transactions), appended after static keys. */
    loadedAddresses?: { writable: string[]; readonly: string[] } | null;
  } | null;
}

export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/** Full ordered account list: static keys, then loaded writable, then loaded readonly. */
export function accountKeys(tx: RawTx): string[] {
  const statics = tx.transaction.message.accountKeys.map((k) =>
    typeof k === "string" ? k : k.pubkey,
  );
  const loaded = tx.meta?.loadedAddresses;
  return loaded ? [...statics, ...loaded.writable, ...loaded.readonly] : statics;
}
