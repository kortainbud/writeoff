"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { useAppHref } from "@/components/shell";
import { legText, quoteText, SideBadge } from "@/components/trade-bits";
import { Address, EmptyState, Figure, Panel, RuleChip, Segmented, Skeleton, SolscanLink, StatCard, TokenIcon } from "@/components/ui";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { api } from "@/lib/client/api";
import { useEvents } from "@/lib/client/hooks";
import { count, dateTime, gbp, gbp0, qty, sol, yearLabel } from "@/lib/format";
import { feesLamports } from "@/components/trade-bits";
import { Dec as DecCtor } from "@writeoff/shared";

interface TokenDetail {
  mint: string;
  symbol: string | null;
  name: string | null;
  iconUrl: string | null;
  years: { taxYear: string; sales: number; proceedsGbp: string | null; costGbp: string | null; gainGbp: string | null }[];
  pool: { quantityRaw: string; costGbp: string | null } | null;
}

/** One token's story (UI-TOK): totals, per-year gains, what's still in the pool, every trade. */
export default function TokenPage() {
  const { mint } = useParams<{ mint: string }>();
  const href = useAppHref();
  const { data: t, isLoading } = useQuery({ queryKey: ["token", mint], queryFn: () => api<TokenDetail>(`/api/tokens/${mint}`) });
  const ev = useEvents({ mint }, { limit: 500 });
  const rows = useMemo(() => ev.data?.pages.flatMap((p) => p.items) ?? [], [ev.data]);
  const decimals = rows.flatMap((r) => r.legs).find((l) => l.mint === mint)?.decimals ?? 6;
  const feeTotal = rows.reduce((a, r) => a + feesLamports(r), 0n);
  const name = t?.symbol ?? (mint === "SOL" ? "SOL" : "Unknown token");
  const [view, setView] = useQueryState("view", parseAsStringLiteral(["timeline", "ledger"] as const).withDefault("timeline"));

  return (
    <>
      <div className="lc-cell flex flex-wrap items-end justify-between gap-6 pb-10 pt-12 max-sm:pb-8 max-sm:pt-8">
        <div className="min-w-0">
          <Link href={href("/app/tokens")} className="mb-6 inline-flex items-center gap-1.5 font-mono text-sm font-medium text-(--lc-muted) hover:text-(--lc-main)">
            <ArrowLeft size={14} aria-hidden /> Tokens
          </Link>
          <div className="flex items-center gap-4">
            {isLoading ? <Skeleton className="h-12 w-12 rounded-full" /> : <TokenIcon symbol={t?.symbol ?? null} iconUrl={t?.iconUrl ?? null} size={48} />}
            <h1 className="app-h1">{isLoading ? "…" : name}</h1>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-base text-(--lc-muted)">
            {t?.name && t.name !== t.symbol ? <span>{t.name}</span> : null}
            {mint !== "SOL" ? <Address value={mint} kind="token" head={6} tail={6} /> : null}
          </div>
        </div>
      </div>

      <section className="lc-fill flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Gain, all years" loading={isLoading} value={gbp0(sumGain(t?.years ?? []), true)} tone="auto" />
        <StatCard label="Sales" loading={isLoading} value={count((t?.years ?? []).reduce((a, y) => a + y.sales, 0))} />
        <StatCard label="Still held (pool)" loading={isLoading} value={t?.pool ? qty(t.pool.quantityRaw, decimals) : "0"} sub={t?.pool ? `pool cost ${gbp(t.pool.costGbp)}` : "nothing left"} />
        <StatCard label="Fees on this token" loading={ev.isLoading} value={`${sol(feeTotal.toString(), 4)} SOL`} />
      </div>

      {t?.years.length ? (
        <Panel title="By tax year" mark="#ADEDA5" bodyClass="pb-2">
          <table className="lc-table">
            <thead>
              <tr>
                <th scope="col" className="pl-6 font-medium">Year</th>
                <th scope="col" className="text-right font-normal">Sales</th>
                <th scope="col" className="hidden text-right font-normal sm:table-cell">Proceeds</th>
                <th scope="col" className="hidden text-right font-normal sm:table-cell">Cost</th>
                <th scope="col" className="pr-6 text-right font-medium">Gain</th>
              </tr>
            </thead>
            <tbody>
              {t.years.map((y) => (
                <tr key={y.taxYear} className="h-12">
                  <td className="num pl-6">{yearLabel(y.taxYear)}</td>
                  <td className="num text-right text-quiet">{count(y.sales)}</td>
                  <td className="num hidden text-right sm:table-cell">{gbp(y.proceedsGbp)}</td>
                  <td className="num hidden text-right text-quiet sm:table-cell">{gbp(y.costGbp)}</td>
                  <td className="pr-6 text-right"><Figure value={gbp(y.gainGbp, { signed: true })} tone="auto" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ) : null}

      <div className="flex justify-end">
        <Segmented label="View" value={view} onChange={(x) => void setView(x === "timeline" ? null : x)} options={[{ value: "timeline", label: "Timeline" }, { value: "ledger", label: "Ledger" }]} />
      </div>
      {view === "ledger" ? <Ledger mint={mint} symbol={t?.symbol ?? (mint === "SOL" ? "SOL" : "")} /> : (
      <Panel title="Timeline" mark="#9D8FE6" bodyClass="px-6 pb-4">
        {ev.isLoading ? (
          <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No trades for this token" />
        ) : (
          <ol className="relative ml-1.5 border-l border-line-strong">
            {rows.map((e) => {
              const leg = e.legs.find((l) => l.mint === mint);
              return (
                <li key={e.id} className="relative py-2.5 pl-5">
                  <span className={`absolute -left-[4.5px] top-[18px] h-2 w-2 rounded-full ${e.kind === "buy" ? "bg-gain" : e.kind === "sell" ? "bg-loss" : "bg-faint"}`} aria-hidden />
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                      <SideBadge kind={e.kind} />
                      <span className="num">{legText(leg)} {t?.symbol ?? ""}</span>
                      <span className="num text-quiet">{quoteText(e)}</span>
                      <span className="num text-quiet">{gbp(e.valueGbp)}</span>
                      {e.rules.map((r) => <RuleChip key={r} rule={r} />)}
                    </div>
                    <div className="flex items-center gap-3 text-[12.5px]">
                      {e.gainGbp ? <Figure value={gbp(e.gainGbp, { signed: true })} tone="auto" className="font-medium" /> : null}
                      <span className="num text-faint">{e.blockTime ? dateTime(e.blockTime) : ""}</span>
                      <SolscanLink kind="tx" id={e.signature} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>
      )}
      </section>
    </>
  );
}

function sumGain(years: TokenDetail["years"]): string {
  // Decimal-safe sum of decimal strings, via the shared Dec type.
  return years.reduce((a, y) => a.plus(y.gainGbp ?? "0"), new DecCtor(0)).toFixed();
}

interface LedgerRow {
  signature: string;
  blockTime: string | null;
  kind: string;
  wallet: { address: string; label: string | null } | null;
  amountRaw: string;
  decimals: number;
  balanceRaw: string;
  counter: { mint: string; amountRaw: string; decimals: number }[];
  valueGbp: string | null;
  gainGbp: string | null;
}

/** Every movement of this asset in and out of your wallets, with a running balance (double-entry view). */
function Ledger({ mint, symbol }: { mint: string; symbol: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["token", mint, "ledger"],
    queryFn: () => api<{ items: LedgerRow[]; truncated: boolean; firstNegative: string | null; finalBalanceRaw: string; tokens: Record<string, { symbol: string | null }> }>(`/api/tokens/${mint}/ledger`),
  });
  const decimals = data?.items[0]?.decimals ?? 6;
  return (
    <Panel title="Ledger" mark="#FFD541" bodyClass="pb-2">
      {data?.firstNegative ? (
        <p className="mx-6 mb-3 rounded-lg border border-[#ffd541]/40 bg-[#ffd541]/8 px-4 py-3 text-sm text-[#ffe9a3]">
          Your balance goes below zero here, so we&apos;re missing some history: probably a wallet or a transfer in that isn&apos;t added. Rows in yellow show where. Add the wallet, or answer the matching Fix-it question.
        </p>
      ) : null}
      {isLoading ? (
        <div className="space-y-2 px-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : !data?.items.length ? (
        <EmptyState title="No movements for this token" />
      ) : (
        <div className="overflow-x-auto">
          <table className="lc-table min-w-[760px]">
            <thead>
              <tr>
                <th scope="col" className="pl-6 font-medium">Date</th>
                <th scope="col" className="font-normal">Type</th>
                <th scope="col" className="text-right font-normal">In / out</th>
                <th scope="col" className="pl-8 font-normal">Other side</th>
                <th scope="col" className="text-right font-normal">Balance</th>
                <th scope="col" className="text-right font-normal">Gain</th>
                <th scope="col" className="pr-6 text-right font-normal"><span className="sr-only">Transaction</span></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r, i) => {
                const negative = r.balanceRaw.startsWith("-");
                return (
                  <tr key={r.signature + i} className={negative ? "h-12 bg-[#ffd541]/6" : "h-12"}>
                    <td className="num whitespace-nowrap pl-6 text-quiet">{r.blockTime ? dateTime(r.blockTime) : ""}</td>
                    <td><SideBadge kind={r.kind as never} /></td>
                    <td className={`num text-right ${r.amountRaw.startsWith("-") ? "text-loss" : "text-gain"}`}>
                      {r.amountRaw.startsWith("-") ? "−" : "+"}{qty(r.amountRaw, r.decimals)} {symbol}
                    </td>
                    <td className="num pl-8 text-quiet">{r.counter.map((c) => `${c.amountRaw.startsWith("-") ? "−" : "+"}${qty(c.amountRaw, c.decimals)} ${c.mint === "SOL" ? "SOL" : (data.tokens[c.mint]?.symbol ?? c.mint.slice(0, 4) + "…")}`).join(", ") || "—"}</td>
                    <td className={`num text-right ${negative ? "text-[#ffd541]" : ""}`}>{negative ? "−" : ""}{qty(r.balanceRaw, decimals)}</td>
                    <td className="text-right">{r.gainGbp ? <Figure value={gbp(r.gainGbp, { signed: true })} tone="auto" /> : <span className="text-faint">—</span>}</td>
                    <td className="pr-6 text-right"><SolscanLink kind="tx" id={r.signature} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.truncated ? <p className="px-6 py-3 text-sm text-(--lc-muted)">Showing the first 5,000 movements.</p> : null}
        </div>
      )}
    </Panel>
  );
}
