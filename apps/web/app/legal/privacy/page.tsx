import type { Metadata } from "next";
import Link from "next/link";
import { DraftNotice, Todo } from "../draft";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="meta">Last updated 2 December 2026</p>
      <DraftNotice />

      <p>
        Writeoff works out profit, loss and tax figures from Solana wallets. This policy explains what we collect, why, who
        we share it with and the rights you have under UK data protection law (the UK GDPR and the Data Protection Act 2018).
      </p>

      <h2>Who we are</h2>
      <p>
        The data controller is <Todo>[company name]</Todo>, <Todo>[registered address]</Todo>, registered with the
        Information Commissioner&apos;s Office under number <Todo>[ICO registration number]</Todo>. Contact us about privacy
        at <Todo>[privacy email]</Todo>.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Wallet addresses you add.</strong> These are public on the Solana blockchain.</li>
        <li><strong>Public transaction history</strong> for those wallets, which we fetch from the blockchain, and the trades, prices and gains we work out from it.</li>
        <li><strong>Things you tell us:</strong> wallet labels, your country, losses carried from earlier years, and your answers in Fix-it.</li>
        <li><strong>An account identifier.</strong> The free preview uses an anonymous account with no name or email. If you add an email address to your account, we store it.</li>
        <li><strong>Technical data:</strong> IP address and browser details in our hosting provider&apos;s logs, used for security and to stop abuse.</li>
        <li><strong>Payments</strong>, once they open: card payments are handled by Stripe, and we never see your card number. Crypto payments are recorded on the public blockchain.</li>
      </ul>
      <p>We do not use advertising trackers, and we do not sell your data.</p>

      <h2>Why we use it, and our legal basis</h2>
      <table>
        <thead><tr><th>Purpose</th><th>Legal basis</th></tr></thead>
        <tbody>
          <tr><td>Importing your wallets and working out your figures and reports</td><td>Contract: it is the service you asked for</td></tr>
          <tr><td>Keeping the service secure, limiting abuse, fixing faults</td><td>Legitimate interests</td></tr>
          <tr><td>Keeping purchase records</td><td>Legal obligation (UK tax and accounting rules)</td></tr>
        </tbody>
      </table>

      <h2>Other people&apos;s wallets</h2>
      <p>
        Wallet data is public, so anyone can paste any address. We never show wallet addresses on share cards unless you choose
        to. If you think someone is using Writeoff to profile your wallet, contact us and we will look into it.
      </p>

      <h2>Who we share it with</h2>
      <p>We use these providers to run Writeoff. Each only processes data on our instructions.</p>
      <table>
        <thead><tr><th>Provider</th><th>What for</th><th>Where</th></tr></thead>
        <tbody>
          <tr><td>Supabase</td><td>Database and sign-in</td><td>London, UK</td></tr>
          <tr><td>Vercel</td><td>Hosting the website</td><td>Global, run by a US company</td></tr>
          <tr><td>Helius</td><td>Reading Solana transactions (receives the wallet addresses you add)</td><td>US</td></tr>
          <tr><td>Stripe</td><td>Card payments, once they open</td><td>UK, EU and US</td></tr>
        </tbody>
      </table>
      <p>
        Price data comes from Coinbase, Binance and the Bank of England. We only download public prices from them; we send them
        none of your data.
      </p>
      <p>
        Where data leaves the UK, we rely on the safeguards UK law allows, such as the UK International Data Transfer Agreement
        or Addendum. <Todo>[Confirm the transfer mechanism in each provider&apos;s data processing agreement.]</Todo>
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your wallets, trades and figures: until you delete them in <Link href="/app/settings">Settings</Link>, or delete your account.</li>
        <li>Free preview accounts with no email: we plan to delete these after 30 days without a visit. <Todo>[This automatic clean-up is not switched on yet.]</Todo></li>
        <li>Purchase records: six years, as UK law requires. If you delete your account, these are kept without your wallets or figures.</li>
        <li>Hosting logs: as long as our hosting provider keeps them. <Todo>[Confirm Vercel log retention for our plan.]</Todo></li>
      </ul>

      <h2>Your rights</h2>
      <p>You can ask us to:</p>
      <ul>
        <li>give you a copy of your data</li>
        <li>correct it</li>
        <li>delete it (you can also do this yourself: Settings, then Delete everything)</li>
        <li>restrict or object to how we use it</li>
        <li>send your data to you or another service in a common format</li>
      </ul>
      <p>
        We reply within one month. If you are unhappy with how we handle your data, you can complain to the Information
        Commissioner&apos;s Office at <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noreferrer">ico.org.uk</a>.
      </p>

      <h2>Cookies</h2>
      <p>We only use the cookies needed to keep you signed in. See our <Link href="/legal/cookies">cookie policy</Link>.</p>

      <h2>Children</h2>
      <p>Writeoff is for people aged 18 and over.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we will say so on this page and in the app before the change applies.</p>
    </>
  );
}
