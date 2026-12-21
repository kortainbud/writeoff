"use client";

/**
 * Browser wallets that inject a Solana provider. Each exposes connect(), publicKey and signMessage(),
 * which is all Supabase's Sign in with Solana needs (AUTH-001). No wallet adapter dependency.
 */
export interface InjectedSolana {
  isPhantom?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect(): Promise<unknown>;
  signMessage?(message: Uint8Array, encoding?: string): Promise<{ signature: Uint8Array } | Uint8Array>;
  signIn?(...inputs: unknown[]): Promise<unknown>;
}

export interface DetectedWallet {
  id: "phantom" | "solflare" | "backpack" | "other";
  name: string;
  provider: InjectedSolana;
  /** The wallet's own icon (a data: image it registers through the Wallet Standard), when it offers one. */
  icon?: string;
}

/** Wallets we suggest when none is installed, with their official download pages. */
export const SUGGESTED_WALLETS = [
  { name: "Phantom", href: "https://phantom.com/download" },
  { name: "Solflare", href: "https://solflare.com/download" },
  { name: "Backpack", href: "https://backpack.app/downloads" },
] as const;

// Icons wallets register through the Wallet Standard (wallet-standard:app-ready / register-wallet events).
const icons = new Map<string, string>();
let listening = false;
function collectIcons() {
  if (typeof window === "undefined") return;
  const api = {
    register: (...wallets: Array<{ name?: string; icon?: string }>) => {
      for (const w of wallets) if (w?.name && typeof w.icon === "string" && w.icon.startsWith("data:image/")) icons.set(w.name.toLowerCase(), w.icon);
      return () => {};
    },
  };
  if (!listening) {
    listening = true;
    window.addEventListener("wallet-standard:register-wallet", (e) => {
      try {
        (e as CustomEvent<(a: typeof api) => void>).detail?.(api);
      } catch {
        /* a wallet's own registration failed; it still works without an icon */
      }
    });
  }
  try {
    window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api }));
  } catch {
    /* ignore */
  }
}

type W = Window & {
  phantom?: { solana?: InjectedSolana };
  solflare?: InjectedSolana & { isSolflare?: boolean };
  backpack?: InjectedSolana;
  solana?: InjectedSolana;
};

export function detectWallets(): DetectedWallet[] {
  if (typeof window === "undefined") return [];
  collectIcons();
  const w = window as W;
  const found: DetectedWallet[] = [];
  if (w.phantom?.solana?.isPhantom) found.push({ id: "phantom", name: "Phantom", provider: w.phantom.solana });
  if (w.solflare?.isSolflare) found.push({ id: "solflare", name: "Solflare", provider: w.solflare });
  if (w.backpack) found.push({ id: "backpack", name: "Backpack", provider: w.backpack });
  if (!found.length && w.solana) found.push({ id: "other", name: "Your wallet", provider: w.solana });
  return found.map((f) => {
    const icon = icons.get(f.name.toLowerCase());
    return icon ? { ...f, icon } : f;
  });
}

/** Shape Supabase's signInWithWeb3 expects; normalises wallets whose signMessage returns { signature }. */
export function forSupabase(p: InjectedSolana) {
  return {
    publicKey: p.publicKey ?? null,
    signMessage: async (message: Uint8Array, encoding?: string) => {
      const out = await p.signMessage!(message, encoding ?? "utf8");
      return out instanceof Uint8Array ? out : out.signature;
    },
  };
}
