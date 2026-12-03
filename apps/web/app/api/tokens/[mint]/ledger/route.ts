import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { disposals, eventLegs, events, wallets } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun, tokenMeta } from "@/lib/queries";

/**
 * Double-entry ledger for one asset: every movement in or out of the user's wallets, oldest first,
 * with the other side of the same transaction (what was paid or received), a running balance and the
 * realised gain on sales. A running balance below zero means history is missing (a wallet or transfer
 * we can't see), the same signal as the "sold more than bought" Fix-it item.
 */
const MAX_ROWS = 5000;

export const GET = route<{ params: Promise<{ mint: string }> }>(async (req, { params }) => {
  const { userId } = await requireUser(req);
  const { mint } = await params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) && mint !== "SOL") throw new AppError("NOT_FOUND", "Token not found");

  const rows = await db
    .select({
      eventId: events.id,
      signature: events.signature,
      blockTime: events.blockTime,
      kind: events.kind,
      walletId: eventLegs.walletId,
      amountRaw: eventLegs.amountRaw,
      decimals: eventLegs.decimals,
      valueGbp: events.valueGbp,
    })
    .from(eventLegs)
    .innerJoin(events, eq(events.id, eventLegs.eventId))
    .where(and(eq(eventLegs.userId, userId), eq(eventLegs.mint, mint)))
    .orderBy(asc(events.blockTime), asc(events.id))
    .limit(MAX_ROWS + 1);
  const truncated = rows.length > MAX_ROWS;
  const page = rows.slice(0, MAX_ROWS);

  const ids = [...new Set(page.map((r) => r.eventId))];
  const other = ids.length
    ? await db
        .select({ eventId: eventLegs.eventId, mint: eventLegs.mint, amountRaw: eventLegs.amountRaw, decimals: eventLegs.decimals })
        .from(eventLegs)
        .where(and(eq(eventLegs.userId, userId), inArray(eventLegs.eventId, ids), ne(eventLegs.mint, mint)))
    : [];
  const run = await currentRun(userId);
  const gains =
    run && page.length
      ? await db
          .select({ signature: disposals.signature, gain: sql<string>`sum(${disposals.gainGbp})::text` })
          .from(disposals)
          .where(and(eq(disposals.calcRunId, run.id), eq(disposals.asset, mint), inArray(disposals.signature, [...new Set(page.map((r) => r.signature))])))
          .groupBy(disposals.signature)
      : [];
  const gainBySig = new Map(gains.map((g) => [g.signature, g.gain]));
  const walletRows = await db.select({ id: wallets.id, address: wallets.address, label: wallets.label }).from(wallets).where(eq(wallets.userId, userId));
  const walletById = new Map(walletRows.map((w) => [w.id, w]));

  let balance = 0n;
  let firstNegative: string | null = null;
  const items = page.map((r) => {
    balance += BigInt(r.amountRaw);
    if (balance < 0n && !firstNegative) firstNegative = r.signature;
    const w = r.walletId ? walletById.get(r.walletId) : undefined;
    return {
      signature: r.signature,
      blockTime: r.blockTime,
      kind: r.kind,
      wallet: w ? { address: w.address, label: w.label } : null,
      amountRaw: r.amountRaw,
      decimals: r.decimals,
      balanceRaw: balance.toString(),
      counter: other.filter((o) => o.eventId === r.eventId).map((o) => ({ mint: o.mint, amountRaw: o.amountRaw, decimals: o.decimals })),
      valueGbp: dec(r.valueGbp),
      gainGbp: dec(gainBySig.get(r.signature) ?? null),
    };
  });

  const tokens = await tokenMeta([...new Set(other.map((o) => o.mint))]);
  return ok({ mint, items, truncated, finalBalanceRaw: balance.toString(), firstNegative, tokens });
});
