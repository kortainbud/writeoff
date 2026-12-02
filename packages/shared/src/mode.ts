import { ukTaxYear, ukTaxYearBounds, UK_TIMEZONE } from "./tax-year";

/**
 * Calculation mode per user (founder decision 2 Dec 2026, "Open to all, PnL mode"):
 * - UK (or no country yet): HMRC share-matching in GBP, UK tax years, tax estimates.
 * - Anywhere else, including the US until US rules ship: gains-and-losses mode — FIFO, calendar
 *   years, UTC days, in the user's currency when the ECB publishes it, otherwise USD. No tax figures.
 */

/** Currencies with ECB daily reference rates (vs EUR), plus EUR and USD. */
export const ECB_CURRENCIES = [
  "USD", "EUR", "GBP", "AUD", "BGN", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "HKD", "HUF", "IDR", "ILS",
  "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "ZAR",
] as const;

export interface CalcMode {
  method: "uk" | "fifo";
  jurisdiction: "UK" | "INTL";
  currency: string;
  timeZone: string;
}

export const UK_MODE: CalcMode = { method: "uk", jurisdiction: "UK", currency: "GBP", timeZone: UK_TIMEZONE };

export function modeFor(country: string | null | undefined, displayCurrency: string | null | undefined): CalcMode {
  if (!country || country === "UK") return UK_MODE;
  const cur = displayCurrency && (ECB_CURRENCIES as readonly string[]).includes(displayCurrency) ? displayCurrency : "USD";
  return { method: "fifo", jurisdiction: "INTL", currency: cur, timeZone: "UTC" };
}

/** Period bounds: "2026" = calendar year (UTC); "2025-26" = UK tax year. */
export function periodBounds(label: string): { start: Date; end: Date } {
  if (/^\d{4}$/.test(label)) {
    const y = Number(label);
    return { start: new Date(Date.UTC(y, 0, 1)), end: new Date(Date.UTC(y + 1, 0, 1)) };
  }
  return ukTaxYearBounds(label);
}

/** The period containing `now` for a mode. */
export function currentPeriod(mode: Pick<CalcMode, "method">, now: Date = new Date()): string {
  return mode.method === "fifo" ? String(now.getUTCFullYear()) : ukTaxYear(now);
}
