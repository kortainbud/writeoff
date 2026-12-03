/**
 * Dev CLI: classify + price every stored transaction for a wallet and report auto-pricing coverage.
 *   pnpm --filter @writeoff/worker price <address>
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { Dec, minMax } from "@writeoff/shared";
import {
  classify,
  createPriceLookup,
  JITO_TIP_ACCOUNTS,
  priceEvent,
  QUOTE_MINTS,
  type ClassifiedEvent,
  type RawTx,
} from "@writeoff/engine";
import { createDb } from "@writeoff/db";
import { ensureFx, ensureSolMinutes, loadFx, loadSolMinutes } from "../price-cache";

const address = process.argv[2];
if (!address) throw new Error("usage: price <address>");
const dir = resolve("../../.data/raw", address);
const ctx = {
  userWallets: new Set([address]),
  jitoTipAccounts: JITO_TIP_ACCOUNTS,
  platformFeeAccounts: new Set<string>(),
  quoteMints: new Set(QUOTE_MINTS.keys()),
};

const events: ClassifiedEvent[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".gz")).sort()) {
  for (const tx of JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as RawTx[]) events.push(classify(tx, ctx));
}
const trades = events.filter((e) => ["buy", "sell", "swap_token_token"].includes(e.kind));
const times = trades.map((e) => e.blockTime).filter((t): t is number => t !== null);
const { min: from, max: to } = minMax(times) ?? { min: 0, max: 0 };

const { db, close } = createDb(undefined, { max: 4 });
const t0 = performance.now();
const requests = await ensureSolMinutes(db, trades.filter((e) => e.quote?.mint === "SOL").map((e) => e.blockTime!), console.log);
const fxRows = await ensureFx(db, from, to);
const t1 = performance.now();
const lookup = createPriceLookup(await loadSolMinutes(db, from - 600, to), await loadFx(db, from, to));
await close();

const reasons = new Map<string, number>();
const sources = new Map<string, number>();
let buysGbp = new Dec(0);
let sellsGbp = new Dec(0);
let priced = 0;
for (const e of trades) {
  const p = priceEvent(e, lookup, new Set(QUOTE_MINTS.keys()));
  if (p.priceSource === "none") reasons.set(p.reason!, (reasons.get(p.reason!) ?? 0) + 1);
  else {
    priced++;
    sources.set(p.priceSource, (sources.get(p.priceSource) ?? 0) + 1);
    if (e.kind === "buy") buysGbp = buysGbp.plus(p.valueGbp!);
    if (e.kind === "sell") sellsGbp = sellsGbp.plus(p.valueGbp!);
  }
}
console.log(`price cache: ${requests} provider requests + ${fxRows} BoE days in ${((t1 - t0) / 1000).toFixed(1)}s`);
console.log(`trades: ${trades.length} · priced automatically: ${priced} (${((priced / trades.length) * 100).toFixed(2)}%)`);
console.log(`  by source: ${JSON.stringify(Object.fromEntries(sources))}`);
if (reasons.size) console.log(`  unpriced: ${JSON.stringify(Object.fromEntries(reasons))}`);
console.log(`gross bought £${buysGbp.toFixed(2)} · gross sold £${sellsGbp.toFixed(2)} (before fees; not a tax figure)`);
