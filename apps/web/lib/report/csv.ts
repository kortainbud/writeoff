import { termOf } from "@writeoff/engine";
import { Dec } from "@writeoff/shared";

/** One CSV field: quoted when needed, and never something a spreadsheet would run as a formula (token names are untrusted). */
export function field(v: string | number | null | undefined): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+@\t\r]/.test(s) || (s.startsWith("-") && !/^-\d+(\.\d+)?$/.test(s))) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const line = (vs: (string | number | null | undefined)[]) => `${vs.map(field).join(",")}\r\n`;

/** Base units to a plain decimal quantity, exactly. */
export function quantity(raw: string, decimals: number | null | undefined): string {
  if (decimals === null || decimals === undefined) return raw;
  return new Dec(raw).div(new Dec(10).pow(decimals)).toFixed();
}

const RULES: Record<string, string> = { same_day: "Same day", thirty_day: "30 days", s104: "Pool", fifo: "Oldest first", lifo: "Newest first", hifo: "Highest cost first" };
export function matching(matches: { rule: string; acquisitionDay?: string }[]): string {
  return [...new Set(matches.map((m) => RULES[m.rule] ?? m.rule))].join(" + ");
}

export interface SaleRow {
  day: string;
  name: string;
  asset: string;
  decimals: number | null | undefined;
  quantityRaw: string;
  proceeds: string;
  cost: string;
  gain: string;
  matches: { rule: string; acquisitionDay?: string }[];
  shortfallRaw: string;
  signature: string;
}
const missing = (r: SaleRow) => (r.shortfallRaw === "0" ? "" : quantity(r.shortfallRaw, r.decimals));
const link = (r: SaleRow) => `https://solscan.io/tx/${r.signature}`;

export const saleHeader = (currency: string) => ["Date", "Asset", "Asset address", "Quantity", `Proceeds (${currency})`, `Cost (${currency})`, `Gain or loss (${currency})`, "Matched with", "Quantity with no buy found", "Transaction"];
export const saleRow = (r: SaleRow) => [r.day, r.name, r.asset, quantity(r.quantityRaw, r.decimals), r.proceeds, r.cost, r.gain, matching(r.matches), missing(r), link(r)];

/** US: the columns of Form 8949, in order, then the term and box and our own references. */
export const usHeader = ["Description of property", "Date acquired", "Date sold", "Proceeds", "Cost or other basis", "Code", "Adjustment", "Gain or loss", "Term", "Box", "Asset address", "Quantity with no buy found", "Transaction"];
const usDate = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
export function usRow(r: SaleRow): string[] {
  const days = [...new Set(r.matches.flatMap((m) => m.acquisitionDay ?? []))];
  // The engine never mixes terms in one row, so any buy date gives the row's term.
  const term = days[0] ? termOf(days[0], r.day) : "short";
  const cents = (v: string) => new Dec(v).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
  const [proceeds, cost] = [cents(r.proceeds), cents(r.cost)];
  return [
    `${quantity(r.quantityRaw, r.decimals)} ${r.name}`,
    days.length > 1 ? "VARIOUS" : days[0] ? usDate(days[0]) : "",
    usDate(r.day),
    proceeds.toFixed(2),
    cost.toFixed(2),
    "",
    "",
    proceeds.minus(cost).toFixed(2),
    term === "long" ? "Long-term" : "Short-term",
    term === "long" ? "L" : "I",
    r.asset,
    missing(r),
    link(r),
  ];
}
