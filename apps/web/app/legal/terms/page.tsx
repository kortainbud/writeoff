import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/lib/site";
import { Contact } from "../draft";

export const metadata: Metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <>
      <h1>Terms of service</h1>
      <p className="meta">Last updated 22 December 2026</p>

      <p>
        These terms are an agreement between you and {COMPANY.name ? <>{COMPANY.name} (&quot;Writeoff&quot;, &quot;we&quot;)</> : <>Writeoff (&quot;we&quot;)</>}. By
        using Writeoff you accept them. If you buy a plan as a consumer, nothing here takes away your rights under UK
        consumer law, or under the consumer law of the country you live in.
      </p>

      <h2>1. What Writeoff does</h2>
      <p>
        Writeoff reads the public transaction history of the Solana wallets you add, prices each trade, and works out profit,
        loss and, where we support your country&apos;s rules, an estimate of tax due and figures for your return.
      </p>

      <h2>2. Not tax advice</h2>
      <p>
        Writeoff is software, not a tax adviser. Its figures are estimates based on the data on the blockchain and the answers
        you give. You are responsible for your tax return. Read <Link href="/legal/not-tax-advice">Not tax advice</Link>, and
        check your return with a qualified adviser if you are unsure.
      </p>

      <h2>3. Who can use it</h2>
      <p>You must be 18 or over. You are responsible for keeping access to your account and devices secure.</p>

      <h2>4. Wallets you add</h2>
      <p>
        Only add wallets you own or are authorised to report on. Blockchain data is public, but you must not use Writeoff to
        profile, harass or expose other people. We never ask for your private keys or seed phrase, and you should never give
        them to anyone.
      </p>

      <h2>5. Acceptable use</h2>
      <ul>
        <li>Do not try to break, overload or get round the security or limits of the service.</li>
        <li>Do not scrape Writeoff or use it to analyse wallets at scale.</li>
        <li>Do not resell reports or access without our agreement.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>6. Plans and payment</h2>
      <ul>
        <li>Checking a wallet is free. Saving your figures needs you to sign in with your wallet, and downloads need a paid plan.</li>
        <li>A plan covers one tax year and a number of swaps in that year, as shown on the <Link href="/#pricing">pricing</Link> section. It is a one-off payment, not a subscription.</li>
        <li>Prices are in pounds. You pay in SOL or USDC from your own Solana wallet, and see the exact amount before you approve it. Your wallet also charges the usual Solana network fee, which we don&apos;t receive.</li>
        <li>Send the amount shown, from the checkout page. Payments sent any other way can&apos;t be matched to your account automatically.</li>
        <li>The price shown at checkout is the full price you pay, including any VAT we must charge.</li>
      </ul>

      <h2>7. Your right to cancel</h2>
      <p>
        Reports are digital content. When you buy, we will ask you to agree that the report is made available straight away
        and that you lose your 14-day right to cancel once it is. If the report is faulty, you still have your rights under
        the Consumer Rights Act 2015: tell us through <Contact /> and we will fix the report, or refund you if we can&apos;t. See our{" "}
        <Link href="/legal/refunds">refund policy</Link>.
      </p>

      <h2>8. Accuracy and our liability</h2>
      <p>
        We work hard to get figures right and show how every figure was reached, but blockchain data, price sources and tax
        rules can be incomplete or change. We are not liable for tax, penalties or interest you owe, or for losses caused by
        relying on an estimate without checking it. Our total liability to you is limited to the amount you paid us in the
        12 months before the claim. Nothing here limits liability for death or personal injury caused by negligence, for
        fraud, or for anything else the law does not allow us to limit.
      </p>

      <h2>9. Your data</h2>
      <p>See our <Link href="/legal/privacy">privacy policy</Link>. You can delete everything at any time in Settings.</p>

      <h2>10. Changes and ending</h2>
      <p>
        We may update these terms. If a change matters, we will tell you in the app before it applies. You can stop using
        Writeoff and delete your data at any time.
      </p>

      <h2>11. Law</h2>
      <p>
        These terms are governed by the law of England and Wales. If you live elsewhere in the UK, you can also bring a claim
        in your local courts. Contact us through <Contact />.
      </p>
    </>
  );
}
