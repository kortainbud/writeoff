import { Dec, shortAddress } from "@writeoff/shared";

/**
 * Presentation formatting. Figures arrive as decimal strings and are rounded here only
 * (NFR-NUM-1); no floats touch a money value. Minus is U+2212 (§9.4).
 */
export const MINUS = "−";

function group(int: string): string {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function decimal(v: string | null | undefined, dp = 2): string | null {
  if (v === null || v === undefined || v === "") return null;
  const d = new Dec(v).abs().toDecimalPlaces(dp, Dec.ROUND_HALF_EVEN).toFixed(dp);
  const [i, f] = d.split(".");
  return f ? `${group(i!)}.${f}` : group(i!);
}

export function sign(v: string | null | undefined): -1 | 0 | 1 {
  if (!v) return 0;
  const d = new Dec(v);
  return d.isZero() ? 0 : d.isNeg() ? -1 : 1;
}

/**
 * Currency of the figures on screen: the current calculation's currency (GBP for UK rules).
 * Set once by the app shell from /api/me before pages render. Display only.
 */
let SYM = "£";
export function setDisplayCurrency(code: string) {
  try {
    const part = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "symbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value;
    SYM = part && part !== code ? part : `${code} `;
  } catch {
    SYM = `${code} `;
  }
}
export const currencySymbol = () => SYM;

/** Money amount in the display currency. `signed` adds +/− (gains and losses); otherwise only negatives get a minus. */
export function gbp(v: string | null | undefined, opts: { dp?: number; signed?: boolean } = {}): string {
  const dp = opts.dp ?? 2;
  const body = decimal(v, dp);
  if (body === null) return "—";
  const s = sign(v);
  const rounded = new Dec(v!).toDecimalPlaces(dp).isZero();
  const prefix = rounded ? "" : s < 0 ? MINUS : opts.signed && s > 0 ? "+" : "";
  return `${prefix}${SYM}${body}`;
}

/** Whole-pound £ for hero figures, e.g. £2,140. */
export const gbp0 = (v: string | null | undefined, signed = false) => gbp(v, { dp: 0, signed });

/** Lamports (string/bigint) → SOL with up to `dp` places. */
export function sol(lamports: string | bigint | null | undefined, dp = 3): string {
  if (lamports === null || lamports === undefined) return "—";
  const d = new Dec(lamports.toString()).div(1e9);
  if (d.isZero()) return "0";
  if (!d.isZero() && d.abs().toDecimalPlaces(dp).isZero()) return `${d.isNeg() ? MINUS : ""}<${new Dec(1).div(new Dec(10).pow(dp)).toFixed()}`;
  const body = decimal(d.toFixed(), dp)!;
  return `${d.isNeg() && !d.toDecimalPlaces(dp).isZero() ? MINUS : ""}${body}`;
}

/** Raw token amount → compact human quantity (1.24M, 820.5K, 12.3). Display only. */
export function qty(raw: string | null | undefined, decimals: number): string {
  if (!raw) return "—";
  const d = new Dec(raw).abs().div(new Dec(10).pow(decimals));
  const units: [number, string][] = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [n, u] of units) if (d.gte(n)) return `${d.div(n).toDecimalPlaces(2).toString()}${u}`;
  return d.lt(0.0001) && !d.isZero() ? "<0.0001" : d.toDecimalPlaces(4).toString();
}

export function count(n: number | null | undefined): string {
  return n === null || n === undefined ? "—" : group(String(Math.round(n)));
}

export const short = (a: string, head = 4, tail = 4) => shortAddress(a, head, tail);

const dt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const dOnly = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" });
const dShort = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });
const tOnly = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

export const dateTime = (v: string | Date | number) => dt.format(new Date(v));
export const dateOnly = (v: string | Date | number) => dOnly.format(new Date(v));
export const dayMonth = (v: string | Date | number) => dShort.format(new Date(v));
export const timeOnly = (v: string | Date | number) => tOnly.format(new Date(v));

/** "2025-26" → "2025/26". */
export const yearLabel = (y: string) => y.replace("-", "/");

/** Self Assessment online deadline for a UK tax year: 31 January after it ends. */
export function ukDeadline(y: string): string {
  const start = Number(y.slice(0, 4));
  return `31 Jan ${start + 2}`;
}

/** Federal return deadline for a US tax year: 15 April after it ends. */
export const usDeadline = (y: string) => `15 Apr ${Number(y) + 1}`;

export function plural(n: number, one: string, many = `${one}s`) {
  return `${count(n)} ${n === 1 ? one : many}`;
}
