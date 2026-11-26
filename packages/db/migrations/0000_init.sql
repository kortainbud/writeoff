CREATE TYPE "public"."event_kind" AS ENUM('buy', 'sell', 'swap_token_token', 'transfer_in', 'transfer_out', 'self_transfer', 'failed', 'creator_fee_income', 'airdrop', 'spam', 'rent_deposit', 'rent_refund', 'unsupported_defi', 'deemed_disposal', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."job_stage" AS ENUM('fetching', 'reading', 'pricing', 'calculating', 'done');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('queued', 'running', 'stalled', 'done', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."jurisdiction" AS ENUM('UK', 'US');--> statement-breakpoint
CREATE TYPE "public"."price_source" AS ENUM('trade_sol', 'trade_usdc', 'coingecko', 'inferred', 'user', 'none');--> statement-breakpoint
CREATE TYPE "public"."registry_kind" AS ENUM('program', 'fee_account', 'jito_tip', 'creator_vault', 'cex_deposit', 'spam_mint', 'defi_program');--> statement-breakpoint
CREATE TYPE "public"."wallet_source" AS ENUM('pasted', 'siws', 'suggestion');--> statement-breakpoint
CREATE TABLE "chain_wallets" (
	"address" text PRIMARY KEY NOT NULL,
	"last_slot" bigint,
	"last_fetched_at" timestamp with time zone,
	"tx_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chain_wallets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "event_legs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"wallet_id" uuid,
	"mint" text NOT NULL,
	"amount_raw" numeric(78, 0) NOT NULL,
	"decimals" smallint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_legs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"signature" text NOT NULL,
	"wallet_id" uuid,
	"block_time" timestamp with time zone,
	"kind" "event_kind" NOT NULL,
	"venue" text,
	"quote_mint" text,
	"quote_amount_raw" numeric(78, 0),
	"fee_base" bigint DEFAULT 0 NOT NULL,
	"fee_priority" bigint DEFAULT 0 NOT NULL,
	"jito_tip" bigint DEFAULT 0 NOT NULL,
	"platform_fee" bigint DEFAULT 0 NOT NULL,
	"rent_delta" bigint DEFAULT 0 NOT NULL,
	"value_usd" numeric(38, 18),
	"value_gbp" numeric(38, 18),
	"price_source" "price_source" DEFAULT 'none' NOT NULL,
	"sol_usd_rate" numeric(20, 8),
	"fx_rate" numeric(20, 10),
	"hidden" boolean DEFAULT false NOT NULL,
	"hidden_reason" text,
	"classifier_version" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fx_rates_daily" (
	"date" date NOT NULL,
	"pair" text NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "fx_rates_daily_date_pair_pk" PRIMARY KEY("date","pair")
);
--> statement-breakpoint
ALTER TABLE "fx_rates_daily" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "job_status" DEFAULT 'queued' NOT NULL,
	"stage" "job_stage" DEFAULT 'fetching' NOT NULL,
	"progress" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "price_sol_usd_minute" (
	"minute" timestamp with time zone PRIMARY KEY NOT NULL,
	"close" numeric(20, 8) NOT NULL,
	"source" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "price_sol_usd_minute" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "raw_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"address" text NOT NULL,
	"slot_from" bigint NOT NULL,
	"slot_to" bigint NOT NULL,
	"object_key" text NOT NULL,
	"tx_count" integer NOT NULL,
	"bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "raw_pages_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
ALTER TABLE "raw_pages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_parameters" (
	"jurisdiction" "jurisdiction" NOT NULL,
	"tax_year" text NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"source_url" text NOT NULL,
	CONSTRAINT "tax_parameters_jurisdiction_tax_year_key_pk" PRIMARY KEY("jurisdiction","tax_year","key")
);
--> statement-breakpoint
ALTER TABLE "tax_parameters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "token_prices" (
	"mint" text NOT NULL,
	"ts" timestamp with time zone NOT NULL,
	"usd" numeric(38, 18) NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "token_prices_mint_ts_pk" PRIMARY KEY("mint","ts")
);
--> statement-breakpoint
ALTER TABLE "token_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tokens" (
	"mint" text PRIMARY KEY NOT NULL,
	"symbol" text,
	"name" text,
	"decimals" smallint NOT NULL,
	"icon_url" text,
	"token_program" text,
	"is_spam" boolean DEFAULT false NOT NULL,
	"spam_reason" text,
	"first_seen_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "transactions" (
	"signature" text PRIMARY KEY NOT NULL,
	"slot" bigint NOT NULL,
	"block_time" timestamp with time zone,
	"fee_lamports" bigint NOT NULL,
	"failed" boolean NOT NULL,
	"fee_payer" text NOT NULL,
	"version" text NOT NULL,
	"raw_page_id" uuid
);
--> statement-breakpoint
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"country" "jurisdiction",
	"display_currency" text,
	"income_band" text,
	"us_filing_status" text,
	"timezone" text,
	"bf_losses_gbp" numeric(38, 18),
	"referral_code" text,
	"referred_by_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_referral_code_unique" UNIQUE("referral_code")
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "venue_registry" (
	"address" text PRIMARY KEY NOT NULL,
	"kind" "registry_kind" NOT NULL,
	"venue" text,
	"label" text,
	"valid_from" timestamp with time zone,
	"valid_to" timestamp with time zone,
	"source_note" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "venue_registry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"address" text NOT NULL,
	"label" text,
	"source" "wallet_source" NOT NULL,
	"verified_owner" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wallets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_legs" ADD CONSTRAINT "event_legs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_legs" ADD CONSTRAINT "event_legs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_legs" ADD CONSTRAINT "event_legs_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_signature_transactions_signature_fk" FOREIGN KEY ("signature") REFERENCES "public"."transactions"("signature") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_pages" ADD CONSTRAINT "raw_pages_address_chain_wallets_address_fk" FOREIGN KEY ("address") REFERENCES "public"."chain_wallets"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_raw_page_id_raw_pages_id_fk" FOREIGN KEY ("raw_page_id") REFERENCES "public"."raw_pages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_legs_user_mint" ON "event_legs" USING btree ("user_id","mint","event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "events_user_signature" ON "events" USING btree ("user_id","signature");--> statement-breakpoint
CREATE INDEX "events_user_time" ON "events" USING btree ("user_id","block_time");--> statement-breakpoint
CREATE INDEX "events_user_kind" ON "events" USING btree ("user_id","kind");--> statement-breakpoint
CREATE INDEX "import_jobs_user_created" ON "import_jobs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_pages_address_slot_from" ON "raw_pages" USING btree ("address","slot_from");--> statement-breakpoint
CREATE INDEX "transactions_slot" ON "transactions" USING btree ("slot");--> statement-breakpoint
CREATE UNIQUE INDEX "wallets_user_address" ON "wallets" USING btree ("user_id","address");--> statement-breakpoint
CREATE INDEX "wallets_address" ON "wallets" USING btree ("address");--> statement-breakpoint
CREATE POLICY "chain_wallets_read_signed_in" ON "chain_wallets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "event_legs_own_select" ON "event_legs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "events_own_select" ON "events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "fx_rates_daily_read_signed_in" ON "fx_rates_daily" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "import_jobs_own_select" ON "import_jobs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "price_sol_usd_minute_read_signed_in" ON "price_sol_usd_minute" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "raw_pages_read_signed_in" ON "raw_pages" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "tax_parameters_read_signed_in" ON "tax_parameters" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "token_prices_read_signed_in" ON "token_prices" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "tokens_read_signed_in" ON "tokens" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "transactions_read_signed_in" ON "transactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "users_own_select" ON "users" AS PERMISSIVE FOR SELECT TO "authenticated" USING (id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "users_own_insert" ON "users" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "users_own_update" ON "users" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "venue_registry_read_signed_in" ON "venue_registry" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "wallets_own_all" ON "wallets" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));