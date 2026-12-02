/**
 * Visitor locale for the marketing site: which tax rules, currency and wording to show.
 * Picked from Vercel's x-vercel-ip-country header (or ?cc= for testing). Marketing only:
 * the app's figures still come from the engine and the user's own settings.
 *
 * `tax` says what Writeoff can honestly offer there today:
 *   uk  – full HMRC tax figures (live)
 *   us  – IRS figures, opening 15 March 2027 (BLUEPRINT US launch)
 *   pnl – gains and losses in local currency, no tax forms (founder decision "Open to all, PnL mode")
 * `demoRate` only rescales the invented figures in the landing demos; it is never used for real money.
 */
export type Tax = "uk" | "us" | "pnl";
export type Locale = {
  cc: string;
  country: string;
  tax: Tax;
  currency: string;
  sym: string;
  numLocale: string;
  demoRate: number;
  /** Price list shown on the landing page. Checkout charges in GBP or USD only. */
  priceIn: "gbp" | "usd";
};

const L = (cc: string, country: string, tax: Tax, currency: string, sym: string, numLocale: string, demoRate: number): Locale => ({
  cc, country, tax, currency, sym, numLocale, demoRate, priceIn: tax === "uk" ? "gbp" : "usd",
});

export const LOCALES: Record<string, Locale> = {
  GB: L("GB", "United Kingdom", "uk", "GBP", "£", "en-GB", 1),
  US: L("US", "United States", "us", "USD", "$", "en-US", 1.3),
  CA: L("CA", "Canada", "pnl", "CAD", "C$", "en-CA", 1.8),
  AU: L("AU", "Australia", "pnl", "AUD", "A$", "en-AU", 2),
  NZ: L("NZ", "New Zealand", "pnl", "NZD", "NZ$", "en-NZ", 2.2),
  IE: L("IE", "Ireland", "pnl", "EUR", "€", "en-IE", 1.2),
  DE: L("DE", "Germany", "pnl", "EUR", "€", "de-DE", 1.2),
  FR: L("FR", "France", "pnl", "EUR", "€", "fr-FR", 1.2),
  NL: L("NL", "Netherlands", "pnl", "EUR", "€", "nl-NL", 1.2),
  ES: L("ES", "Spain", "pnl", "EUR", "€", "es-ES", 1.2),
  IT: L("IT", "Italy", "pnl", "EUR", "€", "it-IT", 1.2),
  NG: L("NG", "Nigeria", "pnl", "NGN", "₦", "en-NG", 1900),
  ZA: L("ZA", "South Africa", "pnl", "ZAR", "R", "en-ZA", 23),
  IN: L("IN", "India", "pnl", "INR", "₹", "en-IN", 110),
  AE: L("AE", "United Arab Emirates", "pnl", "AED", "AED ", "en-AE", 4.8),
  SG: L("SG", "Singapore", "pnl", "SGD", "S$", "en-SG", 1.7),
  JP: L("JP", "Japan", "pnl", "JPY", "¥", "ja-JP", 195),
  BR: L("BR", "Brazil", "pnl", "BRL", "R$", "pt-BR", 7),
};

/** Unknown or missing country: a neutral, worldwide USD default. */
export const WORLD: Locale = { ...L("XX", "your country", "pnl", "USD", "$", "en-US", 1.3) };

export function localeFor(cc: string | null | undefined): Locale {
  return (cc && LOCALES[cc.toUpperCase()]) || WORLD;
}

/** Countries shown in the landing page's "for traders in" strip. */
export const STRIP = ["GB", "US", "CA", "AU", "DE", "FR", "NG", "IN", "AE", "SG"] as const;
