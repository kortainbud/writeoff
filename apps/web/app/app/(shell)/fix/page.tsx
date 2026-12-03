"use client";
import { ArrowRight, Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAppHref } from "@/components/shell";
import { Address, Band, Button, ButtonLink, EmptyState, Kbd, PageHead, Panel, Skeleton, SolscanLink, TokenBadge, cx } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { useFixit, useInvalidateCalc, useMe } from "@/lib/client/hooks";
import type { FixitItem, TokenMeta } from "@/lib/client/types";
import { count, dateOnly, MINUS, qty, sol } from "@/lib/format";

const KIND_TITLE: Record<string, string> = {
  transfer_in: "Incoming transfer",
  transfer_out: "Outgoing transfer",
  unpriced_trade: "Trade with no price",
  unknown_event: "Transaction we couldn't read",
  sold_more_than_bought: "Possible missing wallet",
};

/** Fix-it (UI-FIX): one question at a time, one-click answers, keys 1–4 on desktop. */
export default function Fix() {
  const { data, isLoading } = useFixit("open");
  const answered = useFixit("answered");
  const { data: me } = useMe();
  const invalidate = useInvalidateCalc();
  const href = useAppHref();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queue = useMemo(() => {
    const open = (data?.items ?? []).filter((i) => !done.includes(i.id));
    // Skipped items go to the back of the line.
    return [...open.filter((i) => !skipped.includes(i.id)), ...open.filter((i) => skipped.includes(i.id))];
  }, [data, done, skipped]);
  const item = queue[0];
  const left = queue.length;
  const answeredCount = (answered.data?.items.length ?? 0) + done.length;

  async function answer(it: FixitItem, choiceId: string) {
    setBusy(choiceId);
    setError(null);
    try {
      await api(`/api/fixit/${it.id}/answer`, { method: "POST", json: { choiceId } });
      setDone((d) => [...d, it.id]);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(null);
    }
  }
  function skip(it: FixitItem) {
    setSkipped((s) => [...s.filter((x) => x !== it.id), it.id]);
  }

  // Keyboard: 1–4 answer, N not sure, S skip (§9.8 keyboard-complete fix-it).
  useEffect(() => {
    if (!item) return;
    const on = (e: KeyboardEvent) => {
      if (busy || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest("input,textarea")) return;
      const n = Number(e.key);
      const choices = item.payload.choices;
      if (n >= 1 && n <= choices.length) void answer(item, choices[n - 1]!.id);
      else if (e.key.toLowerCase() === "n" && item.payload.defaultChoice) void answer(item, item.payload.defaultChoice);
      else if (e.key.toLowerCase() === "s") skip(item);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  if (isLoading) {
    return (
      <div aria-busy>
        <PageHead title="Fix-it" lead="Loading your questions…" />
        <section className="lc-fill"><div className="h-[420px] rounded-xl bg-neutral-900 p-12"><Skeleton className="h-10 w-2/3" /><Skeleton className="mt-6 h-16" /></div></section>
      </div>
    );
  }

  return (
    <>
      <PageHead
        title="Fix-it"
        lead={
          <span aria-live="polite">
            {left > 0 ? `${count(left)} ${left === 1 ? "thing needs" : "things need"} you before the figures are final. One click each.` : "All done. Nothing needs you."}
            {me?.activeJob ? " Recalculating…" : ""}
          </span>
        }
        action={
          left > 0 ? (
            <p className="hidden items-center gap-1.5 font-mono text-sm text-(--lc-muted) md:flex">
              <Kbd>1</Kbd>–<Kbd>4</Kbd> answer <Kbd>N</Kbd> not sure <Kbd>S</Kbd> skip
            </p>
          ) : null
        }
      />

      <section className="lc-fill flex flex-col gap-2">
        {(data?.items ?? []).filter((i) => i.kind === "transfer_out" || i.kind === "transfer_in").length > 1 ? <BulkAnswer items={data!.items} /> : null}
        {!item ? (
          <Band>
            <EmptyState
              title="Nothing needs you."
              body="Your report's ready. If you add another wallet, anything new will show up here."
              action={<ButtonLink href={href("/app/report")} variant="primary">See your report <ArrowRight size={14} aria-hidden /></ButtonLink>}
            />
          </Band>
        ) : (
          <FixCard key={item.id} n={answeredCount + 1} item={item} tokens={data?.tokens ?? {}} busy={busy} error={error} onAnswer={(c) => answer(item, c)} onSkip={() => skip(item)} />
        )}

        {answered.data?.items.length || done.length ? (
          <Panel title="Answered" mark="#ADEDA5" bodyClass="px-6 pb-3">
            <ul className="divide-y divide-white/8 text-[15px]">
              {(answered.data?.items ?? []).map((i) => {
                const label = i.payload.choices.find((c) => c.id === i.answer?.choiceId)?.label ?? i.answer?.choiceId;
                return (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0 truncate text-(--lc-muted)">
                      {i.payload.question}
                      {i.payload.counterparty ? <span className="ml-1.5 font-mono text-xs text-stone-500">{i.payload.counterparty.slice(0, 4)}…{i.payload.counterparty.slice(-4)}</span> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-(--lc-main)">
                      <Check size={14} className="text-[#a7e68f]" aria-hidden /> {label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ) : null}
      </section>
    </>
  );
}

/** One question, in the landing page's dark split panel: question and answers left, evidence right. */
function FixCard({ n, item, tokens, busy, error, onAnswer, onSkip }: { n: number; item: FixitItem; tokens: Record<string, TokenMeta>; busy: string | null; error: string | null; onAnswer: (c: string) => void; onSkip: () => void }) {
  const p = item.payload;
  const covers = p.signatures.length;
  const amounts = Object.entries(p.amounts);
  const def = p.choices.find((c) => c.id === p.defaultChoice);
  return (
    <section className="fade-in lc-scheme-light overflow-hidden rounded-xl bg-neutral-900 p-4 max-sm:p-3" aria-labelledby="fix-q">
      <div className="grid border border-white/15 lg:grid-cols-2">
        <div className="flex flex-col">
          <div className="flex grow gap-6 px-12 py-10 max-sm:gap-4 max-sm:px-6 max-sm:py-8">
            <span className="font-mono text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-[350] leading-[1.05] tracking-tighter text-stone-500">{String(n).padStart(2, "0")}</span>
            <div className="min-w-0">
              <h2 id="fix-q" className="max-w-[22ch] font-mono text-[clamp(1.5rem,1.2rem+1.8vw,2.25rem)] font-[350] leading-[1.1] tracking-tighter text-white">{p.question}</h2>
              <p className="mt-5 max-w-[38ch] text-balance text-xl leading-tight text-stone-400">{KIND_TITLE[item.kind] ?? "Question"}</p>
            </div>
          </div>
          <div>
            {p.choices.length ? (
              p.choices.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => onAnswer(c.id)}
                  disabled={!!busy}
                  className={cx(
                    "flex w-full cursor-pointer items-center gap-3 border-t border-white/15 px-12 py-4 text-left font-mono text-sm text-stone-300 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50 max-sm:px-6",
                    busy === c.id && "bg-white/5 text-white",
                  )}
                >
                  <span className="w-[2ch] shrink-0 text-[#a7e68f]">{i + 1}</span>
                  {c.label}
                </button>
              ))
            ) : (
              <p className="border-t border-white/15 px-12 py-4 text-[15px] text-stone-400 max-sm:px-6">
                {item.kind === "sold_more_than_bought"
                  ? "If you bought this in another wallet, add that wallet and we'll match it up."
                  : "Have a look on Solscan. There's no one-click answer for this yet, so skip it for now."}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 px-10 py-3 max-sm:px-4">
              <div className="flex items-center gap-1">
                {def ? (
                  <Button variant="ghost" size="sm" onClick={() => onAnswer(def.id)} disabled={!!busy}>
                    I&apos;m not sure
                    <span className="text-stone-500">· treat as &ldquo;{def.label.toLowerCase()}&rdquo;</span>
                  </Button>
                ) : null}
                {item.kind === "sold_more_than_bought" ? <ButtonLink href="/app/start" size="sm" variant="outline-light">Add a wallet</ButtonLink> : null}
              </div>
              <Button variant="ghost" size="sm" onClick={onSkip} disabled={!!busy}>Skip for now</Button>
            </div>
            {error ? <p role="alert" className="border-t border-white/15 px-12 py-3 text-sm text-[#ff6568] max-sm:px-6">{error}</p> : null}
          </div>
        </div>

        <div className="border-white/15 max-lg:border-t lg:border-l">
          <dl className="flex h-full flex-col justify-end gap-5 px-6 pb-6 pt-10 font-mono text-sm leading-[1.7] max-sm:pt-6">
            <p className="text-stone-500"># the evidence</p>
            {amounts.length ? (
              <div>
                <dt className="text-stone-500">amount</dt>
                <dd className="mt-1 space-y-1">
                  {amounts.map(([mint, raw]) => {
                    const m = tokens[mint];
                    const neg = raw.startsWith("-");
                    const abs = raw.replace("-", "");
                    return (
                      <div key={mint} className="flex items-center gap-2 text-stone-200">
                        <span className="num">{neg ? MINUS : "+"}{mint === "SOL" ? sol(abs, 4) : m?.decimals != null ? qty(abs, m.decimals) : abs}</span>
                        <TokenBadge mint={mint} symbol={m?.symbol ?? null} iconUrl={m?.iconUrl ?? null} size={16} />
                      </div>
                    );
                  })}
                </dd>
              </div>
            ) : null}
            {p.counterparty ? (
              <div>
                <dt className="text-stone-500">{p.direction === "in" ? "from" : "to"}</dt>
                <dd className="mt-1 text-stone-200"><Address value={p.counterparty} head={6} tail={6} /></dd>
              </div>
            ) : null}
            {p.firstSeen ? (
              <div>
                <dt className="text-stone-500">when</dt>
                <dd className="num mt-1 text-stone-200">{dateOnly(p.firstSeen * 1000)}{p.lastSeen && p.lastSeen !== p.firstSeen ? ` – ${dateOnly(p.lastSeen * 1000)}` : ""}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-stone-500">transactions</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-200">
                {p.signatures.slice(0, 3).map((s, i) => <SolscanLink key={s} kind="tx" id={s} label={`#${i + 1}`} />)}
                {covers > 1 ? <span className="text-stone-500">one answer covers all {covers}</span> : null}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

const BULK: Record<"transfer_out" | "transfer_in", { title: string; choices: [string, string][] }> = {
  transfer_out: { title: "outgoing transfers", choices: [["own_exchange", "My exchange account"], ["payment", "I paid or sold it to someone"], ["burn", "I burned it"]] },
  transfer_in: { title: "incoming transfers", choices: [["own_exchange", "Bought on an exchange"], ["income", "Payment or income"], ["gift", "An airdrop or gift"]] },
};

/** One answer for every open transfer question of a kind (a rule), then one recalculation. */
function BulkAnswer({ items }: { items: FixitItem[] }) {
  const invalidate = useInvalidateCalc();
  const [kind, setKind] = useState<"transfer_out" | "transfer_in">(() => (items.some((i) => i.kind === "transfer_out") ? "transfer_out" : "transfer_in"));
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const n = items.filter((i) => i.kind === kind).length;
  if (!n && !msg) return null;
  return (
    <details className="lc-card px-6 py-4 max-sm:px-4">
      <summary className="cursor-pointer text-sm font-medium text-(--lc-main)">Answer many at once</summary>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-(--lc-subtle)">
        <span>Treat all</span>
        <select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setChoice(""); }} className="lc-input h-9 py-1 pl-2.5 pr-7 text-sm">
          {(["transfer_out", "transfer_in"] as const).map((k) => {
            const c = items.filter((i) => i.kind === k).length;
            return c ? <option key={k} value={k}>{count(c)} {BULK[k].title}</option> : null;
          })}
        </select>
        <span>as</span>
        <select value={choice} onChange={(e) => setChoice(e.target.value)} className="lc-input h-9 py-1 pl-2.5 pr-7 text-sm">
          <option value="">Choose an answer</option>
          {BULK[kind].choices.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <Button
          size="sm"
          disabled={!choice || busy}
          onClick={async () => {
            setBusy(true);
            setMsg(null);
            try {
              const r = await api<{ answered: number }>("/api/fixit/bulk", { method: "POST", json: { kind, choiceId: choice } });
              setMsg(`Answered ${count(r.answered)}. Recalculating your figures.`);
              setChoice("");
              invalidate();
            } catch (e) {
              setMsg(e instanceof ApiError ? e.message : "That didn't save. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Saving…" : `Apply to ${count(n)}`}
        </Button>
      </div>
      <p className="mt-3 text-xs text-(--lc-muted)">&quot;Another wallet of mine&quot; isn&apos;t offered here: add those wallets one at a time so we read their history.</p>
      {msg ? <p className="mt-2 text-sm text-(--lc-main)" role="status">{msg}</p> : null}
    </details>
  );
}
