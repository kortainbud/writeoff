/**
 * Seed registry values (BLUEPRINT ADR-015). In production these load from `venue_registry`;
 * this file is the reviewed source for the seed. Every entry needs a source note.
 */

/** Jito tip accounts. Source: Jito docs, getTipAccounts (8 accounts). */
export const JITO_TIP_ACCOUNTS: ReadonlySet<string> = new Set([
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
  "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
  "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
  "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
  "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
]);

/** Quote assets other than SOL: the paying side of a trade (BLUEPRINT G-19). */
export const QUOTE_MINTS: ReadonlyMap<string, { symbol: string; decimals: number }> = new Map([
  ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", { symbol: "USDC", decimals: 6 }],
  ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", { symbol: "USDT", decimals: 6 }],
  ["USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", { symbol: "USD1", decimals: 6 }],
]);

/**
 * UK CGT parameters by tax year (seed for `tax_parameters`, BLUEPRINT TAX-UK-003).
 * 2025-26 verified 26 Nov 2026 against GOV.UK "Capital Gains Tax rates and allowances".
 * 2026-27: [VERIFY] against GOV.UK before relying on it.
 */
export const UK_TAX_PARAMETERS: ReadonlyMap<string, { annualExemptAmount: string; basicRate: string; higherRate: string; source: string }> = new Map([
  ["2025-26", { annualExemptAmount: "3000", basicRate: "0.18", higherRate: "0.24", source: "https://www.gov.uk/guidance/capital-gains-tax-rates-and-allowances" }],
  ["2026-27", { annualExemptAmount: "3000", basicRate: "0.18", higherRate: "0.24", source: "UNVERIFIED: assumed unchanged from 2025-26" }],
]);

/** Addresses that destroy what's sent to them (BLUEPRINT G-21: treated as a disposal for £0, [ADVISER]). */
export const BURN_ADDRESSES: ReadonlySet<string> = new Set([
  "1nc1nerator11111111111111111111111111111111", // Solana incinerator
]);
