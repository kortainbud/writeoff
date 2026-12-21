import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { AppError, base58Encode, isSolanaAddress } from "@writeoff/shared";
import { createTokenBucket, fetchBinanceSolUsdt, fetchBoeUsdPerGbp, fetchCoinbaseSolUsd } from "@writeoff/chain";
import { fxRatesDaily, paymentQuotes, purchases, yearSummaries } from "@writeoff/db";
import { db } from "./db";
import { rpc } from "./helius";
import { buildTransfer, pays, tokenAmount, USDC, type ChainTx, type Payment, type PayToken } from "./pay/solana";
import { covers, PLANS, type Plan } from "./plans";
import { currentRun } from "./queries";

/**
 * Payments in SOL or USDC, priced in pounds. The buyer signs one plain transfer to SOLANA_PAY_RECIPIENT (a public
 * address; no key for it exists on our servers) and we unlock the report once the chain shows it finalised.
 * Off until SOLANA_PAY_RECIPIENT is set.
 */
const payTo = () => {
  const a = process.env.SOLANA_PAY_RECIPIENT?.trim();
  return a && isSolanaAddress(a) ? a : null;
};
export const paymentsOpen = () => payTo() !== null;

/** A payment counts if it was made within a day of its quote; we keep looking for it for 30 days. */
const PAY_WITHIN_S = 24 * 3600;
const LOOK_FOR_MS = 30 * 24 * 3600_000;
const QUOTES_PER_HOUR = 40;

type Quote = typeof paymentQuotes.$inferSelect;
const asPayment = (q: Quote): Payment => ({ token: q.token as PayToken, amountRaw: BigInt(q.amountRaw), recipient: q.recipient, reference: q.reference });

export interface YearContext {
  run: NonNullable<Awaited<ReturnType<typeof currentRun>>>;
  summary: typeof yearSummaries.$inferSelect;
}

/** The user's current figures for a year, or a clear error if there is nothing to report on. */
export async function yearContext(userId: string, year: string): Promise<YearContext> {
  const run = await currentRun(userId);
  const [summary] = run ? await db.select().from(yearSummaries).where(and(eq(yearSummaries.calcRunId, run.id), eq(yearSummaries.taxYear, year))) : [];
  if (!run || !summary) throw new AppError("NOT_FOUND", "There are no trades in that year");
  return { run, summary };
}

export async function paidPurchases(userId: string) {
  return db.select().from(purchases).where(and(eq(purchases.userId, userId), eq(purchases.status, "paid")));
}

/**
 * The plan that unlocks a year's report, if any. Plans cover one year, up to their swap limit; Unlimited also
 * covers earlier years.
 */
export function unlockedBy(rows: { taxYear: string; plan: string }[], year: string, swaps: number): Plan | null {
  for (const r of rows) {
    const plan = PLANS.find((p) => p.id === r.plan);
    if (!plan || !covers(plan, swaps)) continue;
    if (r.taxYear === year || (plan.id === "unlimited" && year.slice(0, 4) < r.taxYear.slice(0, 4))) return plan;
  }
  return null;
}

/** What is left to pay for a plan, in pence: an upgrade costs the difference. */
export function amountDue(plan: Plan, rows: { taxYear: string; amountMinor: number }[], year: string): number {
  const paid = rows.filter((r) => r.taxYear === year).reduce((a, r) => a + r.amountMinor, 0);
  return Math.max(0, plan.gbp * 100 - paid);
}

// Live prices, shared for a short time between requests.
const limiter = createTokenBucket(5);
const cache = new Map<string, { at: number; value: Promise<string> }>();
function cached(key: string, ms: number, load: () => Promise<string>): Promise<string> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}
const solUsd = () =>
  cached("sol", 30_000, async () => {
    const now = Math.floor(Date.now() / 1000);
    for (const get of [fetchCoinbaseSolUsd, fetchBinanceSolUsdt]) {
      const rows = await get(now - 600, { limiter }).catch(() => []);
      const last = rows.reduce<(typeof rows)[number] | null>((a, r) => (!a || r.minute > a.minute ? r : a), null);
      if (last && last.minute > now - 600) return last.close;
    }
    throw new AppError("PRICE_GAP", "The SOL price isn't available right now. Pay in USDC, or try again in a minute.");
  });
const usdPerGbp = () =>
  cached("gbp", 3600_000, async () => {
    const from = new Date(Date.now() - 12 * 86_400_000);
    const live = await fetchBoeUsdPerGbp(from, new Date(), { limiter }).catch(() => []);
    const last = live.sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.usdPerGbp;
    if (last) return last;
    const [saved] = await db
      .select({ rate: fxRatesDaily.rate })
      .from(fxRatesDaily)
      .where(and(eq(fxRatesDaily.pair, "USDGBP"), gte(fxRatesDaily.date, from.toISOString().slice(0, 10)), lte(fxRatesDaily.date, new Date().toISOString().slice(0, 10))))
      .orderBy(desc(fxRatesDaily.date))
      .limit(1);
    if (!saved) throw new AppError("PRICE_GAP", "The exchange rate isn't available right now. Try again in a minute.");
    return saved.rate;
  });

interface TokenAccounts {
  value: { pubkey: string; account: { data: { parsed: { info: { state: string; tokenAmount: { amount: string } } } } } }[];
}
async function usdcAccounts(owner: string) {
  const r = await rpc<TokenAccounts>("getTokenAccountsByOwner", [owner, { mint: USDC }, { encoding: "jsonParsed", commitment: "confirmed" }]);
  return r.value.filter((a) => a.account.data.parsed.info.state !== "frozen").map((a) => ({ address: a.pubkey, amount: BigInt(a.account.data.parsed.info.tokenAmount.amount) })).sort((a, b) => (a.amount < b.amount ? 1 : -1));
}

export async function createQuote(userId: string, year: string, plan: Plan, due: number, token: PayToken): Promise<Quote> {
  const recipient = payTo();
  if (!recipient) throw new AppError("CONFLICT", "Payments aren't open yet");
  const [recent] = await db.select({ n: sql<number>`count(*)::int` }).from(paymentQuotes).where(and(eq(paymentQuotes.userId, userId), gte(paymentQuotes.createdAt, new Date(Date.now() - 3600_000))));
  if ((recent?.n ?? 0) >= QUOTES_PER_HOUR) throw new AppError("RATE_LIMITED", "Too many tries. Wait a few minutes and try again.");
  // A wallet app can't send USDC to a wallet that has never held it.
  if (token === "USDC" && !(await usdcAccounts(recipient)).length) throw new AppError("CONFLICT", "USDC isn't available right now. Pay in SOL instead.");
  const [fx, sol] = await Promise.all([usdPerGbp(), token === "SOL" ? solUsd() : undefined]);
  const [q] = await db
    .insert(paymentQuotes)
    .values({
      userId,
      taxYear: year,
      plan: plan.id,
      amountMinor: due,
      currency: "gbp",
      token,
      amountRaw: tokenAmount(due, fx, token, sol).toString(),
      recipient,
      reference: base58Encode(randomBytes(32)),
    })
    .returning();
  return q!;
}

export async function ownQuote(userId: string, id: string): Promise<Quote> {
  const [q] = await db.select().from(paymentQuotes).where(and(eq(paymentQuotes.id, id), eq(paymentQuotes.userId, userId)));
  if (!q) throw new AppError("NOT_FOUND", "Payment not found");
  return q;
}

/** The unsigned transfer for the buyer's browser wallet, after checking the wallet can afford it. */
export async function transferFor(q: Quote, payer: string): Promise<Uint8Array> {
  if (payer === q.recipient) throw new AppError("CONFLICT", "Pay from a different wallet");
  const p = asPayment(q);
  const [{ value: latest }, { value: lamports }] = await Promise.all([
    rpc<{ value: { blockhash: string } }>("getLatestBlockhash", [{ commitment: "confirmed" }]),
    rpc<{ value: number }>("getBalance", [payer, { commitment: "confirmed" }]),
  ]);
  const spare = 1_000_000n; // 0.001 SOL for the network fee
  if (BigInt(lamports) < (p.token === "SOL" ? p.amountRaw : 0n) + spare) throw new AppError("CONFLICT", p.token === "SOL" ? "That wallet doesn't have enough SOL. Try another wallet, or pay in USDC." : "That wallet needs a little SOL for the network fee.");
  if (p.token === "SOL") return buildTransfer(p, payer, latest.blockhash);
  const [[source], [destination]] = await Promise.all([usdcAccounts(payer), usdcAccounts(q.recipient)]);
  if (!source || source.amount < p.amountRaw) throw new AppError("CONFLICT", "That wallet doesn't have enough USDC. Try another wallet, or pay in SOL.");
  if (!destination) throw new AppError("CONFLICT", "USDC isn't available right now. Pay in SOL instead.");
  return buildTransfer(p, payer, latest.blockhash, { source: source.address, destination: destination.address });
}

/** Look for a quote's payment on the chain and record it once. Safe to call as often as needed. */
export async function settle(q: Quote): Promise<boolean> {
  const recorded = async () => (await db.select({ id: purchases.id }).from(purchases).where(eq(purchases.paymentRef, q.id)).limit(1)).length > 0;
  if (await recorded()) return true;
  const sigs = await rpc<{ signature: string; err: unknown }[]>("getSignaturesForAddress", [q.reference, { limit: 10, commitment: "finalized" }]);
  for (const s of sigs) {
    if (s.err) continue;
    const tx = await rpc<ChainTx | null>("getTransaction", [s.signature, { commitment: "finalized", encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }]);
    if (!pays(tx, asPayment(q))) continue;
    if (tx!.blockTime !== null && tx!.blockTime > q.createdAt.getTime() / 1000 + PAY_WITHIN_S) continue;
    // One transaction pays for one plan: its signature is unique in purchases.
    await db
      .insert(purchases)
      .values({ userId: q.userId, taxYear: q.taxYear, plan: q.plan, amountMinor: q.amountMinor, currency: q.currency, provider: `solana:${q.token.toLowerCase()}`, providerRef: s.signature, paymentRef: q.id })
      .onConflictDoNothing({ target: purchases.providerRef });
    if (await recorded()) return true;
  }
  return false;
}

/** Pick up payments the buyer made and then closed the page on. Never blocks the page if Solana is slow to answer. */
export async function settleOpen(userId: string): Promise<void> {
  const open = await db
    .select()
    .from(paymentQuotes)
    .where(and(eq(paymentQuotes.userId, userId), gte(paymentQuotes.createdAt, new Date(Date.now() - LOOK_FOR_MS)), sql`not exists (select 1 from ${purchases} where ${purchases.paymentRef} = ${paymentQuotes.id}::text)`))
    .orderBy(desc(paymentQuotes.createdAt))
    .limit(10);
  await Promise.all(open.map((q) => settle(q).catch((e) => console.error(JSON.stringify({ settle: q.id, error: e instanceof Error ? e.message : String(e) })))));
}
