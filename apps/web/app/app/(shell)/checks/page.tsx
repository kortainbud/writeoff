"use client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useAppHref } from "@/components/shell";
import { Button, EmptyState, PageHead, Panel, Skeleton, StatCard, TokenBadge } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useFixit } from "@/lib/client/hooks";
import type { TokenMeta } from "@/lib/client/types";
import { count, dateTime, qty, short } from "@/lib/format";

interface Mismatch {
  wallet: { address: string; label: string | null };
  mint: string;
  decimals: number;
  calculatedRaw: string;
  onChainRaw: string;
  differenceRaw: string;
}
interface BalanceCheck {
  checkedAt: string;
  lastImportAt: string | null;
  walletsChecked: number;
  tokensChecked: number;
  mismatches: Mismatch[];
  tokens: Record<string, TokenMeta>;
}

/**
 * Checks: is the history complete? Balance verification against the chain, and every token sold
 * beyond what we saw bought (negative balance). Both point at the same fix: a missing wallet or
 * transfer.
 */
export default function ChecksPage() {
  const href = useAppHref();
  const check = useMutation({ mutationFn: () => api<BalanceCheck>("/api/checks/balances") });
  const { data: fix, isLoading: fixLoading } = useFixit("open");
  const oversold = (fix?.items ?? []).filter((i) => i.kind === "sold_more_than_bought");
  const r = check.data;

  return (
    <>
      <PageHead
        title="Checks"
        lead="Is your history complete? We compare what your trades add up to with what your wallets actually hold, and flag anything you sold that we never saw you get."
      />
      <section className="lc-fill flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <StatCard label="Tokens checked" loading={check.isPending} value={r ? count(r.tokensChecked) : "–"} sub={r ? `${count(r.walletsChecked)} wallets` : "run a balance check"} />
          <StatCard label="Balances that match" loading={check.isPending} value={r ? count(r.tokensChecked - r.mismatches.length) : "–"} />
          <StatCard label="Balances that don't" loading={check.isPending} value={r ? count(r.mismatches.length) : "–"} tone={r?.mismatches.length ? "loss" : undefined} />
          <StatCard label="Sold more than bought" loading={fixLoading} value={count(oversold.length)} sub="tokens" tone={oversold.length ? "loss" : undefined} />
        </div>

        <Panel
          title="Balance check"
          mark="#4AB35A"
          action={<Button size="sm" onClick={() => check.mutate()} disabled={check.isPending}>{check.isPending ? "Checking…" : r ? "Check again" : "Run balance check"}</Button>}
          bodyClass="pb-2"
        >
          {check.isPending ? (
            <div className="space-y-2 px-6">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
          ) : check.isError ? (
            <p className="px-6 pb-4 text-sm text-[#ff8a7a]">{check.error instanceof Error ? check.error.message : "The check didn't complete. Try again."}</p>
          ) : !r ? (
            <p className="px-6 pb-5 text-[15px] text-(--lc-subtle)">
              Reads what each of your wallets holds right now and compares it with what your imported trades add up to, token by token. SOL isn&apos;t
              included, because fees and account rent are kept out of its history on purpose.
            </p>
          ) : r.mismatches.length === 0 ? (
            <EmptyState title="Every balance matches" body={`All ${count(r.tokensChecked)} token balances add up. Checked ${dateTime(r.checkedAt)}.`} />
          ) : (
            <>
              <p className="px-6 pb-3 text-sm text-(--lc-muted)">
                Usually a wallet that isn&apos;t added, or trades since your last import{r.lastImportAt ? ` (${dateTime(r.lastImportAt)})` : ""}. Re-import first, then look at what&apos;s left.
              </p>
              <div className="overflow-x-auto">
                <table className="lc-table min-w-[680px]">
                  <thead>
                    <tr>
                      <th scope="col" className="pl-6 font-medium">Token</th>
                      <th scope="col" className="font-normal">Wallet</th>
                      <th scope="col" className="text-right font-normal">Your trades say</th>
                      <th scope="col" className="text-right font-normal">Wallet holds</th>
                      <th scope="col" className="pr-6 text-right font-medium">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.mismatches.map((m) => (
                      <tr key={m.wallet.address + m.mint} className="h-12">
                        <td className="pl-6">
                          <TokenBadge mint={m.mint} symbol={r.tokens[m.mint]?.symbol ?? null} iconUrl={r.tokens[m.mint]?.iconUrl ?? null} href={href(`/app/tokens/${m.mint}?view=ledger`)} />
                        </td>
                        <td className="num text-quiet">{m.wallet.label || short(m.wallet.address)}</td>
                        <td className="num text-right">{qty(m.calculatedRaw, m.decimals)}</td>
                        <td className="num text-right">{qty(m.onChainRaw, m.decimals)}</td>
                        <td className={`num pr-6 text-right ${m.differenceRaw.startsWith("-") ? "text-loss" : "text-gain"}`}>
                          {m.differenceRaw.startsWith("-") ? "−" : "+"}{qty(m.differenceRaw, m.decimals)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Sold more than we saw you buy" mark="#ffd541" bodyClass="pb-2">
          {fixLoading ? (
            <div className="space-y-2 px-6">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
          ) : oversold.length === 0 ? (
            <EmptyState title="No negative balances" body="Every token you sold, we saw you get first." />
          ) : (
            <table className="lc-table">
              <thead>
                <tr>
                  <th scope="col" className="pl-6 font-medium">Token</th>
                  <th scope="col" className="text-right font-normal">Sales affected</th>
                  <th scope="col" className="pr-6 text-right font-normal"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {oversold.map((i) => (
                  <tr key={i.id} className="h-12">
                    <td className="pl-6"><TokenBadge mint={i.groupKey} symbol={fix?.tokens[i.groupKey]?.symbol ?? null} iconUrl={fix?.tokens[i.groupKey]?.iconUrl ?? null} /></td>
                    <td className="num text-right">{count((i.payload as { count?: number }).count ?? i.payload.signatures.length)}</td>
                    <td className="pr-6 text-right">
                      <span className="inline-flex gap-4 text-sm">
                        <Link href={href(`/app/tokens/${i.groupKey}?view=ledger`)} className="underline underline-offset-4">Ledger</Link>
                        <Link href={href("/app/fix")} className="underline underline-offset-4">Fix it</Link>
                      </span>
                    </td>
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
