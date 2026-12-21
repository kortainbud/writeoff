/**
 * Phase 1 schema (BLUEPRINT §7). Two kinds of table:
 * - Shared public-chain data (no user link): readable by signed-in users, written only by the
 *   worker's secret key (which bypasses RLS).
 * - User-scoped data: every row has user_id; RLS limits each user to their own rows.
 *   Anonymous preview users are Supabase `authenticated` users too, so the same policies apply.
 *
 * Numbers: chain amounts are bigint/numeric(78,0) base units; fiat is numeric (returned as strings).
 * Never map money to JS number (ADR-010).
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgPolicy,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const lamports = (name: string) => bigint(name, { mode: "bigint" });
const rawAmount = (name: string) => numeric(name, { precision: 78, scale: 0 });
const fiat = (name: string) => numeric(name, { precision: 38, scale: 18 });

/** Shared tables: any signed-in user may read; nobody but the secret key may write. */
const readableBySignedIn = (table: string) =>
  pgPolicy(`${table}_read_signed_in`, { as: "permissive", for: "select", to: authenticatedRole, using: sql`true` });

const ownRows = (table: string, ops: "select" | "all") =>
  pgPolicy(`${table}_own_${ops}`, {
    as: "permissive",
    for: ops,
    to: authenticatedRole,
    using: sql`user_id = ${authUid}`,
    ...(ops === "all" ? { withCheck: sql`user_id = ${authUid}` } : {}),
  });

// ── Enums ────────────────────────────────────────────────────────────────────

/** Rule set. INTL = gains-and-losses mode (FIFO, local currency, no tax forms) for every other country. */
export const jurisdiction = pgEnum("jurisdiction", ["UK", "US", "INTL"]);
export const walletSource = pgEnum("wallet_source", ["pasted", "siws", "suggestion"]);
export const jobStatus = pgEnum("job_status", ["queued", "running", "stalled", "done", "failed", "cancelled"]);
export const jobStage = pgEnum("job_stage", ["fetching", "reading", "pricing", "calculating", "done"]);
export const eventKind = pgEnum("event_kind", [
  "buy",
  "sell",
  "swap_token_token",
  "transfer_in",
  "transfer_out",
  "self_transfer",
  "failed",
  "creator_fee_income",
  "airdrop",
  "spam",
  "rent_deposit",
  "rent_refund",
  "unsupported_defi",
  "deemed_disposal",
  "no_change",
  "unknown",
]);
export const priceSource = pgEnum("price_source", ["trade_sol", "trade_usdc", "coingecko", "inferred", "user", "none"]);
export const registryKind = pgEnum("registry_kind", [
  "program",
  "fee_account",
  "jito_tip",
  "creator_vault",
  "cex_deposit",
  "spam_mint",
  "defi_program",
]);

// ── Shared public-chain data ─────────────────────────────────────────────────

export const chainWallets = pgTable(
  "chain_wallets",
  {
    address: text("address").primaryKey(),
    lastSlot: lamports("last_slot"),
    lastFetchedAt: ts("last_fetched_at"),
    txCount: integer("tx_count").notNull().default(0),
  },
  () => [readableBySignedIn("chain_wallets")],
).enableRLS();

export const rawPages = pgTable(
  "raw_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    address: text("address").notNull().references(() => chainWallets.address),
    slotFrom: lamports("slot_from").notNull(),
    slotTo: lamports("slot_to").notNull(),
    objectKey: text("object_key").notNull().unique(),
    txCount: integer("tx_count").notNull(),
    bytes: integer("bytes").notNull(),
    sha256: text("sha256").notNull(),
    fetchedAt: ts("fetched_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("raw_pages_address_slot_from").on(t.address, t.slotFrom), readableBySignedIn("raw_pages")],
).enableRLS();

export const transactions = pgTable(
  "transactions",
  {
    signature: text("signature").primaryKey(),
    slot: lamports("slot").notNull(),
    blockTime: ts("block_time"),
    feeLamports: lamports("fee_lamports").notNull(),
    failed: boolean("failed").notNull(),
    feePayer: text("fee_payer").notNull(),
    version: text("version").notNull(),
    rawPageId: uuid("raw_page_id").references(() => rawPages.id),
  },
  (t) => [index("transactions_slot").on(t.slot), readableBySignedIn("transactions")],
).enableRLS();

export const tokens = pgTable(
  "tokens",
  {
    mint: text("mint").primaryKey(),
    symbol: text("symbol"),
    name: text("name"),
    decimals: smallint("decimals").notNull(),
    iconUrl: text("icon_url"),
    tokenProgram: text("token_program"),
    isSpam: boolean("is_spam").notNull().default(false),
    spamReason: text("spam_reason"),
    firstSeenAt: ts("first_seen_at"),
  },
  () => [readableBySignedIn("tokens")],
).enableRLS();

export const priceSolUsdMinute = pgTable(
  "price_sol_usd_minute",
  {
    minute: ts("minute").primaryKey(),
    close: numeric("close", { precision: 20, scale: 8 }).notNull(),
    source: text("source").notNull(), // coinbase | binance_usdt
  },
  () => [readableBySignedIn("price_sol_usd_minute")],
).enableRLS();

export const fxRatesDaily = pgTable(
  "fx_rates_daily",
  {
    date: date("date", { mode: "string" }).notNull(),
    pair: text("pair").notNull(), // e.g. USDGBP
    rate: numeric("rate", { precision: 20, scale: 10 }).notNull(),
    source: text("source").notNull(), // boe
  },
  (t) => [primaryKey({ columns: [t.date, t.pair] }), readableBySignedIn("fx_rates_daily")],
).enableRLS();

export const tokenPrices = pgTable(
  "token_prices",
  {
    mint: text("mint").notNull(),
    ts: ts("ts").notNull(),
    usd: fiat("usd").notNull(),
    source: text("source").notNull(),
  },
  (t) => [primaryKey({ columns: [t.mint, t.ts] }), readableBySignedIn("token_prices")],
).enableRLS();

export const venueRegistry = pgTable(
  "venue_registry",
  {
    address: text("address").primaryKey(),
    kind: registryKind("kind").notNull(),
    venue: text("venue"),
    label: text("label"),
    validFrom: ts("valid_from"),
    validTo: ts("valid_to"),
    sourceNote: text("source_note").notNull(),
  },
  () => [readableBySignedIn("venue_registry")],
).enableRLS();

export const taxParameters = pgTable(
  "tax_parameters",
  {
    jurisdiction: jurisdiction("jurisdiction").notNull(),
    taxYear: text("tax_year").notNull(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    sourceUrl: text("source_url").notNull(),
  },
  (t) => [primaryKey({ columns: [t.jurisdiction, t.taxYear, t.key] }), readableBySignedIn("tax_parameters")],
).enableRLS();

// ── User-scoped data ─────────────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    /** Rule set derived from countryCode: UK, US, or INTL for everywhere else. */
    country: jurisdiction("country"),
    /** ISO 3166-1 alpha-2 country the user picked (e.g. GB, NG). */
    countryCode: text("country_code"),
    /** ISO 4217 currency for gains-and-losses mode (UK runs are always GBP). */
    displayCurrency: text("display_currency"),
    incomeBand: text("income_band"),
    usFilingStatus: text("us_filing_status"),
    timezone: text("timezone"),
    bfLossesGbp: fiat("bf_losses_gbp"),
    referralCode: text("referral_code").unique(),
    referredByCode: text("referred_by_code"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  () => [
    pgPolicy("users_own_select", { for: "select", to: authenticatedRole, using: sql`id = ${authUid}` }),
    pgPolicy("users_own_insert", { for: "insert", to: authenticatedRole, withCheck: sql`id = ${authUid}` }),
    pgPolicy("users_own_update", {
      for: "update",
      to: authenticatedRole,
      using: sql`id = ${authUid}`,
      withCheck: sql`id = ${authUid}`,
    }),
  ],
).enableRLS();

export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    address: text("address").notNull(),
    label: text("label"),
    source: walletSource("source").notNull(),
    verifiedOwner: boolean("verified_owner").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallets_user_address").on(t.userId, t.address),
    index("wallets_address").on(t.address),
    ownRows("wallets", "all"),
  ],
).enableRLS();

export const importJobs = pgTable(
  "import_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: jobStatus("status").notNull().default("queued"),
    stage: jobStage("stage").notNull().default("fetching"),
    /** Per-wallet counters: { [walletId]: { fetched, swaps, tokens, fees, pct } }. */
    progress: jsonb("progress").notNull().default(sql`'{}'::jsonb`),
    error: text("error"),
    startedAt: ts("started_at"),
    finishedAt: ts("finished_at"),
    /** Updated as the job makes progress; a running job silent for 10 min is reclaimed by a worker. */
    heartbeatAt: ts("heartbeat_at"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("import_jobs_user_created").on(t.userId, t.createdAt),
    index("import_jobs_status_heartbeat").on(t.status, t.heartbeatAt),
    ownRows("import_jobs", "select"),
  ],
).enableRLS();

// events / event_legs: written by the worker, read by the owner. Hash partitioning by user_id
// (BLUEPRINT §7.1) is deferred until before the closed test; see docs/database-schema.md.
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // No foreign key to transactions: that table is no longer written (raw pages in storage are the
    // record of each transaction; 0006).
    signature: text("signature").notNull(),
    walletId: uuid("wallet_id").references(() => wallets.id, { onDelete: "set null" }),
    blockTime: ts("block_time"),
    kind: eventKind("kind").notNull(),
    venue: text("venue"),
    quoteMint: text("quote_mint"),
    quoteAmountRaw: rawAmount("quote_amount_raw"),
    feeBase: lamports("fee_base").notNull().default(sql`0`),
    feePriority: lamports("fee_priority").notNull().default(sql`0`),
    jitoTip: lamports("jito_tip").notNull().default(sql`0`),
    platformFee: lamports("platform_fee").notNull().default(sql`0`),
    rentDelta: lamports("rent_delta").notNull().default(sql`0`),
    valueUsd: fiat("value_usd"),
    valueGbp: fiat("value_gbp"),
    priceSource: priceSource("price_source").notNull().default("none"),
    solUsdRate: numeric("sol_usd_rate", { precision: 20, scale: 8 }),
    fxRate: numeric("fx_rate", { precision: 20, scale: 10 }),
    hidden: boolean("hidden").notNull().default(false),
    hiddenReason: text("hidden_reason"),
    classifierVersion: text("classifier_version").notNull(),
  },
  (t) => [
    uniqueIndex("events_user_signature").on(t.userId, t.signature),
    index("events_user_time").on(t.userId, t.blockTime),
    index("events_user_kind").on(t.userId, t.kind),
    ownRows("events", "select"),
  ],
).enableRLS();

export const eventLegs = pgTable(
  "event_legs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id").references(() => wallets.id, { onDelete: "set null" }),
    mint: text("mint").notNull(),
    /** Signed: positive = in, negative = out. */
    amountRaw: rawAmount("amount_raw").notNull(),
    decimals: smallint("decimals").notNull(),
  },
  (t) => [
    index("event_legs_user_mint").on(t.userId, t.mint, t.eventId),
    // Needed by the events → event_legs cascade: without it, deleting a heavy user's events times out.
    index("event_legs_event").on(t.eventId),
    ownRows("event_legs", "select"),
  ],
).enableRLS();

// ── Calculations and the fix-it queue (migration 0002) ───────────────────────

export const calcStatus = pgEnum("calc_status", ["running", "done", "failed"]);
export const fixitStatus = pgEnum("fixit_status", ["open", "answered", "defaulted"]);

/** One full calculation for a user and jurisdiction. Reports pin a run; only one is current. */
export const calcRuns = pgTable(
  "calc_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jurisdiction: jurisdiction("jurisdiction").notNull(),
    /** Currency of every money column written by this run (the *_gbp columns hold this currency). */
    currency: text("currency").notNull().default("GBP"),
    engineVersion: text("engine_version").notNull(),
    classifierVersion: text("classifier_version").notNull(),
    options: jsonb("options").notNull(),
    status: calcStatus("status").notNull().default("running"),
    isCurrent: boolean("is_current").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("calc_runs_one_current").on(t.userId, t.jurisdiction).where(sql`${t.isCurrent}`),
    ownRows("calc_runs", "select"),
  ],
).enableRLS();

/**
 * One row per disposal. Matched lots are stored inline as JSON (rule, qty, cost, acquisition day)
 * rather than in a separate matches table: a heavy trader has ~100k disposals, and the drill-down
 * always reads one disposal's matches together. (Deviation from BLUEPRINT §7.3, documented.)
 */
export const disposals = pgTable(
  "disposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    calcRunId: uuid("calc_run_id")
      .notNull()
      .references(() => calcRuns.id, { onDelete: "cascade" }),
    signature: text("signature").notNull(),
    asset: text("asset").notNull(),
    assetRole: text("asset_role").notNull(), // token | quote
    day: date("day", { mode: "string" }).notNull(),
    taxYear: text("tax_year").notNull(),
    quantityRaw: rawAmount("quantity_raw").notNull(),
    proceedsGbp: fiat("proceeds_gbp").notNull(),
    costGbp: fiat("cost_gbp").notNull(),
    gainGbp: fiat("gain_gbp").notNull(),
    shortfallRaw: rawAmount("shortfall_raw").notNull().default(sql`0`),
    matches: jsonb("matches").notNull(),
  },
  (t) => [
    // Also gives report downloads their order (day, id) without sorting.
    index("disposals_run_year_day").on(t.calcRunId, t.taxYear, t.day, t.id),
    index("disposals_run_asset").on(t.calcRunId, t.asset),
    index("disposals_run_signature").on(t.calcRunId, t.signature),
    ownRows("disposals", "select"),
  ],
).enableRLS();

/** Holdings left in each pool after the run (holdings view, dead-token detection). */
export const poolBalances = pgTable(
  "pool_balances",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    calcRunId: uuid("calc_run_id")
      .notNull()
      .references(() => calcRuns.id, { onDelete: "cascade" }),
    asset: text("asset").notNull(),
    quantityRaw: rawAmount("quantity_raw").notNull(),
    costGbp: fiat("cost_gbp").notNull(),
  },
  (t) => [primaryKey({ columns: [t.calcRunId, t.asset] }), ownRows("pool_balances", "select")],
).enableRLS();

export const yearSummaries = pgTable(
  "year_summaries",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    calcRunId: uuid("calc_run_id")
      .notNull()
      .references(() => calcRuns.id, { onDelete: "cascade" }),
    taxYear: text("tax_year").notNull(),
    disposals: integer("disposals").notNull(),
    disposalDays: integer("disposal_days").notNull(),
    swaps: integer("swaps").notNull(),
    proceedsGbp: fiat("proceeds_gbp").notNull(),
    costsGbp: fiat("costs_gbp").notNull(),
    gainsGbp: fiat("gains_gbp").notNull(),
    lossesGbp: fiat("losses_gbp").notNull(),
    netGbp: fiat("net_gbp").notNull(),
    netTokensGbp: fiat("net_tokens_gbp").notNull(),
    netQuoteGbp: fiat("net_quote_gbp").notNull(),
    estimateLowGbp: fiat("estimate_low_gbp"),
    estimateHighGbp: fiat("estimate_high_gbp"),
    autoPricedPct: numeric("auto_priced_pct", { precision: 7, scale: 4 }),
    /** All network, priority, tip and platform fees in the year. Null on runs from before migration 0008. */
    feesLamports: rawAmount("fees_lamports"),
    /** US only: Schedule D totals, { short, long } each with disposals, proceeds, cost and gain (decimal strings). */
    terms: jsonb("terms"),
  },
  (t) => [primaryKey({ columns: [t.calcRunId, t.taxYear] }), ownRows("year_summaries", "select")],
).enableRLS();

/**
 * Questions for the user. `groupKey` groups similar items (e.g. every transfer to one address) so
 * one answer resolves them all. Answers are written by the server, never directly by the client.
 */
export const fixitItems = pgTable(
  "fixit_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    groupKey: text("group_key").notNull(),
    status: fixitStatus("status").notNull().default("open"),
    payload: jsonb("payload").notNull(),
    answer: jsonb("answer"),
    createdAt: ts("created_at").notNull().defaultNow(),
    answeredAt: ts("answered_at"),
  },
  (t) => [
    uniqueIndex("fixit_items_user_kind_group").on(t.userId, t.kind, t.groupKey),
    index("fixit_items_user_status").on(t.userId, t.status),
    ownRows("fixit_items", "select"),
  ],
).enableRLS();

/** Append-only record of every decision a user made; the engine applies the latest per target. */
export const userOverrides = pgTable(
  "user_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(), // counterparty | event | token
    targetId: text("target_id").notNull(),
    field: text("field").notNull(),
    value: jsonb("value").notNull(),
    fixitItemId: uuid("fixit_item_id").references(() => fixitItems.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("user_overrides_user_target").on(t.userId, t.targetType, t.targetId), ownRows("user_overrides", "select")],
).enableRLS();

// ── Payments (migration 0007) ────────────────────────────────────────────────

export const purchaseStatus = pgEnum("purchase_status", ["paid", "refunded"]);

/**
 * One row per completed payment, written only by the server after the provider confirms it. Amounts are in
 * minor units (pence, cents). Kept without the user link when an account is deleted (purchase records).
 */
export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    taxYear: text("tax_year").notNull(),
    plan: text("plan").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref").notNull().unique(),
    paymentRef: text("payment_ref"),
    status: purchaseStatus("status").notNull().default("paid"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("purchases_user").on(t.userId), index("purchases_payment_ref").on(t.paymentRef), ownRows("purchases", "select")],
).enableRLS();

/**
 * A price offered for one payment in SOL or USDC. `reference` is a random address added to the payment, so
 * the server can find it on the chain even if the buyer closes the page. Server-only (no policies).
 */
export const paymentQuotes = pgTable(
  "payment_quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taxYear: text("tax_year").notNull(),
    plan: text("plan").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    /** "SOL" or "USDC"; amountRaw is in its base units. */
    token: text("token").notNull(),
    amountRaw: rawAmount("amount_raw").notNull(),
    recipient: text("recipient").notNull(),
    reference: text("reference").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("payment_quotes_user").on(t.userId, t.createdAt)],
).enableRLS();
