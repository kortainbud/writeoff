/**
 * Visitor locale for the marketing site: which tax rules and wording to show. Picked from Vercel's
 * x-vercel-ip-country header (or ?cc= for testing). Also the app's country list and each country's currency.
 *
 * `tax` says what Writeoff offers there:
 *   uk  – HMRC figures
 *   us  – IRS figures (Form 8949 and Schedule D)
 *   pnl – gains and losses in local currency, no tax forms (founder decision "Open to all, PnL mode")
 */
export type Tax = "uk" | "us" | "pnl";
export type Locale = { cc: string; country: string; tax: Tax; currency: string };

const L = (cc: string, country: string, tax: Tax, currency: string): Locale => ({ cc, country, tax, currency });

export const LOCALES: Record<string, Locale> = {
  GB: L("GB", "United Kingdom", "uk", "GBP"),
  US: L("US", "United States", "us", "USD"),
  CA: L("CA", "Canada", "pnl", "CAD"),
  AU: L("AU", "Australia", "pnl", "AUD"),
  NZ: L("NZ", "New Zealand", "pnl", "NZD"),
  IE: L("IE", "Ireland", "pnl", "EUR"),
  DE: L("DE", "Germany", "pnl", "EUR"),
  FR: L("FR", "France", "pnl", "EUR"),
  NL: L("NL", "Netherlands", "pnl", "EUR"),
  ES: L("ES", "Spain", "pnl", "EUR"),
  IT: L("IT", "Italy", "pnl", "EUR"),
  NG: L("NG", "Nigeria", "pnl", "NGN"),
  ZA: L("ZA", "South Africa", "pnl", "ZAR"),
  IN: L("IN", "India", "pnl", "INR"),
  AE: L("AE", "United Arab Emirates", "pnl", "AED"),
  SG: L("SG", "Singapore", "pnl", "SGD"),
  JP: L("JP", "Japan", "pnl", "JPY"),
  BR: L("BR", "Brazil", "pnl", "BRL"),
};

/** Unknown or missing country: a neutral, worldwide default. */
export const WORLD: Locale = L("XX", "your country", "pnl", "USD");

export function localeFor(cc: string | null | undefined): Locale {
  return (cc && LOCALES[cc.toUpperCase()]) || WORLD;
}

/** Countries shown in the landing page's "for traders in" strip. */
export const STRIP = ["GB", "US", "CA", "AU", "DE", "FR", "IN", "AE", "SG"] as const;
