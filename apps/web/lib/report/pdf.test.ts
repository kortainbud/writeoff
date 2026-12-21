import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { money, plain, renderPdf } from "./pdf";

describe("report PDF", () => {
  it("formats money to two places with separators", () => {
    expect(money("-1234567.891", "GBP")).toBe("-£1,234,567.89");
    expect(money("-0.001", "USD")).toBe("$0.00");
    expect(money("5", "SEK")).toBe("SEK 5.00");
  });
  it("replaces characters the fonts can't draw", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(plain(font, "🐸 Pepe 狗")).toBe("? Pepe ?");
  });
  it("renders a long report with awkward token names across pages", async () => {
    const bytes = await renderPdf({
      mode: "uk", yearLabel: "2025/26", currency: "GBP", wallets: [{ address: "1".repeat(44), label: "Main 🚀" }],
      figures: { disposals: 900, swaps: 1000, proceeds: "100", costs: "50", gains: "60", losses: "-10", net: "50", low: "0", high: "12" },
      openQuestions: 2, createdAt: new Date("2026-12-22T00:00:00Z"), runId: "abcdefgh-1", engineVersion: "1",
      tokens: Array.from({ length: 300 }, (_, i) => ({ name: `🐶 a very long token name number ${i}`, mint: "M".repeat(44), sales: 3, proceeds: "123456.78", cost: "1", gain: "-5" })),
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(5);
  });
  it("adds the Schedule D totals for US reports", async () => {
    const t = { disposals: 2, proceeds: "10", cost: "4", gain: "6" };
    const base = {
      mode: "us" as const, yearLabel: "2026", currency: "USD", wallets: [], openQuestions: 0, createdAt: new Date("2027-01-02T00:00:00Z"), runId: "abcdefgh-1", engineVersion: "1", tokens: [],
      figures: { disposals: 4, swaps: 4, proceeds: "20", costs: "8", gains: "12", losses: "0", net: "12", low: null, high: null },
    };
    const [withTerms, without] = await Promise.all([renderPdf({ ...base, terms: { short: t, long: t } }), renderPdf({ ...base, terms: null })]);
    expect(withTerms.length).toBeGreaterThan(without.length);
  });
});
