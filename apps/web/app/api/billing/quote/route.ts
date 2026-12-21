import { z } from "zod";
import { AppError } from "@writeoff/shared";
import { body, ok, requireUser, route } from "@/lib/api";
import { amountDue, createQuote, paidPurchases, settleOpen, unlockedBy, yearContext } from "@/lib/billing";
import { displayAmount, payUrl, type PayToken } from "@/lib/pay/solana";
import { covers, PAID_IDS, PLANS } from "@/lib/plans";

/** Start a payment: price, plan limit and year are all checked here, never taken from the browser. */
const Start = z.object({ year: z.string().regex(/^\d{4}(-\d{2})?$/), plan: z.enum(PAID_IDS), token: z.enum(["SOL", "USDC"]), agreed: z.literal(true) });

export const POST = route(async (req) => {
  const { userId, isAnonymous } = await requireUser(req);
  if (isAnonymous) throw new AppError("UNAUTHENTICATED", "Sign in with your wallet first");
  const { year, plan: id, token } = await body(req, Start);
  const { summary } = await yearContext(userId, year);
  const plan = PLANS.find((p) => p.id === id)!;
  if (!covers(plan, summary.swaps)) throw new AppError("CONFLICT", `${plan.name} doesn't cover this many swaps`);
  // Never offer a second payment while an earlier one is landing.
  await settleOpen(userId);
  const paid = await paidPurchases(userId);
  if (unlockedBy(paid.filter((p) => p.plan === id || p.plan === "unlimited"), year, summary.swaps)) throw new AppError("CONFLICT", "You already have this plan for this year");
  const due = amountDue(plan, paid, year);
  if (due <= 0) throw new AppError("CONFLICT", "You already have a bigger plan for this year");
  const q = await createQuote(userId, year, plan, due, token);
  const p = { token: q.token as PayToken, amountRaw: BigInt(q.amountRaw), recipient: q.recipient, reference: q.reference };
  return ok({ id: q.id, token: q.token, amount: displayAmount(p.amountRaw, p.token), url: payUrl(p, `${plan.name}, ${year.replace("-", "/")}`) });
});
