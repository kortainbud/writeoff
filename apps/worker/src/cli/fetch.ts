/**
 * Dev CLI: fetch a wallet's full history from Helius and store raw pages locally.
 *   pnpm --filter @writeoff/worker history <address> [--max-pages N] [--out DIR]
 * Prints timing, transaction counts, estimated credits and storage size. Never prints the API key.
 */
import { resolve } from "node:path";
import { createHeliusClient, createTokenBucket, fetchHistory, LocalRawStore } from "@writeoff/chain";

const args = process.argv.slice(2);
const address = args.find((a) => !a.startsWith("--"));
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!address) {
  console.error("usage: fetch <address> [--max-pages N] [--out DIR]");
  process.exit(1);
}
const maxPages = flag("max-pages") ? Number(flag("max-pages")) : undefined;
const outDir = resolve(flag("out") ?? "../../.data");

const client = createHeliusClient({
  apiKey: process.env.HELIUS_API_KEY ?? "",
  limiter: createTokenBucket(Number(process.env.HELIUS_RPS ?? 50)),
  onRetry: ({ attempt, status, delayMs }) => console.warn(`  retry ${attempt} (${status}) in ${delayMs} ms`),
});
const store = new LocalRawStore(outDir);

const started = performance.now();
let txs = 0;
let failed = 0;
let bytes = 0;
let pages = 0;
for await (const page of fetchHistory(client, address, maxPages !== undefined ? { maxPages } : {})) {
  const stored = await store.put(page);
  pages++;
  txs += page.transactions.length;
  failed += page.transactions.filter((t) => t.meta?.err != null).length;
  bytes += stored.bytes;
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`page ${pages}: ${page.transactions.length} txs (slots ${page.firstSlot}-${page.lastSlot}) · total ${txs} · ${secs}s`);
}
const secs = (performance.now() - started) / 1000;
console.log(
  [
    `done: ${txs} transactions (${failed} failed) in ${pages} pages`,
    `time: ${secs.toFixed(1)}s (${(txs / Math.max(secs, 0.001)).toFixed(0)} tx/s)`,
    `credits (est.): ${Math.max(10, Math.ceil(txs / 100) * 10)} · stored: ${(bytes / 1024 / 1024).toFixed(1)} MB gzipped`,
    `raw pages under ${outDir}/raw/`,
  ].join("\n"),
);
