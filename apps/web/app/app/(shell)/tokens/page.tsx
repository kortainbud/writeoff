"use client";
import Link from "next/link";
import { useAppHref } from "@/components/shell";
import { EmptyState, Figure, PageHead, Panel, Skeleton, TokenBadge } from "@/components/ui";
import { useSummary, useTokens, useYearParam } from "@/lib/client/hooks";
import { count, gbp, yearLabel } from "@/lib/format";

/** Every memecoin sold in the year, with its gain: the per-token schedule. */
export default function Tokens() {
  const [yearParam] = useYearParam();
  const { data: s } = useSummary(yearParam);
  const year = yearParam || s?.year || "";
  const { data, isLoading } = useTokens(year);
  const href = useAppHref();
  const items = data?.items ?? [];
  return (
    <>
      <PageHead
        eyebrow={year ? `Tax year ${yearLabel(year)}` : undefined}
        title="Tokens"
        lead={`Every memecoin you sold${year ? ` in ${yearLabel(year)}` : ""}, with its gain or loss${items.length ? `: ${count(items.length)} in all` : ""}.`}
      />
      <section className="lc-fill">
      <Panel bodyClass="">
        {isLoading || !year ? (
          <div className="space-y-1 p-3">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState title="No memecoin sales this year" />
        ) : (
          <table className="lc-table">
            <thead>
              <tr>
                <th scope="col" className="px-6 font-medium">Token</th>
                <th scope="col" className="hidden px-4 text-right font-normal sm:table-cell">Sales</th>
                <th scope="col" className="hidden px-4 text-right font-normal md:table-cell">Proceeds</th>
                <th scope="col" className="hidden px-4 text-right font-normal md:table-cell">Cost</th>
                <th scope="col" className="px-6 text-right">Gain</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.mint} className="h-12">
                  <td className="max-w-0 px-6">
                    <Link href={href(`/app/tokens/${t.mint}`)} className="block truncate">
                      <TokenBadge mint={t.mint} symbol={t.symbol} iconUrl={t.iconUrl} size={18} />
                    </Link>
                  </td>
                  <td className="num hidden px-4 text-right text-quiet sm:table-cell">{count(t.sales)}</td>
                  <td className="num hidden px-4 text-right md:table-cell">{gbp(t.proceedsGbp)}</td>
                  <td className="num hidden px-4 text-right text-quiet md:table-cell">{gbp(t.costGbp)}</td>
                  <td className="px-6 text-right"><Figure value={gbp(t.gainGbp, { signed: true })} tone="auto" className="font-medium" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      </section>
    </>
  );
}
