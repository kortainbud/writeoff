import { AppError, Dec } from "@writeoff/shared";
import type { RateLimiter } from "./rate-limiter";

/**
 * Price sources (BLUEPRINT ADR-009, D-10):
 * - SOL/USD: Coinbase SOL-USD 1-minute candles (from 17 Jun 2021); Binance SOLUSDT 1-minute
 *   candles as fallback and for earlier minutes (from 11 Aug 2020), USDT taken as $1.00.
 * - USD/GBP: Bank of England series XUDLUSS (US dollars per £1), daily, business days only.
 * Prices are returned as decimal strings, never floats.
 */

export interface MinutePrice {
  /** Start of the minute, epoch seconds (UTC). */
  minute: number;
  close: string;
  source: "coinbase" | "binance_usdt";
}

export interface DailyRate {
  /** YYYY-MM-DD */
  date: string;
  /** US dollars per £1. */
  usdPerGbp: string;
}

export const COINBASE_SOL_USD_START = Date.UTC(2021, 5, 17) / 1000;
/** Coinbase returns at most 300 candles per request. */
export const COINBASE_WINDOW_SECONDS = 300 * 60;

interface FetchOpts {
  limiter: RateLimiter;
  fetchImpl?: typeof fetch;
  userAgent?: string;
}

async function getJson(url: string, opts: FetchOpts, label: string): Promise<unknown> {
  const f = opts.fetchImpl ?? fetch;
  for (let attempt = 0; attempt < 5; attempt++) {
    await opts.limiter.take();
    const res = await f(url, { headers: { "user-agent": opts.userAgent ?? "writeoff/0.1" } });
    if (res.ok) return res.json();
    if (res.status !== 429 && res.status < 500) throw new AppError("PRICE_GAP", `${label} HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
  throw new AppError("PRICE_GAP", `${label} unavailable after retries`);
}

/** Coinbase 1-minute SOL-USD candles for [start, start + 5h). Candle = [time, low, high, open, close, volume]. */
export async function fetchCoinbaseSolUsd(startSec: number, opts: FetchOpts): Promise<MinutePrice[]> {
  const start = new Date(startSec * 1000).toISOString();
  const end = new Date((startSec + COINBASE_WINDOW_SECONDS - 60) * 1000).toISOString();
  const url = `https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=60&start=${start}&end=${end}`;
  const rows = (await getJson(url, opts, "Coinbase")) as Array<[number, number, number, number, number, number]>;
  // Coinbase returns JSON numbers; convert via their decimal text so no float math is done here.
  return rows.map(([t, , , , close]) => ({ minute: t, close: String(close), source: "coinbase" as const }));
}

/** Binance 1-minute SOLUSDT klines for [start, start + 1000 min). Close is index 4 (a string). */
export async function fetchBinanceSolUsdt(startSec: number, opts: FetchOpts): Promise<MinutePrice[]> {
  const url = `https://api.binance.com/api/v3/klines?symbol=SOLUSDT&interval=1m&startTime=${startSec * 1000}&limit=1000`;
  const rows = (await getJson(url, opts, "Binance")) as Array<[number, string, string, string, string]>;
  return rows.map((k) => ({ minute: Math.floor(k[0] / 1000), close: k[4], source: "binance_usdt" as const }));
}

const BOE_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const boeDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${BOE_MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}`;

/** Bank of England XUDLUSS daily rates between two dates (inclusive). */
export async function fetchBoeUsdPerGbp(from: Date, to: Date, opts: FetchOpts): Promise<DailyRate[]> {
  const url =
    "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes" +
    `&Datefrom=${boeDate(from)}&Dateto=${boeDate(to)}&SeriesCodes=XUDLUSS&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
  const f = opts.fetchImpl ?? fetch;
  await opts.limiter.take();
  const res = await f(url, { headers: { "user-agent": opts.userAgent ?? "Mozilla/5.0 writeoff/0.1" } });
  if (!res.ok) throw new AppError("PRICE_GAP", `Bank of England HTTP ${res.status}`);
  return parseBoeCsv(await res.text());
}

export function parseBoeCsv(csv: string): DailyRate[] {
  const out: DailyRate[] = [];
  for (const line of csv.trim().split(/\r?\n/).slice(1)) {
    const [d, rate] = line.split(",");
    if (!d || !rate || !/^\d/.test(rate.trim())) continue;
    const [day, mon, year] = d.trim().split(" ");
    const m = BOE_MONTHS.indexOf(mon ?? "");
    if (!day || m < 0 || !year) continue;
    out.push({ date: `${year}-${String(m + 1).padStart(2, "0")}-${day.padStart(2, "0")}`, usdPerGbp: rate.trim() });
  }
  return out;
}

export { ECB_CURRENCIES } from "@writeoff/shared";

export interface UnitRate {
  /** YYYY-MM-DD (ECB business day, CET) */
  date: string;
  /** US dollars per 1 unit of the currency, as a decimal string. */
  usdPerUnit: string;
}

/**
 * ECB euro reference rates (data-api.ecb.europa.eu, series EXR.D.<CUR>.EUR.SP00.A), converted to
 * USD per 1 unit: (USD per EUR) ÷ (CUR per EUR). Decimal arithmetic only. Not for USD (always 1).
 */
export async function fetchEcbUsdPerUnit(currency: string, from: Date, to: Date, opts: FetchOpts): Promise<UnitRate[]> {
  if (currency === "USD") throw new AppError("PRICE_GAP", "USD needs no FX rate");
  const series = currency === "EUR" ? "USD" : `USD+${currency}`;
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const url = `https://data-api.ecb.europa.eu/service/data/EXR/D.${series}.EUR.SP00.A?startPeriod=${day(from)}&endPeriod=${day(to)}&format=csvdata`;
  const f = opts.fetchImpl ?? fetch;
  await opts.limiter.take();
  const res = await f(url, { headers: { "user-agent": opts.userAgent ?? "Mozilla/5.0 writeoff/0.1" } });
  if (res.status === 404) return []; // no observations in range
  if (!res.ok) throw new AppError("PRICE_GAP", `ECB HTTP ${res.status}`);
  return parseEcbCsv(await res.text(), currency);
}

export function parseEcbCsv(csv: string, currency: string): UnitRate[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0]?.split(",") ?? [];
  const iCur = head.indexOf("CURRENCY"), iDate = head.indexOf("TIME_PERIOD"), iVal = head.indexOf("OBS_VALUE");
  if (iCur < 0 || iDate < 0 || iVal < 0) return [];
  const usd = new Map<string, string>(), cur = new Map<string, string>();
  for (const line of lines.slice(1)) {
    const c = line.split(",");
    const v = c[iVal]?.trim();
    if (!v || !/^\d/.test(v)) continue;
    if (c[iCur] === "USD") usd.set(c[iDate]!, v);
    if (c[iCur] === currency) cur.set(c[iDate]!, v);
  }
  const out: UnitRate[] = [];
  for (const [date, usdPerEur] of usd) {
    if (currency === "EUR") out.push({ date, usdPerUnit: usdPerEur });
    else {
      const per = cur.get(date);
      if (per) out.push({ date, usdPerUnit: new Dec(usdPerEur).div(per).toSignificantDigits(15).toFixed() });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}
