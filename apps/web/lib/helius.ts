import "server-only";
import { AppError } from "@writeoff/shared";

/** Read-only Solana RPC calls through Helius, for the balance check and for finding payments. The key never leaves the server. */
const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const WSOL = "So11111111111111111111111111111111111111112";

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) throw new AppError("HELIUS_UNAVAILABLE", "Solana can't be reached right now");
  const res = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { result?: T; error?: unknown } | null;
  if (!res.ok || !body || body.error || body.result === undefined) throw new AppError("HELIUS_UNAVAILABLE", "Couldn't reach Solana. Try again in a moment.");
  return body.result;
}

interface ParsedTokenAccount {
  account: { data: { parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number } } } } };
}

/** Current balance of every token the wallet holds, in base units, summed by mint. Wrapped SOL is left out. */
export async function onChainTokenBalances(owner: string): Promise<Map<string, { raw: bigint; decimals: number }>> {
  const out = new Map<string, { raw: bigint; decimals: number }>();
  for (const programId of TOKEN_PROGRAMS) {
    const r = await rpc<{ value: ParsedTokenAccount[] }>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }]);
    for (const a of r.value) {
      const { mint, tokenAmount } = a.account.data.parsed.info;
      if (mint === WSOL) continue;
      const prev = out.get(mint);
      out.set(mint, { raw: (prev?.raw ?? 0n) + BigInt(tokenAmount.amount), decimals: tokenAmount.decimals });
    }
  }
  return out;
}
