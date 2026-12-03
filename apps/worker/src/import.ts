/**
 * Import pipeline (BLUEPRINT ING-002/003, ENG-*, PRC-*): one import job, all of a user's wallets.
 *   fetching    → new raw pages from Helius (incremental per wallet), stored + indexed
 *   reading     → all raw pages for the user's wallets, de-duplicated, classified as one set
 *   pricing     → shared SOL/USD + FX cache, trade-side pricing
 *   calculating → events and legs replaced for the user, then the UK calculation + fix-it queue
 * Progress is written to import_jobs.progress so the UI can stream it (Supabase Realtime).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { CLASSIFIER_VERSION, priceEvent, QUOTE_MINTS } from "@writeoff/engine";
import { fetchHistory, type HeliusClient, type RawPageStore } from "@writeoff/chain";
import { chainWallets, eventLegs, events, importJobs, rawPages, tokens, transactions, wallets, type createDb } from "@writeoff/db";
import { calculateUk, type CalcResult } from "./calculate";
import { calcModeFor } from "./mode";
import { loadClassified, loadPrices } from "./load";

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
  calc: CalcResult;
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
      .set({ stage, progress: { wallets: progress, counters }, heartbeatAt: new Date(), ...extra })
      .where(eq(importJobs.id, jobId));
  };

  // Heartbeat every minute whatever the stage, so a live job is never mistaken for a dead one.
  const heartbeat = setInterval(() => {
    db.update(importJobs).set({ heartbeatAt: new Date() }).where(eq(importJobs.id, jobId)).catch(() => undefined);
  }, 60_000);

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
    const { events: classified } = await loadClassified(db, store, job.userId);
    counters.transactions = classified.length;
    counters.swaps = classified.filter((e) => TRADE_KINDS.has(e.kind)).length;
    counters.tokens = new Set(classified.flatMap((e) => (e.token ? [e.token.mint] : []))).size;
    counters.feesLamports = classified.reduce((a, e) => a + e.fees.base + e.fees.priority + e.fees.jitoTip + e.fees.platform, 0n).toString();
    lap("reading");
    await saveTokenMeta(db, helius, classified, log);
    lap("token-meta");
    await save("pricing");

    // ── pricing ───────────────────────────────────────────────────────────
    const mode = await calcModeFor(db, job.userId);
    const lookup = await loadPrices(db, classified, mode);
    lap("pricing");
    await save("calculating");

    // ── write events + legs (replace the user's set) ───────────────────────
    const walletIdByAddress = new Map(userWallets.map((w) => [w.address, w.id]));
    let priced = 0;
    await db.transaction(async (tx) => {
      // Legs first, by user (indexed). Letting the events delete cascade to legs looks each event's legs up
      // without an index on event_id, which timed out for wallets with 100k+ events.
      await tx.delete(eventLegs).where(eq(eventLegs.userId, job.userId));
      await tx.delete(events).where(eq(events.userId, job.userId));
      const rows = classified.map((e) => {
        const p = priceEvent(e, lookup, STABLES, mode.timeZone);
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
    const calc = await calculateUk(db, job.userId, classified, lookup, mode);
    lap("calculating");
    await save("done", { status: "done", finishedAt: new Date() });

    return {
      transactions: classified.length,
      events: classified.length,
      trades: counters.swaps,
      priced,
      unknown: classified.filter((e) => e.kind === "unknown").length,
      timingsMs: timings,
      calc,
    };
  } catch (err) {
    await db
      .update(importJobs)
      .set({ status: "failed", error: err instanceof Error ? err.message.slice(0, 500) : "unknown error", finishedAt: new Date() })
      .where(and(eq(importJobs.id, jobId)))
      .catch(() => undefined); // if the database itself is unreachable, the stale-job reclaim retries it
    throw err;
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Display metadata (ticker, name, icon) for mints we haven't seen, from Helius DAS. Shared across
 * users. Failure is non-fatal: the UI falls back to "Unknown token" and the short mint.
 */
async function saveTokenMeta(db: Db, helius: HeliusClient, classified: { legs: { mint: string; decimals: number }[] }[], log: (m: string) => void) {
  if (!helius.getAssetBatch) return;
  const decimalsByMint = new Map<string, number>();
  for (const e of classified) for (const l of e.legs) decimalsByMint.set(l.mint, l.decimals);
  const all = [...decimalsByMint.keys()].filter((m) => m !== "SOL");
  if (!all.length) return;
  try {
    const known = new Set<string>();
    for (let i = 0; i < all.length; i += 5000) {
      const rows = await db.select({ mint: tokens.mint }).from(tokens).where(inArray(tokens.mint, all.slice(i, i + 5000)));
      for (const r of rows) known.add(r.mint);
    }
    const missing = all.filter((m) => !known.has(m));
    for (let i = 0; i < missing.length; i += 1000) {
      const batch = missing.slice(i, i + 1000);
      const metas = await helius.getAssetBatch(batch);
      const byMint = new Map(metas.map((m) => [m.mint, m]));
      const rows = batch.map((mint) => {
        const m = byMint.get(mint);
        return {
          mint,
          symbol: m?.symbol ?? null,
          name: m?.name ?? null,
          decimals: m?.decimals ?? decimalsByMint.get(mint) ?? 0,
          iconUrl: m?.iconUrl ?? null,
          tokenProgram: m?.tokenProgram ?? null,
          firstSeenAt: new Date(),
        };
      });
      await db.insert(tokens).values(rows).onConflictDoNothing();
    }
    if (missing.length) log(`  token metadata: ${missing.length} new mints`);
  } catch (err) {
    log(`  token metadata skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}
