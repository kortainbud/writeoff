"use client";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, PageHead, Panel, Skeleton, StatCard } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useSummary, useYearParam } from "@/lib/client/hooks";
import { count, sol, yearLabel } from "@/lib/format";

interface Fees { base: string; priority: string; jitoTip: string; platform: string }
interface Costs { year: string; total: Fees; months: (Fees & { month: string })[]; trades: number; failed: number; failedFees: string; tradeFees: string }

const TYPES: { key: keyof Fees; label: string; color: string }[] = [
  { key: "priority", label: "Priority fees", color: "#A97DE7" },
  { key: "jitoTip", label: "Jito tips", color: "#ffd541" },
  { key: "platform", label: "Platform fees", color: "#01B39F" },
  { key: "base", label: "Network fees", color: "#79716b" },
];
const sum = (f: Fees) => BigInt(f.base) + BigInt(f.priority) + BigInt(f.jitoTip) + BigInt(f.platform);

/** Cost analysis: what trading cost in fees, by type and by month, plus failed transactions. */
export default function CostsPage() {
  const [yearParam] = useYearParam();
  const { data: s } = useSummary(yearParam);
  const year = yearParam || s?.year || "";
  const { data, isLoading } = useQuery({ queryKey: ["costs", year], queryFn: () => api<Costs>(`/api/costs?year=${year}`), enabled: !!year });
  const total = data ? sum(data.total) : 0n;
  const maxMonth = data?.months.reduce((m, x) => (sum(x) > m ? sum(x) : m), 0n) ?? 0n;
  const perTrade = data && data.trades ? BigInt(data.tradeFees) / BigInt(data.trades) : 0n;
  const loading = isLoading || !year;

  return (
    <>
      <PageHead
        eyebrow={year ? yearLabel(year) : undefined}
        title="Costs"
        lead="What trading cost you in fees. Every fee here is already counted as a cost in your gains, so it lowers your tax."
      />
      <section className="lc-fill flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <StatCard label="Total fees" loading={loading} value={`${sol(total, 3)} SOL`} />
          <StatCard label="Average per trade" loading={loading} value={`${sol(perTrade, 5)} SOL`} sub={data ? `${count(data.trades)} trades` : undefined} />
          <StatCard label="Failed transactions" loading={loading} value={data ? count(data.failed) : "0"} sub={data ? `cost ${sol(data.failedFees, 4)} SOL in fees` : undefined} />
          <StatCard
            label="Tips and priority"
            loading={loading}
            value={data && total > 0n ? `${((Number(BigInt(data.total.priority) + BigInt(data.total.jitoTip)) / Number(total)) * 100).toFixed(0)}%` : "0%"}
            sub="of everything you paid in fees"
          />
        </div>

        <Panel title="By type" mark="#A97DE7" bodyClass="px-6 pb-6">
          {loading ? (
            <Skeleton className="h-24" />
          ) : total === 0n ? (
            <EmptyState title="No fees this year" />
          ) : (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-white/5" aria-hidden>
                {TYPES.map((t) => (
                  <span key={t.key} style={{ width: `${(Number(BigInt(data!.total[t.key])) / Number(total)) * 100}%`, background: t.color }} />
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {TYPES.map((t) => (
                  <div key={t.key}>
                    <dt className="flex items-center gap-2 text-sm text-(--lc-muted)"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}</dt>
                    <dd className="num mt-1 text-lg text-(--lc-main)">{sol(data!.total[t.key], 4)} SOL</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Panel>

        <Panel title="By month" mark="#ffd541" bodyClass="pb-2">
          {loading ? (
            <div className="space-y-2 px-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>
          ) : !data?.months.length ? (
            <EmptyState title="No fees this year" />
          ) : (
            <table className="lc-table">
              <thead>
                <tr>
                  <th scope="col" className="pl-6 font-medium">Month</th>
                  <th scope="col" className="hidden w-1/2 font-normal sm:table-cell"><span className="sr-only">Share</span></th>
                  <th scope="col" className="pr-6 text-right font-medium">Fees</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((m) => {
                  const t = sum(m);
                  return (
                    <tr key={m.month} className="h-11">
                      <td className="num pl-6">{new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}</td>
                      <td className="hidden sm:table-cell">
                        <div className="flex h-2 overflow-hidden rounded-full bg-white/5" style={{ width: `${maxMonth ? (Number(t) / Number(maxMonth)) * 100 : 0}%` }} aria-hidden>
                          {TYPES.map((x) => <span key={x.key} style={{ width: `${t ? (Number(BigInt(m[x.key])) / Number(t)) * 100 : 0}%`, background: x.color }} />)}
                        </div>
                      </td>
                      <td className="num pr-6 text-right">{sol(t, 4)} SOL</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Panel>
        <p className="lc-cell pb-4 text-sm text-(--lc-muted)">A breakdown by trading app (Axiom, Photon, BullX and others) is coming: we don&apos;t yet record which app each trade came from.</p>
      </section>
    </>
  );
}
