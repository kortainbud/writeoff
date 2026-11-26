import { AppError } from "@writeoff/shared";
import type { RawTx } from "@writeoff/engine";
import type { RateLimiter } from "./rate-limiter";

/**
 * Helius `getTransactionsForAddress` client (BLUEPRINT ING-002).
 * Verified 26 Nov 2026: full transactions, ≤1,000 per call, `paginationToken` = "slot:position",
 * `tokenAccounts: "balanceChanged"` includes the wallet's token accounts, and version 1
 * transactions require `maxSupportedTransactionVersion: 1`.
 */

export interface HeliusPage {
  transactions: RawTx[];
  /** null when there are no more pages. */
  paginationToken: string | null;
}

export interface PageRequest {
  paginationToken?: string | null;
  /** Only transactions after this slot (incremental re-import). */
  afterSlot?: number;
  /** Only transactions before this slot (exclusive); used to split history into parallel ranges. */
  beforeSlot?: number;
  limit?: number;
}

export interface HeliusClient {
  getTransactionsForAddress(address: string, req?: PageRequest): Promise<HeliusPage>;
}

export interface HeliusClientOptions {
  apiKey: string;
  limiter: RateLimiter;
  fetchImpl?: typeof fetch;
  endpoint?: string;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Called on each retry, e.g. for metrics. Never receives the API key. */
  onRetry?: (info: { attempt: number; status: number | string; delayMs: number }) => void;
}

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

export function createHeliusClient(opts: HeliusClientOptions): HeliusClient {
  const {
    apiKey,
    limiter,
    fetchImpl = fetch,
    endpoint = "https://mainnet.helius-rpc.com/",
    maxRetries = 5,
    sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
    onRetry,
  } = opts;
  if (!apiKey) throw new AppError("HELIUS_UNAVAILABLE", "HELIUS_API_KEY is not set");
  const url = `${endpoint}?api-key=${encodeURIComponent(apiKey)}`;

  async function call(body: unknown): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      await limiter.take();
      let status: number | string;
      try {
        const res = await fetchImpl(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const json = (await res.json()) as { result?: unknown; error?: { code: number; message: string } };
          if (json.error) {
            // -32429 style rate-limit errors arrive in the body on some plans.
            if (json.error.code === -32429 && attempt < maxRetries) {
              status = json.error.code;
            } else {
              throw new AppError("HELIUS_UNAVAILABLE", `Helius error ${json.error.code}: ${json.error.message}`);
            }
          } else {
            return json.result;
          }
        } else if (!RETRYABLE.has(res.status) || attempt >= maxRetries) {
          throw new AppError("HELIUS_UNAVAILABLE", `Helius HTTP ${res.status}`);
        } else {
          status = res.status;
        }
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (attempt >= maxRetries) {
          throw new AppError("HELIUS_UNAVAILABLE", "Helius request failed", { cause: String(err) });
        }
        status = "network";
      }
      // Exponential backoff with full jitter, capped at 60 s.
      const delayMs = Math.floor(Math.random() * Math.min(60_000, 500 * 2 ** attempt));
      onRetry?.({ attempt: attempt + 1, status, delayMs });
      await sleep(delayMs);
    }
  }

  return {
    async getTransactionsForAddress(address, req = {}) {
      const slot: Record<string, number> = {};
      if (req.afterSlot !== undefined) slot.gt = req.afterSlot;
      if (req.beforeSlot !== undefined) slot.lt = req.beforeSlot;
      const result = (await call({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransactionsForAddress",
        params: [
          address,
          {
            transactionDetails: "full",
            encoding: "json",
            maxSupportedTransactionVersion: 1,
            sortOrder: "asc",
            limit: req.limit ?? 1000,
            commitment: "finalized",
            ...(req.paginationToken ? { paginationToken: req.paginationToken } : {}),
            filters: {
              status: "any",
              tokenAccounts: "balanceChanged",
              ...(Object.keys(slot).length ? { slot } : {}),
            },
          },
        ],
      })) as { data?: RawTx[]; paginationToken?: string | null } | null;
      return {
        transactions: result?.data ?? [],
        paginationToken: result?.paginationToken ?? null,
      };
    },
  };
}
