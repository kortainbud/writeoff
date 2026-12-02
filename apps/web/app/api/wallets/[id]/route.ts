import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@writeoff/shared";
import { wallets } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueueImport } from "@/lib/queries";

type Ctx = { params: Promise<{ id: string }> };
const Label = z.object({ label: z.string().trim().max(40) });

async function own(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError("NOT_FOUND", "Wallet not found");
  const [w] = await db.select().from(wallets).where(and(eq(wallets.id, id), eq(wallets.userId, userId)));
  if (!w) throw new AppError("NOT_FOUND", "Wallet not found");
  return w;
}

export const PATCH = route<Ctx>(async (req, { params }) => {
  const { userId } = await requireUser(req);
  const w = await own(userId, (await params).id);
  const { label } = await body(req, Label);
  await db.update(wallets).set({ label: label || null }).where(eq(wallets.id, w.id));
  return ok({ id: w.id, address: w.address, label: label || null, source: w.source });
});

/** Unlink a wallet; its trades leave the calculation, so recalculate. */
export const DELETE = route<Ctx>(async (req, { params }) => {
  const { userId } = await requireUser(req);
  const w = await own(userId, (await params).id);
  await db.delete(wallets).where(eq(wallets.id, w.id));
  const remaining = await db.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  const job = remaining.length ? await enqueueImport(userId) : null;
  return ok({ jobId: job?.jobId ?? null });
});
