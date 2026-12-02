"use client";
import type { EventRow, TokenMeta } from "@/lib/client/types";
import { MINUS, qty, sol } from "@/lib/format";

export const KIND_LABEL: Record<string, string> = {
  buy: "Buy",
  sell: "Sell",
  swap_token_token: "Swap",
  transfer_in: "In",
  transfer_out: "Out",
  self_transfer: "Own move",
  failed: "Failed",
  creator_fee_income: "Creator fee",
  airdrop: "Airdrop",
  spam: "Spam",
  rent_deposit: "Rent",
  rent_refund: "Rent back",
  unsupported_defi: "DeFi",
  deemed_disposal: "Written off",
  no_change: "No change",
  unknown: "Unknown",
};

/** The memecoin leg of an event: the non-SOL, non-quote mint with the largest move. */
export function mainLeg(e: EventRow) {
  const legs = e.legs.filter((l) => l.mint !== "SOL" && l.mint !== e.quoteMint);
  const pool = legs.length ? legs : e.legs;
  return pool.reduce<EventRow["legs"][number] | undefined>((best, l) => (!best || BigInt(l.amountRaw.replace("-", "")) > BigInt(best.amountRaw.replace("-", "")) ? l : best), undefined);
}

export function feesLamports(e: EventRow): bigint {
  return BigInt(e.fees.base) + BigInt(e.fees.priority) + BigInt(e.fees.jitoTip) + BigInt(e.fees.platform);
}

/** SOL (or USDC) side of the trade, unsigned. */
export function quoteText(e: EventRow): string {
  if (!e.quoteAmountRaw || !e.quoteMint) return "—";
  const raw = e.quoteAmountRaw.replace("-", "");
  if (e.quoteMint === "SOL") return `${sol(raw, 3)} SOL`;
  return `${qty(raw, 6)} USDC`;
}

export function legText(l: { amountRaw: string; decimals: number } | undefined): string {
  if (!l) return "—";
  return `${l.amountRaw.startsWith("-") ? MINUS : "+"}${qty(l.amountRaw.replace("-", ""), l.decimals)}`;
}

export function metaFor(tokens: Record<string, TokenMeta>, mint: string | undefined): TokenMeta {
  return (mint && tokens[mint]) || { symbol: mint === "SOL" ? "SOL" : null, name: null, iconUrl: null };
}

export function SideBadge({ kind }: { kind: string }) {
  const tone = kind === "buy" ? "text-gain" : kind === "sell" ? "text-loss" : "text-quiet";
  return <span className={`text-[12.5px] font-medium ${tone}`}>{KIND_LABEL[kind] ?? kind}</span>;
}
