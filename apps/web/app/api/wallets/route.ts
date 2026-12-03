import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { AppError, parseWalletList } from "@writeoff/shared";
import { wallets } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";

/** ING-001: anonymous previews ≤ 3 wallets, signed-in users ≤ 50. */
const LIMITS = { anonymous: 3, owner: 50 };

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const rows = await db.select().from(wallets).where(eq(wallets.userId, userId)).orderBy(asc(wallets.createdAt));
  return ok({ wallets: rows.map((w) => ({ id: w.id, address: w.address, label: w.label, source: w.source })) });
});

const AddWallets = z.object({ text: z.string().max(20_000) });

export const POST = route(async (req) => {
  const { userId, isAnonymous } = await requireUser(req);
  const { text } = await body(req, AddWallets);
  const { valid, invalid } = parseWalletList(text);
  const existing = await db.select({ address: wallets.address }).from(wallets).where(eq(wallets.userId, userId));
  const known = new Set(existing.map((w) => w.address));
  const fresh = valid.filter((a) => !known.has(a));
  const limit = isAnonymous ? LIMITS.anonymous : LIMITS.owner;
  if (known.size + fresh.length > limit) {
    throw new AppError("WALLET_LIMIT", isAnonymous ? `Without signing in you can check up to ${limit} wallets. Sign in with your wallet to add more.` : `Up to ${limit} wallets per account.`);
  }
  if (fresh.length) await db.insert(wallets).values(fresh.map((address) => ({ userId, address, source: "pasted" as const }))).onConflictDoNothing();
  const rows = await db.select().from(wallets).where(and(eq(wallets.userId, userId)));
  return ok({
    wallets: rows.map((w) => ({ id: w.id, address: w.address, label: w.label, source: w.source })),
    added: fresh.length,
    rejected: invalid.map((address) => ({ address, code: "WALLET_INVALID" })),
  });
});
