import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { HalftoneVariant } from "@/components/landing/halftone";
import { PRODUCTS } from "@/lib/site";
import { Cards, Closing, Hero, Steps } from "../../blocks";

/**
 * Product pages. Each one describes a job the existing app already does, from a different angle.
 * Keep claims to what the app shows today (no live market prices, no tax forms outside the UK).
 */
type Content = {
  tag: string;
  title: string;
  lead: string;
  cards: { tag: string; body: string; color: string; art?: HalftoneVariant }[];
  steps: [string, string][];
  closing: [string, string];
};

const CONTENT: Record<string, Content> = {
  "crypto-tax-calculator": {
    tag: "crypto tax calculator",
    title: "Your Solana tax, worked out from every wallet.",
    lead: "Add every wallet you trade from. Writeoff reads the full history, prices every swap, and turns it into the gains, losses and figures your tax return needs.",
    cards: [
      { tag: "Every wallet, one figure", color: "#4AB35A", art: "orbits", body: "Add as many wallets as you use, including bot wallets. Moving coins between your own wallets is never counted as a sale." },
      { tag: "SOL and stablecoins too", color: "#A97DE7", art: "lines", body: "Spending SOL or USDC on a token is a disposal of that SOL or USDC as well. Writeoff tracks those, not just the memecoins." },
      { tag: "UK rules built in", color: "#01B39F", art: "radial", body: "In the UK, sales are matched under HMRC's same-day, 30-day and pool rules, with an estimate of the tax. Elsewhere you get every gain and loss in your currency." },
    ],
    steps: [
      ["Paste your wallet addresses", "Public addresses only. We never ask for keys or signatures."],
      ["Writeoff reads every transaction", "Swaps, transfers, fees and failed transactions, across all your wallets at once."],
      ["Every trade is priced and matched", "Each sale is matched with the buys it came from and priced at the minute it happened."],
      ["Download your figures", "One report for your tax return or your accountant, with every sale explained."],
    ],
    closing: ["See your figures before you pay.", "Checking is free and needs no sign-up."],
  },
  "memecoin-tax-calculator": {
    tag: "memecoin tax calculator",
    title: "Built for pump.fun, not for a price list.",
    lead: "Most tax tools need a market price for every token, and most memecoins never get one. Writeoff prices each trade from the trade itself, so nothing is left at zero.",
    cards: [
      { tag: "Priced from the trade", color: "#4AB35A", art: "radial", body: "The SOL or USDC you paid or received, at that minute's SOL price. A token launched five minutes before you bought it is priced the same way as SOL." },
      { tag: "Fees split out", color: "#A97DE7", art: "lines", body: "Network fees, priority fees, Jito tips and platform cuts are counted as costs. Failed transactions keep only their fee. Account rent you get back is not a gain." },
      { tag: "Questions, not guesses", color: "#01B39F", art: "orbits", body: "When something can't be decided from the chain, like a transfer to an unknown address, it becomes one plain question in Fix-it instead of a guess." },
    ],
    steps: [
      ["Paste your wallets", "Works with trades from pump.fun, Axiom, Photon, BullX and any other Solana app, because it reads the chain."],
      ["Watch it read every trade", "Thousands of swaps take minutes, not hours."],
      ["Answer anything it can't decide", "Most people have few or no questions. Each one is a click."],
      ["Get your tax figures", "Every disposal listed with how it was matched, ready to file or hand over."],
    ],
    closing: ["One flat price, however many swaps.", "Check it free, pay only for the report."],
  },
  "portfolio-tracker": {
    tag: "memecoin portfolio tracker",
    title: "Every token you traded, in one place.",
    lead: "See what you still hold, what it cost you and what each token made or lost, across all your wallets. Built from your real trades, not from screenshots or spreadsheets.",
    cards: [
      { tag: "Holdings and cost", color: "#4AB35A", art: "orbits", body: "For every token: how much you still hold and what you paid for it, including fees. Updated each time you refresh your import." },
      { tag: "Winners and losers", color: "#A97DE7", art: "radial", body: "Your best and worst tokens for the year, and a running profit-and-loss chart by day." },
      { tag: "Every trade on a timeline", color: "#01B39F", art: "lines", body: "Open any token to see each buy and sell, the price you got and a Solscan link for every transaction." },
    ],
    steps: [
      ["Add every wallet", "Your main wallet, trading-terminal wallets and any burners."],
      ["One combined view", "Transfers between your own wallets are ignored, so nothing is double counted."],
      ["Drill into any token", "From the year's total down to a single transaction."],
    ],
    closing: ["Track it, then file it.", "The same data becomes your tax report when you need it."],
  },
  "profit-calculator": {
    tag: "memecoin profit calculator",
    title: "What you actually made, after every fee.",
    lead: "Realised profit per trade and per token, worked out from the SOL or USDC that really changed hands. Fees, tips and failed transactions included.",
    cards: [
      { tag: "Per trade", color: "#4AB35A", art: "lines", body: "Every sale shows what you received, what those tokens cost you and the difference, with the buys it was matched against." },
      { tag: "Per token", color: "#A97DE7", art: "radial", body: "Total profit or loss for each token across all your wallets, so you can see which plays paid." },
      { tag: "Fees counted", color: "#01B39F", art: "orbits", body: "Priority fees and Jito tips add up fast. They are counted as costs, so the profit you see is the profit you kept." },
    ],
    steps: [
      ["Paste your wallets", "Free, with no sign-up."],
      ["Every trade priced", "In your currency, at the minute it happened."],
      ["See your real profit", "By trade, by token and for the year."],
    ],
    closing: ["Know your real number.", "Free to check, one flat price for the report."],
  },
};

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = PRODUCTS.find((x) => x.slug === slug);
  return p ? { title: p.name, description: p.line } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = CONTENT[(await params).slug];
  if (!c) notFound();
  return (
    <>
      <Hero tag={c.tag} title={c.title} lead={c.lead} />
      <Cards items={c.cards} />
      <Steps title="How it works" items={c.steps} />
      <Closing title={c.closing[0]} sub={c.closing[1]} />
    </>
  );
}
