import type { Metadata } from "next";
import { headers } from "next/headers";
import { localeFor } from "@/lib/locale";
import { PLANS } from "@/lib/plans";
import { Closing, Hero } from "../blocks";

export const metadata: Metadata = { title: "Pricing", description: "One flat price per tax year, however many swaps. Checking any wallet is free." };

export default async function Pricing({ searchParams }: { searchParams: Promise<{ cc?: string }> }) {
  const loc = localeFor((await searchParams).cc ?? (await headers()).get("x-vercel-ip-country"));
  const price = (p: (typeof PLANS)[number]) => (loc.priceIn === "gbp" ? `£${p.gbp}` : `$${p.usd}`);
  return (
    <>
      <Hero
        tag="pricing"
        title="One price per tax year, however many swaps."
        lead="Checking any wallet is free: every gain, loss and figure. Sign in with your wallet to save it, and pay once for the year's report, by card or in USDC or SOL."
        cta={false}
      />
      <section className="lc-fill">
        <div className="grid gap-px overflow-hidden rounded-xl border border-(--lc-line) bg-(--lc-line) sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className="flex flex-col bg-[#1c1917] p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="lc-card-tag">
                  <span className="lc-card-tag-mark" style={{ color: p.id === "trencher" ? "#a7e68f" : "#79716b" }}>✲</span>
                  {p.name}
                </span>
                {p.id === "trencher" ? <span className="font-mono text-xs text-[#a7e68f]">most traders</span> : null}
              </div>
              <p className="mt-6 font-mono text-[42px] font-[350] leading-none tracking-tighter text-(--lc-main)">{price(p)}</p>
              <p className="mt-2 text-sm text-(--lc-muted)">{p.limitLabel}</p>
              <ul className="mt-6 space-y-2 border-t border-(--lc-line) pt-5 text-sm text-(--lc-subtle)">
                {p.includes.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="lc-cell mt-4 text-sm text-(--lc-muted)">
          Swaps are trades only. Transfers, deposits and failed transactions don&apos;t count towards your plan. Payments open before launch.
        </p>
      </section>
      <Closing title="See your number first." sub="Checking is free and shows which plan fits." />
    </>
  );
}
