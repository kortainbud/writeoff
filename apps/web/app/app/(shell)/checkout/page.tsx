"use client";
import { Check } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { Button, PageHead, Segmented, cx } from "@/components/ui";
import { useMe, useSummary, useYearParam } from "@/lib/client/hooks";
import { WalletSignIn } from "@/components/wallet-signin";
import { count, yearLabel } from "@/lib/format";
import { PAID_IDS, PLAN_KEY, PLANS, recommendedPlan } from "@/lib/plans";

/** Checkout (UI-CHK): plan picked from the swap count; card or USDC/SOL. Payments aren't wired yet. */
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
  const [method, setMethod] = useState<"card" | "crypto">("card");

  if (isLoading) return <div aria-busy><PageHead title="Get your report" lead="Loading…" /><section className="lc-fill"><div className="h-96 rounded-xl bg-neutral-900" /></section></div>;

  return (
    <>
      <PageHead
        eyebrow={`Tax year ${yearLabel(year)}`}
        title={<>Get your {yearLabel(year)} report</>}
        lead={<>You made <span className="num text-(--lc-main)">{count(swaps)}</span> swaps in {yearLabel(year)}, so {rec.name} covers you. One payment, no per-trade charges.</>}
      />

      <section className="lc-fill">
        <div className="lc-scheme-light overflow-hidden rounded-xl bg-neutral-900 px-16 py-16 max-sm:px-6 max-sm:py-6">
          <div className="flex items-start justify-between gap-20 max-md:flex-col max-md:gap-8">
            <h2 className="lc-h4 text-pretty">
              <span className="text-white">One price per tax year.</span>{" "}
              <span className="text-stone-400">Pay by card, or in USDC or SOL with no card fees.</span>
            </h2>
            <div className="flex shrink-0 flex-col items-end gap-3 max-md:items-start">
              <Segmented label="Pay with" value={method} onChange={setMethod} options={[{ value: "card", label: "Card" }, { value: "crypto", label: "USDC or SOL" }]} />
              <p className="text-right text-sm text-stone-400 max-md:text-left">{method === "crypto" ? "Pay from any Solana wallet." : "Card payments go through Stripe."}</p>
            </div>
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
                  <span className="mt-6 font-mono text-[42px] font-[350] leading-none tracking-tighter text-white">{s?.mode === "pnl" ? `$${p.usd}` : `£${p.gbp}`}</span>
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

          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-lg text-stone-300">
              <span className="text-white">{chosen.name}</span> for {yearLabel(year)}: <span className="num font-mono text-2xl text-white">{s?.mode === "pnl" ? `$${chosen.usd}` : `£${chosen.gbp}`}</span>
            </p>
            {me?.isAnonymous !== false ? (
              <div className="flex flex-col items-end gap-2 max-sm:items-start">
                <WalletSignIn className="lc-btn lc-btn-green" label="Sign in with your wallet to continue" />
                <span className="text-xs text-stone-400">Reports are only made for wallets you sign in with.</span>
              </div>
            ) : (
              <Button variant="green" size="lg" disabled>Payments open before launch</Button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
