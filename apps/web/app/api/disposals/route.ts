import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { disposals } from "@writeoff/db";
import { dec, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { currentRun } from "@/lib/queries";

/** Matched lots for a transaction (US-04 drill-down): every figure traces to its lots and Solscan. */
const Query = z.object({ signature: z.string().min(32).max(100) });

const EXPLAIN: Record<string, string> = {
  same_day: "Same-day rule: matched with what you bought that day.",
  thirty_day: "30-day rule: you bought this back within 30 days, so this sale is matched to that buy, not your average cost.",
  s104: "Pool: matched against the average cost of everything you'd bought before.",
};

export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const { signature } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const run = await currentRun(userId);
  if (!run) return ok({ items: [] });
  const rows = await db
    .select()
    .from(disposals)
    .where(and(eq(disposals.calcRunId, run.id), eq(disposals.userId, userId), eq(disposals.signature, signature)));
  return ok({
    solscan: `https://solscan.io/tx/${signature}`,
    items: rows.map((d) => ({
      asset: d.asset,
      role: d.assetRole,
      day: d.day,
      taxYear: d.taxYear,
      quantityRaw: d.quantityRaw,
      proceedsGbp: dec(d.proceedsGbp),
      costGbp: dec(d.costGbp),
      gainGbp: dec(d.gainGbp),
      shortfallRaw: d.shortfallRaw,
      matches: (d.matches as { rule: string; qty: string; cost: string; acquisitionDay?: string }[]).map((m) => ({
        ...m,
        explain: EXPLAIN[m.rule] ?? "",
      })),
    })),
  });
});
