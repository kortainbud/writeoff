import type { Metadata } from "next";
import Link from "next/link";
import { Hero, Prose } from "../blocks";

export const metadata: Metadata = { title: "Memecoin tax guide", description: "How tax on Solana memecoin trades works, in plain English, with links to the official guidance." };

/**
 * Tax guide. UK facts are limited to those marked [VERIFIED] in BLUEPRINT §1 (with HMRC/GOV.UK
 * sources linked); nothing here is advice. Outside the UK we describe general principles only.
 */
export default function Guide() {
  return (
    <>
      <Hero
        tag="tax guide"
        title="Memecoin tax, in plain English."
        lead="What counts as a taxable trade, how gains are worked out and what to check before you file. General information, not tax advice."
        cta={false}
      />
      <Prose>
        <h2>Why memecoin trades are taxable</h2>
        <p>
          In most countries, crypto is treated as property, not money. Selling a token, swapping it for another token or for SOL, or spending it is
          usually a <em>disposal</em>, and the difference between what you got and what it cost you is a gain or a loss.
        </p>
        <p>
          On Solana that means almost every swap counts, including memecoin-to-memecoin trades and the SOL you spend buying a token. Active traders can
          have thousands of disposals in a year, which is why doing this by hand rarely works.
        </p>

        <h2>The UK: how HMRC works it out</h2>
        <p>
          HMRC treats cryptoassets like shares for Capital Gains Tax. When you sell, your sale is matched with your buys in a fixed order (
          <a href="https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22200" rel="noreferrer">HMRC Cryptoassets Manual, CRYPTO22200</a>):
        </p>
        <ol>
          <li><strong>Same day.</strong> Buys of the same token on the same day as the sale.</li>
          <li><strong>Next 30 days.</strong> Buys in the 30 days after the sale, earliest first.</li>
          <li><strong>The pool.</strong> Everything else comes from the average cost of all the tokens you still hold (the Section 104 pool).</li>
        </ol>
        <p>
          For the 2025/26 tax year the annual exempt amount is £3,000, and gains above it are taxed at 18% within the basic-rate band and 24% above it (
          <a href="https://www.gov.uk/guidance/capital-gains-tax-rates-and-allowances" rel="noreferrer">GOV.UK rates and allowances</a>). Losses in the year
          reduce your gains, and unused losses you have reported can be carried forward.
        </p>
        <p>
          Tokens that have become worthless while you still hold them may qualify for a negligible value claim, which must cover all of that token you
          hold (<a href="https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22500" rel="noreferrer">CRYPTO22500</a>).
        </p>
        <p>
          Draft legislation published in July 2026 would exempt disposals of eligible stablecoins from 6 April 2027. It is not law yet, so it does not
          change the 2025/26 or 2026/27 years.
        </p>
        <p>The online Self Assessment return for a tax year is due on 31 January after the year ends.</p>

        <h2>Everywhere else</h2>
        <p>
          Rules differ by country: what counts as a disposal, how buys are matched with sales, tax years and rates. Writeoff gives you every gain and
          loss in your currency, matching each sale with your oldest buys first, with every trade listed. Check with a local adviser or your tax
          authority how your country wants them reported.
        </p>

        <h2>Before you file</h2>
        <ul>
          <li>Add every wallet you have traded from, so transfers between them aren&apos;t mistaken for sales.</li>
          <li>Answer the questions in Fix-it. Unanswered items use a default you may not want.</li>
          <li>Keep your report: it lists every disposal and how it was matched, which is what a tax office asks for.</li>
          <li>If your situation is complicated, ask a qualified adviser to check your return.</li>
        </ul>
        <p>
          New to the terms? See the <Link href="/glossary">glossary</Link>.
        </p>
      </Prose>
    </>
  );
}
