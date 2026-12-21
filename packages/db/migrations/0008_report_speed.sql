DROP INDEX "disposals_run_year";--> statement-breakpoint
ALTER TABLE "year_summaries" ADD COLUMN "fees_lamports" numeric(78, 0);--> statement-breakpoint
CREATE INDEX "disposals_run_year_day" ON "disposals" USING btree ("calc_run_id","tax_year","day","id");