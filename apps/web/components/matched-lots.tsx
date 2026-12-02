"use client";
import { useQuery } from "@tanstack/react-query";
import { Figure, RuleChip, SolscanLink, Skeleton } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { Disposal, TokenMeta } from "@/lib/client/types";
import { dateOnly, gbp, qty } from "@/lib/format";

/** Drill-down (US-04): a sale → its matched lots, each with the rule explained in one line. */
export function MatchedLots({ signature, tokens, decimalsByMint }: { signature: string; tokens: Record<string, TokenMeta>; decimalsByMint: Record<string, number> }) {
  const { data, isLoading } = useQuery({
    queryKey: ["disposals", signature],
    queryFn: () => api<{ items: Disposal[]; solscan: string }>(`/api/disposals?signature=${signature}`),
  });
  if (isLoading) return <div className="space-y-1.5 py-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>;
  const items = data?.items ?? [];
  return (
    <div className="space-y-3 py-2 text-[12.5px]">
      {items.length === 0 ? <p className="text-quiet">Nothing was disposed of in this transaction, so there&apos;s no gain to match.</p> : null}
      {items.map((d, i) => {
        const sym = d.asset === "SOL" ? "SOL" : (tokens[d.asset]?.symbol ?? "token");
        const dec = d.asset === "SOL" ? 9 : (decimalsByMint[d.asset] ?? 6);
        return (
          <div key={i}>
            <p className="text-quiet">
              Sold <span className="num text-ink">{qty(d.quantityRaw, dec)} {sym}</span> for <span className="num text-ink">{gbp(d.proceedsGbp)}</span>, cost{" "}
              <span className="num text-ink">{gbp(d.costGbp)}</span>, gain{" "}
              <Figure value={gbp(d.gainGbp, { signed: true })} tone="auto" className="font-medium" />
              {d.role === "quote" ? <span className="text-faint"> · spending {sym} counts as selling it</span> : null}
            </p>
            <ul className="mt-1.5 space-y-1 border-l border-line-strong pl-3">
              {d.matches.map((m, j) => (
                <li key={j} className="flex flex-wrap items-center gap-2">
                  <RuleChip rule={m.rule} />
                  <span className="num text-ink">{qty(m.qty, dec)}</span>
                  <span className="text-quiet">at cost</span>
                  <span className="num text-ink">{gbp(m.cost)}</span>
                  {m.acquisitionDay ? <span className="text-faint">bought {dateOnly(m.acquisitionDay)}</span> : null}
                  <span className="basis-full text-faint sm:basis-auto">{m.explain}</span>
                </li>
              ))}
            </ul>
            {d.shortfallRaw !== "0" ? <p className="mt-1 text-warn">We can't see you buying part of this, so no cost is counted for that part yet. Adding the wallet it came from fixes it.</p> : null}
          </div>
        );
      })}
      <SolscanLink kind="tx" id={signature} label="View transaction on Solscan" />
    </div>
  );
}
