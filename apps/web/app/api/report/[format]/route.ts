import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError, viewMode } from "@writeoff/shared";
import { disposals, fixitItems, wallets } from "@writeoff/db";
import { requireUser, route } from "@/lib/api";
import { paidPurchases, unlockedBy, yearContext } from "@/lib/billing";
import { db } from "@/lib/db";
import { activeJob, tokenMeta } from "@/lib/queries";
import { line, saleHeader, saleRow, usHeader, usRow, type SaleRow } from "@/lib/report/csv";
import { renderPdf, type Terms } from "@/lib/report/pdf";

/** Report downloads: /api/report/pdf and /api/report/csv. Needs a wallet sign-in and a plan covering the year. */
export const maxDuration = 300;

const Query = z.object({ year: z.string().regex(/^\d{4}(-\d{2})?$/) });
const CHUNK = 10_000;

export const GET = route<{ params: Promise<{ format: string }> }>(async (req, { params }) => {
  const { userId, isAnonymous } = await requireUser(req);
  if (isAnonymous) throw new AppError("UNAUTHENTICATED", "Sign in with your wallet first");
  const { format } = await params;
  if (format !== "pdf" && format !== "csv") throw new AppError("NOT_FOUND", "Report not found");
  const { year } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { run, summary } = await yearContext(userId, year);
  if (!unlockedBy(await paidPurchases(userId), year, summary.swaps)) throw new AppError("NOT_ENTITLED", "Get a plan for this year to download its report");
  if (await activeJob(userId)) throw new AppError("CONFLICT", "Your figures are being recalculated. Try again in a minute.");
  const headers = (type: string) => ({
    "content-type": type,
    "content-disposition": `attachment; filename="writeoff-${year}.${format}"`,
    "cache-control": "no-store",
  });
  const inYear = and(eq(disposals.calcRunId, run.id), eq(disposals.userId, userId), eq(disposals.taxYear, year));

  if (format === "pdf") {
    const [tokens, ws, [open]] = await Promise.all([
      db
        .select({ mint: disposals.asset, sales: sql<number>`count(*)::int`, proceeds: sql<string>`sum(${disposals.proceedsGbp})::text`, cost: sql<string>`sum(${disposals.costGbp})::text`, gain: sql<string>`sum(${disposals.gainGbp})::text` })
        .from(disposals)
        .where(and(inYear, eq(disposals.assetRole, "token")))
        .groupBy(disposals.asset)
        .orderBy(sql`sum(${disposals.gainGbp}) desc`),
      db.select({ address: wallets.address, label: wallets.label }).from(wallets).where(eq(wallets.userId, userId)).orderBy(asc(wallets.createdAt)),
      db.select({ n: sql<number>`count(*)::int` }).from(fixitItems).where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, "open"))),
    ]);
    const meta = await tokenMeta(tokens.map((t) => t.mint));
    const pdf = await renderPdf({
      mode: viewMode(run.jurisdiction),
      terms: summary.terms as Terms | null,
      yearLabel: year.replace("-", "/"),
      currency: run.currency,
      wallets: ws,
      figures: { disposals: summary.disposals, swaps: summary.swaps, proceeds: summary.proceedsGbp, costs: summary.costsGbp, gains: summary.gainsGbp, losses: summary.lossesGbp, net: summary.netGbp, low: summary.estimateLowGbp, high: summary.estimateHighGbp },
      openQuestions: open?.n ?? 0,
      tokens: tokens.map((t) => ({ ...t, name: meta[t.mint]?.symbol ?? meta[t.mint]?.name ?? "Unknown token" })),
      createdAt: new Date(),
      runId: run.id,
      engineVersion: run.engineVersion,
    });
    return new Response(new Uint8Array(pdf), { headers: headers("application/pdf") });
  }

  // CSV: every disposal, sent as it is read so 100k rows never sit in memory together.
  const enc = new TextEncoder();
  let after: { day: string; id: string } | null = null;
  let sent = 0;
  const us = run.jurisdiction === "US";
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      ctl.enqueue(enc.encode("\uFEFF" + line(us ? usHeader : saleHeader(run.currency))));
    },
    async pull(ctl) {
      const rows = await db
        .select({ id: disposals.id, day: disposals.day, asset: disposals.asset, quantityRaw: disposals.quantityRaw, proceedsGbp: disposals.proceedsGbp, costGbp: disposals.costGbp, gainGbp: disposals.gainGbp, matches: disposals.matches, shortfallRaw: disposals.shortfallRaw, signature: disposals.signature })
        .from(disposals)
        .where(after ? and(inYear, sql`(${disposals.day}, ${disposals.id}) > (${after.day}::date, ${after.id}::uuid)`) : inYear)
        .orderBy(asc(disposals.day), asc(disposals.id))
        .limit(CHUNK);
      if (rows.length) {
        const meta = await tokenMeta(rows.map((r) => r.asset));
        ctl.enqueue(
          enc.encode(
            rows
              .map((r) => {
                const m = meta[r.asset];
                const row: SaleRow = { ...r, name: m?.symbol ?? m?.name ?? "Unknown token", decimals: m?.decimals, proceeds: r.proceedsGbp, cost: r.costGbp, gain: r.gainGbp, matches: r.matches as SaleRow["matches"] };
                return line(us ? usRow(row) : saleRow(row));
              })
              .join(""),
          ),
        );
        const last = rows[rows.length - 1]!;
        after = { day: last.day, id: last.id };
        sent += rows.length;
      }
      if (rows.length < CHUNK) {
        // A recalculation part-way through replaces the rows: fail the download rather than hand over a short file.
        if (sent !== summary.disposals) ctl.error(new Error(`report incomplete: ${sent} of ${summary.disposals}`));
        else ctl.close();
      }
    },
  });
  return new Response(stream, { headers: headers("text/csv; charset=utf-8") });
});
