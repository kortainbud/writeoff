/**
 * Answering a fix-it item (BLUEPRINT UI-FIX, US-02): record the answer, keep an append-only
 * override, then either queue an import of a newly linked wallet or recalculate.
 */
import { and, eq } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import type { FixitChoice } from "@writeoff/engine";
import type { RawPageStore } from "@writeoff/chain";
import { fixitItems, userOverrides, wallets, type createDb } from "@writeoff/db";
import { calculateUk, type CalcResult } from "./calculate";
import { calcModeFor } from "./mode";
import { loadClassified, loadPrices } from "./load";

type Db = ReturnType<typeof createDb>["db"];

export type AnswerOutcome = { kind: "recalculated"; calc: CalcResult } | { kind: "wallet_linked"; address: string };

export async function answerFixit(
  deps: { db: Db; store: RawPageStore },
  userId: string,
  itemId: string,
  choiceId: string,
): Promise<AnswerOutcome> {
  const { db, store } = deps;
  const [item] = await db.select().from(fixitItems).where(and(eq(fixitItems.id, itemId), eq(fixitItems.userId, userId)));
  if (!item) throw new AppError("NOT_FOUND", "fix-it item not found");
  const payload = item.payload as { choices?: FixitChoice[]; counterparty?: string };
  const choice = (payload.choices ?? []).find((c) => c.id === choiceId);
  if (!choice) throw new AppError("CONFLICT", `"${choiceId}" is not an answer to this question`);

  await db.transaction(async (tx) => {
    await tx
      .update(fixitItems)
      .set({ status: "answered", answer: { choiceId, by: "user" }, answeredAt: new Date() })
      .where(eq(fixitItems.id, item.id));
    await tx.insert(userOverrides).values({
      userId,
      targetType: "fixit",
      targetId: `${item.kind}:${item.groupKey}`,
      field: "choice",
      value: { choiceId },
      fixitItemId: item.id,
    });
    if (choice.linkWallet && payload.counterparty) {
      await tx.insert(wallets).values({ userId, address: payload.counterparty, source: "suggestion" }).onConflictDoNothing();
    }
  });

  if (choice.linkWallet && payload.counterparty) {
    // The caller queues an import for the new wallet; its history changes every calculation.
    return { kind: "wallet_linked", address: payload.counterparty };
  }
  const { events } = await loadClassified(db, store, userId);
  const mode = await calcModeFor(db, userId);
  const prices = await loadPrices(db, events, mode);
  return { kind: "recalculated", calc: await calculateUk(db, userId, events, prices, mode) };
}
