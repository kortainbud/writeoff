"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAppHref } from "@/components/shell";
import { DotBar, DotColumnChart, DotMeter, DotRing } from "@/components/dots";
import { Halftone } from "@/components/landing/halftone";
import type { IconKey } from "@/components/landing/icons";
import { PixelIcon } from "@/components/pixel-icon";
import { feesLamports, legText, mainLeg, metaFor, SideBadge } from "@/components/trade-bits";
import { Band, ButtonLink, EmptyState, Figure, KeyChip, Skeleton, TokenBadge } from "@/components/ui";
import { useEvents, useMe, useSummary, useYearParam } from "@/lib/client/hooks";
import { count, currencySymbol, gbp, gbp0, plural, sol, timeOnly, dayMonth, ukDeadline, yearLabel } from "@/lib/format";

/** Dashboard (UI-DSH): what you owe, then why. */
export default function Dashboard() {
  const [yearParam] = useYearParam();
  const { data: s, isLoading } = useSummary(yearParam);
  const { data: me } = useMe();
  const href = useAppHref();
  const recalculating = !!me?.activeJob;
  const year = s?.year ?? yearParam;
  const f = s?.figures;

  if (isLoading || !s) return <DashboardSkeleton />;

  if (!s.ready) {
    return (
      <section className="lc-fill"><Band>
        <EmptyState
          title={recalculating ? "Still reading your wallets" : "No figures yet"}
          body={recalculating ? "Your import is running. Figures appear here as soon as it finishes." : "Start an import to see what you owe."}
          action={recalculating ? <ButtonLink href={`/app/import/${me!.activeJob!.id}`} variant="primary">Watch progress</ButtonLink> : <ButtonLink href="/app/start" variant="primary">Start import</ButtonLink>}
        />
      </Band></section>
    );
  }

  const low = f?.estimateLowGbp ?? null;
  const high = f?.estimateHighGbp ?? null;
  const ranged = low !== null && high !== null && low !== high;
  const pnl = s?.mode === "pnl";

  const fixN = s.fixitOpen;
  const pricedPct = f?.autoPricedPct ? Number(f.autoPricedPct) : null;

  return (
    <>
      {recalculating ? (
        <p className="lc-cell flex items-center gap-2 py-3 font-mono text-sm font-medium text-(--lc-muted)" role="status">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ffd541]" aria-hidden /> Recalculating. Figures update when it&apos;s done.
        </p>
      ) : null}

      {!f ? (
        <section className="lc-fill">
          <Band>
            <EmptyState title={`No trades in ${yearLabel(year)}`} body="Switch to a year you traded in from the tax year menu above." />
          </Band>
        </section>
      ) : (
        <>
          {/* Hero card: the number, over a live halftone (Warden's overview pattern, Writeoff colours). */}
          <section className="lc-fill flex flex-col gap-2">
            <div className="lc-card relative grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_260px]">
              <div className="px-8 py-9 max-sm:px-5 max-sm:py-7">
                <span className="font-mono text-xs font-medium uppercase tracking-[.08em] text-stone-500">
                  {pnl ? <>Net gain · {yearLabel(year)}</> : <>You owe about · {yearLabel(year)} · UK rules</>}
                </span>
                <h1 id="owe" className="mt-4">
                  <span className="sr-only">{pnl ? "Net gain" : "You owe about"}</span>
                  <Figure value={pnl ? gbp0(f.netGbp, true) : gbp0(high)} stale={recalculating} className={`font-pixel leading-none text-(--lc-main) ${currencySymbol().length > 1 ? "text-[clamp(2.5rem,1.5rem+3.2vw,4.5rem)]" : "text-[clamp(3.5rem,2rem+5vw,6.5rem)]"}`} />
                </h1>
                <p className="mt-4 text-[17px] text-(--lc-subtle)">
                  {pnl ? <>Gains and losses, oldest buys first · not tax figures</> : null}
                  {!pnl && ranged ? <>Between <Figure value={gbp0(low)} stale={recalculating} /> and <Figure value={gbp0(high)} stale={recalculating} /> · </> : null}
                  {!pnl ? <>Due <span className="text-(--lc-main)">{ukDeadline(year)}</span></> : null}
                  {pricedPct !== null ? <> · <span className="text-[#a7e68f]">{pricedPct.toFixed(pricedPct === 100 ? 0 : 1)}% auto-priced</span></> : null}
                </p>
              </div>
              <div className="flex flex-col justify-end px-8 pb-9 max-sm:px-5 max-sm:pb-7 lg:pt-9">
                <p className="max-w-[380px] text-[15px] leading-relaxed text-(--lc-subtle)">
                  {fixN > 0 ? `${plural(fixN, "thing needs", "things need")} your answer before the figures are final. Each one takes a click.` : "Nothing needs you. Your report is ready to download."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {fixN > 0 ? (
                    <>
                      <ButtonLink href={href("/app/fix")} variant="green">Review Fix-it <KeyChip>F</KeyChip></ButtonLink>
                      <ButtonLink href={href("/app/report")} variant="secondary">Report</ButtonLink>
                    </>
                  ) : (
                    <ButtonLink href={href("/app/report")} variant="green">Download report <KeyChip>D</KeyChip></ButtonLink>
                  )}
                </div>
              </div>
              <div className="relative hidden items-center justify-center border-l border-white/8 lg:flex" aria-hidden>
                <Halftone variant="radial" color="#a7e68f" size={220} />
              </div>
            </div>

            {/* Stat strip */}
            <div className="lc-card grid grid-cols-4 divide-x divide-white/8 max-lg:grid-cols-2 max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:nth-child(n+3)]:border-white/8 max-lg:[&>*:nth-child(3)]:border-l-0">
              <Stat href={href("/app/report")} label="Net gains" color="#ADEDA5"
                value={<Figure value={gbp0(f.netGbp, true)} tone="auto" stale={recalculating} />}
                sub={<span className="flex items-center gap-2"><GainLossMeter gains={f.gainsGbp} losses={f.lossesGbp} /><span className="truncate">{gbp0(f.gainsGbp)} in · {gbp0(f.lossesGbp?.replace("-", "") ?? null)} out</span></span>} />
              <Stat href={href("/app/tokens")} label="Realised PnL" color="#FF9857"
                value={<Figure value={gbp0(f.netTokensGbp, true)} tone="auto" stale={recalculating} />} sub="memecoins only" />
              <Stat href={href("/app/trades")} label="Swaps" color="#9D8FE6" value={<span className="num">{count(f.swaps)}</span>} sub={plural(f.disposals, "disposal")} />
              <Stat href={href("/app/trades")} label="Fees paid" color="#96E7FE"
                value={<span className="num">{sol(f.feesLamports, BigInt(f.feesLamports) < 1_000_000_000n ? 4 : 2)}<span className="ml-1 text-base text-stone-500">SOL</span></span>} sub="network, priority, tips" />
            </div>

            {/* Is the history complete, and what did it cost: the tools behind the figures. */}
            <div className="grid gap-2 md:grid-cols-3">
              <ToolTile href={href("/app/checks")} icon="report" title="Balance check" body="Compare your trades with what each wallet holds on the chain." />
              <ToolTile href={href("/app/tokens")} icon="swap" title="Token ledgers" body="Every movement and running balance, token by token." />
              <ToolTile href={href("/app/costs")} icon="coin" title="Fees and costs" body={`${sol(f.feesLamports, BigInt(f.feesLamports) < 1_000_000_000n ? 4 : 2)} SOL in fees this year, by type and month.`} />
            </div>

            <div className="grid gap-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Card title="Profit and loss" sub={`Running total of realised gains, ${yearLabel(year)}`} mark="#ADEDA5">
                {s.pnlSeries && s.pnlSeries.length > 1 ? <DotColumnChart series={s.pnlSeries} height={220} /> : <EmptyState title="Not enough sales to chart yet" />}
              </Card>
              <Card title="Fix-it" sub="Questions only you can answer" mark="#ffd541" className="max-xl:order-first" action={<CardLink href={href("/app/fix")}>Open</CardLink>}>
                <div className="flex items-center gap-6">
                  <DotRing value={pricedPct !== null ? pricedPct / 100 : 0} size={132} label={pricedPct !== null ? `${pricedPct.toFixed(0)}% priced automatically` : "Pricing"} />
                  <div className="min-w-0">
                    <p className="font-pixel text-5xl leading-none text-(--lc-main)">{count(fixN)}</p>
                    <p className="mt-2 text-sm text-(--lc-muted)">{fixN > 0 ? "open questions" : "all clear"}</p>
                    {fixN > 0 ? (
                      <DotMeter className="mt-4" rows={2} size={4} gap={2} total={Math.max(20, Math.ceil(Math.min(fixN, 40) / 2) * 2)} segments={[{ value: Math.min(fixN, 40), tone: "warn" }]} label={`${fixN} open`} />
                    ) : null}
                  </div>
                </div>
                <ul className="mt-6 space-y-2 border-t border-white/8 pt-4 font-mono text-[12.5px] text-(--lc-muted)">
                  <li className="flex justify-between"><span>priced automatically</span><span className="text-(--lc-main)">{pricedPct !== null ? `${pricedPct.toFixed(pricedPct === 100 ? 0 : 1)}%` : "—"}</span></li>
                  <li className="flex justify-between"><span>answers change figures</span><span className="text-(--lc-main)">{fixN > 0 ? "yes" : "—"}</span></li>
                </ul>
              </Card>
            </div>

            <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <Card title="Winners and losers" sub="Tokens that moved your number most" mark="#9D8FE6" action={<CardLink href={href("/app/tokens")}>All tokens</CardLink>}>
                <MoversList items={[...(s.winners ?? []), ...(s.losers ?? [])]} stale={recalculating} />
              </Card>
              <Card title="Recent trades" sub="Open any row in Trades for the matching" mark="#96E7FE" action={<CardLink href={href("/app/trades")}>All trades</CardLink>}>
                <RecentTrades year={year} />
              </Card>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function ToolTile({ href, icon, title, body }: { href: string; icon: IconKey; title: string; body: string }) {
  return (
    <Link href={href} data-pixel-hover className="lc-card group flex items-center gap-4 p-5 transition-colors hover:bg-white/[0.03]">
      <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/30">
        <PixelIcon name={icon} size={36} />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[16px] font-semibold tracking-tight text-(--lc-main)">
          {title} <span className="text-(--lc-muted) transition-transform group-hover:translate-x-0.5" aria-hidden>→</span>
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-(--lc-muted)">{body}</span>
      </span>
    </Link>
  );
}

function Stat({ label, color, value, sub, href }: { label: string; color: string; value: ReactNode; sub?: ReactNode; href: string }) {
  return (
    <Link href={href} className="group flex min-w-0 flex-col gap-2 px-6 py-5 transition-colors hover:bg-white/[0.02] max-sm:px-4">
      <span className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[.06em] text-stone-500">
        <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden />{label}
      </span>
      <span className="whitespace-nowrap font-mono text-[clamp(1.4rem,1.1rem+1vw,1.9rem)] font-[350] leading-none tracking-tighter text-(--lc-main)">{value}</span>
      {sub ? <span className="min-w-0 truncate text-[13px] text-(--lc-muted)">{sub}</span> : null}
    </Link>
  );
}

function Card({ title, sub, mark, action, className, children }: { title: string; sub?: string; mark: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`lc-card min-w-0 p-6 max-sm:p-4 ${className ?? ""}`}>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--lc-main)">
            <span style={{ color: mark }} aria-hidden>✲</span>{title}
          </h2>
          {sub ? <p className="mt-0.5 text-[13px] text-(--lc-muted)">{sub}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="shrink-0 rounded-md px-2 py-1 text-[13px] font-medium text-(--lc-muted) hover:bg-white/5 hover:text-(--lc-main)">{children} →</Link>;
}

function MoversList({ items, stale }: { items: { asset: string; gain: string | null; sales: number; symbol: string | null; iconUrl: string | null }[]; stale: boolean }) {
  const href = useAppHref();
  if (!items.length) return <EmptyState title="No memecoin sales this year" />;
  const max = Math.max(...items.map((t) => Math.abs(Number(t.gain ?? 0))), 0) || 1;
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => (
        <li key={t.asset}>
          <Link href={href(`/app/tokens/${t.asset}`)} className="-mx-2 flex h-11 items-center justify-between gap-3 rounded-md px-2 hover:bg-panel-2">
            <span className="min-w-0">
              <TokenBadge mint={t.asset} symbol={t.symbol} iconUrl={t.iconUrl} showMint={false} />
            </span>
            <span className="flex shrink-0 items-center gap-4">
              <DotBar ratio={Math.abs(Number(t.gain ?? 0)) / max} tone={Number(t.gain ?? 0) < 0 ? "loss" : "gain"} count={12} className="hidden sm:block" />
              <Figure value={gbp(t.gain, { signed: true, dp: 0 })} tone="auto" stale={stale} className="w-24 text-right font-medium" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function RecentTrades({ year }: { year: string }) {
  const href = useAppHref();
  const { data, isLoading } = useEvents({ year, kind: "buy,sell,swap_token_token" }, { limit: 8 });
  const page = data?.pages[0];
  if (isLoading) return <div className="space-y-2 py-1">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>;
  if (!page?.items.length) return <EmptyState title="No trades this year" />;
  return (
    <table className="w-full text-[13px]">
      <thead className="text-left text-[12px] text-faint">
        <tr>
          <th scope="col" className="pb-1.5 font-normal">Time</th>
          <th scope="col" className="pb-1.5 font-normal">Token</th>
          <th scope="col" className="pb-1.5 font-normal">Side</th>
          <th scope="col" className="hidden pb-1.5 text-right font-normal sm:table-cell">Value</th>
          <th scope="col" className="pb-1.5 text-right font-normal">Gain</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {page.items.map((e) => {
          const leg = mainLeg(e);
          const m = metaFor(page.tokens, leg?.mint);
          return (
            <tr key={e.id} className="h-10">
              <td className="num whitespace-nowrap pr-3 text-quiet">{e.blockTime ? `${dayMonth(e.blockTime)} ${timeOnly(e.blockTime)}` : "—"}</td>
              <td className="max-w-40 pr-3">{leg ? <TokenBadge mint={leg.mint} symbol={m.symbol} iconUrl={m.iconUrl} showMint={false} size={18} href={href(`/app/tokens/${leg.mint}`)} /> : "—"}</td>
              <td className="pr-3"><SideBadge kind={e.kind} /> <span className="num hidden text-faint xl:inline">{legText(leg)}</span></td>
              <td className="num hidden pr-3 text-right sm:table-cell">{gbp(e.valueGbp)}</td>
              <td className="text-right">{e.gainGbp ? <Figure value={gbp(e.gainGbp, { signed: true })} tone="auto" /> : <span className="text-faint" title={`Fees ${sol(feesLamports(e).toString(), 4)} SOL`}>—</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Gains vs losses as a 2×10 dot meter. Display-only proportions. */
function GainLossMeter({ gains, losses }: { gains: string | null; losses: string | null }) {
  const g = Math.abs(Number(gains ?? 0));
  const l = Math.abs(Number(losses ?? 0));
  if (g + l === 0) return null;
  const total = 20;
  const gd = Math.round((g / (g + l)) * total);
  return <DotMeter total={total} rows={2} size={4} gap={2} segments={[{ value: gd, tone: "gain" }, { value: total - gd, tone: "loss" }]} />;
}

function DashboardSkeleton() {
  return (
    <div aria-busy>
      <section className="lc-fill flex flex-col gap-2">
        <div className="lc-card h-[230px] p-8"><Skeleton className="h-4 w-56" /><Skeleton className="mt-5 h-20 w-64" /></div>
        <div className="lc-card h-[110px]" />
        <div className="grid gap-2 xl:grid-cols-[1.7fr_1fr]"><div className="lc-card h-[320px]" /><div className="lc-card h-[320px]" /></div>
      </section>
    </div>
  );
}
