"use client";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseWalletList } from "@writeoff/shared";
import { Button } from "@/components/ui";

export const PENDING_KEY = "writeoff:pending-wallets";

/** Hero wallet box (UI-LND): the first action is the product itself. */
export function WalletBox({ autoFocus = false, label = "See what I owe" }: { autoFocus?: boolean; label?: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const { valid, invalid } = parseWalletList(text);
    if (!valid.length) {
      setError(invalid.length ? "That doesn't look like a Solana wallet address." : "Paste a wallet address to start.");
      return;
    }
    setBusy(true);
    // Hand off in session storage, not the URL: addresses never land in logs (CLAUDE.md rule 11).
    sessionStorage.setItem(PENDING_KEY, text);
    router.push("/app/start");
  }

  return (
    <form onSubmit={submit} className="w-full" noValidate>
      <label htmlFor="hero-wallet" className="sr-only">
        Solana wallet address
      </label>
      <div className="flex flex-col gap-2 rounded-2xl border border-line-strong bg-panel p-2 transition-colors focus-within:border-faint sm:flex-row sm:items-center sm:rounded-full sm:pl-5">
        <input
          id="hero-wallet"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste a wallet address"
          aria-invalid={!!error}
          aria-describedby={error ? "hero-wallet-error" : undefined}
          className="h-11 min-w-0 flex-1 bg-transparent px-3 font-mono text-[14px] text-ink outline-none placeholder:font-sans placeholder:text-faint sm:px-0"
        />
        <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full sm:w-auto">
          {label} <ArrowRight size={16} aria-hidden />
        </Button>
      </div>
      <p id="hero-wallet-error" role="alert" className="mt-2 min-h-5 pl-2 text-[13px] text-loss sm:pl-5">
        {error}
      </p>
    </form>
  );
}
