import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT } from "@/lib/site";
import { Hero } from "../blocks";

export const metadata: Metadata = { title: "Help and support", description: "Answers to common questions, and how to reach us." };

const TOPICS: { title: string; qa: [string, string][] }[] = [
  {
    title: "Getting started",
    qa: [
      ["Do I need an account?", "No. Paste any wallet on the start page and see every figure free. Sign in with your wallet to save it, share it or download the report."],
      ["Which wallets should I add?", "Every wallet you trade from: your main wallet, trading-terminal wallets and burners. Transfers between them are ignored, so adding them all gives the right figures."],
      ["Do you need my keys?", "Never. Writeoff only reads public transaction history from your wallet addresses."],
      ["How long does an import take?", "Most wallets take a minute or two. Very active wallets with tens of thousands of transactions take a few minutes."],
    ],
  },
  {
    title: "Your figures",
    qa: [
      ["Why is a token priced the way it is?", "Every trade is priced from the SOL or USDC that changed hands, at that minute's SOL price. Open the trade in Trades to see the exact amounts and a Solscan link."],
      ["What is Fix-it?", "A short list of questions only you can answer, such as whether a transfer went to your own exchange account. Each answer recalculates your figures."],
      ["My numbers look wrong.", "Check that every wallet you trade from is added, then work through Fix-it. If something still looks off, open the trade and compare it with Solscan."],
      ["Which country's rules do you use?", "UK users get HMRC's rules and a tax estimate. US users get IRS rules, with short-term and long-term gains for Form 8949. Everywhere else you get every gain and loss in your currency, matching each sale with your oldest buys first. Change country in Settings."],
    ],
  },
  {
    title: "Paying and refunds",
    qa: [
      ["How do I pay?", "From any Solana wallet, in SOL or USDC. Prices are in pounds and checkout shows the exact amount. Pay with a browser wallet, or scan the code with your phone."],
      ["I paid but my report is still locked.", "It can take up to a minute for Solana to confirm. Open your report page again and it will unlock if the payment arrived. You won't need to pay twice."],
      ["Can I get a refund?", "If your report is faulty we'll fix it, and refund you if we can't. The refund policy has the details."],
    ],
  },
  {
    title: "Account and data",
    qa: [
      ["How do I delete my data?", "Settings, then Delete everything. It removes your wallets, trades and figures straight away."],
      ["Who can see my wallets?", "Only you. Your data is protected so each account can read only its own rows."],
    ],
  },
];

export default function Help() {
  return (
    <>
      <Hero tag="help and support" title="How can we help?" lead="Answers to the questions people ask most. If yours isn't here, get in touch." cta={false} />
      <section className="lc-cell py-12 max-sm:py-8">
        <div className="grid gap-12 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="Topics" className="lg:sticky lg:top-24 lg:self-start">
            <ul className="flex flex-col gap-1 max-lg:flex-row max-lg:flex-wrap max-lg:gap-2">
              {TOPICS.map((t) => (
                <li key={t.title}>
                  <a href={`#${t.title.toLowerCase().replace(/\W+/g, "-")}`} className="block rounded-lg px-3 py-2 text-sm text-(--lc-muted) no-underline hover:text-(--lc-main)">{t.title}</a>
                </li>
              ))}
              <li><a href="#contact" className="block rounded-lg px-3 py-2 text-sm text-(--lc-muted) no-underline hover:text-(--lc-main)">Contact</a></li>
            </ul>
          </nav>
          <div className="flex flex-col gap-12">
            {TOPICS.map((t) => (
              <div key={t.title} id={t.title.toLowerCase().replace(/\W+/g, "-")} className="scroll-mt-24">
                <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">{t.title}</h2>
                <div className="mt-4 border-t border-(--lc-line)">
                  {t.qa.map(([q, a]) => (
                    <details key={q} className="lc-faq-item border-b border-(--lc-line)">
                      <summary className="lc-faq-trigger"><span>{q}</span></summary>
                      <div className="lc-faq-content"><div><p>{a}</p></div></div>
                    </details>
                  ))}
                </div>
              </div>
            ))}
            <div id="contact" className="lc-card scroll-mt-24 p-8 max-sm:p-6">
              <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">Contact</h2>
              {CONTACT.support ? (
                <p className="mt-3 text-[15px] text-(--lc-subtle)">
                  Email <a className="text-(--lc-main) underline" href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a>. We reply within two working days.
                </p>
              ) : (
                <p className="mt-3 text-[15px] text-(--lc-subtle)">Email support opens soon. Until then, the answers above and the <Link className="text-(--lc-main) underline" href="/guide">tax guide</Link> cover most questions.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
