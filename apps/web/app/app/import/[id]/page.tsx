"use client";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CountUp } from "@/components/count-up";
import { DotBar, DotRing } from "@/components/dots";
import { Mark } from "@/components/shell";
import { Button, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { ImportJob } from "@/lib/client/types";
import { short } from "@/lib/format";

const STEPS: { key: ImportJob["stage"]; label: string; note: string }[] = [
  { key: "fetching", label: "Fetching", note: "Downloading every transaction from your wallets" },
  { key: "reading", label: "Reading trades", note: "Working out what went in and out of each transaction" },
  { key: "pricing", label: "Pricing", note: "Pricing each trade from the SOL side, at that minute" },
  { key: "calculating", label: "Calculating", note: "Matching every sale with its buys, token by token" },
];
const ORDER = ["fetching", "reading", "pricing", "calculating", "done"];

/** Import progress (UI-IMP). Job state lives on the server, so a reload picks up where it was. */
export default function ImportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // Where to go when done, e.g. back to checkout after signing in there. App pages only.
  const want = useSearchParams().get("next");
  const next = want && /^\/app\/(?!\/)/.test(want) ? want : "/app";
  const [retrying, setRetrying] = useState(false);
  const { data: job, error } = useQuery({
    queryKey: ["import", id],
    queryFn: () => api<ImportJob>(`/api/imports/${id}`),
    refetchInterval: (q) => (q.state.data && ["done", "failed", "cancelled"].includes(q.state.data.status) ? false : 1000),
  });

  const routed = useRef(false);
  useEffect(() => {
    if (job?.status === "done" && !routed.current) {
      routed.current = true;
      const t = setTimeout(() => router.replace(next), 1400);
      return () => clearTimeout(t);
    }
  }, [job?.status, router, next]);

  // Polite live region, throttled to every 5 s (§9.8).
  const [announce, setAnnounce] = useState("");
  const latest = useRef("");
  latest.current = job ? `${STEPS.find((s) => s.key === job.stage)?.label ?? "Done"}. ${job.progress.counters?.swaps ?? 0} swaps found.` : "";
  useEffect(() => {
    const t = setInterval(() => setAnnounce(latest.current), 5000);
    return () => clearInterval(t);
  }, []);

  async function retry() {
    setRetrying(true);
    const { jobId } = await api<{ jobId: string }>("/api/imports", { method: "POST" });
    router.replace(`/app/import/${jobId}${next === "/app" ? "" : `?next=${encodeURIComponent(next)}`}`);
    setRetrying(false);
  }

  const stageIdx = job ? ORDER.indexOf(job.status === "done" ? "done" : job.stage) : 0;
  const wallets = Object.entries(job?.progress.wallets ?? {});
  const counters = job?.progress.counters;
  const fetched = wallets.reduce((a, [, w]) => a + w.fetched, 0);
  const failed = job?.status === "failed" || job?.status === "cancelled";
  const done = job?.status === "done";

  const counterCells = [
    { label: "Transactions", value: counters?.transactions || fetched, fmt: undefined, color: "#ADEDA5" },
    { label: "Swaps", value: counters?.swaps ?? 0, fmt: undefined, color: "#9D8FE6" },
    { label: "Tokens", value: counters?.tokens ?? 0, fmt: undefined, color: "#FF9857" },
    { label: "Fees paid", value: Number(counters?.feesLamports ?? 0) / 1e9, fmt: (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} SOL`, color: "#96E7FE" },
  ];

  return (
    <div className="lc">
      <main className="lc-frame flex min-h-dvh flex-col">
        <nav className="lc-nav px-4 backdrop-blur-xl" aria-label="Main">
          <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
            <span className="flex select-none items-center gap-1.5">
              <Mark />
              <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
            </span>
            <Link href="/app" className="font-medium text-(--lc-subtle) hover:text-(--lc-main)">
              <span className="max-sm:hidden">Leave, keep going in the background</span>
              <span className="sm:hidden">Leave</span>
            </Link>
          </div>
        </nav>
        <p className="sr-only" aria-live="polite">{announce}</p>

        <section className="lc-fill">
          <div className="lc-scheme-light overflow-hidden rounded-xl bg-[#0b1d0b] p-4 max-sm:p-3">
            <div className="grid border border-white/30 lg:grid-cols-2">
              <div className="flex flex-col">
                <div className="grow px-12 py-10 max-sm:px-6 max-sm:py-8">
                  <span className="inline-flex items-center gap-2 rounded-lg border border-white/30 py-1 pl-3 pr-3 font-mono text-sm text-stone-200">
                    step 2 of 2 · import
                  </span>
                  <h1 className="mt-6 max-w-[16ch] font-mono text-[clamp(1.75rem,1.5rem+3vw,3.125rem)] font-[350] leading-none tracking-tighter text-white">
                    {done ? "All read." : failed ? "The import stopped." : job?.status === "queued" ? "Getting ready." : "Reading your wallets."}
                  </h1>
                  <p className="mt-6 max-w-[38ch] text-balance text-xl leading-tight text-stone-200">
                    {failed
                      ? job?.error ?? "Something went wrong on our side."
                      : done
                        ? next === "/app" ? "Your figures are ready. Opening your dashboard." : "Your figures are ready. Taking you back."
                        : STEPS.find((s) => s.key === job?.stage)?.note ?? "This usually takes a minute or two."}
                  </p>
                  {failed || error ? (
                    <div className="mt-6 flex flex-wrap items-center gap-4">
                      <Button variant="light" size="lg" onClick={retry} loading={retrying}>Try again</Button>
                      <Link href="/app" className="lc-btn lc-btn-outline-light">Back to dashboard</Link>
                    </div>
                  ) : null}
                </div>
                <ol aria-label="Import steps">
                  {STEPS.map((st, i) => {
                    const state = stageIdx > i ? "done" : stageIdx === i && !failed ? "active" : "todo";
                    return (
                      <li
                        key={st.key}
                        aria-current={state === "active" ? "step" : undefined}
                        className={cx("flex items-center gap-3 border-t border-white/30 px-12 py-3.5 font-mono text-sm max-sm:px-6", state === "todo" ? "text-white/35" : "text-white")}
                      >
                        <span className="w-[2ch] shrink-0 text-[#a7e68f]">
                          {state === "done" ? <Check size={14} aria-hidden /> : state === "active" ? <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#a7e68f]" aria-hidden /> : String(i + 1).padStart(2, "0")}
                        </span>
                        {st.label}
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="grid grid-cols-2 border-t border-white/30 lg:border-l lg:border-t-0">
                <div className="col-span-2 grid min-h-[240px] place-items-center border-b border-white/30 py-8">
                  <DotRing value={done ? 1 : Math.min(stageIdx, 4) / 4} size={200} label={`${Math.round((done ? 1 : Math.min(stageIdx, 4) / 4) * 100)}% done`} />
                </div>
                {counterCells.map((c, i) => (
                  <div key={c.label} className={cx("flex min-h-[130px] flex-col justify-end gap-1.5 p-6 max-sm:p-4", i % 2 === 1 && "border-l border-white/30", i > 1 && "border-t border-white/30")}>
                    <span className="font-mono text-xs font-medium uppercase tracking-[.06em]" style={{ color: c.color }}>{c.label}</span>
                    {job ? (
                      <CountUp value={c.value} {...(c.fmt ? { format: c.fmt } : {})} className="block font-mono text-[clamp(1.5rem,1.2rem+1.4vw,2.25rem)] font-[350] leading-none tracking-tighter text-white" />
                    ) : (
                      <span className="skeleton block h-9 w-24" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="lc-fill">
          <div className="lc-card p-6">
            <span className="lc-card-tag"><span className="lc-card-tag-mark text-[#ADEDA5]">✲</span>Wallets</span>
            <ul className="mt-5 divide-y divide-white/8">
              {wallets.length === 0
                ? [0, 1].map((i) => <li key={i} className="py-3"><span className="skeleton block h-8" /></li>)
                : wallets.map(([wid, w]) => (
                    <li key={wid} className="py-4">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-mono text-(--lc-main)">{short(w.address)}</span>
                        <span className="num font-mono text-(--lc-muted)">
                          {w.fetched ? `${w.fetched.toLocaleString("en-GB")} new transactions` : w.done ? "up to date" : "waiting"}
                          {w.done ? <Check size={14} className="ml-1.5 inline text-[#a7e68f]" aria-label="done" /> : null}
                        </span>
                      </div>
                      <div className="mt-3">
                        <DotBar ratio={w.done || stageIdx > 0 ? 1 : w.fetched ? 0.66 : 0} tone="accent" count={48} />
                      </div>
                    </li>
                  ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
