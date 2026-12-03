/**
 * Plans from the founder brief (§3, PAY-001). One price per tax year; the cheapest plan that
 * covers the year's swap count is recommended. US prices shown for reference only until 15 Mar.
 * Limits raised 2 Dec 2026 (founder decision): Standard 10,000, Trencher 50,000. Data cost stays under $0.06
 * per user at 50,000 swaps (BLUEPRINT §6.7).
 */
export interface Plan {
  id: "free" | "standard" | "trencher" | "unlimited";
  name: string;
  gbp: number | null;
  usd: number | null;
  limit: number | null; // swaps per tax year; null = no limit
  limitLabel: string;
  includes: string[];
}

export const PLANS: Plan[] = [
  { id: "free", name: "Free", gbp: 0, usd: 0, limit: null, limitLabel: "Any wallet, no limit", includes: ["Every gain and loss", "Tax estimate (UK)", "Balance check and token ledgers", "Fees, filters and Fix-it"] },
  { id: "standard", name: "Standard", gbp: 29, usd: 39, limit: 10000, limitLabel: "Up to 10,000 swaps", includes: ["Download your tax report", "Saved to your wallet sign-in"] },
  { id: "trencher", name: "Trencher", gbp: 59, usd: 79, limit: 50000, limitLabel: "Up to 50,000 swaps", includes: ["Everything in Standard", "Accountant pack and share link"] },
  { id: "unlimited", name: "Unlimited", gbp: 99, usd: 129, limit: null, limitLabel: "No limit", includes: ["Everything in Trencher", "Previous years", "Priority support"] },
];

/** Paid plan ids, for ?plan= on checkout. */
export const PAID_IDS = ["standard", "trencher", "unlimited"] as const;
/** Session storage key: the plan picked on the pricing page, applied at checkout. */
export const PLAN_KEY = "writeoff:plan";

export function recommendedPlan(swaps: number): Plan {
  return PLANS.slice(1).find((p) => p.limit === null || swaps <= p.limit)!;
}
