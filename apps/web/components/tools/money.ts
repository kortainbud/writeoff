import { Dec } from "@writeoff/shared";

/** Shared helpers for the free calculators on the product pages. Decimal maths only (CLAUDE.md rule 4). */

/** Parses what someone typed ("1,250.50", " 3 ") into a Dec. Empty or invalid → null. Negative → null. */
export function parseAmount(text: string): Dec | null {
  const t = text.replace(/[,\s£$€]/g, "");
  if (!t || !/^\d*\.?\d*$/.test(t) || t === ".") return null;
  return new Dec(t);
}

/** 12345.6 → "12,345.60" (or 0 places). Display only. */
export function grouped(d: Dec, places = 2): string {
  const [int, frac] = d.abs().toDecimalPlaces(places, Dec.ROUND_HALF_UP).toFixed(places).split(".");
  const withCommas = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${withCommas}.${frac}` : withCommas;
}

/** Money with symbol and optional sign: "+£1,234.00", "−$12.50", "£0.00". */
export function money(d: Dec, symbol: string, opts: { signed?: boolean; places?: number } = {}): string {
  const sign = d.isNegative() && !d.isZero() ? "−" : opts.signed && !d.isZero() ? "+" : "";
  return `${sign}${symbol}${grouped(d, opts.places ?? 2)}`;
}
