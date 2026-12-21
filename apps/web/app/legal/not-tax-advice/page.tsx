import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not tax advice" };

export default function NotTaxAdvice() {
  return (
    <>
      <h1>Not tax advice</h1>
      <p className="meta">Last updated 22 December 2026</p>

      <p>
        Writeoff is software that does the arithmetic. It does not know your whole financial situation, and it is not a
        substitute for a qualified tax adviser.
      </p>

      <h2>What Writeoff does</h2>
      <ul>
        <li>Reads every transaction in the wallets you add and works out what was bought, sold and paid in fees.</li>
        <li>Prices each trade from the SOL or USDC that changed hands, at that minute&apos;s price.</li>
        <li>
          For the UK, applies HMRC&apos;s share-matching rules for cryptoassets: same day, then the next 30 days, then the
          pooled average cost. HMRC explains these in its{" "}
          <a href="https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual" target="_blank" rel="noreferrer">Cryptoassets Manual</a>.
        </li>
        <li>
          For the US, applies the IRS default for digital assets: the oldest coins in each wallet are sold first, split into short-term and
          long-term at one year. The IRS explains this in its{" "}
          <a href="https://www.irs.gov/individuals/international-taxpayers/frequently-asked-questions-on-digital-asset-transactions" target="_blank" rel="noreferrer">digital asset FAQ</a>.
        </li>
        <li>Shows its working: every figure links to the trades behind it.</li>
      </ul>

      <h2>What it does not do</h2>
      <ul>
        <li>It does not know your other income, so the tax figure is an estimate, often shown as a range.</li>
        <li>It only sees the wallets you add. Trades on exchanges or in other wallets are missing unless you add them.</li>
        <li>Some questions only you can answer, such as whether a transfer was to your own wallet. Fix-it asks these, and your answers change the figures.</li>
        <li>It applies UK and US federal rules only. For any other country, use the figures as profit and loss, not tax.</li>
        <li>For the US, it does not work out state tax, income from airdrops or rewards, or adjustments such as Form 1099-DA corrections. It keeps coins wallet by wallet in every year, including years before 2025, when other methods were allowed.</li>
      </ul>

      <h2>Before you file</h2>
      <p>
        Check the figures, answer everything in Fix-it, and if your affairs are complex or you are unsure, ask a qualified
        adviser. You are responsible for what you submit. See our <Link href="/legal/terms">terms</Link>.
      </p>
    </>
  );
}
