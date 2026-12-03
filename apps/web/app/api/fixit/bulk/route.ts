import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@writeoff/shared";
import type { FixitChoice } from "@writeoff/engine";
import { fixitItems, userOverrides } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueueImport } from "@/lib/queries";

/**
 * Answer many open transfer questions with one choice (a "rule"), then recalculate once. Each item is
 * recorded exactly like a single answer (status + append-only override). Choices that link a wallet are
 * not allowed in bulk: that would add one wallet per counterparty. Unread transactions take only answers every
 * ticked question shares (in practice "Leave it out"), since their buy/sell answers name a token each.
 */
const Bulk = z.object({
  kind: z.enum(["transfer_out", "transfer_in", "unknown_event"]),
  choiceId: z.string().min(1).max(40),
  ids: z.array(z.string().uuid()).max(5000).optional(), // default: every open item of this kind
});

export const POST = route(async (req) => {
  const { userId } = await requireUser(req);
  const { kind, choiceId, ids } = await body(req, Bulk);
  const where = [eq(fixitItems.userId, userId), eq(fixitItems.kind, kind), eq(fixitItems.status, "open")];
  if (ids?.length) where.push(inArray(fixitItems.id, ids));
  const items = await db.select().from(fixitItems).where(and(...where));
  const eligible = items.filter((i) => {
    const c = ((i.payload as { choices?: FixitChoice[] }).choices ?? []).find((x) => x.id === choiceId);
    return c && !c.linkWallet;
  });
  if (!eligible.length) throw new AppError("CONFLICT", "No open questions take that answer");

  const now = new Date();
  await db.transaction(async (tx) => {
    for (let i = 0; i < eligible.length; i += 500) {
      const chunk = eligible.slice(i, i + 500);
      await tx
        .update(fixitItems)
        .set({ status: "answered", answer: { choiceId, by: "user", bulk: true }, answeredAt: now })
        .where(inArray(fixitItems.id, chunk.map((x) => x.id)));
      await tx.insert(userOverrides).values(
        chunk.map((x) => ({ userId, targetType: "fixit" as const, targetId: `${x.kind}:${x.groupKey}`, field: "choice", value: { choiceId, bulk: true }, fixitItemId: x.id })),
      );
    }
  });
  const { jobId } = await enqueueImport(userId);
  return ok({ jobId, answered: eligible.length }, 202);
});
