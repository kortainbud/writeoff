import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "../draft";

export const metadata: Metadata = { title: "Refund policy" };

export default function Refunds() {
  return (
    <>
      <h1>Refund policy</h1>
      <p className="meta">Last updated 22 December 2026</p>

      <p>If your report is faulty, we&apos;ll fix it. If we can&apos;t fix it, we&apos;ll refund you.</p>

      <h2>Before you pay</h2>
      <p>Checking a wallet is free, and you see every gain, loss and total before you buy. Paying unlocks the downloads.</p>

      <h2>What counts as faulty</h2>
      <ul>
        <li>The report won&apos;t download or open.</li>
        <li>Trades in the wallets you added are missing, repeated or read wrongly.</li>
        <li>A figure doesn&apos;t follow the method the report describes.</li>
        <li>You paid twice for the same thing. We refund the extra payment.</li>
      </ul>

      <h2>What doesn&apos;t</h2>
      <ul>
        <li>Wallets or exchange trades you didn&apos;t add. Add them and your figures update at no extra cost, within your plan&apos;s swap limit.</li>
        <li>Fix-it questions you haven&apos;t answered, or answers you want to change. You can change them at any time.</li>
        <li>Changing your mind once the report is available. At checkout you agree to get it straight away and give up the 14-day right to cancel.</li>
      </ul>

      <h2>How to ask</h2>
      <p>
        Tell us through <Contact />. Say what looks wrong and include the link to your payment transaction. We never need your seed phrase or
        private key, and you never have to send anything to get a refund.
      </p>

      <h2>How refunds are paid</h2>
      <p>
        We refund the price in pounds that you paid, in the coin you paid with, at the exchange rate on the day we send it. It goes to the wallet
        you paid from, within 14 days of us agreeing the refund. We don&apos;t charge a fee.
      </p>

      <h2>Your legal rights</h2>
      <p>
        This policy adds to your rights as a consumer and doesn&apos;t replace them, including under the UK Consumer Rights Act 2015. See our{" "}
        <Link href="/legal/terms">terms of service</Link>.
      </p>
    </>
  );
}
