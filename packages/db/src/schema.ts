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

export const jurisdiction = pgEnum("jurisdiction", ["UK", "US"]);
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
    country: jurisdiction("country"),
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
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("import_jobs_user_created").on(t.userId, t.createdAt), ownRows("import_jobs", "select")],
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
    signature: text("signature")
      .notNull()
      .references(() => transactions.signature),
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
  (t) => [index("event_legs_user_mint").on(t.userId, t.mint, t.eventId), ownRows("event_legs", "select")],
).enableRLS();
