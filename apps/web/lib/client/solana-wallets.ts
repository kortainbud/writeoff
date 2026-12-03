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
}

type W = Window & {
  phantom?: { solana?: InjectedSolana };
  solflare?: InjectedSolana & { isSolflare?: boolean };
  backpack?: InjectedSolana;
  solana?: InjectedSolana;
};

export function detectWallets(): DetectedWallet[] {
  if (typeof window === "undefined") return [];
  const w = window as W;
  const found: DetectedWallet[] = [];
  if (w.phantom?.solana?.isPhantom) found.push({ id: "phantom", name: "Phantom", provider: w.phantom.solana });
  if (w.solflare?.isSolflare) found.push({ id: "solflare", name: "Solflare", provider: w.solflare });
  if (w.backpack) found.push({ id: "backpack", name: "Backpack", provider: w.backpack });
  if (!found.length && w.solana) found.push({ id: "other", name: "Your wallet", provider: w.solana });
  return found;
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
