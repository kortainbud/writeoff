import { describe, expect, it } from "vitest";
import type { RawTx } from "@writeoff/engine";
import { createHeliusClient } from "./helius";
import { fetchHistory } from "./fetch-history";
import { createTokenBucket } from "./rate-limiter";
import { parseEcbCsv } from "./prices";
import { encodePage } from "./raw-store";
import { gunzipSync } from "node:zlib";

const noLimit = { take: async () => {} };
const noSleep = async () => {};

function rawTx(sig: string, slot: number): RawTx {
  return {
    slot,
    blockTime: 1_750_000_000 + slot,
    transaction: { signatures: [sig], message: { accountKeys: ["W"] } },
    meta: { err: null, fee: 5000, preBalances: [10], postBalances: [5] },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("Helius client", () => {
  it("sends the verified request shape", async () => {
    let sent: { params: [string, Record<string, unknown>] } | undefined;
    const client = createHeliusClient({
      apiKey: "k",
      limiter: noLimit,
      fetchImpl: async (_url, init) => {
        sent = JSON.parse(String(init?.body));
        return jsonResponse({ result: { data: [], paginationToken: null } });
      },
    });
    await client.getTransactionsForAddress("Addr", { afterSlot: 100 });
    const opts = sent!.params[1];
    expect(opts.maxSupportedTransactionVersion).toBe(1);
    expect(opts.transactionDetails).toBe("full");
    expect(opts.sortOrder).toBe("asc");
    expect(opts.filters).toEqual({ status: "any", tokenAccounts: "balanceChanged", slot: { gt: 100 } });
  });

  it("retries 429 and 5xx, then succeeds", async () => {
    const statuses = [429, 503];
    let retries = 0;
    const client = createHeliusClient({
      apiKey: "k",
      limiter: noLimit,
      sleep: noSleep,
      onRetry: () => retries++,
      fetchImpl: async () => {
        const s = statuses.shift();
        return s ? new Response("busy", { status: s }) : jsonResponse({ result: { data: [rawTx("a", 1)], paginationToken: null } });
      },
    });
    const page = await client.getTransactionsForAddress("Addr");
    expect(retries).toBe(2);
    expect(page.transactions).toHaveLength(1);
  });

  it("fails loudly on non-retryable errors without leaking the key", async () => {
    const client = createHeliusClient({
      apiKey: "super-secret",
      limiter: noLimit,
      sleep: noSleep,
      fetchImpl: async () => jsonResponse({ error: { code: -32602, message: "bad params" } }),
    });
    await expect(client.getTransactionsForAddress("Addr")).rejects.toMatchObject({ code: "HELIUS_UNAVAILABLE" });
    await expect(client.getTransactionsForAddress("Addr")).rejects.not.toThrow(/super-secret/);
  });

  it("gives up after maxRetries", async () => {
    const client = createHeliusClient({
      apiKey: "k",
      limiter: noLimit,
      sleep: noSleep,
      maxRetries: 2,
      fetchImpl: async () => new Response("down", { status: 502 }),
    });
    await expect(client.getTransactionsForAddress("Addr")).rejects.toMatchObject({ code: "HELIUS_UNAVAILABLE" });
  });
});

describe("fetchHistory", () => {
  it("pages oldest-first and drops duplicate signatures at page boundaries", async () => {
    const pages = [
      { data: [rawTx("a", 1), rawTx("b", 2)], paginationToken: "2:1" },
      { data: [rawTx("b", 2), rawTx("c", 3)], paginationToken: "3:0" },
      { data: [], paginationToken: null },
    ];
    const client = createHeliusClient({
      apiKey: "k",
      limiter: noLimit,
      fetchImpl: async () => jsonResponse({ result: pages.shift() }),
    });
    const seen: string[] = [];
    for await (const p of fetchHistory(client, "W")) {
      seen.push(...p.transactions.map((t) => t.transaction.signatures[0]!));
    }
    expect(seen).toEqual(["a", "b", "c"]);
  });

  it("stops at maxPages", async () => {
    let calls = 0;
    const client = createHeliusClient({
      apiKey: "k",
      limiter: noLimit,
      fetchImpl: async () => {
        calls++;
        return jsonResponse({ result: { data: [rawTx(`s${calls}`, calls)], paginationToken: `${calls}:0` } });
      },
    });
    const out = [];
    for await (const p of fetchHistory(client, "W", { maxPages: 3 })) out.push(p);
    expect(out).toHaveLength(3);
    expect(calls).toBe(3);
  });
});

describe("rate limiter", () => {
  it("never exceeds the configured rate", async () => {
    let t = 0;
    const waits: number[] = [];
    const bucket = createTokenBucket(
      2,
      () => t,
      async (ms) => {
        waits.push(ms);
        t += ms;
      },
    );
    for (let i = 0; i < 6; i++) await bucket.take();
    // 2 immediately (burst capacity), then 4 more at 2/s ≈ 2 s of waiting.
    expect(t).toBeGreaterThanOrEqual(2000);
    expect(t).toBeLessThan(2100);
  });
});

describe("raw page encoding", () => {
  it("round-trips through gzip with a stable hash", () => {
    const page = { address: "W", index: 0, transactions: [rawTx("a", 1)], firstSlot: 1, lastSlot: 1 };
    const a = encodePage(page);
    const b = encodePage(page);
    expect(a.sha256).toBe(b.sha256);
    expect(JSON.parse(gunzipSync(a.body).toString())).toEqual(page.transactions);
  });
});

import { parseBoeCsv } from "./prices";

describe("Bank of England CSV", () => {
  it("parses XUDLUSS rows into ISO dates and decimal strings", () => {
    const csv = "DATE,XUDLUSS\n02 Nov 2026,1.3416\n03 Nov 2026,1.3415\n\n10 Nov 2026,n/a\n";
    expect(parseBoeCsv(csv)).toEqual([
      { date: "2026-11-02", usdPerGbp: "1.3416" },
      { date: "2026-11-03", usdPerGbp: "1.3415" },
    ]);
  });
});

describe("parseEcbCsv", () => {
  const csv = [
    "KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE",
    "EXR.D.CAD.EUR.SP00.A,D,CAD,EUR,SP00,A,2026-11-20,1.5723",
    "EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-20,1.1500",
    "EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-23,1.1600",
  ].join("\n");
  it("converts to USD per unit on days both rates exist", () => {
    const r = parseEcbCsv(csv, "CAD");
    expect(r).toHaveLength(1);
    expect(r[0]!.date).toBe("2026-11-20");
    expect(r[0]!.usdPerUnit.startsWith("0.73141")).toBe(true); // 1.15 / 1.5723
  });
  it("EUR uses the USD/EUR rate directly", () => {
    expect(parseEcbCsv(csv, "EUR").map((x) => x.usdPerUnit)).toEqual(["1.1500", "1.1600"]);
  });
});
