"use client";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PLAN_KEY, PLANS, recommendedPlan, type Plan } from "@/lib/plans";

/**
 * Pricing hero and plan cards, sharing one swap-count slider: move it and the plan that covers that
 * many swaps is highlighted. Trencher is the featured plan. Paid buttons remember the choice for this
 * session (PLAN_KEY) so checkout opens on it, even after the wallet check in between.
 */
const STEPS = [100, 500, 1_000, 2_500, 5_000, 10_000, 20_000, 35_000, 50_000, 75_000, 100_000];
const FEATURED: Plan["id"] = "trencher";

export function PricingPlans({ currency }: { currency: "gbp" | "usd" }) {
  const [step, setStep] = useState(5); // 10,000 swaps
  const swaps = STEPS[step]!;
  const fit = recommendedPlan(swaps);
  const price = (p: Plan) => (currency === "gbp" ? `£${p.gbp}` : `$${p.usd}`);
  const swapsLabel = `${swaps.toLocaleString("en-GB")}${step === STEPS.length - 1 ? "+" : ""}`;

  return (
    <>
      <section className="lc-fill">
        <div className="lc-scheme-light relative overflow-hidden rounded-xl bg-[#0b1d0b]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }}
          />
          <div className="relative grid items-center gap-10 px-12 py-14 max-sm:px-5 max-sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <span className="inline-flex rounded-lg border border-white/30 px-3 py-1 font-mono text-sm text-stone-200">pricing</span>
              <h1 className="mt-6 max-w-[16ch] font-mono text-[clamp(2rem,1.5rem+2.4vw,3.25rem)] font-[350] leading-[1.05] tracking-tighter text-white">
                Free to check. <span className="text-[#a7e68f]">One price</span> for the report.
              </h1>
              <p className="mt-6 max-w-[46ch] text-xl leading-snug text-stone-200 max-sm:text-lg">
                Every gain, loss and figure is free for any wallet. Pay once per tax year to download the report, by card or in USDC or SOL.
              </p>
            </div>

            {/* Swap slider */}
            <div className="rounded-xl border border-white/12 bg-[#141210] p-6 shadow-2xl max-sm:p-5">
              <label htmlFor="swaps" className="font-mono text-[11px] uppercase tracking-[.08em] text-stone-400">
                How many swaps did you make this tax year?
              </label>
              <p className="mt-3 font-pixel text-[44px] leading-none text-white" aria-hidden>
                {swapsLabel}
              </p>
              <input
                id="swaps"
                type="range"
                min={0}
                max={STEPS.length - 1}
                step={1}
                value={step}
                onChange={(e) => setStep(Number(e.target.value))}
                aria-valuetext={`${swapsLabel} swaps`}
                className="mt-5 w-full accent-[#a7e68f]"
              />
              <div className="mt-1 flex justify-between font-mono text-[11px] text-stone-500" aria-hidden>
                <span>100</span>
                <span>10k</span>
                <span>50k</span>
                <span>100k+</span>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5" aria-live="polite">
                <p className="text-[15px] text-stone-300">
                  <span className="font-semibold text-white">{fit.name}</span> covers you:{" "}
                  <span className="font-mono text-white">{price(fit)}</span> for the year.
                </p>
                <PlanButton plan={fit} green />
              </div>
              <p className="mt-3 text-[12.5px] text-stone-500">Not sure? Check your wallet free and we&apos;ll count them for you.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="lc-fill">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:items-stretch">
          {PLANS.map((p) => {
            const featured = p.id === FEATURED;
            const fits = p.id !== "free" && p.id === fit.id;
            return (
              <div
                key={p.id}
                className={[
                  "relative flex flex-col rounded-xl p-6 transition-shadow duration-200",
                  featured ? "bg-[#14240f] ring-2 ring-[#a7e68f] lg:-my-2 lg:py-8" : "bg-[#1c1917] ring-1 ring-(--lc-line)",
                  fits && !featured ? "ring-2 ring-white/60" : "",
                ].join(" ")}
              >
                {featured ? (
                  <span className="absolute -top-3 left-6 rounded-md bg-[#a7e68f] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[.06em] text-[#0b1d0b]">
                    Most popular
                  </span>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <span className="lc-card-tag">
                    <span className="lc-card-tag-mark" style={{ color: featured ? "#a7e68f" : "#79716b" }}>✲</span>
                    {p.name}
                  </span>
                  {fits ? <span className="font-mono text-[11.5px] text-[#a7e68f]">fits {swapsLabel} swaps</span> : null}
                </div>
                <p className="mt-6 font-mono text-[44px] font-[350] leading-none tracking-tighter text-(--lc-main)">
                  {price(p)}
                  {p.id !== "free" ? <span className="ml-1.5 text-base tracking-normal text-(--lc-muted)">/ tax year</span> : null}
                </p>
                <p className="mt-2 text-sm text-(--lc-muted)">{p.limitLabel}</p>
                <ul className="mt-6 flex-1 space-y-2.5 border-t border-(--lc-line) pt-5 text-sm text-(--lc-subtle)">
                  {p.includes.map((i) => (
                    <li key={i} className="flex gap-2.5">
                      <Check size={15} className={`mt-0.5 shrink-0 ${featured ? "text-[#a7e68f]" : "text-stone-500"}`} aria-hidden />
                      {i}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <PlanButton plan={p} green={featured} full />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function PlanButton({ plan, green, full }: { plan: Plan; green?: boolean; full?: boolean }) {
  const free = plan.id === "free";
  return (
    <Link
      href={free ? "/app/start" : `/app/checkout?plan=${plan.id}`}
      onClick={() => {
        if (!free) sessionStorage.setItem(PLAN_KEY, plan.id);
      }}
      className={`lc-btn ${green ? "lc-btn-green" : free ? "lc-btn-outline" : "lc-btn-primary"} ${full ? "w-full" : ""} py-3 text-[15px]`}
    >
      {free ? "Check a wallet free" : `Get ${plan.name}`} <ArrowRight size={16} aria-hidden />
    </Link>
  );
}
