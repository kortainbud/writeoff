"use client";
import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { isSolanaAddress } from "@writeoff/shared";
import { PENDING_KEY } from "@/components/landing/wallet-box";
import { Mark } from "@/components/shell";
import { Address, Button, cx } from "@/components/ui";
import { CountrySelect, currencyOf, guessCountry, modeNote } from "@/components/country-select";
import { api, ApiError } from "@/lib/client/api";
import type { Me } from "@/lib/client/types";
import { short } from "@/lib/format";
import { ensureSession } from "@/lib/supabase/browser";

/** Onboarding (UI-ONB): wallets with live per-line validation, country, then start the import. */
export default function Start() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [country, setCountry] = useState("GB");
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_KEY);
    if (pending) {
      setText(pending.split(/[\s,;]+/).filter(Boolean).join("\n"));
      sessionStorage.removeItem(PENDING_KEY);
    }
    setCountry(guessCountry());
    api<Me>("/api/me").then((m) => {
      setMe(m);
      if (m.wallets.length) setCountry(m.countryCode);
    }, () => setMe(null));
  }, []);

  const existing = useMemo(() => new Set(me?.wallets.map((w) => w.address) ?? []), [me]);
  const lines = useMemo(() => {
    const seen = new Set<string>();
    return text
      .split(/[\n,;]+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((a) => {
        const dup = seen.has(a);
        seen.add(a);
        const state = dup ? "duplicate" : existing.has(a) ? "added" : isSolanaAddress(a) ? "valid" : "invalid";
        return { a, state } as const;
      });
  }, [text, existing]);
  const fresh = lines.filter((l) => l.state === "valid");
  const invalid = lines.filter((l) => l.state === "invalid");
  const limit = me && !me.isAnonymous ? 50 : 3;
  const total = (me?.wallets.length ?? 0) + fresh.length;
  const canStart = total > 0 && invalid.length === 0 && total <= limit;

  async function start() {
    setError(null);
    setBusy(true);
    try {
      await ensureSession();
      // Country first: with no wallets yet it saves the setting without starting a calculation.
      await api("/api/me", { method: "PATCH", json: { countryCode: country, currency: currencyOf(country) } });
      if (fresh.length) await api("/api/wallets", { method: "POST", json: { text: fresh.map((l) => l.a).join("\n") } });
      const { jobId } = await api<{ jobId: string }>("/api/imports", { method: "POST" });
      router.push(`/app/import/${jobId}`);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  async function removeExisting(id: string) {
    await api(`/api/wallets/${id}`, { method: "DELETE" });
    setMe(await api<Me>("/api/me"));
  }

  return (
    <div className="lc">
      <main className="lc-frame flex min-h-dvh flex-col">
        <nav className="lc-nav px-4 backdrop-blur-xl" aria-label="Main">
          <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
            <Link href={me?.wallets.length ? "/app" : "/"} aria-label="Back" className="flex select-none items-center gap-1.5 rounded-md">
              <Mark />
              <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
            </Link>
            {me?.wallets.length ? (
              <Link href="/app" className="inline-flex items-center gap-1.5 font-medium text-(--lc-subtle) hover:text-(--lc-main)">
                <ArrowLeft size={14} aria-hidden /> Dashboard
              </Link>
            ) : (
              <Link href="/#pricing" className="font-medium text-(--lc-subtle) hover:text-(--lc-main)">Pricing</Link>
            )}
          </div>
        </nav>

        <section className="lc-fill">
          <div className="lc-scheme-light overflow-hidden rounded-xl bg-[#0b1d0b] p-4 max-sm:p-3">
            <div className="grid border border-white/30 lg:grid-cols-2">
              <div className="flex flex-col px-12 py-10 max-sm:px-6 max-sm:py-8">
                <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-white/30 py-1 pl-3 pr-3 font-mono text-sm text-stone-200">
                  step 1 of 2 · wallets
                </span>
                <h1 className="mt-6 max-w-[16ch] font-mono text-[clamp(1.75rem,1.5rem+3vw,3.125rem)] font-[350] leading-none tracking-tighter text-white">
                  {me?.wallets.length ? "Add wallets." : "Your wallets."}
                </h1>
                <p className="mt-6 max-w-[38ch] text-balance text-xl leading-tight text-stone-200">
                  Add every wallet you trade from, including bot wallets. Moves between them won&apos;t count as sales.
                </p>

                {me?.wallets.length ? (
                  <ul className="mt-8 divide-y divide-white/15 border-y border-white/15">
                    {me.wallets.map((w) => (
                      <li key={w.id} className="flex items-center justify-between gap-3 py-2.5 font-mono text-sm text-stone-200">
                        <span className="flex min-w-0 items-center gap-3">
                          <Address value={w.address} />
                          {w.label ? <span className="truncate text-stone-400">{w.label}</span> : null}
                        </span>
                        <button onClick={() => removeExisting(w.id)} className="rounded-md p-1.5 text-stone-400 hover:bg-white/10 hover:text-white" aria-label={`Remove ${short(w.address)}`}>
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-8">
                  <label htmlFor="country" className="font-mono text-sm text-stone-400">Where you pay tax</label>
                  <div className="mt-3">
                    <CountrySelect value={country} onChange={setCountry} />
                  </div>
                  <p className="mt-2 max-w-[44ch] text-sm text-stone-400">{modeNote(country)}</p>
                </div>

                <div className="mt-auto pt-10">
                  <div className="flex flex-wrap items-center gap-4">
                    <Button variant="light" size="lg" onClick={start} disabled={!canStart} loading={busy}>
                      {me?.wallets.length && !fresh.length ? "Refresh import" : "Start import"}
                    </Button>
                    <span className="font-mono text-sm text-white/60">{total} of {limit} wallets</span>
                  </div>
                  <p role="alert" className="mt-4 min-h-5 text-sm text-[#ff8a8c]">
                    {error ?? (total > limit ? `Without signing in you can check up to ${limit} wallets.` : invalid.length ? "Fix or remove the lines marked in red." : "")}
                  </p>
                  <p className="text-sm text-white/60">
                    {me?.isAnonymous !== false ? "Free, no sign-up. Sign in with your wallet later to save it and add up to 50 wallets." : "We only read public transaction history."}
                  </p>
                </div>
              </div>

              <div className="flex flex-col border-white/30 max-lg:order-first max-lg:border-b lg:border-l">
                <label htmlFor="wallets" className="border-b border-white/30 px-6 py-4 font-mono text-sm text-stone-400">
                  # wallet addresses, one per line
                </label>
                <textarea
                  id="wallets"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={Math.min(12, Math.max(6, lines.length + 2))}
                  spellCheck={false}
                  autoFocus
                  placeholder={"7xKp…\n4nRb…"}
                  className="w-full flex-1 resize-none bg-transparent px-6 py-5 font-mono text-[15px] leading-8 text-white outline-none placeholder:text-white/30"
                />
                <ul className="border-t border-white/30 px-6 py-4 font-mono text-[13px] leading-7" aria-live="polite">
                  {lines.length ? (
                    lines.map((l, i) => (
                      <li key={`${l.a}-${i}`} className="flex items-center justify-between gap-3">
                        <span className="truncate text-stone-400">{short(l.a, 6, 6)}</span>
                        <span
                          className={cx(
                            "shrink-0",
                            l.state === "valid" && "text-[#a7e68f]",
                            l.state === "invalid" && "text-[#ff8a8c]",
                            (l.state === "duplicate" || l.state === "added") && "text-stone-500",
                          )}
                        >
                          {{ valid: "✓ valid", invalid: "✗ not a Solana wallet address", duplicate: "duplicate, skipped", added: "already added" }[l.state]}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li className="text-stone-500">Paste one or more addresses to check them.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
