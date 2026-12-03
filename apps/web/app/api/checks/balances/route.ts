import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { eventLegs, importJobs, wallets } from "@writeoff/db";
import { ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { onChainTokenBalances } from "@/lib/helius";
import { tokenMeta } from "@/lib/queries";

/**
 * Balance verification: for every wallet and token, the balance our imported history adds up to
 * versus what the wallet holds on-chain right now. A mismatch means missing history (or trades after
 * the last import). SOL is left out: its history excludes fees and rent by design, so it never adds
 * up to the on-chain balance.
 */
const MAX_WALLETS = 10;

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const userWallets = (await db.select({ id: wallets.id, address: wallets.address, label: wallets.label }).from(wallets).where(eq(wallets.userId, userId))).slice(0, MAX_WALLETS);
  const [computed, [lastImport]] = await Promise.all([
    db
      .select({ walletId: eventLegs.walletId, mint: eventLegs.mint, raw: sql<string>`sum(${eventLegs.amountRaw})::text`, decimals: sql<number>`max(${eventLegs.decimals})::int` })
      .from(eventLegs)
      .where(and(eq(eventLegs.userId, userId), isNotNull(eventLegs.walletId), sql`${eventLegs.mint} <> 'SOL'`))
      .groupBy(eventLegs.walletId, eventLegs.mint),
    db.select({ at: importJobs.finishedAt }).from(importJobs).where(and(eq(importJobs.userId, userId), eq(importJobs.status, "done"))).orderBy(desc(importJobs.finishedAt)).limit(1),
  ]);

  const rows: { wallet: { address: string; label: string | null }; mint: string; decimals: number; calculatedRaw: string; onChainRaw: string; differenceRaw: string }[] = [];
  let checked = 0;
  for (const w of userWallets) {
    const chain = await onChainTokenBalances(w.address);
    const ours = new Map(computed.filter((c) => c.walletId === w.id).map((c) => [c.mint, { raw: BigInt(c.raw), decimals: c.decimals }]));
    for (const mint of new Set([...ours.keys(), ...chain.keys()])) {
      const a = ours.get(mint)?.raw ?? 0n;
      const b = chain.get(mint)?.raw ?? 0n;
      if (a === 0n && b === 0n) continue;
      checked++;
      if (a !== b) {
        rows.push({
          wallet: { address: w.address, label: w.label },
          mint,
          decimals: ours.get(mint)?.decimals ?? chain.get(mint)?.decimals ?? 0,
          calculatedRaw: a.toString(),
          onChainRaw: b.toString(),
          differenceRaw: (b - a).toString(),
        });
      }
    }
  }
  const meta = await tokenMeta([...new Set(rows.map((r) => r.mint))]);
  return ok({
    checkedAt: new Date().toISOString(),
    lastImportAt: lastImport?.at ?? null,
    walletsChecked: userWallets.length,
    tokensChecked: checked,
    mismatches: rows,
    tokens: meta,
  });
});
