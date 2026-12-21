import { z } from "zod";
import { ok, requireUser, route } from "@/lib/api";
import { amountDue, paidPurchases, paymentsOpen, settleOpen, unlockedBy, yearContext } from "@/lib/billing";
import { PLANS } from "@/lib/plans";

/** Whether this year's report is unlocked, and what each plan would cost now (pence). */
export const GET = route(async (req) => {
  const { userId } = await requireUser(req);
  const { year } = z.object({ year: z.string().regex(/^\d{4}(-\d{2})?$/) }).parse(Object.fromEntries(new URL(req.url).searchParams));
  await settleOpen(userId);
  const [{ summary }, rows] = await Promise.all([yearContext(userId, year), paidPurchases(userId)]);
  return ok({
    open: paymentsOpen(),
    plan: unlockedBy(rows, year, summary.swaps)?.id ?? null,
    due: Object.fromEntries(PLANS.slice(1).map((p) => [p.id, amountDue(p, rows, year)])),
  });
});
