"use client";
import { Check } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PayPanel } from "@/components/pay-panel";
import { useAppHref } from "@/components/shell";
import { ButtonLink, PageHead, cx } from "@/components/ui";
import { useBilling, useMe, useSummary, useYearParam } from "@/lib/client/hooks";
import { WalletSignIn } from "@/components/wallet-signin";
import { count, yearLabel } from "@/lib/format";
import { PAID_IDS, PLAN_KEY, PLANS, recommendedPlan } from "@/lib/plans";

/** Checkout (UI-CHK): plan picked from the swap count; paid in SOL or USDC from a Solana wallet. */
export default function Checkout() {
  const [yearParam] = useYearParam();
  const { data: s, isLoading } = useSummary(yearParam);
  const year = yearParam || s?.year || "";
  const { data: me } = useMe();
  const swaps = s?.figures?.swaps ?? 0;
  const rec = recommendedPlan(swaps);
  // ?plan= from the pricing page; otherwise the plan remembered from it this session (PLAN_KEY).
  const [pick, setPick] = useQueryState("plan", parseAsStringLiteral(PAID_IDS));
  useEffect(() => {
    if (pick) return;
    const saved = sessionStorage.getItem(PLAN_KEY);
    if (saved && (PAID_IDS as readonly string[]).includes(saved)) void setPick(saved as (typeof PAID_IDS)[number]);
  }, [pick, setPick]);
  // A remembered plan that doesn't cover this year's swaps falls back to the one that does.
  const picked = PLANS.find((p) => p.id === pick && (p.limit === null || swaps <= p.limit));
  const chosen = picked ?? rec;
  const href = useAppHref();
  const { data: bill } = useBilling(year, !!s?.figures);
  const [agreed, setAgreed] = useState(false);
  const router = useRouter();
  const list = chosen.gbp;
  const due = (bill?.due[chosen.id] ?? list * 100) / 100;

  if (isLoading) return <div aria-busy><PageHead title="Get your report" lead="Loading…" /><section className="lc-fill"><div className="h-96 rounded-xl bg-neutral-900" /></section></div>;

  return (
    <>
      <PageHead
        eyebrow={`Tax year ${yearLabel(year)}`}
        title={<>Get your {yearLabel(year)} report</>}
        lead={<>You made <span className="num text-(--lc-main)">{count(swaps)}</span> swaps in {yearLabel(year)}, so {rec.name} covers you. One payment, no per-trade charges.</>}
      />

      <section className="lc-fill">
        <div className="lc-scheme-light rounded-xl bg-neutral-900 px-16 py-16 max-sm:px-6 max-sm:py-6">
          <div className="flex items-start justify-between gap-20 max-md:flex-col max-md:gap-8">
            <h2 className="app-h3 text-pretty">
              <span className="text-white">One price per tax year.</span>{" "}
              <span className="text-stone-400">Pay once from your Solana wallet. No subscription.</span>
            </h2>
            <p className="shrink-0 text-sm text-stone-400">SOL or USDC. Prices are in pounds.</p>
          </div>

          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/15 bg-white/15 sm:grid-cols-3 max-sm:mt-6" role="radiogroup" aria-label="Plan">
            {PLANS.slice(1).map((p) => {
              const fits = p.limit === null || swaps <= p.limit;
              const on = chosen.id === p.id;
              return (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={on}
                  disabled={!fits}
                  onClick={() => void setPick(p.id as (typeof PAID_IDS)[number])}
                  className={cx(
                    "flex flex-col bg-neutral-900 p-6 text-left transition-colors duration-200",
                    on ? "bg-[#1f2a1c] shadow-[inset_0_0_0_1px_#a7e68f]" : "hover:bg-white/[0.03]",
                    !fits && "opacity-40",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="lc-card-tag">
                      <span className="lc-card-tag-mark" style={{ color: on ? "#a7e68f" : "#79716b" }}>✲</span>
                      {p.name}
                    </span>
                    {p.id === rec.id ? <span className="font-mono text-xs text-[#a7e68f]">fits your swaps</span> : null}
                  </span>
                  <span className="mt-6 font-mono text-[42px] font-[350] leading-none tracking-tighter text-white">£{p.gbp}</span>
                  <span className="mt-2 text-sm text-stone-400">{fits ? p.limitLabel : `Up to ${count(p.limit!)}, you have ${count(swaps)}`}</span>
                  <ul className="mt-6 space-y-2 border-t border-white/15 pt-5 text-sm text-stone-300">
                    {p.includes.map((i) => (
                      <li key={i} className="flex items-center gap-2"><Check size={13} className="text-stone-500" aria-hidden />{i}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-lg text-stone-300">
              <span className="text-white">{chosen.name}</span> for {yearLabel(year)}: <span className="num font-mono text-2xl text-white">£{due}</span>
              {due < list ? <span className="ml-2 text-sm text-stone-400">£{list} less what you&apos;ve already paid</span> : null}
            </p>
            {me?.isAnonymous !== false ? (
              <div className="flex flex-col items-end gap-2 max-sm:items-start">
                <WalletSignIn className="lc-btn lc-btn-green" label="Sign in with your wallet to continue" next={href("/app/checkout", { plan: chosen.id })} />
                <span className="text-xs text-stone-400">Your report is saved to the wallet you sign in with.</span>
              </div>
            ) : (
              <div className="flex w-full max-w-[420px] flex-col items-end gap-4 max-sm:items-start">
                {bill?.plan && due <= 0 ? (
                  <ButtonLink href={href("/app/report")} variant="green">Download your report</ButtonLink>
                ) : (
                  <>
                    <label className="flex cursor-pointer items-start gap-3 text-left text-sm text-stone-300">
                      <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#a7e68f]" />
                      <span>
                        I agree to the <Link href="/legal/terms" className="underline underline-offset-4">terms</Link>. I want my report straight away, and understand I lose my 14-day right to cancel once it&apos;s available. Faulty reports are fixed or <Link href="/legal/refunds" className="underline underline-offset-4">refunded</Link>.
                      </span>
                    </label>
                    {bill && !bill.open ? (
                      <p className="text-sm text-stone-300">Payments open soon.</p>
                    ) : (
                      // A new plan or year starts a new payment.
                      <PayPanel key={`${year}:${chosen.id}`} year={year} plan={chosen.id} pounds={`£${due}`} disabled={!bill || !agreed} onPaid={() => router.push(href("/app/report"))} />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
