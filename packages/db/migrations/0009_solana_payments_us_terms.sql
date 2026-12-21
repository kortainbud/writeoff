CREATE TABLE "payment_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tax_year" text NOT NULL,
	"plan" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"token" text NOT NULL,
	"amount_raw" numeric(78, 0) NOT NULL,
	"recipient" text NOT NULL,
	"reference" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_quotes_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
ALTER TABLE "payment_quotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "year_summaries" ADD COLUMN "terms" jsonb;--> statement-breakpoint
ALTER TABLE "payment_quotes" ADD CONSTRAINT "payment_quotes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_quotes_user" ON "payment_quotes" USING btree ("user_id","created_at");