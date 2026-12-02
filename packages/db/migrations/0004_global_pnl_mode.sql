ALTER TYPE "public"."jurisdiction" ADD VALUE 'INTL';--> statement-breakpoint
ALTER TABLE "calc_runs" ADD COLUMN "currency" text DEFAULT 'GBP' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "country_code" text;