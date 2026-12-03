import type { Metadata } from "next";
import { headers } from "next/headers";
import { localeFor } from "@/lib/locale";
import { PLANS } from "@/lib/plans";
import { Closing, Hero } from "../blocks";

/** What checking a wallet includes at no cost, and what paying for the year adds (lib/plans.ts). */
const FREE: [string, string][] = [
  ["Every gain and loss", "Every trade priced from the trade itself, in your currency."],
  ["UK tax estimate", "HMRC same-day, 30-day and pool matching, with the tax at both rates."],
  ["Balance check", "Your trades compared with what each wallet holds on the chain."],
  ["Negative balance warnings", "Anything you sold that we never saw you get is flagged."],
  ["A ledger for every token", "Every movement, the running balance and the gain on each sale."],
  ["Sort and filter trades", "By gain or loss, value, wallet, date or pricing."],
  ["Fees and costs", "Network fees, priority fees, tips and failed transactions, by month."],
  ["Fix-it questions", "Plain questions for anything the chain can't tell us. Answer many at once."],
];
const PAID: [string, string][] = [
  ["Download your tax report", "Every disposal with how it was matched, ready to file or hand over."],
  ["Saved to your wallet sign-in", "Come back any time, on any device."],
  ["Accountant pack and share link", "On Trencher and Unlimited."],
  ["Previous years and priority support", "On Unlimited."],
];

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
      <section className="lc-fill">
        <div className="grid gap-2 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="lc-card p-8 max-sm:p-6">
            <span className="lc-card-tag"><span className="lc-card-tag-mark" style={{ color: "#a7e68f" }}>✲</span>Free, for any wallet</span>
            <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {FREE.map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 bg-[#a7e68f]" aria-hidden />
                  <span>
                    <span className="block text-[15px] font-medium text-(--lc-main)">{t}</span>
                    <span className="block text-[13.5px] leading-snug text-(--lc-muted)">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lc-card p-8 max-sm:p-6">
            <span className="lc-card-tag"><span className="lc-card-tag-mark" style={{ color: "#F0ED92" }}>✲</span>When you pay for a year</span>
            <ul className="mt-6 space-y-3">
              {PAID.map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 bg-[#F0ED92]" aria-hidden />
                  <span>
                    <span className="block text-[15px] font-medium text-(--lc-main)">{t}</span>
                    <span className="block text-[13.5px] leading-snug text-(--lc-muted)">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <Closing title="See your number first." sub="Checking is free and shows which plan fits." />
    </>
  );
}
