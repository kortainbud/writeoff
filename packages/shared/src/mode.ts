import { ukTaxYear, ukTaxYearBounds, UK_TIMEZONE, US_DEFAULT_TIMEZONE, usTaxYear } from "./tax-year";

/**
 * Calculation mode per user (founder decision 2 Dec 2026, "Open to all, PnL mode"):
 * - UK (or no country yet): HMRC share-matching in GBP, UK tax years, tax estimates.
 * - US: IRS rules in USD: oldest first within each wallet, short- and long-term, calendar years, Eastern days.
 * - Anywhere else: gains-and-losses mode — FIFO, calendar years, UTC days, in the user's currency when
 *   the ECB publishes it, otherwise USD. No tax figures.
 */

/** Currencies with ECB daily reference rates (vs EUR), plus EUR and USD. */
export const ECB_CURRENCIES = [
  "USD", "EUR", "GBP", "AUD", "BGN", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "HKD", "HUF", "IDR", "ILS",
  "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "ZAR",
] as const;

export interface CalcMode {
  method: "uk" | "fifo" | "us";
  jurisdiction: "UK" | "US" | "INTL";
  currency: string;
  timeZone: string;
}

export const UK_MODE: CalcMode = { method: "uk", jurisdiction: "UK", currency: "GBP", timeZone: UK_TIMEZONE };

export const US_MODE: CalcMode = { method: "us", jurisdiction: "US", currency: "USD", timeZone: US_DEFAULT_TIMEZONE };

/** What the app shows: HMRC figures, IRS figures, or gains and losses only. */
export type ViewMode = "uk" | "us" | "pnl";
export const viewMode = (jurisdiction: CalcMode["jurisdiction"]): ViewMode => (jurisdiction === "UK" ? "uk" : jurisdiction === "US" ? "us" : "pnl");

export function modeFor(country: string | null | undefined, displayCurrency: string | null | undefined): CalcMode {
  if (!country || country === "UK") return UK_MODE;
  if (country === "US") return US_MODE;
  const cur = displayCurrency && (ECB_CURRENCIES as readonly string[]).includes(displayCurrency) ? displayCurrency : "USD";
  return { method: "fifo", jurisdiction: "INTL", currency: cur, timeZone: "UTC" };
}

/** Period bounds: "2026" = calendar year (UTC, or US Eastern for US figures); "2025-26" = UK tax year. */
export function periodBounds(label: string, jurisdiction?: CalcMode["jurisdiction"]): { start: Date; end: Date } {
  if (/^\d{4}$/.test(label)) {
    const y = Number(label);
    const h = jurisdiction === "US" ? 5 : 0; // 1 January is always Eastern Standard Time, UTC-5
    return { start: new Date(Date.UTC(y, 0, 1, h)), end: new Date(Date.UTC(y + 1, 0, 1, h)) };
  }
  return ukTaxYearBounds(label);
}

/** The period containing `now` for a mode. */
export function currentPeriod(mode: Pick<CalcMode, "method">, now: Date = new Date()): string {
  return mode.method === "us" ? usTaxYear(now) : mode.method === "fifo" ? String(now.getUTCFullYear()) : ukTaxYear(now);
}
