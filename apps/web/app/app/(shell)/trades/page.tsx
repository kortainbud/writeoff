"use client";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, Search, X } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { MatchedLots } from "@/components/matched-lots";
import { useAppHref } from "@/components/shell";
import { feesLamports, legText, mainLeg, metaFor, quoteText, SideBadge } from "@/components/trade-bits";
import { Button, EmptyState, Figure, PageHead, RuleChip, Segmented, Skeleton, SolscanLink, TokenBadge, cx } from "@/components/ui";
import { useEvents, useSummary, useYearParam } from "@/lib/client/hooks";
import type { EventRow } from "@/lib/client/types";
import { count, dateTime, dayMonth, gbp, sol, timeOnly, yearLabel } from "@/lib/format";

const KINDS = ["trades", "buys", "sells", "transfers", "all"] as const;
const KIND_PARAM: Record<(typeof KINDS)[number], string | undefined> = {
  trades: "buy,sell,swap_token_token",
  buys: "buy",
  sells: "sell,swap_token_token",
  transfers: "transfer_in,transfer_out,self_transfer",
  all: undefined,
};
const COLS = "grid-cols-[112px_minmax(150px,1.4fr)_64px_minmax(90px,0.8fr)_minmax(90px,0.8fr)_90px_80px_96px_minmax(84px,0.7fr)_28px]";

/** Trades (UI-TRD): every event, virtualised, filters in the URL, rows expand to matched lots. */
export default function Trades() {
  const [year] = useYearParam();
  const href = useAppHref();
  const { data: summary } = useSummary(year);
  // Same year the dashboard shows: the URL's, else the latest year with figures.
  const effYear = year || summary?.year || "";
  const [kind, setKind] = useQueryState("kind", parseAsStringLiteral(KINDS).withDefault("trades"));
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [hidden, setHidden] = useQueryState("hidden", parseAsString.withDefault(""));
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);
  useEffect(() => {
    const t = setTimeout(() => void setQ(draft.trim() || null), 300);
    return () => clearTimeout(t);
  }, [draft, setQ]);

  const { data, isLoading: loadingEvents, fetchNextPage, hasNextPage, isFetchingNextPage } = useEvents({
    year: effYear,
    kind: KIND_PARAM[kind],
    q: q || undefined,
    hidden: hidden ? "1" : undefined,
  }, { enabled: !!effYear || (!!summary && !summary.ready) });
  const isLoading = loadingEvents || (!effYear && !summary);
  const rows = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);
  const tokens = useMemo(() => Object.assign({}, ...(data?.pages.map((p) => p.tokens) ?? [])), [data]);
  const decimalsByMint = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of rows) for (const l of r.legs) m[l.mint] = l.decimals;
    return m;
  }, [rows]);
  const [open, setOpen] = useState<string | null>(null);

  const parentRef = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const v = useVirtualizer({
    count: rows.length + (hasNextPage ? 1 : 0),
    getScrollElement: () => parentRef.current,
    estimateSize: () => (mobile ? 76 : 40),
    overscan: 12,
  });
  const items = v.getVirtualItems();
  const lastIndex = items[items.length - 1]?.index ?? 0;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && lastIndex >= rows.length - 20) void fetchNextPage();
  }, [lastIndex, rows.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <>
      <PageHead
        eyebrow={effYear ? `Tax year ${yearLabel(effYear)}` : undefined}
        title="Trades"
        lead={isLoading ? "Loading your trades…" : `${count(rows.length)}${hasNextPage ? "+" : ""} shown. Open any sale to see which buys it was matched against.`}
        action={
          <label className="relative flex items-center">
            <Search size={14} className="pointer-events-none absolute left-3.5 text-stone-500" aria-hidden />
            <span className="sr-only">Search by ticker or contract address</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ticker or contract address"
              spellCheck={false}
              className="lc-input w-72 pl-9 pr-8 max-sm:w-full"
            />
            {draft ? (
              <button onClick={() => setDraft("")} className="absolute right-2 rounded-full p-0.5 text-faint hover:text-ink" aria-label="Clear search">
                <X size={14} />
              </button>
            ) : null}
          </label>
        }
      />
      <section className="lc-fill">
      <div className="lc-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-6 py-4 max-sm:px-4">
        <div className="no-scrollbar -mx-4 min-w-0 max-w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:max-w-full sm:px-0">
          <Segmented
            label="Show"
            value={kind}
            onChange={(k) => void setKind(k === "trades" ? null : k)}
            options={[
              { value: "trades", label: "Trades" },
              { value: "buys", label: "Buys" },
              { value: "sells", label: "Sells" },
              { value: "transfers", label: "Transfers" },
              { value: "all", label: "Everything" },
            ]}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-(--lc-muted)">
          <input type="checkbox" checked={!!hidden} onChange={(e) => void setHidden(e.target.checked ? "1" : null)} className="accent-[var(--accent)]" />
          Show hidden spam and dust
        </label>
      </div>

      <div>
        {!mobile ? (
          <div role="row" className={cx("grid h-10 items-center gap-3 border-b border-white/8 px-4 font-mono text-xs font-medium uppercase tracking-[.06em] text-stone-500", COLS)}>
            {["Time", "Token", "Side", "Amount", "SOL", "£ value", "Fees", "Gain", "Rule", ""].map((h, i) => (
              <span key={i} role="columnheader" className={cx([3, 4, 5, 6, 7].includes(i) && "text-right")}>{h}</span>
            ))}
          </div>
        ) : null}
        <div ref={parentRef} className="h-[calc(100dvh-260px)] min-h-[460px] overflow-auto" role="table" aria-label="Trades" aria-rowcount={rows.length}>
          {isLoading ? (
            <div className="space-y-1 p-3">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState
              title="No trades match"
              body={q ? `Nothing for "${q}" with these filters.` : "Try another filter or tax year."}
              action={<Button onClick={() => { setDraft(""); void setKind(null); void setHidden(null); }}>Clear filters</Button>}
            />
          ) : (
            <div style={{ height: v.getTotalSize(), position: "relative" }}>
              {items.map((it) => {
                const e = rows[it.index];
                return (
                  <div key={it.key} data-index={it.index} ref={v.measureElement} className="absolute inset-x-0" style={{ transform: `translateY(${it.start}px)` }}>
                    {!e ? (
                      <div className="p-3"><Skeleton className="h-8" /></div>
                    ) : mobile ? (
                      <MobileRow e={e} tokens={tokens} href={href} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} decimalsByMint={decimalsByMint} />
                    ) : (
                      <DesktopRow e={e} tokens={tokens} href={href} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} decimalsByMint={decimalsByMint} />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
      </section>
    </>
  );
}

type RowProps = { e: EventRow; tokens: Record<string, { symbol: string | null; name: string | null; iconUrl: string | null }>; href: (p: string) => string; open: boolean; onToggle: () => void; decimalsByMint: Record<string, number> };

function DesktopRow({ e, tokens, href, open, onToggle, decimalsByMint }: RowProps) {
  const leg = mainLeg(e);
  const m = metaFor(tokens, leg?.mint);
  const fees = feesLamports(e);
  return (
    <Fragment>
      <div
        role="row"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && (k.preventDefault(), onToggle())}
        className={cx("grid h-10 cursor-pointer items-center gap-3 border-b border-line px-4 text-[13px] hover:bg-panel-2", COLS, open && "bg-panel-2")}
      >
        <span role="cell" className="num flex items-center gap-1 whitespace-nowrap text-quiet">
          <ChevronRight size={13} className={cx("shrink-0 text-faint transition-transform duration-150", open && "rotate-90")} aria-hidden />
          {e.blockTime ? `${dayMonth(e.blockTime)} ${timeOnly(e.blockTime)}` : "—"}
        </span>
        <span role="cell" className="min-w-0 truncate">{leg ? <TokenBadge mint={leg.mint} symbol={m.symbol} iconUrl={m.iconUrl} size={18} href={href(`/app/tokens/${leg.mint}`)} /> : "—"}</span>
        <span role="cell"><SideBadge kind={e.kind} /></span>
        <span role="cell" className="num truncate text-right">{legText(leg)}</span>
        <span role="cell" className="num truncate text-right text-quiet">{quoteText(e)}</span>
        <span role="cell" className="num text-right">{gbp(e.valueGbp)}</span>
        <span role="cell" className="num text-right text-quiet" title={`${sol(fees.toString(), 6)} SOL`}>{fees ? sol(fees.toString(), 4) : "—"}</span>
        <span role="cell" className="text-right">{e.gainGbp ? <Figure value={gbp(e.gainGbp, { signed: true })} tone="auto" /> : <span className="text-faint">—</span>}</span>
        <span role="cell" className="flex gap-1 overflow-hidden">{e.rules.map((r) => <RuleChip key={r} rule={r} />)}</span>
        <span role="cell"><SolscanLink kind="tx" id={e.signature} /></span>
      </div>
      {open ? (
        <div className="border-b border-line bg-panel-2/60 px-4 pl-10">
          <p className="pt-2 text-[12px] text-faint">{e.blockTime ? dateTime(e.blockTime) : ""}{e.venue ? ` · ${e.venue}` : ""}{e.priceSource !== "none" ? ` · priced from ${e.priceSource === "trade_sol" ? "the SOL in this trade" : e.priceSource === "trade_usdc" ? "the USDC in this trade" : e.priceSource}` : " · not priced"}</p>
          <MatchedLots signature={e.signature} tokens={tokens} decimalsByMint={decimalsByMint} />
        </div>
      ) : null}
    </Fragment>
  );
}

function MobileRow({ e, tokens, href, open, onToggle, decimalsByMint }: RowProps) {
  const leg = mainLeg(e);
  const m = metaFor(tokens, leg?.mint);
  return (
    <div className="border-b border-line px-4 py-3">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            {leg ? <TokenBadge mint={leg.mint} symbol={m.symbol} iconUrl={m.iconUrl} showMint={false} size={18} /> : "—"}
            <SideBadge kind={e.kind} />
          </span>
          <span className="num mt-1 block text-[12.5px] text-quiet">{e.blockTime ? `${dayMonth(e.blockTime)} ${timeOnly(e.blockTime)}` : "—"} · {quoteText(e)}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="num block">{gbp(e.valueGbp)}</span>
          {e.gainGbp ? <Figure value={gbp(e.gainGbp, { signed: true })} tone="auto" className="text-[12.5px]" /> : null}
        </span>
      </button>
      {open ? (
        <div className="mt-2">
          {leg ? <a href={href(`/app/tokens/${leg.mint}`)} className="text-[12.5px] text-quiet underline underline-offset-2">Token page</a> : null}
          <MatchedLots signature={e.signature} tokens={tokens} decimalsByMint={decimalsByMint} />
        </div>
      ) : null}
    </div>
  );
}
