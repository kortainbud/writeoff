import type { Metadata } from "next";
import { Hero, Prose } from "../blocks";

export const metadata: Metadata = { title: "Glossary", description: "The tax and trading terms you'll see in Writeoff, explained." };

const TERMS: [string, string][] = [
  ["30-day rule", "UK rule: if you buy a token back within 30 days of selling it, the sale is matched with that later buy instead of your average cost."],
  ["Annual exempt amount", "The amount of gains you can make in a UK tax year before Capital Gains Tax is due. £3,000 for 2025/26."],
  ["Capital gain", "What you received for a token minus what it cost you, including fees. Negative means a loss."],
  ["Cost basis", "What a token cost you: the SOL or USDC you paid, valued at the time, plus fees."],
  ["Disposal", "Anything that ends your ownership of a token for tax: selling it, swapping it, spending it. Each one can create a gain or a loss."],
  ["FIFO", "First in, first out. Each sale uses your oldest buys first. Writeoff uses this outside the UK."],
  ["Fix-it", "Writeoff's list of questions only you can answer, such as whether a transfer went to your own account."],
  ["Jito tip", "An extra payment to get a transaction included quickly. Counted as a cost of the trade."],
  ["Negligible value claim", "A UK claim that a token you still hold is worthless, so you can use the loss. It covers all of that token you hold."],
  ["Priority fee", "An optional fee to speed up a Solana transaction. Counted as a cost."],
  ["Proceeds", "What you received for a disposal, valued in your currency at the time."],
  ["Realised profit", "Profit or loss from tokens you have sold. Tokens you still hold have no realised profit yet."],
  ["Rent", "SOL locked when a token account is opened and returned when it is closed. A refundable deposit, not a cost or a gain."],
  ["Same-day rule", "UK rule: a sale is first matched with buys of the same token on the same day."],
  ["Section 104 pool", "UK term for the running total of a token you hold and its average cost. Sales not matched by the same-day or 30-day rules come from here."],
  ["Self Assessment", "The UK tax return. Capital gains on crypto go on the capital gains pages (SA108). The online return is due on 31 January after the tax year ends."],
  ["Swap", "Trading one token for another, for example SOL for a memecoin. Usually a disposal of what you gave up."],
];

export default function Glossary() {
  return (
    <>
      <Hero tag="glossary" title="The terms, explained." lead="Plain-English definitions of the tax and trading words you'll see in Writeoff." cta={false} />
      <Prose>
        <dl>
          {TERMS.map(([t, d]) => (
            <div key={t} id={t.toLowerCase().replace(/\W+/g, "-")} className="scroll-mt-24 border-b border-(--lc-line) py-4">
              <dt className="font-semibold text-(--lc-main)">{t}</dt>
              <dd className="mt-1">{d}</dd>
            </div>
          ))}
        </dl>
      </Prose>
    </>
  );
}
