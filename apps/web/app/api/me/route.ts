import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@writeoff/shared";
import { fixitItems, users, wallets } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { activeJob, enqueueImport } from "@/lib/queries";
import { supabaseServer } from "@/lib/supabase/server";

/** Profile and settings (BLUEPRINT §10.2 GET/PATCH/DELETE /api/me, UI-SET, SET-DEL-001). */
export const GET = route(async (req) => {
  const { userId, isAnonymous } = await requireUser(req);
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const ws = await db.select().from(wallets).where(eq(wallets.userId, userId)).orderBy(asc(wallets.createdAt));
  const [open] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(fixitItems)
    .where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, "open")));
  return ok({
    isAnonymous,
    country: u?.country ?? "UK",
    bfLossesGbp: u?.bfLossesGbp ?? null,
    wallets: ws.map((w) => ({ id: w.id, address: w.address, label: w.label, source: w.source })),
    fixitOpen: open?.n ?? 0,
    activeJob: await activeJob(userId),
  });
});

const Patch = z.object({
  country: z.enum(["UK", "US"]).optional(),
  // Brought-forward losses (£, whole or 2dp). Empty string clears it.
  bfLossesGbp: z.union([z.literal(""), z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)]).optional(),
});

export const PATCH = route(async (req) => {
  const { userId } = await requireUser(req);
  const p = await body(req, Patch);
  if (p.country === "US") throw new AppError("CONFLICT", "The US version opens on 15 March.");
  const set: Partial<typeof users.$inferInsert> = {};
  if (p.country) set.country = p.country;
  if (p.bfLossesGbp !== undefined) set.bfLossesGbp = p.bfLossesGbp === "" ? null : p.bfLossesGbp;
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, userId));
  // Brought-forward losses change the estimate: recalculate.
  const recalc = p.bfLossesGbp !== undefined ? await enqueueImport(userId) : null;
  return ok({ ok: true, jobId: recalc?.jobId ?? null });
});

const Delete = z.object({ confirm: z.literal("delete") });

/** Deletes every row the user owns (all user tables cascade from users) and ends the session. */
export const DELETE = route(async (req) => {
  const { userId } = await requireUser(req);
  await body(req, Delete);
  await db.delete(users).where(eq(users.id, userId));
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  return ok({ deleted: true }, 202);
});
