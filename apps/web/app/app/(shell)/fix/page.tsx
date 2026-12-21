"use client";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { useAppHref } from "@/components/shell";
import { Address, Band, Button, ButtonLink, EmptyState, Kbd, PageHead, Skeleton, SolscanLink, TokenBadge, cx } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { useFixit, useInvalidateCalc, useMe } from "@/lib/client/hooks";
import type { FixitChoice, FixitItem, TokenMeta } from "@/lib/client/types";
import { count, dateOnly, MINUS, qty, sol } from "@/lib/format";

const KIND_TITLE: Record<string, string> = {
  transfer_in: "Incoming transfer",
  transfer_out: "Outgoing transfer",
  unpriced_trade: "Trade with no price",
  unknown_event: "Transaction we couldn't read",
  sold_more_than_bought: "Possible missing wallet",
};

/**
 * Fix-it groups. Questions are sorted into plain groups so a trader with hundreds of questions can take them
 * a group at a time: biggest first, filtered by size or token, and answered many at once where the answer
 * is the same. Grouping is display only; every answer is still stored per question (UI-FIX).
 */
const GROUPS = ["missing", "sol_out", "sol_in", "tokens_out", "tokens_in", "unread"] as const;
type Group = (typeof GROUPS)[number];
const GROUP_INFO: Record<Group, { title: string; body: string; mark: string }> = {
  missing: { title: "Possible missing wallets", body: "You sold more of a token than we saw you buy. Usually the buy happened in a wallet you haven't added. Adding it can clear other questions too.", mark: "#FF9857" },
  sol_out: { title: "SOL sent out", body: "SOL you sent to an address we don't know. Often an exchange deposit or another wallet of yours.", mark: "#96E7FE" },
  sol_in: { title: "SOL that arrived", body: "SOL sent to you from an address we don't know. Often an exchange withdrawal or another wallet of yours.", mark: "#ADEDA5" },
  tokens_out: { title: "Tokens sent out", body: "Tokens you sent to an address we don't know, without a trade.", mark: "#9D8FE6" },
  tokens_in: { title: "Tokens that arrived", body: "Tokens sent to you without a trade. Usually airdrops, or tokens moved from another wallet of yours.", mark: "#F0ED92" },
  unread: { title: "Couldn't read", body: "Transactions we couldn't make sense of. Tell us if it was a buy or a sell, or leave it out of your figures. Trades we couldn't price are here too.", mark: "#a8a29e" },
};
const SIZES = ["all", "big", "small"] as const;
const BIG = 1_000_000_000n; // 1 SOL
const SMALL = 10_000_000n; // 0.01 SOL
const PAGE = 50;

function groupOf(i: FixitItem): Group {
  if (i.kind === "sold_more_than_bought") return "missing";
  if (i.kind === "unknown_event" || i.kind === "unpriced_trade") return "unread";
  const tokens = Object.keys(i.payload.amounts).some((m) => m !== "SOL");
  if (i.kind === "transfer_out") return tokens ? "tokens_out" : "sol_out";
  return tokens ? "tokens_in" : "sol_in";
}
const covers = (i: FixitItem) => Math.max(1, Number((i.payload as { count?: number }).count ?? i.payload.signatures.length));
const solAbs = (i: FixitItem) => {
  const raw = i.payload.amounts.SOL;
  if (!raw) return 0n;
  const v = BigInt(raw);
  return v < 0n ? -v : v;
};
const tokenMints = (i: FixitItem) => (i.kind === "sold_more_than_bought" ? [i.groupKey] : Object.keys(i.payload.amounts).filter((m) => m !== "SOL"));
const isSolGroup = (g: Group) => g === "sol_in" || g === "sol_out";
const bulkable = (g: Group) => g !== "missing";
/** Unread-transaction answers name a token: show its symbol rather than the shortened address. */
function choiceLabel(c: FixitChoice, tokens: Record<string, TokenMeta>): string {
  if (!c.event) return c.label;
  const sym = tokens[c.event.mint]?.symbol;
  return sym ? `I ${c.event.kind === "buy" ? "bought" : "sold"} ${sym}` : c.label;
}

export default function Fix() {
  const { data, isLoading } = useFixit("open");
  const answered = useFixit("answered");
  const { data: me } = useMe();
  const invalidate = useInvalidateCalc();
  const href = useAppHref();
  const [groupQ, setGroup] = useQueryState("group", parseAsStringLiteral(GROUPS).withOptions({ history: "push" }));
  const [view, setView] = useQueryState("view", parseAsStringLiteral(["list", "one"] as const).withDefault("list").withOptions({ history: "push" }));
  const [size, setSize] = useQueryState("size", parseAsStringLiteral(SIZES).withDefault("all"));
  const [token, setToken] = useQueryState("token", parseAsString.withDefault(""));
  const [startId, setStartId] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tokens = data?.tokens ?? {};

  const open = useMemo(() => (data?.items ?? []).filter((i) => !done.includes(i.id)), [data, done]);
  const byGroup = useMemo(() => {
    const m = new Map<Group, FixitItem[]>(GROUPS.map((g) => [g, []]));
    for (const i of open) m.get(groupOf(i))!.push(i);
    for (const [g, list] of m) {
      list.sort((a, b) => {
        if (isSolGroup(g)) {
          const d = solAbs(b) - solAbs(a);
          if (d !== 0n) return d > 0n ? 1 : -1;
        }
        return covers(b) - covers(a);
      });
    }
    return m;
  }, [open]);
  const answeredBy = useMemo(() => {
    const m = new Map<Group, number>();
    for (const i of answered.data?.items ?? []) m.set(groupOf(i), (m.get(groupOf(i)) ?? 0) + 1);
    for (const id of done) {
      const i = data?.items.find((x) => x.id === id);
      if (i) m.set(groupOf(i), (m.get(groupOf(i)) ?? 0) + 1);
    }
    return m;
  }, [answered.data, done, data]);

  const nonEmpty = GROUPS.filter((g) => byGroup.get(g)!.length);
  const group: Group | undefined = groupQ && byGroup.get(groupQ)!.length ? groupQ : nonEmpty[0];
  const left = open.length;

  // The list for the chosen group, after the size and token filters.
  const shown = useMemo(() => {
    if (!group) return [];
    return byGroup.get(group)!.filter((i) => {
      if (isSolGroup(group) && size !== "all") {
        const v = solAbs(i);
        if (size === "big" ? v < BIG : v >= SMALL) return false;
      }
      return !token || tokenMints(i).includes(token);
    });
  }, [byGroup, group, size, token]);

  // One by one: the shown list from the chosen item, skipped items to the back.
  const queue = useMemo(() => {
    const from = startId ? Math.max(0, shown.findIndex((i) => i.id === startId)) : 0;
    const ordered = [...shown.slice(from), ...shown.slice(0, from)];
    return [...ordered.filter((i) => !skipped.includes(i.id)), ...ordered.filter((i) => skipped.includes(i.id))];
  }, [shown, startId, skipped]);
  const item = view === "one" ? queue[0] : undefined;

  function pick(g: Group) {
    void setGroup(g);
    void setSize("all");
    void setToken("");
    void setView("list");
    setStartId(null);
  }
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

  // Keyboard in one-by-one view: 1–4 answer, N not sure, S skip (§9.8 keyboard-complete fix-it).
  useEffect(() => {
    if (!item) return;
    const on = (e: KeyboardEvent) => {
      if (busy || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest("input,textarea,select")) return;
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

  const info = group ? GROUP_INFO[group] : null;
  const groupItems = group ? byGroup.get(group)! : [];
  // Shown under the open questions, and still there once everything is answered.
  const answeredList = answered.data?.items.length ? <AnsweredList items={answered.data.items} tokens={answered.data.tokens ?? {}} /> : null;

  return (
    <>
      <PageHead
        title="Fix-it"
        lead={
          <span aria-live="polite">
            {left > 0
              ? `${count(left)} ${left === 1 ? "question" : "questions"} in ${nonEmpty.length} ${nonEmpty.length === 1 ? "group" : "groups"}. Take a group at a time, biggest first, and answer many at once.`
              : "All done. Nothing needs you."}
            {me?.activeJob ? " Recalculating…" : ""}
          </span>
        }
        action={
          item ? (
            <p className="hidden items-center gap-1.5 font-mono text-sm text-(--lc-muted) md:flex">
              <Kbd>1</Kbd>–<Kbd>4</Kbd> answer <Kbd>N</Kbd> not sure <Kbd>S</Kbd> skip
            </p>
          ) : null
        }
      />

      <section className="lc-fill flex flex-col gap-2">
        {!left ? (
          <>
          <Band>
            <EmptyState
              title="Nothing needs you."
              body="Your report's ready. If you add another wallet, anything new will show up here."
              action={<ButtonLink href={href("/app/report")} variant="primary">See your report <ArrowRight size={14} aria-hidden /></ButtonLink>}
            />
          </Band>
          {answeredList}
          </>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-2 lg:grid-cols-[280px_minmax(0,1fr)]">
            {/* Groups: a sidebar on desktop, a scrolling row on small screens. */}
            <nav className="lc-card min-w-0 p-2 lg:sticky lg:top-24" aria-label="Question groups">
              <p className="px-3 pb-2 pt-3 font-mono text-[11px] uppercase tracking-[.08em] text-stone-500 max-lg:hidden">Groups</p>
              <div className="flex gap-1 overflow-x-auto lg:flex-col">
                {GROUPS.map((g) => {
                  const list = byGroup.get(g)!;
                  const n = list.length;
                  const doneN = answeredBy.get(g) ?? 0;
                  if (!n && !doneN) return null;
                  const txs = list.reduce((s, i) => s + covers(i), 0);
                  const active = g === group;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-current={active ? "true" : undefined}
                      disabled={!n}
                      onClick={() => pick(g)}
                      className={cx(
                        "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors max-lg:pr-4",
                        active ? "bg-white/[0.07]" : n ? "hover:bg-white/[0.03]" : "",
                      )}
                    >
                      <span className="size-2 shrink-0" style={{ background: GROUP_INFO[g].mark }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cx("block whitespace-nowrap text-[14px] font-medium", active ? "text-(--lc-main)" : "text-(--lc-subtle)")}>{GROUP_INFO[g].title}</span>
                        <span className="block whitespace-nowrap text-[12px] text-(--lc-muted)">
                          {n ? `${count(txs)} ${txs === 1 ? "transaction" : "transactions"}` : "All answered"}
                          {n && doneN ? ` · ${count(doneN)} done` : ""}
                        </span>
                      </span>
                      {n ? (
                        <span className={cx("num shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[12px]", active ? "bg-[#e7e5e4] text-[#1c1917]" : "bg-white/8 text-(--lc-main)")}>{count(n)}</span>
                      ) : (
                        <Check size={15} className="shrink-0 text-[#a7e68f]" aria-label="Done" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 border-t border-white/8 px-3 pb-2 pt-3 text-[12px] leading-relaxed text-(--lc-muted) max-lg:hidden">
                The number is how many questions are open. Answering one can cover many transactions.
              </p>
            </nav>

            <div className="flex min-w-0 flex-col gap-2">
            {group && info ? (
              view === "one" && item ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-2">
                    <Button variant="ghost" size="sm" onClick={() => { void setView("list"); setStartId(null); }}>
                      <ArrowLeft size={14} aria-hidden /> {info.title}
                    </Button>
                    <span className="font-mono text-[13px] text-(--lc-muted)">{count(queue.length)} left in this group</span>
                  </div>
                  <FixCard key={item.id} n={groupItems.length - queue.length + 1 + (answeredBy.get(group) ?? 0)} item={item} tokens={tokens} busy={busy} error={error} onAnswer={(c) => answer(item, c)} onSkip={() => skip(item)} />
                </>
              ) : (
                <GroupList
                  key={group}
                  group={group}
                  all={groupItems}
                  shown={shown}
                  tokens={tokens}
                  size={size}
                  setSize={(s) => void setSize(s)}
                  token={token}
                  setToken={(t) => void setToken(t)}
                  onOpen={(id) => { setStartId(id); void setView("one"); }}
                  onAnswered={(ids) => setDone((d) => [...d, ...ids])}
                />
              )
            ) : null}
              {answeredList}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/** One group as a list: filters, tick boxes and one answer for many, or open any row to go one by one. */
/** Everything already answered, folded away until asked for. */
function AnsweredList({ items, tokens }: { items: FixitItem[]; tokens: Record<string, TokenMeta> }) {
  return (
    <details className="lc-card group/ans">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 text-[14px] text-(--lc-subtle) hover:text-(--lc-main) max-sm:px-4">
        <span className="flex items-center gap-2"><Check size={14} className="text-[#a7e68f]" aria-hidden /> {count(items.length)} answered</span>
        <span className="text-[13px] text-(--lc-muted) group-open/ans:hidden">Show</span>
        <span className="hidden text-[13px] text-(--lc-muted) group-open/ans:inline">Hide</span>
      </summary>
      <ul className="divide-y divide-white/8 border-t border-white/8 px-6 text-[14px] max-sm:px-4">
        {items.slice(0, 25).map((i) => {
          const picked = i.payload.choices.find((c) => c.id === i.answer?.choiceId);
          const label = picked ? choiceLabel(picked, tokens) : i.answer?.choiceId;
          return (
            <li key={i.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 truncate text-(--lc-muted)">
                {i.payload.question}
                {i.payload.counterparty ? <span className="ml-1.5 font-mono text-xs text-stone-500">{i.payload.counterparty.slice(0, 4)}…{i.payload.counterparty.slice(-4)}</span> : null}
              </span>
              <span className="shrink-0 text-(--lc-main)">{label}</span>
            </li>
          );
        })}
      </ul>
      {items.length > 25 ? <p className="px-6 pb-4 pt-1 text-sm text-(--lc-muted) max-sm:px-4">and {count(items.length - 25)} more</p> : null}
    </details>
  );
}

function GroupList({
  group, all, shown, tokens, size, setSize, token, setToken, onOpen, onAnswered,
}: {
  group: Group; all: FixitItem[]; shown: FixitItem[]; tokens: Record<string, TokenMeta>;
  size: (typeof SIZES)[number]; setSize: (s: (typeof SIZES)[number]) => void; token: string; setToken: (t: string) => void;
  onOpen: (id: string) => void; onAnswered: (ids: string[]) => void;
}) {
  const info = GROUP_INFO[group];
  const invalidate = useInvalidateCalc();
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [choice, setChoice] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Answers every shown question shares (for unread transactions that's usually just "Leave it out").
  const answerable = shown.filter((i) => i.payload.choices.length > 0);
  const choices = (answerable[0]?.payload.choices ?? []).filter(
    (c) => !c.linkWallet && !c.event && answerable.every((i) => i.payload.choices.some((x) => x.id === c.id)),
  );
  const canBulk = bulkable(group) && choices.length > 0;
  const visible = shown.slice(0, limit);
  const target = (picked.size ? shown.filter((i) => picked.has(i.id)) : shown).filter((i) => i.payload.choices.length > 0);

  // Tokens that appear most in this group, for the token filter.
  const topTokens = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of all) for (const t of tokenMints(i)) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 30);
  }, [all]);

  useEffect(() => {
    setPicked(new Set());
    setLimit(PAGE);
  }, [size, token]);

  function toggle(id: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  async function apply() {
    if (!choice || !target.length) return;
    setSaving(true);
    setMsg(null);
    try {
      const kind = group === "unread" ? "unknown_event" : group === "sol_out" || group === "tokens_out" ? "transfer_out" : "transfer_in";
      const ids = target.map((i) => i.id);
      const r = await api<{ answered: number }>("/api/fixit/bulk", { method: "POST", json: { kind, choiceId: choice, ids } });
      onAnswered(ids);
      setPicked(new Set());
      setChoice("");
      setMsg(`Answered ${count(r.answered)}. Recalculating your figures.`);
      invalidate();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const pickable = visible.filter((i) => i.payload.choices.length);
  const allPicked = pickable.length > 0 && pickable.every((i) => picked.has(i.id));
  return (
    <div className="lc-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/8 px-6 py-5 max-sm:px-4">
        <div className="min-w-0 max-w-[62ch]">
          <h2 className="flex items-center gap-2 app-h2">
            <span className="size-2" style={{ background: info.mark }} aria-hidden />
            {info.title}
          </h2>
          <p className="mt-1 text-[14px] leading-relaxed text-(--lc-muted)">{info.body}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {group === "missing" ? <ButtonLink href="/app/start" size="sm" variant="primary">Add a wallet</ButtonLink> : null}
          {shown.length ? (
            <Button size="sm" variant="secondary" onClick={() => onOpen(shown[0]!.id)}>
              Go one by one <ArrowRight size={14} aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>

      {(isSolGroup(group) || topTokens.length > 1) ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-6 py-3 text-sm max-sm:px-4">
          {isSolGroup(group)
            ? SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={size === s}
                  onClick={() => setSize(s)}
                  className={cx("h-8 rounded-lg border px-3 font-medium", size === s ? "border-transparent bg-[#e7e5e4] text-[#1c1917]" : "border-white/10 text-(--lc-muted) hover:text-(--lc-main)")}
                >
                  {s === "all" ? "Biggest first" : s === "big" ? "1 SOL or more" : "Under 0.01 SOL"}
                </button>
              ))
            : (
              <label className="flex items-center gap-2 text-(--lc-muted)">
                Token
                <select value={token} onChange={(e) => setToken(e.target.value)} className="lc-input h-8 py-0 pl-2.5 pr-7 text-sm">
                  <option value="">All tokens</option>
                  {topTokens.map(([m, n]) => (
                    <option key={m} value={m}>{tokens[m]?.symbol ?? `${m.slice(0, 4)}…${m.slice(-4)}`} · {n}</option>
                  ))}
                </select>
              </label>
            )}
          <span className="ml-auto font-mono text-[12px] text-(--lc-muted)">{count(shown.length)} of {count(all.length)}</span>
        </div>
      ) : null}

      {canBulk && shown.length ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/8 bg-black/20 px-6 py-3 text-sm text-(--lc-subtle) max-sm:px-4">
          <span>{picked.size ? `Answer ${count(target.length)} ticked as` : `Answer all ${count(target.length)} shown as`}</span>
          <select value={choice} onChange={(e) => setChoice(e.target.value)} className="lc-input h-8 py-0 pl-2.5 pr-7 text-sm" aria-label="Answer">
            <option value="">Choose an answer</option>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <Button size="sm" disabled={!choice || saving} onClick={apply}>{saving ? "Saving…" : "Apply"}</Button>
          {msg ? <span className="text-(--lc-main)" role="status">{msg}</span> : null}
          <span className="basis-full text-xs text-(--lc-muted)">
            {group === "unread"
              ? "\"I bought…\" and \"I sold…\" name a token, so answer those one by one."
              : "\"Another wallet of mine\" isn't offered here: add those wallets one at a time so we read their history."}
          </span>
        </div>
      ) : null}

      {shown.length ? (
        <ul className="divide-y divide-white/8">
          {canBulk ? (
            <li className="flex items-center gap-3 px-6 py-2 text-[12px] text-(--lc-muted) max-sm:px-4">
              <input
                type="checkbox"
                className="size-4 accent-[#a7e68f]"
                checked={allPicked}
                onChange={() => setPicked(allPicked ? new Set() : new Set(visible.filter((i) => i.payload.choices.length).map((i) => i.id)))}
                aria-label="Tick all shown"
              />
              Tick all shown
            </li>
          ) : null}
          {visible.map((i) => (
            <Row key={i.id} i={i} group={group} tokens={tokens} picked={picked.has(i.id)} onPick={canBulk && i.payload.choices.length ? () => toggle(i.id) : undefined} onOpen={() => onOpen(i.id)} />
          ))}
        </ul>
      ) : (
        <p className="px-6 py-10 text-center text-sm text-(--lc-muted)">Nothing here with that filter.</p>
      )}
      {shown.length > limit ? (
        <div className="border-t border-white/8 px-6 py-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + PAGE)}>Show {count(Math.min(PAGE, shown.length - limit))} more</Button>
        </div>
      ) : null}
    </div>
  );
}

function Amounts({ amounts, tokens, max = 2 }: { amounts: Record<string, string>; tokens: Record<string, TokenMeta>; max?: number }) {
  const list = Object.entries(amounts);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      {list.slice(0, max).map(([mint, raw]) => {
        const m = tokens[mint];
        const neg = raw.startsWith("-");
        const abs = raw.replace("-", "");
        return (
          <span key={mint} className="flex min-w-0 items-center gap-1.5">
            <span className="num font-mono text-[13.5px] text-(--lc-main)">{neg ? MINUS : "+"}{mint === "SOL" ? sol(abs, 4) : m?.decimals != null ? qty(abs, m.decimals) : abs}</span>
            <TokenBadge mint={mint} symbol={m?.symbol ?? null} iconUrl={m?.iconUrl ?? null} size={16} showMint={false} />
          </span>
        );
      })}
      {list.length > max ? <span className="text-[12px] text-(--lc-muted)">+{list.length - max} more</span> : null}
    </span>
  );
}

function Row({ i, group, tokens, picked, onPick, onOpen }: { i: FixitItem; group: Group; tokens: Record<string, TokenMeta>; picked: boolean; onPick?: () => void; onOpen: () => void }) {
  const p = i.payload;
  const n = covers(i);
  return (
    <li className={cx("flex items-center gap-3 px-6 py-3 max-sm:flex-wrap max-sm:px-4", picked && "bg-white/[0.03]")}>
      {onPick ? <input type="checkbox" className="size-4 shrink-0 accent-[#a7e68f]" checked={picked} onChange={onPick} aria-label="Tick this question" /> : null}
      <div className="min-w-0 flex-1">
        {group === "missing" ? (
          <TokenBadge mint={i.groupKey} symbol={tokens[i.groupKey]?.symbol ?? null} iconUrl={tokens[i.groupKey]?.iconUrl ?? null} size={16} />
        ) : group === "unread" ? (
          Object.keys(p.amounts).length ? <Amounts amounts={p.amounts} tokens={tokens} max={3} /> : <span className="text-[14px] text-(--lc-main)">{KIND_TITLE[i.kind]}</span>
        ) : (
          <Amounts amounts={p.amounts} tokens={tokens} />
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[12px] text-(--lc-muted)">
          {p.counterparty ? <span>{p.direction === "in" ? "from" : "to"} <Address value={p.counterparty} head={4} tail={4} /></span> : null}
          <span>{count(n)} {n === 1 ? "transaction" : "transactions"}</span>
          {p.firstSeen ? <span>{dateOnly(p.firstSeen * 1000)}{p.lastSeen && p.lastSeen !== p.firstSeen ? ` – ${dateOnly(p.lastSeen * 1000)}` : ""}</span> : null}
          {group === "unread" || group === "missing" ? <SolscanLink kind="tx" id={p.signatures[0]!} label="Solscan" /> : null}
        </div>
      </div>
      <Button size="sm" variant="ghost" onClick={onOpen} className="shrink-0">
        {group === "missing" || !i.payload.choices.length ? "Look" : "Answer"} <ArrowRight size={13} aria-hidden />
      </Button>
    </li>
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
                  {choiceLabel(c, tokens)}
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
                    <span className="text-stone-500">· treat as &ldquo;{choiceLabel(def, tokens).toLowerCase()}&rdquo;</span>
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
