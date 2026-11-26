CREATE TYPE "public"."calc_status" AS ENUM('running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."fixit_status" AS ENUM('open', 'answered', 'defaulted');--> statement-breakpoint
CREATE TABLE "calc_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"jurisdiction" "jurisdiction" NOT NULL,
	"engine_version" text NOT NULL,
	"classifier_version" text NOT NULL,
	"options" jsonb NOT NULL,
	"status" "calc_status" DEFAULT 'running' NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calc_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "disposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"calc_run_id" uuid NOT NULL,
	"signature" text NOT NULL,
	"asset" text NOT NULL,
	"asset_role" text NOT NULL,
	"day" date NOT NULL,
	"tax_year" text NOT NULL,
	"quantity_raw" numeric(78, 0) NOT NULL,
	"proceeds_gbp" numeric(38, 18) NOT NULL,
	"cost_gbp" numeric(38, 18) NOT NULL,
	"gain_gbp" numeric(38, 18) NOT NULL,
	"shortfall_raw" numeric(78, 0) DEFAULT 0 NOT NULL,
	"matches" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "disposals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fixit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"group_key" text NOT NULL,
	"status" "fixit_status" DEFAULT 'open' NOT NULL,
	"payload" jsonb NOT NULL,
	"answer" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fixit_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pool_balances" (
	"user_id" uuid NOT NULL,
	"calc_run_id" uuid NOT NULL,
	"asset" text NOT NULL,
	"quantity_raw" numeric(78, 0) NOT NULL,
	"cost_gbp" numeric(38, 18) NOT NULL,
	CONSTRAINT "pool_balances_calc_run_id_asset_pk" PRIMARY KEY("calc_run_id","asset")
);
--> statement-breakpoint
ALTER TABLE "pool_balances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"field" text NOT NULL,
	"value" jsonb NOT NULL,
	"fixit_item_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_overrides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "year_summaries" (
	"user_id" uuid NOT NULL,
	"calc_run_id" uuid NOT NULL,
	"tax_year" text NOT NULL,
	"disposals" integer NOT NULL,
	"disposal_days" integer NOT NULL,
	"swaps" integer NOT NULL,
	"proceeds_gbp" numeric(38, 18) NOT NULL,
	"costs_gbp" numeric(38, 18) NOT NULL,
	"gains_gbp" numeric(38, 18) NOT NULL,
	"losses_gbp" numeric(38, 18) NOT NULL,
	"net_gbp" numeric(38, 18) NOT NULL,
	"net_tokens_gbp" numeric(38, 18) NOT NULL,
	"net_quote_gbp" numeric(38, 18) NOT NULL,
	"estimate_low_gbp" numeric(38, 18),
	"estimate_high_gbp" numeric(38, 18),
	"auto_priced_pct" numeric(7, 4),
	CONSTRAINT "year_summaries_calc_run_id_tax_year_pk" PRIMARY KEY("calc_run_id","tax_year")
);
--> statement-breakpoint
ALTER TABLE "year_summaries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "calc_runs" ADD CONSTRAINT "calc_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_calc_run_id_calc_runs_id_fk" FOREIGN KEY ("calc_run_id") REFERENCES "public"."calc_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixit_items" ADD CONSTRAINT "fixit_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pool_balances" ADD CONSTRAINT "pool_balances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pool_balances" ADD CONSTRAINT "pool_balances_calc_run_id_calc_runs_id_fk" FOREIGN KEY ("calc_run_id") REFERENCES "public"."calc_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_overrides" ADD CONSTRAINT "user_overrides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_overrides" ADD CONSTRAINT "user_overrides_fixit_item_id_fixit_items_id_fk" FOREIGN KEY ("fixit_item_id") REFERENCES "public"."fixit_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "year_summaries" ADD CONSTRAINT "year_summaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "year_summaries" ADD CONSTRAINT "year_summaries_calc_run_id_calc_runs_id_fk" FOREIGN KEY ("calc_run_id") REFERENCES "public"."calc_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "calc_runs_one_current" ON "calc_runs" USING btree ("user_id","jurisdiction") WHERE "calc_runs"."is_current";--> statement-breakpoint
CREATE INDEX "disposals_run_year" ON "disposals" USING btree ("calc_run_id","tax_year");--> statement-breakpoint
CREATE INDEX "disposals_run_asset" ON "disposals" USING btree ("calc_run_id","asset");--> statement-breakpoint
CREATE INDEX "disposals_run_signature" ON "disposals" USING btree ("calc_run_id","signature");--> statement-breakpoint
CREATE UNIQUE INDEX "fixit_items_user_kind_group" ON "fixit_items" USING btree ("user_id","kind","group_key");--> statement-breakpoint
CREATE INDEX "fixit_items_user_status" ON "fixit_items" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "user_overrides_user_target" ON "user_overrides" USING btree ("user_id","target_type","target_id");--> statement-breakpoint
CREATE POLICY "calc_runs_own_select" ON "calc_runs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "disposals_own_select" ON "disposals" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "fixit_items_own_select" ON "fixit_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "pool_balances_own_select" ON "pool_balances" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "user_overrides_own_select" ON "user_overrides" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "year_summaries_own_select" ON "year_summaries" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = (select auth.uid()));