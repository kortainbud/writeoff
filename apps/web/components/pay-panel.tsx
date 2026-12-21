"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { api } from "@/lib/client/api";
import { payableWallets, sendTransfer, type PayableWallet } from "@/lib/client/solana-wallets";

type Token = "SOL" | "USDC";
interface Quote { id: string; token: Token; amount: string; url: string }

/** How long a price is shown before we ask for a fresh one. A payment already sent still counts. */
const HOLD_MS = 10 * 60_000;
const POLL_MS = 3_000;

/**
 * Pay for a plan from a Solana wallet: one click with a browser wallet, or scan / open the same payment in a
 * phone wallet. The server watches the chain, so the report unlocks whichever way it was paid.
 */
export function PayPanel({ year, plan, pounds, disabled, onPaid }: { year: string; plan: string; pounds: string; disabled: boolean; onPaid: () => void }) {
  const [token, setToken] = useState<Token>("SOL");
  const [quote, setQuote] = useState<(Quote & { at: number }) | null>(null);
  const [wallets, setWallets] = useState<PayableWallet[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const done = useRef(onPaid);
  useEffect(() => {
    done.current = onPaid;
  }, [onPaid]);

  useEffect(() => {
    setWallets(payableWallets());
    const t = setTimeout(() => setWallets(payableWallets()), 300); // wallets that announce themselves a moment later
    return () => clearTimeout(t);
  }, [quote]);

  // Watch for the payment while it is on screen.
  const id = quote?.id;
  useEffect(() => {
    if (!id) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = async () => {
      const paid = await api<{ paid: boolean }>(`/api/billing/quote/${id}`).then((r) => r.paid, () => false);
      if (!live) return;
      if (paid) {
        await qc.invalidateQueries({ queryKey: ["billing"] });
        done.current();
        return;
      }
      if (Date.now() - started > HOLD_MS) setStale(true);
      timer = setTimeout(tick, Date.now() - started > HOLD_MS ? POLL_MS * 5 : POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, qc]);

  async function start(t: Token) {
    setBusy("quote");
    setError(null);
    try {
      const q = await api<Quote>("/api/billing/quote", { method: "POST", json: { year, plan, token: t, agreed: true } });
      setToken(t);
      setStale(false);
      setQuote({ ...q, at: Date.now() });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The payment didn't start. Try again.");
      // It may have failed because an earlier payment just landed.
      void qc.invalidateQueries({ queryKey: ["billing"] });
    } finally {
      setBusy(null);
    }
  }

  async function payWith(w: PayableWallet) {
    if (!quote) return;
    setBusy(w.name);
    setError(null);
    try {
      await sendTransfer(w, async (payer) => (await api<{ transaction: string }>(`/api/billing/quote/${quote.id}`, { method: "POST", json: { payer } })).transaction);
      setSent(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(/reject|denied|cancel/i.test(msg) ? "You cancelled the payment in your wallet. Nothing was sent." : msg || "The payment didn't go through. Try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!quote) {
    return (
      <div className="flex flex-col items-end gap-3 max-sm:items-start">
        <div className="flex flex-wrap gap-2">
          {(["SOL", "USDC"] as const).map((t) => (
            <button key={t} type="button" disabled={disabled || busy !== null} onClick={() => start(t)} className={`lc-btn ${t === "SOL" ? "lc-btn-green" : "lc-btn-outline-light"} disabled:cursor-not-allowed disabled:opacity-50`}>
              Pay {pounds} in {t}
            </button>
          ))}
        </div>
        {error ? <p role="alert" className="text-sm text-[#ff8a8c]">{error}</p> : null}
      </div>
    );
  }

  if (sent) {
    return (
      <div role="status" className="w-full rounded-xl border border-white/15 p-6 text-left">
        <p className="flex items-center gap-2 text-lg text-white"><span className="size-2 animate-pulse rounded-full bg-[#a7e68f]" aria-hidden /> Payment sent</p>
        <p className="mt-2 text-sm text-stone-300">Waiting for Solana to confirm it, usually under a minute. Your report unlocks by itself, even if you close this page.</p>
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl border border-white/15 p-6 text-left max-sm:p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-2xl text-white">{quote.amount} {quote.token}</p>
          <p className="mt-1 text-sm text-stone-400">{pounds} at today&apos;s price, plus a tiny network fee</p>
        </div>
        <button type="button" disabled={busy !== null} onClick={() => start(token === "SOL" ? "USDC" : "SOL")} className="shrink-0 cursor-pointer whitespace-nowrap text-sm text-stone-300 underline underline-offset-4 hover:text-white disabled:opacity-50">
          Pay in {token === "SOL" ? "USDC" : "SOL"}
        </button>
      </div>

      {stale ? (
        <div className="mt-6">
          <p className="text-sm text-stone-300">This price is more than 10 minutes old. If you&apos;ve already paid, wait here and your report will unlock.</p>
          <button type="button" className="lc-btn lc-btn-green mt-4" disabled={busy !== null} onClick={() => start(token)}>Get a new price</button>
        </div>
      ) : (
        <>
          {wallets.length ? (
            <div className="mt-6 flex flex-col gap-2">
              {wallets.map((w) => (
                <button key={w.name} type="button" disabled={busy !== null} onClick={() => payWith(w)} className="lc-btn lc-btn-green w-full disabled:opacity-60">
                  {w.icon ? <img src={w.icon} alt="" width={20} height={20} className="size-5 rounded" /> : null}
                  {busy === w.name ? "Check your wallet…" : `Pay with ${w.name}`}
                </button>
              ))}
            </div>
          ) : null}
          <div className={`mt-6 flex items-center gap-4 max-sm:hidden ${wallets.length ? "border-t border-white/15 pt-6" : ""}`}>
            <div className="size-36 shrink-0 overflow-hidden rounded-lg bg-white p-2 [&_svg]:size-full" role="img" aria-label="Payment QR code" dangerouslySetInnerHTML={{ __html: renderSVG(quote.url, { border: 0 }) }} />
            <p className="text-sm text-stone-300">{wallets.length ? "Or scan" : "Scan"} with a Solana wallet on your phone. The amount is already filled in.</p>
          </div>
          <a href={quote.url} className="lc-btn lc-btn-outline-light mt-4 w-full sm:hidden">Open in a wallet app</a>
        </>
      )}
      {error ? <p role="alert" className="mt-4 text-sm text-[#ff8a8c]">{error}</p> : null}
    </div>
  );
}
