import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { Dec, type ViewMode } from "@writeoff/shared";

export type Terms = Record<"short" | "long", { disposals: number; proceeds: string; cost: string; gain: string }>;

export interface PdfReport {
  mode: ViewMode;
  /** US only: Schedule D totals. */
  terms?: Terms | null;
  yearLabel: string;
  currency: string;
  wallets: { address: string; label: string | null }[];
  figures: { disposals: number; swaps: number; proceeds: string; costs: string; gains: string; losses: string; net: string; low: string | null; high: string | null };
  openQuestions: number;
  tokens: { name: string; mint: string; sales: number; proceeds: string; cost: string; gain: string }[];
  createdAt: Date;
  runId: string;
  engineVersion: string;
}

const W = 595.28, H = 841.89, M = 48;
const INK = rgb(0.11, 0.1, 0.09), GREY = rgb(0.42, 0.4, 0.38), LINE = rgb(0.85, 0.84, 0.82), GREEN = rgb(0.04, 0.11, 0.04), MINT = rgb(0.655, 0.902, 0.561);

/** Built-in PDF fonts only cover Western characters; anything else (emoji, CJK token names) becomes "?". */
export function plain(font: PDFFont, s: string): string {
  const ok = new Set(font.getCharacterSet());
  return [...s.normalize("NFKC")].map((c) => (ok.has(c.codePointAt(0)!) ? c : "?")).join("");
}

export function money(v: string, currency: string): string {
  const d = new Dec(v).toDecimalPlaces(2, Dec.ROUND_HALF_EVEN);
  const body = d.abs().toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sym = currency === "GBP" ? "£" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return `${d.isNeg() && !d.isZero() ? "-" : ""}${sym}${body}`;
}

export async function renderPdf(r: PdfReport): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const title = `${r.mode === "pnl" ? "Gains and losses" : "Capital gains report"}, ${r.yearLabel}`;
  doc.setTitle(`Writeoff: ${title}`);
  doc.setCreationDate(r.createdAt);
  let page!: PDFPage;
  let y = 0;
  const add = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const room = (h: number) => {
    if (y - h < M + 24) add();
  };
  const text = (s: string, x: number, size: number, o: { font?: PDFFont; color?: typeof INK; right?: number; max?: number } = {}) => {
    const font = o.font ?? sans;
    let t = plain(font, s);
    if (o.max) while (t.length > 1 && font.widthOfTextAtSize(t, size) > o.max) t = `${t.replace(/\.\.\.$/, "").slice(0, -1)}...`;
    page.drawText(t, { x: o.right !== undefined ? o.right - font.widthOfTextAtSize(t, size) : x, y, size, font, color: o.color ?? INK });
  };
  const para = (s: string, size = 9.5, color = GREY) => {
    let cur = "";
    const flush = () => {
      room(size * 1.5);
      text(cur, M, size, { color });
      y -= size * 1.5;
      cur = "";
    };
    for (const word of s.split(" ")) {
      if (cur && sans.widthOfTextAtSize(plain(sans, `${cur} ${word}`), size) > W - 2 * M) flush();
      cur = cur ? `${cur} ${word}` : word;
    }
    if (cur) flush();
  };
  const rule = () => page.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 0.5, color: LINE });
  const heading = (s: string) => {
    room(60);
    y -= 20;
    text(s, M, 13, { font: bold });
    y -= 22;
  };

  add();
  page.drawRectangle({ x: 0, y: H - 104, width: W, height: 104, color: GREEN });
  y = H - 48;
  text("Writeoff", M, 12, { font: bold, color: MINT });
  y -= 30;
  text(title, M, 22, { font: bold, color: rgb(1, 1, 1) });
  y = H - 136;
  para(`Created ${r.createdAt.toISOString().slice(0, 10)}. All amounts in ${r.currency}. ${r.mode === "uk" ? "UK tax year, 6 April to 5 April." : r.mode === "us" ? "Calendar year, US Eastern time." : "Calendar year, UTC."}`);
  if (r.openQuestions > 0) para(`${r.openQuestions} ${r.openQuestions === 1 ? "question was" : "questions were"} still open in Fix-it when this report was created. Answering them can change these figures.`, 9.5, rgb(0.65, 0.35, 0));

  heading("Your year in figures");
  const rows: [string, string][] = [
    ["Number of disposals", r.figures.disposals.toLocaleString("en-GB")],
    ["Disposal proceeds", money(r.figures.proceeds, r.currency)],
    ["Allowable costs, including fees", money(r.figures.costs, r.currency)],
    ["Gains in the year, before losses", money(r.figures.gains, r.currency)],
    ["Losses in the year", money(new Dec(r.figures.losses).abs().toFixed(), r.currency)],
    ["Net gain or loss", money(r.figures.net, r.currency)],
  ];
  if (r.figures.low !== null && r.figures.high !== null) rows.push(["Estimated tax (range)", `${money(r.figures.low, r.currency)} to ${money(r.figures.high, r.currency)}`]);
  for (const [k, v] of rows) {
    room(22);
    rule();
    const strong = k.startsWith("Net");
    text(k, M, 10.5, { font: strong ? bold : sans });
    text(v, 0, 10.5, { font: strong ? bold : sans, right: W - M });
    y -= 22;
  }

  if (r.mode === "us" && r.terms) {
    heading("Totals for Schedule D");
    const cols: [string, number][] = [["Sales", 285], ["Proceeds", 375], ["Cost", 460], ["Gain or loss", W - M]];
    for (const [k, right] of cols) text(k, 0, 8.5, { color: GREY, right });
    y -= 18;
    for (const [name, t] of [["Short-term (one year or less)", r.terms.short], ["Long-term (more than one year)", r.terms.long]] as const) {
      rule();
      text(name, M, 10);
      [t.disposals.toLocaleString("en-US"), money(t.proceeds, r.currency), money(t.cost, r.currency), money(t.gain, r.currency)].forEach((v, i) => text(v, 0, 10, { right: cols[i]![1] }));
      y -= 22;
    }
    para("The CSV lists every sale in Form 8949 columns, with box I for short-term and box L for long-term: the boxes for digital asset sales with no Form 1099-DA. If a broker sent you a 1099-DA for any of these sales, use the box it points to instead. CSV rows are rounded to the cent, so they can add up to slightly more or less than these totals.");
  }

  heading("How it was worked out");
  if (r.mode === "us") {
    para("Each sale uses the oldest coins in the wallet it was sold from. Coins moved between your own wallets keep their original date and cost. Coins held for more than one year are long-term. Coins with no buy on record have no cost and are short-term. Spending SOL or a stablecoin on a token counts as a sale of that SOL or stablecoin.");
  } else if (r.mode === "uk") {
    para("Each sale is matched first with tokens bought the same day, then with tokens bought in the next 30 days, then with the average cost of everything held before (the pool). Spending SOL or a stablecoin on a token counts as a disposal of that SOL or stablecoin.");
  } else {
    para("Each sale is matched with your oldest buys first. These are gains and losses, not a tax calculation for your country.");
  }
  para(`Each trade is valued from the SOL or USDC in it, at that minute's SOL price. ${r.mode === "us" ? "Network fees, priority fees, tips and platform fees come off the proceeds of what was given up in the trade." : "Network fees, priority fees, tips and platform fees are counted as costs of the trade."}`);

  heading("Wallets included");
  for (const w of r.wallets) {
    room(16);
    text(w.address, M, 9, { font: mono });
    if (w.label) text(w.label, M + 270, 9, { color: GREY, max: W - 2 * M - 270 });
    y -= 16;
  }

  heading("Gains by token");
  const head = () => {
    text("Token", M, 8.5, { color: GREY });
    text("Sales", 0, 8.5, { color: GREY, right: 285 });
    text("Proceeds", 0, 8.5, { color: GREY, right: 375 });
    text("Cost", 0, 8.5, { color: GREY, right: 460 });
    text("Gain", 0, 8.5, { color: GREY, right: W - M });
    y -= 18;
  };
  head();
  for (const t of r.tokens) {
    if (y - 18 < M + 24) {
      add();
      head();
    }
    rule();
    text(t.name, M, 9, { max: 105 });
    text(`${t.mint.slice(0, 4)}...${t.mint.slice(-4)}`, M + 115, 8, { font: mono, color: GREY });
    text(t.sales.toLocaleString("en-GB"), 0, 9, { right: 285 });
    text(money(t.proceeds, r.currency), 0, 9, { right: 375 });
    text(money(t.cost, r.currency), 0, 9, { right: 460 });
    text(money(t.gain, r.currency), 0, 9, { right: W - M });
    y -= 18;
  }
  y -= 8;
  para("SOL and stablecoin disposals are included in the year's figures but not in this token list. The CSV lists every disposal, with a link to its transaction.");
  para("Writeoff is software, not tax advice. Check your return with a qualified adviser if you are unsure.");

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Calculation ${r.runId.slice(0, 8)}, engine ${r.engineVersion}`, { x: M, y: 28, size: 7.5, font: sans, color: GREY });
    const n = `${i + 1} of ${pages.length}`;
    p.drawText(n, { x: W - M - sans.widthOfTextAtSize(n, 7.5), y: 28, size: 7.5, font: sans, color: GREY });
  });
  return doc.save();
}
