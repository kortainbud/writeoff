import { minMax } from "@writeoff/shared";
/**
 * Dev CLI: full UK calculation for a wallet from its stored raw pages.
 *   pnpm --filter @writeoff/worker tax <address>
 * Prints per-tax-year results. Estimates only; not tax advice.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  classify,
  computeUk,
  createPriceLookup,
  estimateUkTax,
  JITO_TIP_ACCOUNTS,
  priceEvent,
  QUOTE_MINTS,
  summariseUk,
  UK_TAX_PARAMETERS,
  type RawTx,
} from "@writeoff/engine";
import { createDb } from "@writeoff/db";
import { ensureFx, ensureSolMinutes, loadFx, loadSolMinutes } from "../price-cache";

const address = process.argv[2];
if (!address) throw new Error("usage: tax <address>");
const stables = new Set(QUOTE_MINTS.keys());
const ctx = { userWallets: new Set([address]), jitoTipAccounts: JITO_TIP_ACCOUNTS, platformFeeAccounts: new Set<string>(), quoteMints: stables };
const dir = resolve("../../.data/raw", address);
const txs: RawTx[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".gz"))) txs.push(...(JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as RawTx[]));
const seen = new Set<string>();
const ordered = txs
  .filter((t) => (seen.has(t.transaction.signatures[0]!) ? false : (seen.add(t.transaction.signatures[0]!), true)))
  .sort((a, b) => a.slot - b.slot || ((a as { transactionIndex?: number }).transactionIndex ?? 0) - ((b as { transactionIndex?: number }).transactionIndex ?? 0));
const events = ordered.map((t) => classify(t, ctx));
const times = events.map((e) => e.blockTime).filter((x): x is number => x !== null);
const { min: from, max: to } = minMax(times) ?? { min: 0, max: 0 };

const { db, close } = createDb(undefined, { max: 4 });
// Fees, transfers and side legs need SOL prices too, not just trades.
await ensureSolMinutes(db, times);
await ensureFx(db, from, to);
const lookup = createPriceLookup(await loadSolMinutes(db, from - 600, to), await loadFx(db, from, to));
await close();

const t0 = performance.now();
const r = computeUk(events.map((e) => ({ event: e, price: priceEvent(e, lookup, stables) })), lookup, stables);
const ms = performance.now() - t0;
const flags = new Map<string, number>();
for (const f of r.flags) flags.set(f.kind, (flags.get(f.kind) ?? 0) + 1);
const rules = new Map<string, number>();
for (const d of r.disposals) for (const m of d.matches) rules.set(m.rule, (rules.get(m.rule) ?? 0) + 1);

console.log(`UK calculation: ${r.disposals.length} disposals across ${r.pools.size} assets in ${ms.toFixed(0)} ms`);
console.log(`matches by rule: ${JSON.stringify(Object.fromEntries(rules))}`);
console.log(`flags for the fix-it queue: ${JSON.stringify(Object.fromEntries(flags))}`);
for (const [year, s] of [...summariseUk(r.disposals)].sort()) {
  const p = UK_TAX_PARAMETERS.get(year);
  const est = p ? estimateUkTax(s.net, p) : undefined;
  console.log(
    `${year}: ${s.disposals} disposals (${s.disposalDays} asset-days) · proceeds £${s.proceeds.toFixed(2)} · costs £${s.costs.toFixed(2)} · ` +
      `gains £${s.gains.toFixed(2)} · losses £${s.losses.toFixed(2)} · net £${s.net.toFixed(2)} ` +
      `(tokens £${s.netTokens.toFixed(2)}, SOL/stablecoins £${s.netQuote.toFixed(2)})` +
      (est ? ` · estimate £${est.low.toFixed(0)}–£${est.high.toFixed(0)}` : ""),
  );
}
