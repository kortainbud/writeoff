import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@writeoff/shared";
import type { FixitChoice } from "@writeoff/engine";
import { fixitItems, userOverrides, wallets } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueueImport } from "@/lib/queries";

/**
 * Answer a fix-it item: record it (append-only override), link a wallet if that was the answer,
 * then queue a refresh so the worker recalculates (BLUEPRINT UI-FIX, NFR-PERF-3).
 */
const Answer = z.object({ choiceId: z.string().min(1).max(40) });

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { userId, isAnonymous } = await requireUser(req);
  const { id } = await params;
  const { choiceId } = await body(req, Answer);
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError("NOT_FOUND", "Question not found");
  const [item] = await db.select().from(fixitItems).where(and(eq(fixitItems.id, id), eq(fixitItems.userId, userId)));
  if (!item) throw new AppError("NOT_FOUND", "Question not found");
  const payload = item.payload as { choices?: FixitChoice[]; counterparty?: string };
  const choice = (payload.choices ?? []).find((c) => c.id === choiceId);
  if (!choice) throw new AppError("CONFLICT", "That isn't one of the answers to this question");

  let linked: string | null = null;
  await db.transaction(async (tx) => {
    await tx.update(fixitItems).set({ status: "answered", answer: { choiceId, by: "user" }, answeredAt: new Date() }).where(eq(fixitItems.id, item.id));
    await tx.insert(userOverrides).values({ userId, targetType: "fixit", targetId: `${item.kind}:${item.groupKey}`, field: "choice", value: { choiceId }, fixitItemId: item.id });
    if (choice.linkWallet && payload.counterparty) {
      if (isAnonymous) {
        const existing = await tx.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, userId));
        if (existing.length >= 3) throw new AppError("WALLET_LIMIT", "Without signing in you can check up to 3 wallets. Sign in with your wallet to link more.");
      }
      await tx.insert(wallets).values({ userId, address: payload.counterparty, source: "suggestion" }).onConflictDoNothing();
      linked = payload.counterparty;
    }
  });
  const { jobId } = await enqueueImport(userId);
  return ok({ jobId, linkedWallet: linked }, 202);
});
