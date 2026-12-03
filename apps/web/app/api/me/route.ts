import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { modeFor } from "@writeoff/shared";
import { eventLegs, fixitItems, users, wallets } from "@writeoff/db";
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
    countryCode: u?.countryCode ?? (u?.country === "US" ? "US" : "GB"),
    currency: modeFor(u?.country, u?.displayCurrency).currency,
    mode: modeFor(u?.country, u?.displayCurrency).method === "uk" ? "uk" : "pnl",
    bfLossesGbp: u?.bfLossesGbp ?? null,
    wallets: ws.map((w) => ({ id: w.id, address: w.address, label: w.label, source: w.source })),
    fixitOpen: open?.n ?? 0,
    activeJob: await activeJob(userId),
  });
});

const Patch = z.object({
  /** ISO 3166-1 alpha-2. GB → UK rules; anything else → gains-and-losses mode (US rules from 15 March). */
  countryCode: z.string().regex(/^[A-Z]{2}$/).optional(),
  /** ISO 4217; used when the ECB publishes it, otherwise figures are in USD. */
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  // Brought-forward losses (£, whole or 2dp). Empty string clears it.
  bfLossesGbp: z.union([z.literal(""), z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)]).optional(),
});

export const PATCH = route(async (req) => {
  const { userId } = await requireUser(req);
  const p = await body(req, Patch);
  const set: Partial<typeof users.$inferInsert> = {};
  const [before] = await db.select().from(users).where(eq(users.id, userId));
  if (p.countryCode) {
    set.countryCode = p.countryCode;
    set.country = p.countryCode === "GB" ? "UK" : p.countryCode === "US" ? "US" : "INTL";
    set.displayCurrency = p.countryCode === "GB" ? "GBP" : (p.currency ?? "USD");
  }
  if (p.bfLossesGbp !== undefined) set.bfLossesGbp = p.bfLossesGbp === "" ? null : p.bfLossesGbp;
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, userId));
  // Brought-forward losses change the estimate, and a new country changes the method or currency:
  // recalculate when anything that feeds the calculation changed and the user has wallets.
  const modeChanged =
    !!p.countryCode && JSON.stringify(modeFor(before?.country, before?.displayCurrency)) !== JSON.stringify(modeFor(set.country, set.displayCurrency));
  const hasWallets = (await db.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, userId)).limit(1)).length > 0;
  const recalc = (p.bfLossesGbp !== undefined || modeChanged) && hasWallets ? await enqueueImport(userId) : null;
  return ok({ ok: true, jobId: recalc?.jobId ?? null });
});

const Delete = z.object({ confirm: z.literal("delete") });

/** Deletes every row the user owns (all user tables cascade from users) and ends the session. */
export const DELETE = route(async (req) => {
  const { userId } = await requireUser(req);
  await body(req, Delete);
  // Legs first by user (indexed): cascading them through events has no event_id index and times out
  // for heavy wallets. Everything else cascades from users.
  await db.transaction(async (tx) => {
    await tx.delete(eventLegs).where(eq(eventLegs.userId, userId));
    await tx.delete(users).where(eq(users.id, userId));
  });
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  return ok({ deleted: true }, 202);
});
