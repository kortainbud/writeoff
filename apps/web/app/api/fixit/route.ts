import { and, eq, sql } from "drizzle-orm";
import { fixitItems } from "@writeoff/db";
import { ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { tokenMeta } from "@/lib/queries";

/** Fix-it queue (UI-FIX). Open items first, biggest groups first. */
export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const status = new URL(req.url).searchParams.get("status") ?? "open";
  const rows = await db
    .select()
    .from(fixitItems)
    .where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, status === "answered" ? "answered" : status === "defaulted" ? "defaulted" : "open")))
    .orderBy(sql`(${fixitItems.payload}->>'count')::int desc`, fixitItems.groupKey);
  const counts = await db
    .select({ status: fixitItems.status, n: sql<number>`count(*)::int` })
    .from(fixitItems)
    .where(eq(fixitItems.userId, userId))
    .groupBy(fixitItems.status);
  const mints = rows.flatMap((i) => [
    ...Object.keys((i.payload as { amounts?: Record<string, string> }).amounts ?? {}),
    ...(i.kind === "sold_more_than_bought" ? [i.groupKey] : []),
  ]);
  return ok({
    tokens: await tokenMeta(mints),
    items: rows.map((i) => ({ id: i.id, kind: i.kind, groupKey: i.groupKey, status: i.status, payload: i.payload, answer: i.answer })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c.n])),
  });
});
