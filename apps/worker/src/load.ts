import { minMax } from "@writeoff/shared";
/**
 * Shared by imports and recalculations: read every stored page for a user's wallets, classify them
 * as one set, and build a price lookup covering every event (trades, fees, transfers, side legs).
 */
import { eq, inArray } from "drizzle-orm";
import { classify, createPriceLookup, JITO_TIP_ACCOUNTS, QUOTE_MINTS, type ClassifiedEvent, type PriceLookup, type RawTx } from "@writeoff/engine";
import type { RawPageStore } from "@writeoff/chain";
import { rawPages, wallets, type createDb } from "@writeoff/db";
import { ensureFx, ensureSolMinutes, loadFx, loadSolMinutes } from "./price-cache";
import { UK_MODE, type CalcMode } from "./mode";

type Db = ReturnType<typeof createDb>["db"];

export async function loadClassified(db: Db, store: RawPageStore, userId: string): Promise<{ addresses: string[]; events: ClassifiedEvent[] }> {
  const userWallets = await db.select().from(wallets).where(eq(wallets.userId, userId));
  const addresses = userWallets.map((w) => w.address);
  const pages = addresses.length ? await db.select().from(rawPages).where(inArray(rawPages.address, addresses)) : [];
  const bySig = new Map<string, RawTx & { transactionIndex?: number }>();
  // Download pages 8 at a time (one at a time took minutes for 100k+ transaction wallets). Order
  // doesn't matter here: duplicates are identical and everything is sorted by slot below.
  let next = 0;
  const worker = async () => {
    while (next < pages.length) {
      const p = pages[next++]!;
      for (const t of (await store.get(p.objectKey)) as (RawTx & { transactionIndex?: number })[]) {
        const sig = t.transaction.signatures[0];
        if (sig && !bySig.has(sig)) bySig.set(sig, t);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, pages.length) }, worker));
  const ordered = [...bySig.values()].sort((a, b) => a.slot - b.slot || (a.transactionIndex ?? 0) - (b.transactionIndex ?? 0));
  const ctx = {
    userWallets: new Set(addresses),
    jitoTipAccounts: JITO_TIP_ACCOUNTS,
    platformFeeAccounts: new Set<string>(),
    quoteMints: new Set(QUOTE_MINTS.keys()),
  };
  return { addresses, events: ordered.map((t) => classify(t, ctx)) };
}

export async function loadPrices(db: Db, events: ClassifiedEvent[], mode: CalcMode = UK_MODE): Promise<PriceLookup> {
  const times = events.filter((e) => e.blockTime !== null && e.kind !== "no_change").map((e) => e.blockTime!);
  const range = minMax(times);
  if (!range) return createPriceLookup(new Map(), []);
  const { min: from, max: to } = range;
  await ensureSolMinutes(db, times);
  await ensureFx(db, from, to, mode.currency);
  return createPriceLookup(await loadSolMinutes(db, from - 600, to), await loadFx(db, from, to, mode.currency));
}
