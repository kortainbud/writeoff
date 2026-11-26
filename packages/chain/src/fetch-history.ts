import type { RawTx } from "@writeoff/engine";
import type { HeliusClient } from "./helius";

export interface HistoryPage {
  address: string;
  index: number;
  transactions: RawTx[];
  firstSlot: number;
  lastSlot: number;
}

export interface FetchHistoryOptions {
  /** Incremental re-import: only transactions after the last stored slot. */
  afterSlot?: number;
  maxPages?: number;
}

/**
 * Walks a wallet's full history oldest-first, one page (≤1,000 transactions) at a time.
 * Pages are yielded as they arrive so the caller can store them and stream progress.
 * Signatures are de-duplicated within the run (pagination boundaries can repeat a slot).
 */
export async function* fetchHistory(
  client: HeliusClient,
  address: string,
  opts: FetchHistoryOptions = {},
): AsyncGenerator<HistoryPage> {
  const seen = new Set<string>();
  let token: string | null = null;
  let index = 0;
  for (;;) {
    const page = await client.getTransactionsForAddress(address, {
      paginationToken: token,
      ...(opts.afterSlot !== undefined ? { afterSlot: opts.afterSlot } : {}),
    });
    const fresh = page.transactions.filter((t) => {
      const sig = t.transaction.signatures[0];
      if (!sig || seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
    if (fresh.length > 0) {
      yield {
        address,
        index: index++,
        transactions: fresh,
        firstSlot: fresh[0]!.slot,
        lastSlot: fresh[fresh.length - 1]!.slot,
      };
    }
    token = page.paginationToken;
    if (!token || page.transactions.length === 0) return;
    if (opts.maxPages !== undefined && index >= opts.maxPages) return;
  }
}
