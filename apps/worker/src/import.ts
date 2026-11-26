/**
 * Import pipeline (BLUEPRINT ING-002/003, ENG-*, PRC-*): one import job, all of a user's wallets.
 *   fetching    → new raw pages from Helius (incremental per wallet), stored + indexed
 *   reading     → all raw pages for the user's wallets, de-duplicated, classified as one set
 *   pricing     → shared SOL/USD + FX cache, trade-side pricing
 *   calculating → events and legs replaced for the user (tax engine plugs in here next)
 * Progress is written to import_jobs.progress so the UI can stream it (Supabase Realtime).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  classify,
  CLASSIFIER_VERSION,
  createPriceLookup,
  JITO_TIP_ACCOUNTS,
  priceEvent,
  QUOTE_MINTS,
  SOL,
  type ClassifiedEvent,
  type RawTx,
} from "@writeoff/engine";
import { fetchHistory, type HeliusClient, type RawPageStore } from "@writeoff/chain";
import { chainWallets, eventLegs, events, importJobs, rawPages, transactions, wallets, type createDb } from "@writeoff/db";
import { ensureFx, ensureSolMinutes, loadFx, loadSolMinutes } from "./price-cache";

type Db = ReturnType<typeof createDb>["db"];
type Stage = "fetching" | "reading" | "pricing" | "calculating" | "done";

export interface ImportDeps {
  db: Db;
  store: RawPageStore;
  helius: HeliusClient;
  log?: (msg: string) => void;
}

interface WalletProgress {
  address: string;
  fetched: number;
  newTx: number;
  done: boolean;
}

export interface ImportResult {
  transactions: number;
  events: number;
  trades: number;
  priced: number;
  unknown: number;
  timingsMs: Record<string, number>;
}

const TRADE_KINDS = new Set(["buy", "sell", "swap_token_token"]);
const STABLES = new Set(QUOTE_MINTS.keys());

export async function runImport(deps: ImportDeps, jobId: string): Promise<ImportResult> {
  const { db, store, helius } = deps;
  const log = deps.log ?? (() => {});
  const timings: Record<string, number> = {};
  let mark = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    timings[name] = Math.round(now - mark);
    mark = now;
  };

  const [job] = await db.select().from(importJobs).where(eq(importJobs.id, jobId));
  if (!job) throw new Error(`import job ${jobId} not found`);
  const userWallets = await db.select().from(wallets).where(eq(wallets.userId, job.userId));
  const progress: Record<string, WalletProgress & Record<string, unknown>> = {};
  for (const w of userWallets) progress[w.id] = { address: w.address, fetched: 0, newTx: 0, done: false };
  const counters = { transactions: 0, swaps: 0, tokens: 0, feesLamports: "0" };

  const save = async (stage: Stage, extra: Partial<typeof importJobs.$inferInsert> = {}) => {
    await db
      .update(importJobs)
      .set({ stage, progress: { wallets: progress, counters }, ...extra })
      .where(eq(importJobs.id, jobId));
  };

  try {
    await save("fetching", { status: "running", startedAt: new Date(), error: null });

    // ── fetching ──────────────────────────────────────────────────────────
    for (const w of userWallets) {
      await db.insert(chainWallets).values({ address: w.address }).onConflictDoNothing();
      const [cw] = await db.select().from(chainWallets).where(eq(chainWallets.address, w.address));
      const afterSlot = cw?.lastSlot != null ? Number(cw.lastSlot) : undefined;
      for await (const page of fetchHistory(helius, w.address, afterSlot !== undefined ? { afterSlot } : {})) {
        const stored = await store.put(page);
        const [row] = await db
          .insert(rawPages)
          .values({
            address: w.address,
            slotFrom: BigInt(page.firstSlot),
            slotTo: BigInt(page.lastSlot),
            objectKey: stored.objectKey,
            txCount: stored.txCount,
            bytes: stored.bytes,
            sha256: stored.sha256,
          })
          .onConflictDoUpdate({ target: [rawPages.address, rawPages.slotFrom], set: { slotTo: BigInt(page.lastSlot), objectKey: stored.objectKey, txCount: stored.txCount, bytes: stored.bytes, sha256: stored.sha256, fetchedAt: new Date() } })
          .returning({ id: rawPages.id });
        const txRows = page.transactions.map((t) => ({
          signature: t.transaction.signatures[0]!,
          slot: BigInt(t.slot),
          blockTime: t.blockTime != null ? new Date(t.blockTime * 1000) : null,
          feeLamports: BigInt(t.meta?.fee ?? 0),
          failed: t.meta?.err != null,
          feePayer: typeof t.transaction.message.accountKeys[0] === "string" ? t.transaction.message.accountKeys[0] : t.transaction.message.accountKeys[0]!.pubkey,
          version: String(t.version ?? "legacy"),
          rawPageId: row!.id,
        }));
        for (let i = 0; i < txRows.length; i += 1000) {
          await db.insert(transactions).values(txRows.slice(i, i + 1000)).onConflictDoNothing();
        }
        await db
          .update(chainWallets)
          .set({ lastSlot: BigInt(page.lastSlot), lastFetchedAt: new Date(), txCount: sql`${chainWallets.txCount} + ${page.transactions.length}` })
          .where(eq(chainWallets.address, w.address));
        progress[w.id]!.newTx += page.transactions.length;
        progress[w.id]!.fetched += page.transactions.length;
        await save("fetching");
        log(`  ${w.address.slice(0, 4)}…: +${page.transactions.length} (${progress[w.id]!.newTx} new)`);
      }
      progress[w.id]!.done = true;
    }
    lap("fetching");
    await save("reading");

    // ── reading: all pages for all the user's wallets, classified as one set ─────
    const addresses = userWallets.map((w) => w.address);
    const pages = addresses.length ? await db.select().from(rawPages).where(inArray(rawPages.address, addresses)) : [];
    const bySig = new Map<string, RawTx & { transactionIndex?: number }>();
    for (const p of pages) {
      for (const t of (await store.get(p.objectKey)) as (RawTx & { transactionIndex?: number })[]) {
        const sig = t.transaction.signatures[0];
        if (sig && !bySig.has(sig)) bySig.set(sig, t);
      }
    }
    const ordered = [...bySig.values()].sort((a, b) => a.slot - b.slot || (a.transactionIndex ?? 0) - (b.transactionIndex ?? 0));
    const ctx = {
      userWallets: new Set(addresses),
      jitoTipAccounts: JITO_TIP_ACCOUNTS,
      platformFeeAccounts: new Set<string>(),
      quoteMints: STABLES,
    };
    const classified: ClassifiedEvent[] = ordered.map((t) => classify(t, ctx));
    counters.transactions = classified.length;
    counters.swaps = classified.filter((e) => TRADE_KINDS.has(e.kind)).length;
    counters.tokens = new Set(classified.flatMap((e) => (e.token ? [e.token.mint] : []))).size;
    counters.feesLamports = classified.reduce((a, e) => a + e.fees.base + e.fees.priority + e.fees.jitoTip + e.fees.platform, 0n).toString();
    lap("reading");
    await save("pricing");

    // ── pricing ───────────────────────────────────────────────────────────
    const trades = classified.filter((e) => TRADE_KINDS.has(e.kind) && e.blockTime !== null);
    const times = trades.map((e) => e.blockTime!);
    let lookup = createPriceLookup(new Map(), []);
    if (times.length) {
      const from = Math.min(...times);
      const to = Math.max(...times);
      await ensureSolMinutes(db, trades.filter((e) => e.quote?.mint === SOL).map((e) => e.blockTime!));
      await ensureFx(db, from, to);
      lookup = createPriceLookup(await loadSolMinutes(db, from - 600, to), await loadFx(db, from, to));
    }
    lap("pricing");
    await save("calculating");

    // ── write events + legs (replace the user's set) ───────────────────────
    const walletIdByAddress = new Map(userWallets.map((w) => [w.address, w.id]));
    let priced = 0;
    await db.transaction(async (tx) => {
      await tx.delete(events).where(eq(events.userId, job.userId));
      const rows = classified.map((e) => {
        const p = priceEvent(e, lookup, STABLES);
        if (p.priceSource !== "none") priced++;
        const primary = e.token?.wallet ?? e.quote?.wallet ?? e.legs[0]?.wallet;
        return {
          event: {
            userId: job.userId,
            signature: e.signature,
            walletId: primary ? (walletIdByAddress.get(primary) ?? null) : null,
            blockTime: e.blockTime != null ? new Date(e.blockTime * 1000) : null,
            kind: e.kind,
            quoteMint: e.quote?.mint ?? null,
            quoteAmountRaw: e.quote ? e.quote.raw.toString() : null,
            feeBase: e.fees.base,
            feePriority: e.fees.priority,
            jitoTip: e.fees.jitoTip,
            platformFee: e.fees.platform,
            rentDelta: e.rent,
            valueUsd: p.valueUsd ?? null,
            valueGbp: p.valueGbp ?? null,
            priceSource: p.priceSource,
            solUsdRate: p.solUsd ?? null,
            fxRate: p.usdPerGbp ?? null,
            classifierVersion: CLASSIFIER_VERSION,
          },
          legs: e.legs,
        };
      });
      for (let i = 0; i < rows.length; i += 2000) {
        const chunk = rows.slice(i, i + 2000);
        const inserted = await tx.insert(events).values(chunk.map((r) => r.event)).returning({ id: events.id, signature: events.signature });
        const idBySig = new Map(inserted.map((r) => [r.signature, r.id]));
        const legRows = chunk.flatMap((r) =>
          r.legs.map((l) => ({
            userId: job.userId,
            eventId: idBySig.get(r.event.signature)!,
            walletId: walletIdByAddress.get(l.wallet) ?? null,
            mint: l.mint,
            amountRaw: l.raw.toString(),
            decimals: l.decimals,
          })),
        );
        for (let j = 0; j < legRows.length; j += 4000) await tx.insert(eventLegs).values(legRows.slice(j, j + 4000));
        if (i % 10_000 === 0) log(`  wrote ${Math.min(i + 2000, rows.length)}/${rows.length} events`);
      }
    });
    lap("writing");
    await save("done", { status: "done", finishedAt: new Date() });

    return {
      transactions: classified.length,
      events: classified.length,
      trades: counters.swaps,
      priced,
      unknown: classified.filter((e) => e.kind === "unknown").length,
      timingsMs: timings,
    };
  } catch (err) {
    await db
      .update(importJobs)
      .set({ status: "failed", error: err instanceof Error ? err.message.slice(0, 500) : "unknown error", finishedAt: new Date() })
      .where(and(eq(importJobs.id, jobId)));
    throw err;
  }
}
