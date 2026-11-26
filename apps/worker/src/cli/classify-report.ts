/**
 * Dev CLI: classify every stored transaction for a wallet and report the mix.
 *   pnpm --filter @writeoff/worker classify <address> [--show unknown|transfer_out|...]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { classify, JITO_TIP_ACCOUNTS, QUOTE_MINTS, type ClassifiedEvent, type RawTx } from "@writeoff/engine";

const args = process.argv.slice(2);
const address = args.find((a) => !a.startsWith("--"));
const showIdx = args.indexOf("--show");
const show = showIdx >= 0 ? args[showIdx + 1] : undefined;
if (!address) throw new Error("usage: classify <address> [--show kind]");
const dir = resolve("../../.data/raw", address);
const ctx = {
  userWallets: new Set([address]),
  jitoTipAccounts: JITO_TIP_ACCOUNTS,
  platformFeeAccounts: new Set<string>(),
  quoteMints: new Set(QUOTE_MINTS.keys()),
};
const kinds = new Map<string, number>();
const samples: ClassifiedEvent[] = [];
let n = 0;
const t0 = performance.now();
for (const f of readdirSync(dir).filter((x) => x.endsWith(".gz")).sort()) {
  for (const tx of JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as RawTx[]) {
    n++;
    const e = classify(tx, ctx);
    const key = e.kind + (e.quote && e.quote.mint !== "SOL" ? ` (${QUOTE_MINTS.get(e.quote.mint)?.symbol ?? "quote"})` : "");
    kinds.set(key, (kinds.get(key) ?? 0) + 1);
    if (show && e.kind === show && samples.length < 5) samples.push(e);
  }
}
const ms = performance.now() - t0;
const trades = [...kinds].filter(([k]) => /^(buy|sell|swap_token_token)/.test(k)).reduce((a, [, v]) => a + v, 0);
const unknown = kinds.get("unknown") ?? 0;
console.log(`${n} transactions classified in ${ms.toFixed(0)} ms`);
for (const [k, v] of [...kinds].sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(6)}  ${k}`);
console.log(`trades: ${trades} · unknown: ${unknown} (${((unknown / Math.max(1, n)) * 100).toFixed(2)}%)`);
const fmt = (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
for (const s of samples) console.log(fmt({ sig: s.signature.slice(0, 8), legs: s.legs.map((l) => ({ m: l.mint.slice(0, 6), raw: l.raw })), fees: s.fees, rent: s.rent, other: s.feePaidByOther }));
