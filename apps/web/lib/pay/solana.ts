import { base58Decode, Dec } from "@writeoff/shared";

/**
 * Solana payments, following the Solana Pay transfer request format: one plain transfer to our wallet,
 * with a random `reference` address attached so the payment can be found on the chain. Pure functions.
 */
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SYSTEM = "11111111111111111111111111111111";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export type PayToken = "SOL" | "USDC";
export const DECIMALS: Record<PayToken, number> = { SOL: 9, USDC: 6 };

export interface Payment {
  token: PayToken;
  /** Base units. */
  amountRaw: bigint;
  recipient: string;
  reference: string;
}

/** Price in the token, rounded up to a tidy amount: 4 decimals of SOL, cents of USDC. */
export function tokenAmount(pence: number, usdPerGbp: string, token: PayToken, solUsd?: string): bigint {
  const usd = new Dec(pence).div(100).mul(usdPerGbp);
  if (token === "USDC") return BigInt(usd.toDecimalPlaces(2, Dec.ROUND_UP).mul(1_000_000).toFixed(0));
  if (!solUsd) throw new RangeError("SOL price needed");
  return BigInt(usd.div(solUsd).toDecimalPlaces(4, Dec.ROUND_UP).mul(1_000_000_000).toFixed(0));
}

export const displayAmount = (raw: bigint | string, token: PayToken) => new Dec(raw.toString()).div(new Dec(10).pow(DECIMALS[token])).toFixed();

/** solana: link for QR codes and phone wallets. */
export function payUrl(p: Payment, message: string): string {
  const q = [`amount=${displayAmount(p.amountRaw, p.token)}`];
  if (p.token === "USDC") q.push(`spl-token=${USDC}`);
  q.push(`reference=${p.reference}`, "label=Writeoff", `message=${encodeURIComponent(message)}`);
  return `solana:${p.recipient}?${q.join("&")}`;
}

const key = (a: string): Uint8Array => {
  const b = base58Decode(a);
  if (b?.length !== 32) throw new RangeError("not a Solana address");
  return b;
};
const le = (n: bigint, size: number) => Array.from({ length: size }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn));

/**
 * The unsigned transfer for a browser wallet to sign: a single instruction and nothing else. USDC needs the
 * token accounts on both sides. Every count here is below 128, so each length prefix is one byte.
 */
export function buildTransfer(p: Payment, payer: string, blockhash: string, usdc?: { source: string; destination: string }): Uint8Array {
  let keys: string[];
  let readonly: number;
  let accounts: string[];
  let program: string;
  let data: number[];
  if (p.token === "SOL") {
    keys = [payer, p.recipient, p.reference, SYSTEM];
    readonly = 2;
    program = SYSTEM;
    accounts = [payer, p.recipient, p.reference];
    data = [...le(2n, 4), ...le(p.amountRaw, 8)]; // Transfer
  } else {
    if (!usdc) throw new RangeError("token accounts needed");
    keys = [payer, usdc.source, usdc.destination, USDC, p.reference, TOKEN];
    readonly = 3;
    program = TOKEN;
    accounts = [usdc.source, USDC, usdc.destination, payer, p.reference];
    data = [12, ...le(p.amountRaw, 8), DECIMALS.USDC]; // TransferChecked
  }
  if (new Set(keys).size !== keys.length) throw new RangeError("duplicate account");
  return Uint8Array.from([
    1, ...new Uint8Array(64), // one empty signature slot
    1, 0, readonly, // one signer; read-only accounts are last
    keys.length, ...keys.flatMap((k) => [...key(k)]),
    ...key(blockhash),
    1, keys.indexOf(program), accounts.length, ...accounts.map((a) => keys.indexOf(a)), data.length, ...data,
  ]);
}

/** The parts of a jsonParsed getTransaction result that matter here. */
export interface ChainTx {
  blockTime: number | null;
  transaction: { message: { accountKeys: { pubkey: string }[] } };
  meta: {
    err: unknown;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: TokenBalance[] | null;
    postTokenBalances?: TokenBalance[] | null;
  } | null;
}
interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

/** Did this transaction succeed, carry our reference, and leave our wallet at least the full amount richer? */
export function pays(tx: ChainTx | null, p: Payment): boolean {
  if (!tx?.meta || tx.meta.err) return false;
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  if (!keys.includes(p.reference)) return false;
  if (p.token === "SOL") {
    const i = keys.indexOf(p.recipient);
    return i >= 0 && BigInt(tx.meta.postBalances[i] ?? 0) - BigInt(tx.meta.preBalances[i] ?? 0) >= p.amountRaw;
  }
  const held = (bs: TokenBalance[] | null | undefined) =>
    (bs ?? []).filter((b) => b.mint === USDC && b.owner === p.recipient).reduce((a, b) => a + BigInt(b.uiTokenAmount.amount), 0n);
  return held(tx.meta.postTokenBalances) - held(tx.meta.preTokenBalances) >= p.amountRaw;
}
