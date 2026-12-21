"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { detectWallets, forSupabase, SUGGESTED_WALLETS, type DetectedWallet } from "@/lib/client/solana-wallets";
import { supabaseBrowser } from "@/lib/supabase/browser";

const STATEMENT = "Sign in to Writeoff. This only proves you own this wallet. It is not a transaction and costs nothing.";

/**
 * Sign in with Solana (AUTH-001). Connects a browser wallet, asks it to sign a message (never a
 * transaction), then moves the wallets checked before signing in onto the new account.
 */
export function WalletSignIn({ className = "lc-btn lc-btn-dark px-4 py-2 text-sm", label = "Sign in with wallet", next }: { className?: string; label?: string; next?: string }) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<DetectedWallet[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Open upwards when there isn't room below the button (e.g. near the bottom of a card or the screen).
  const [up, setUp] = useState(false);
  const qc = useQueryClient();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function signIn(w: DetectedWallet) {
    setBusy(w.id);
    setError(null);
    try {
      // Wallets checked before signing in, so they carry over to the new account.
      const before = await api<{ wallets: { address: string }[] }>("/api/wallets").catch(() => ({ wallets: [] }));
      await w.provider.connect();
      const address = w.provider.publicKey?.toBase58();
      if (!address || !w.provider.signMessage) throw new Error("This wallet can't sign messages. Try Phantom, Solflare or Backpack.");
      const { error: err } = await supabaseBrowser().auth.signInWithWeb3({
        chain: "solana",
        statement: STATEMENT,
        wallet: forSupabase(w.provider),
        // Sign for the site's home URL, not the current page: Supabase checks the URI against its
        // allowed Redirect URLs, and the origin matches whether or not the entry ends in /**.
        options: { url: `${window.location.origin}/` },
      });
      if (err) throw new Error(err.message.includes("not enabled") ? "Wallet sign-in isn't switched on yet." : "The signature wasn't accepted. Try again.");
      const { jobId } = await api<{ jobId: string }>("/api/account/claim", {
        method: "POST",
        json: { address, carryOver: before.wallets.map((x) => x.address) },
      });
      await qc.invalidateQueries();
      setOpen(false);
      router.push(`/app/import/${jobId}${next ? `?next=${encodeURIComponent(next)}` : ""}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(/reject|denied|cancel/i.test(msg) ? "You cancelled the request in your wallet." : msg || "Sign-in didn't complete. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className={className}
        onClick={() => {
          setFound(detectWallets());
          setError(null);
          const r = box.current?.getBoundingClientRect();
          setUp(!!r && window.innerHeight - r.bottom < 300 && r.top > 300);
          setOpen((o) => !o);
          // Wallets that answer the Wallet Standard call a moment later bring their icons.
          setTimeout(() => setFound(detectWallets()), 150);
        }}
      >
        {label}
      </button>
      {open ? (
        <div className={`absolute right-0 z-50 w-[300px] rounded-xl border border-(--lc-line) bg-[#1c1917] p-2 text-left shadow-2xl max-sm:left-0 max-sm:right-auto ${up ? "bottom-full mb-2" : "top-full mt-2"}`}>
          {found.length ? (
            <>
              <p className="px-3 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-[.06em] text-(--lc-muted)">Choose a wallet</p>
              {found.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => signIn(w)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-(--lc-main) hover:bg-white/5 disabled:opacity-60"
                >
                  {w.icon ? (
                    <img src={w.icon} alt="" width={24} height={24} className="size-6 shrink-0 rounded-md" />
                  ) : (
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/10 text-[11px] font-semibold" aria-hidden>{w.name[0]}</span>
                  )}
                  <span className="flex-1">{w.name}</span>
                  <span className="font-mono text-xs text-(--lc-muted)">{busy === w.id ? "check your wallet…" : "detected"}</span>
                </button>
              ))}
            </>
          ) : (
            <>
              <p className="px-3 pb-2 pt-2 text-sm leading-relaxed text-(--lc-subtle)">You need a Solana wallet to sign in. Get one of these, then come back and try again.</p>
              {SUGGESTED_WALLETS.map((w) => (
                <a
                  key={w.name}
                  href={w.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-(--lc-main) no-underline hover:bg-white/5"
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/10 text-[11px] font-semibold" aria-hidden>{w.name[0]}</span>
                  <span className="flex-1">{w.name}</span>
                  <span className="font-mono text-xs text-(--lc-muted)">Get it ↗</span>
                </a>
              ))}
            </>
          )}
          <p className="mt-1 border-t border-(--lc-line) px-3 pb-1 pt-2.5 text-xs leading-5 text-(--lc-muted)">
            You&apos;ll sign a message, not a transaction. It&apos;s free and can&apos;t move funds.
          </p>
          {error ? <p className="px-3 pb-1 pt-1 text-xs text-[#ff8a7a]" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
