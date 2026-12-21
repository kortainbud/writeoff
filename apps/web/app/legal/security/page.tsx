import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = { title: "Security" };

/** Only states measures that are in place today (see BLUEPRINT §11). */
export default function Security() {
  return (
    <>
      <h1>Security</h1>
      <p className="meta">Last updated 22 December 2026</p>

      <p>Writeoff is built so that there is as little to protect as possible, and what there is stays locked to your account.</p>

      <h2>We never touch your funds</h2>
      <p>
        Writeoff only reads public transaction history from the wallet addresses you paste. We never ask for private keys or seed phrases.
        Anyone asking you for those in Writeoff&apos;s name is not us.
      </p>
      <p>
        Signing in is a message, not a transaction, so it can&apos;t move funds. The only transaction we ever ask you to approve is a payment you
        start yourself at checkout: one transfer of the SOL or USDC amount shown, with no access to anything else in your wallet.
      </p>

      <h2>Where your data lives</h2>
      <p>Your data is stored in a database in London, and the app&apos;s servers run in London too.</p>

      <h2>Who can read it</h2>
      <ul>
        <li>Every table that holds your data has row-level security: an account can only read its own rows.</li>
        <li>Keys that can bypass those rules exist only on our servers, never in your browser.</li>
        <li>All traffic between you and Writeoff is encrypted (HTTPS).</li>
        <li>We don&apos;t use analytics or advertising trackers, and we don&apos;t sell data.</li>
      </ul>

      <h2>Deleting your data</h2>
      <p>
        Settings, then Delete everything, removes your wallets, trades and figures straight away. See the <Link href="/legal/privacy">privacy policy</Link>{" "}
        for what we keep for legal reasons, such as payment records.
      </p>

      <h2>Reporting a problem</h2>
      <p>
        {CONTACT.support ? (
          <>If you think you&apos;ve found a security issue, email <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a>. Please don&apos;t test against other people&apos;s accounts.</>
        ) : (
          <>Tell us through the <Link href="/help">help page</Link>. Please don&apos;t test against other people&apos;s accounts.</>
        )}
      </p>
    </>
  );
}
