"use client";
import { Download, Lock } from "lucide-react";
import Link from "next/link";
import { useAppHref } from "@/components/shell";
import { Band, ButtonLink, EmptyState, Figure, KeyChip, PageHead, Panel, Skeleton, TokenBadge } from "@/components/ui";
import { useBilling, useMe, useSummary, useTokens, useYearParam } from "@/lib/client/hooks";
import { count, gbp, gbp0, ukDeadline, usDeadline, yearLabel } from "@/lib/format";
import { recommendedPlan } from "@/lib/plans";

const METHOD = [
  ["Same day", "Sales are first matched with buys of the same token on the same UK day."],
  ["30 days", "Then with buys in the next 30 days (the bed-and-breakfast rule), earliest first."],
  ["Pool", "Anything left is matched against the average cost of everything you held before."],
  ["SOL counts too", "Spending SOL or a stablecoin on a memecoin is a disposal of that SOL or stablecoin, so it has its own pool."],
  ["Fees", "Network fees, priority fees, tips and platform cuts are costs of the trade they paid for. Paying them in SOL is also a small disposal of SOL. A failed transaction counts only for its fee."],
  ["Pricing", "Each trade is valued from the SOL or USDC in it, at that minute's SOL price, converted to pounds."],
] as const;

/** Everywhere else: gains and losses, oldest buys first. */
const METHOD_PNL = [
  ["Oldest first", "Each sale is matched with your oldest remaining buys of that token."],
  ["Calendar year", "Sales are grouped by calendar year, using UTC dates."],
  ["Your currency", "Dollar values are converted at the daily European Central Bank rate, when it publishes your currency."],
  METHOD[3],
  METHOD[4],
  ["Pricing", "Each trade is valued from the SOL or USDC in it, at that minute's SOL price."],
] as const;

/** US: IRS digital asset FAQ (Dec 2025) and the Form 8949 instructions. */
const METHOD_US = [
  ["Wallet by wallet", "Each sale uses the oldest coins in the wallet it was sold from. Coins you move between your own wallets keep their original date and cost."],
  ["Short or long", "Held for more than a year is long-term. Anything else is short-term, and so are coins with no buy on record."],
  ["Calendar year", "Sales are grouped by calendar year, using US Eastern dates."],
  ["SOL counts too", "Spending SOL or a stablecoin on a memecoin is also a sale of that SOL or stablecoin."],
  ["Fees", "Network fees, tips and platform cuts come off the proceeds of what you gave up in the trade. Paying them in SOL is also a small sale of SOL."],
  ["Pricing", "Each trade is valued in dollars from the SOL or USDC in it, at that minute's SOL price."],
] as const;

/** Report (UI-REP): the summary is always visible; the downloads need a plan covering the year. */
export default function Report() {
  const [yearParam] = useYearParam();
  const { data: s, isLoading } = useSummary(yearParam);
  const year = yearParam || s?.year || "";
  const { data: tok } = useTokens(year);
  const href = useAppHref();
  const f = s?.figures;
  const { data: me } = useMe();
  const { data: bill } = useBilling(year, !!f);
  const unlocked = !!bill?.plan && me?.isAnonymous === false;

  if (isLoading) return <div aria-busy><PageHead title="Tax report" lead="Loading your figures…" /><section className="lc-fill"><div className="lc-card h-80 p-6"><Skeleton className="h-full" /></div></section></div>;
  if (!s?.ready || !f) {
    return <><PageHead title="Tax report" /><section className="lc-fill"><Band><EmptyState title={`No trades in ${yearLabel(year)}`} body="Switch year from the menu above." /></Band></section></>;
  }
  const plan = recommendedPlan(f.swaps);
  const lossesAbs = f.lossesGbp?.replace("-", "") ?? null;
  const pnl = s.mode === "pnl";
  const us = s.mode === "us";
  const sells = href("/app/trades", { kind: "sells" });
  const lines = us && f.terms
    ? (["short", "long"] as const).flatMap((t) => {
        const x = f.terms![t];
        const name = t === "short" ? "Short-term" : "Long-term";
        return [
          { k: `${name} proceeds`, v: gbp0(x.proceeds), link: sells },
          { k: `${name} cost`, v: gbp0(x.cost), link: sells },
          { k: `${name} gain or loss`, v: gbp0(x.gain, true), link: href("/app/tokens") },
        ];
      })
    : [
        { k: "Number of disposals", v: count(f.disposals), link: sells },
        { k: "Disposal proceeds", v: gbp0(f.proceedsGbp), link: sells },
        { k: "Allowable costs, including fees", v: gbp0(f.costsGbp), link: sells },
        { k: "Gains in the year, before losses", v: gbp0(f.gainsGbp), link: href("/app/tokens") },
        { k: "Losses in the year", v: gbp0(lossesAbs), link: href("/app/tokens") },
      ];

  return (
    <>
      <PageHead
        eyebrow={us ? "Form 8949 · Schedule D" : pnl ? `Gains and losses · ${s.currency ?? ""}` : "Self Assessment · SA108"}
        title={<>{pnl ? "Gains and losses" : "Tax report"}, {yearLabel(year)}</>}
        lead={us ? <>Capital gains and losses on digital assets, for your federal return. Due {usDeadline(year)}.</> : pnl ? <>Every sale this year, matched with your oldest buys first. Use these figures for your tax return; they are not tax advice or a tax calculation for your country.</> : <>Capital gains on cryptoassets, for your Self Assessment return. Due {ukDeadline(year)}.</>}
      />

      <section className="lc-fill grid gap-2 lg:grid-cols-[1fr_400px]">
        <Panel title={pnl ? "Your year in figures" : "What goes on your return"} mark="#ADEDA5" bodyClass="px-6 pb-6">
          <dl className="divide-y divide-white/8">
            {lines.map((r) => (
              <div key={r.k} className="flex items-center justify-between gap-4 py-4">
                <dt className="text-base text-(--lc-subtle)">{r.k}</dt>
                <dd className="flex items-center gap-4">
                  <span className="num font-mono text-lg text-(--lc-main)">{r.v}</span>
                  <Link href={r.link} className="hidden text-sm text-stone-500 underline-offset-4 hover:text-(--lc-main) hover:underline sm:inline">How we got this</Link>
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 pt-5">
              <dt className="text-lg font-semibold text-(--lc-main)">Net gain</dt>
              <dd><Figure value={gbp0(f.netGbp, true)} tone="auto" className="font-mono text-[32px] font-[350] tracking-tighter" /></dd>
            </div>
          </dl>
          {pnl ? null : <p className="mt-5 font-mono text-xs text-stone-500">{us ? "Shown in whole dollars. The totals go on Schedule D; the CSV lists every sale in Form 8949 columns." : "Shown in whole pounds. Match each line to its box on form SA108."}</p>}
        </Panel>

        <div className="flex flex-col gap-2">
          <section id="downloads" className="lc-scheme-light relative scroll-mt-24 overflow-hidden rounded-xl bg-[#0b1d0b] p-8 max-sm:p-6">
            <h2 className="app-h3 text-white">
              Downloads. <span className="text-stone-400">PDF report and CSV exports for {yearLabel(year)}.</span>
            </h2>
            <p className="mt-4 text-sm text-stone-300">
              {unlocked ? <>Unlocked for {yearLabel(year)}. Download as often as you like.</> : <>Your {count(f.swaps)} swaps fit the <span className="text-white">{plan.name}</span> plan, £{plan.gbp} for the year.</>}
            </p>
            <div className="mt-6 flex flex-col gap-2">
              {unlocked ? (
                <>
                  <a href={`/api/report/pdf?year=${year}`} download className="lc-btn lc-btn-green"><Download size={15} aria-hidden /> Download PDF report</a>
                  <a href={`/api/report/csv?year=${year}`} download className="lc-btn lc-btn-outline"><Download size={15} aria-hidden /> Download CSV of every sale</a>
                  {me?.activeJob ? <p className="text-sm text-stone-300">Your figures are recalculating. Downloads work again when that finishes.</p> : null}
                </>
              ) : (
                <Link href={href("/app/checkout")} className="lc-btn lc-btn-green"><Lock size={15} aria-hidden /> Unlock downloads</Link>
              )}
            </div>
          </section>
          {s.fixitOpen > 0 ? (
            <section className="lc-card p-6">
              <span className="lc-card-tag"><span className="lc-card-tag-mark text-[#ffd541]">✲</span>Fix-it</span>
              <p className="mt-4 text-base text-(--lc-card-body)"><span className="num">{count(s.fixitOpen)}</span> {s.fixitOpen === 1 ? "thing needs" : "things need"} you first. Answers can change these figures.</p>
              <ButtonLink href={href("/app/fix")} variant="secondary" className="mt-5 w-full">Review <KeyChip>F</KeyChip></ButtonLink>
            </section>
          ) : null}
        </div>
      </section>

      <section className="lc-fill">
      <Panel title="Gains by token" mark="#9D8FE6" bodyClass="pb-2">
        <div className="relative">
          <table className="lc-table">
            <thead>
              <tr>
                <th scope="col" className="pl-6 font-medium">Token</th>
                <th scope="col" className="hidden text-right font-normal sm:table-cell">Sales</th>
                <th scope="col" className="hidden text-right font-normal md:table-cell">Proceeds</th>
                <th scope="col" className="hidden text-right font-normal md:table-cell">Cost</th>
                <th scope="col" className="pr-6 text-right font-medium">Gain</th>
              </tr>
            </thead>
            <tbody>
              {!tok
                ? Array.from({ length: 4 }, (_, i) => (
                    <tr key={i} className="h-12"><td colSpan={5} className="px-6"><Skeleton className="h-6" /></td></tr>
                  ))
                : null}
              {(tok?.items ?? []).slice(0, 12).map((t, i) => (
                // Free plan: the first rows are clear, the rest blurred (§9.3 Report).
                <tr key={t.mint} className={`h-12 ${i >= 3 ? "select-none blur-[5px]" : ""}`} aria-hidden={i >= 3 || undefined}>
                  <td className="max-w-0 truncate pl-6"><TokenBadge mint={t.mint} symbol={t.symbol} iconUrl={t.iconUrl} size={18} showMint={false} /></td>
                  <td className="num hidden text-right text-quiet sm:table-cell">{count(t.sales)}</td>
                  <td className="num hidden text-right md:table-cell">{gbp(t.proceedsGbp)}</td>
                  <td className="num hidden text-right text-quiet md:table-cell">{gbp(t.costGbp)}</td>
                  <td className="pr-6 text-right"><Figure value={gbp(t.gainGbp, { signed: true })} tone="auto" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {(tok?.items.length ?? 0) > 3 ? (
            <div className="absolute inset-x-0 bottom-0 top-[184px] flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-neutral-900 px-8 py-6 text-center shadow-[0_20px_60px_rgba(0,0,0,.5)]">
                <p className="text-lg font-semibold text-(--lc-main)">The full schedule is in the report</p>
                <p className="text-sm text-(--lc-muted)">{count(tok!.items.length)} tokens, every sale, every match.</p>
                <ButtonLink href={href("/app/checkout")} variant="primary" className="mt-2">See plans</ButtonLink>
              </div>
            </div>
          ) : null}
        </div>
      </Panel>

      </section>

      <section>
        <div className="lc-cell py-10 max-sm:py-8">
          <h2 className="app-h2">How we worked it out</h2>
        </div>
        <div className="lc-fill grid grid-cols-3 gap-2 max-lg:grid-cols-2 max-sm:grid-cols-1">
          {(us ? METHOD_US : pnl ? METHOD_PNL : METHOD).map(([k, v], i) => (
            <div key={k} className="lc-card flex min-h-56 flex-col gap-4 p-6">
              <div className="mt-auto flex flex-col gap-4">
                <span className="lc-card-tag">
                  <span className="lc-card-tag-mark" style={{ color: ["#01B39F", "#A97DE7", "#4AB35A", "#FF9857", "#96E7FE", "#F0ED92"][i] }}>✲</span>
                  {k}
                </span>
                <p className="text-base leading-snug text-(--lc-card-body)">{v}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="lc-cell pb-10 pt-6 font-mono text-xs text-stone-500">
          Writeoff is software, not tax advice. Check your return with a qualified adviser. Calculation {s.calcRunId?.slice(0, 8)} · engine {s.engineVersion}.
        </p>
      </section>
    </>
  );
}
