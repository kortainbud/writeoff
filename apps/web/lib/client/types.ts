export interface Wallet { id: string; address: string; label: string | null; source: string }
export interface Me {
  isAnonymous: boolean;
  country: "UK" | "US" | "INTL";
  /** ISO 3166-1 alpha-2, e.g. GB, NG. */
  countryCode: string;
  /** Currency the figures are calculated in (GBP for UK; ECB currency or USD elsewhere). */
  currency: string;
  mode: "uk" | "us" | "pnl";
  bfLossesGbp: string | null;
  wallets: Wallet[];
  fixitOpen: number;
  activeJob: { id: string; status: string; stage: string } | null;
}
export interface TokenMeta { symbol: string | null; name: string | null; iconUrl: string | null; decimals?: number | null }
export interface TokenTotal extends TokenMeta { asset: string; gain: string | null; sales: number }
export interface Summary {
  ready: boolean;
  fixitOpen: number;
  calcRunId?: string;
  engineVersion?: string;
  mode?: "uk" | "us" | "pnl";
  currency?: string;
  year?: string;
  years?: string[];
  figures?: {
    estimateLowGbp: string | null;
    estimateHighGbp: string | null;
    netGbp: string | null;
    netTokensGbp: string | null;
    netQuoteGbp: string | null;
    gainsGbp: string | null;
    lossesGbp: string | null;
    proceedsGbp: string | null;
    costsGbp: string | null;
    /** US only: Schedule D totals. */
    terms: Record<"short" | "long", { disposals: number; proceeds: string; cost: string; gain: string }> | null;
    disposals: number;
    swaps: number;
    autoPricedPct: string | null;
    feesLamports: string;
  } | null;
  pnlSeries?: { day: string; cumulative: string }[];
  winners?: TokenTotal[];
  losers?: TokenTotal[];
}
export interface EventRow {
  id: string;
  signature: string;
  blockTime: string | null;
  kind: string;
  venue: string | null;
  walletId: string | null;
  quoteMint: string | null;
  quoteAmountRaw: string | null;
  valueGbp: string | null;
  priceSource: string;
  fees: { base: string; priority: string; jitoTip: string; platform: string };
  legs: { mint: string; amountRaw: string; decimals: number }[];
  gainGbp: string | null;
  rules: string[];
}
export interface EventsPage { items: EventRow[]; tokens: Record<string, TokenMeta>; nextCursor: string | null }
export interface FixitChoice { id: string; label: string; linkWallet?: boolean; event?: { kind: "buy" | "sell"; mint: string } }
export interface FixitItem {
  id: string;
  kind: string;
  /** Asset mint for "sold_more_than_bought"; counterparty or signature for other kinds. */
  groupKey: string;
  status: string;
  payload: {
    question: string;
    direction?: "in" | "out";
    counterparty?: string;
    signatures: string[];
    amounts: Record<string, string>;
    firstSeen?: number;
    lastSeen?: number;
    choices: FixitChoice[];
    defaultChoice: string;
  };
  answer: { choiceId: string } | null;
}
export interface ImportJob {
  id: string;
  status: "queued" | "running" | "stalled" | "done" | "failed" | "cancelled";
  stage: "fetching" | "reading" | "pricing" | "calculating" | "done";
  progress: {
    wallets?: Record<string, { address: string; fetched: number; newTx: number; done: boolean }>;
    counters?: { transactions: number; swaps: number; tokens: number; feesLamports: string };
  };
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface Disposal {
  asset: string;
  role: string;
  day: string;
  quantityRaw: string;
  proceedsGbp: string | null;
  costGbp: string | null;
  gainGbp: string | null;
  shortfallRaw: string;
  matches: { rule: string; qty: string; cost: string; acquisitionDay?: string; explain: string }[];
}
