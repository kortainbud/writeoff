import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { UK_TAX_PARAMETERS } from "@writeoff/engine";
import { Dec } from "@writeoff/shared";
import type { HalftoneVariant } from "@/components/landing/halftone";
import { WalletBox } from "@/components/landing/wallet-box";
import { PixelIcon } from "@/components/pixel-icon";
import { ProfitCalculator } from "@/components/tools/profit-calculator";
import { TaxCalculator, type UkYear } from "@/components/tools/tax-calculator";
import { TrackerPreview } from "@/components/tools/tracker-preview";
import { PRODUCTS, type Product } from "@/lib/site";
import { Cards, Closing, Steps } from "../../blocks";

/**
 * Product pages: a free tool you can use straight away, then what it is, how to use it, how accurate it
 * is, and the questions people ask. Claims stay to what the app does today. Tax facts are general and
 * stable (HMRC / IRS basics); UK rates and allowances come from the engine's registry, never typed here.
 */

const UK_YEARS: UkYear[] = [...UK_TAX_PARAMETERS].map(([year, p]) => ({
  year,
  annualExemptAmount: p.annualExemptAmount,
  basicRate: p.basicRate,
  higherRate: p.higherRate,
  verified: !p.source.startsWith("UNVERIFIED"),
}));
const UK = UK_YEARS.filter((y) => y.verified).at(-1)!;
const AEA = `£${new Dec(UK.annualExemptAmount).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const RATES = `${new Dec(UK.basicRate).mul(100).toString()}% or ${new Dec(UK.higherRate).mul(100).toString()}%`;
const UK_YEAR = UK.year.replace("-", "/");

type Faq = [string, string];
type Content = {
  title: ReactNode;
  lead: string;
  tool: "tax" | "profit" | "tracker";
  cardsTitle: string;
  cards: { tag: string; body: string; color: string; art?: HalftoneVariant }[];
  howTitle: string;
  how: [string, string][];
  what: [string, string];
  accuracy: [string, string];
  faqs: Faq[];
  closing: [string, string];
};

const CONTENT: Record<string, Content> = {
  "memecoin-tax-calculator": {
    title: <>Memecoin tax, worked out <span className="text-[#a7e68f]">in seconds.</span></>,
    lead: "Type in your trades for a quick estimate, or paste your Solana wallets and Writeoff works out every trade for you.",
    tool: "tax",
    cardsTitle: "When you let Writeoff read your wallets",
    cards: [
      { tag: "Priced from the trade", color: "#4AB35A", art: "radial", body: "Each trade is priced from the SOL or USDC that really changed hands, at that minute's price. A token launched five minutes before you bought it is no harder than SOL." },
      { tag: "HMRC matching built in", color: "#A97DE7", art: "lines", body: "UK sales are matched under the same-day, 30-day and pool rules, across every wallet you add. Elsewhere you get every gain and loss in your currency." },
      { tag: "Checked against the chain", color: "#01B39F", art: "orbits", body: "A balance check compares what your trades add up to with what each wallet holds. Anything you sold that we never saw you get is flagged before it skews your figures." },
      { tag: "A ledger for every token", color: "#FF9857", art: "bars", body: "Every movement in and out, what was paid on the other side, the running balance and the gain on each sale, for every token you touched." },
      { tag: "Fees counted as costs", color: "#4AB35A", art: "lines", body: "Network fees, priority fees, Jito tips and platform cuts all lower your gains. A costs page shows what trading cost you, by type and by month." },
      { tag: "Questions, not guesses", color: "#A97DE7", art: "radial", body: "When the chain can't say what something was, like a transfer to an unknown address, it becomes one plain question. Answer many of them at once with a single rule." },
    ],
    howTitle: "How to use the free tax calculator",
    how: [
      ["Pick where you pay tax", "UK, US or elsewhere. In the UK, also pick the tax year."],
      ["Add each trade", "What you paid for the tokens, what you sold them for, and the fees. Add as many trades as you like."],
      ["Read your estimate", "Gains and losses are netted. In the UK the tax-free allowance comes off first, then the tax is shown at both rates."],
      ["Want the real number?", "Paste your wallets instead. Writeoff reads every trade, prices it and matches it under your country's rules."],
    ],
    what: [
      "What is a memecoin tax calculator?",
      "A tool that turns your memecoin trades into the gains, losses and tax your return needs. Memecoins are hard for ordinary crypto tax software: most never get a market price, you trade them in SOL rather than cash, and you might make thousands of swaps across several wallets. A memecoin tax calculator works from the trades themselves, so every token is priced, including ones that lived for an hour.",
    ],
    accuracy: [
      "How accurate is it?",
      `The calculator on this page is as accurate as the numbers you type in. It nets your gains and losses and, in the UK, applies the ${AEA} allowance and the ${RATES} rates for ${UK_YEAR}. It doesn't apply HMRC's same-day and 30-day rules across trades, and it can't see your transfers. When Writeoff reads your wallets it does all of that from the chain, so that's the figure to file.`,
    ],
    faqs: [
      ["How are memecoins taxed in the UK?", `HMRC treats tokens as assets, so selling one, swapping it for another token or spending it is a disposal for Capital Gains Tax. Your gains for the tax year, minus your losses and the ${AEA} annual allowance, are taxed at ${RATES} in ${UK_YEAR}, depending on your income.`],
      ["Is swapping one memecoin for another taxable?", "Yes. Swapping a token for SOL, USDC or another token is a disposal, even if no money reaches your bank. Spending SOL or USDC to buy a memecoin is also a disposal of that SOL or USDC."],
      ["Do I pay tax if I never cashed out?", "Usually, yes. In the UK and the US the tax is on each disposal, not on withdrawing to your bank. Trading within your wallet can still mean gains you need to report."],
      ["What are capital gains?", "The difference between what you got when you disposed of something and what it cost you, including fees. If you sold for less than it cost, that's a capital loss, which can reduce the tax on your gains."],
      ["How is the cost of a memecoin worked out?", "In the UK, a sale is matched first with tokens bought the same day, then with tokens bought in the next 30 days, then with the average cost of everything you held before (the pool). In the US, you match specific lots; if you can't identify them, the oldest are used first."],
      ["Can I deduct trading fees?", "Yes. Transaction fees are part of what a trade cost you, so they lower your gain. On Solana that includes network fees, priority fees, Jito tips and trading-app fees."],
      ["What if a token rugged or went to zero?", "Selling it, even for almost nothing, gives you a loss. In the UK you may be able to claim a loss on a token that became worthless without selling it (a negligible value claim). Losses have to be reported to HMRC to be carried forward."],
      ["When do I have to report and pay in the UK?", "The tax year runs from 6 April to 5 April. Online Self Assessment returns and payment are due by 31 January after the year ends. You need to report if your gains are over the allowance, or if everything you disposed of was worth more than £50,000 in total, even with no tax to pay."],
      ["How is crypto taxed in the US?", "The IRS treats crypto as property. Each sale or swap is reported on Form 8949 and Schedule D. Gains on tokens held a year or less are taxed as ordinary income; held longer, at 0%, 15% or 20%. Net capital losses can offset up to $3,000 of other income a year, and the rest carries forward."],
      ["Is this calculator free, and is my data saved?", "It's free and needs no sign-up. Everything you type stays in your browser: nothing is sent to us."],
      ["Can Writeoff do this from my wallets automatically?", "Yes. Paste your Solana wallet addresses and Writeoff reads every trade, prices it and works out your gains. Checking is free; you only pay to download the report."],
    ],
    closing: ["See your real figures before you pay.", "Checking any wallet is free. Pay only for the report."],
  },
  "profit-calculator": {
    title: <>What you <span className="text-[#a7e68f]">actually made,</span> after every fee.</>,
    lead: "Enter one trade to see your real profit after priority fees, Jito tips and your trading app's cut. Or paste a wallet to see every trade.",
    tool: "profit",
    cardsTitle: "When you let Writeoff read your wallets",
    cards: [
      { tag: "Per trade", color: "#4AB35A", art: "lines", body: "Every sale shows what you received, what those tokens cost you and the difference, with the buys it was matched against." },
      { tag: "Per token", color: "#A97DE7", art: "radial", body: "Total profit or loss for each token across all your wallets, so you can see which plays paid and which didn't." },
      { tag: "Fees counted", color: "#01B39F", art: "orbits", body: "Priority fees and Jito tips add up fast. A costs page shows exactly what trading cost you, including failed transactions." },
    ],
    howTitle: "How to use the free profit calculator",
    how: [
      ["Enter what you spent", "The SOL you put into the buy."],
      ["Enter what you got back", "The SOL you received when you sold."],
      ["Add fees and tips", "Priority fees and Jito tips for both sides, and your trading app's percentage fee if it charges one."],
      ["Read your profit", "Profit in SOL, your return, the multiple and the amount you needed just to break even. Add a SOL price to see it in money."],
    ],
    what: [
      "What is a memecoin profit calculator?",
      "A quick way to see what a trade really made once the costs are taken out. On Solana the price of the token is only half the story: priority fees, Jito tips and trading-app fees come off every buy and sell, and on small or fast trades they can turn a win into a loss.",
    ],
    accuracy: [
      "How accurate is it?",
      "Exact for the numbers you enter: the maths uses precise decimals, not rounded floating-point numbers. It covers one trade at a time and assumes the platform fee applies to both the buy and the sell. For every trade you've made, priced and matched automatically, paste your wallets.",
    ],
    faqs: [
      ["What counts as profit on a memecoin trade?", "What you received when you sold, minus what you spent buying, minus every fee along the way. That's what actually ended up in your wallet."],
      ["Why include priority fees and Jito tips?", "Because you paid them. Fast trades often use high priority fees and tips to get in first, and on a small position they can be a large part of the cost."],
      ["What platform fee should I enter?", "Check your trading app's fee settings. Many trading apps take a percentage of each trade; if you traded directly with no app fee, enter 0."],
      ["Why is the profit in SOL?", "Most memecoin trades are made in SOL, so that's the clearest measure of whether a trade worked. Add a SOL price to see the result in money."],
      ["Is my profit the same as my taxable gain?", "Not always. Tax uses the value in your currency at the time of each trade, and in the UK sales are matched with buys under HMRC's rules, not trade by trade. The tax calculator and the wallet import handle that."],
      ["How do I see profit across all my trades?", "Paste your wallet addresses. Writeoff reads every trade and shows profit per trade, per token and for the year. It's free to check."],
    ],
    closing: ["Know your real number.", "Free to check any wallet, one price for the report."],
  },
  "portfolio-tracker": {
    title: <>Every token you traded, <span className="text-[#a7e68f]">in one place.</span></>,
    lead: "Paste a Solana wallet and see what you hold, what you paid and what each token made or lost. Free, no sign-up.",
    tool: "tracker",
    cardsTitle: "What the tracker shows",
    cards: [
      { tag: "Holdings and cost", color: "#4AB35A", art: "orbits", body: "For every token: how much you still hold and what you paid for it, including fees. Updated each time you refresh your import." },
      { tag: "Winners and losers", color: "#A97DE7", art: "radial", body: "Your best and worst tokens for the year, and a running profit-and-loss chart by day." },
      { tag: "A ledger for every token", color: "#01B39F", art: "lines", body: "Every buy, sell and transfer with the running balance, the other side of each trade and a Solscan link." },
      { tag: "Search, sort and filter", color: "#FF9857", art: "bars", body: "Sort trades by biggest gain or loss, filter by wallet, date or result, and find any token by name or address." },
      { tag: "Balance check", color: "#4AB35A", art: "radial", body: "Compares what your trades add up to with what each wallet holds on the chain, so you know the history is complete." },
      { tag: "Fees and costs", color: "#A97DE7", art: "lines", body: "What trading cost you in network fees, priority fees, tips and app fees, by month, including failed transactions." },
    ],
    howTitle: "How to try it free",
    how: [
      ["Paste a wallet address", "Your main wallet, trading-app wallets and any burners. Public addresses only."],
      ["Watch it read your history", "Every trade is read from the chain and priced. Most wallets take a minute or two."],
      ["Explore your tokens", "From the year's total down to a single transaction."],
      ["Sign in to keep it", "Sign in with your wallet to save it. Signing proves the wallet is yours and doesn't move any funds."],
    ],
    what: [
      "What is a memecoin portfolio tracker?",
      "A view of your trading built from your real transactions, not from screenshots or spreadsheets. It joins every wallet you trade from into one picture: what you hold, what it cost, and what you made on everything you've sold. Transfers between your own wallets aren't counted twice.",
    ],
    accuracy: [
      "How accurate is it?",
      "Trades are read straight from the Solana chain and priced from the SOL or USDC that changed hands, so profit and cost are what really happened. Holdings are shown at what you paid, not at a live market price. The balance check tells you if anything is missing, such as a wallet you haven't added.",
    ],
    faqs: [
      ["Is it free?", "Yes. You can check any wallet, as often as you like, with no sign-up. You only pay if you want to download a tax report."],
      ["Do you need my private key or seed phrase?", "Never. Writeoff only needs your public wallet address. To save your wallets you sign a message with your wallet, which proves it's yours and doesn't move any funds."],
      ["Which wallets and trading apps does it work with?", "Any Solana wallet. Because Writeoff reads the chain itself, trades from pump.fun, Axiom, Photon, BullX and other apps all show up."],
      ["Does it show the current value of my tokens?", "Not yet. It shows what you hold and what it cost you, and the profit on everything you've sold."],
      ["Can I track several wallets together?", "Yes. Add every wallet you trade from and you get one combined view. Moving tokens between your own wallets isn't counted as a sale."],
      ["How up to date is it?", "It's as current as your last import. Refresh any time to pull in new trades."],
    ],
    closing: ["Track it, then file it.", "The same data becomes your tax report when you need it."],
  },
};

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = PRODUCTS.find((x) => x.slug === slug);
  return p ? { title: `Free ${p.name.toLowerCase()}`, description: CONTENT[slug]?.lead ?? p.line } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = PRODUCTS.find((x) => x.slug === slug);
  const c = CONTENT[slug];
  if (!p || !c) notFound();

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: c.faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />
      <ProductHero product={p} c={c} />
      {c.tool !== "tracker" ? <WalletBand /> : null}
      <Cards title={c.cardsTitle} items={c.cards} />
      <Steps title={c.howTitle} items={c.how} />
      <section className="lc-fill">
        <div className="grid gap-2 md:grid-cols-2">
          {[c.what, c.accuracy].map(([h, b]) => (
            <div key={h} className="lc-card p-8 max-sm:p-6">
              <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">{h}</h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-(--lc-subtle)">{b}</p>
            </div>
          ))}
        </div>
      </section>
      <FaqList items={c.faqs} />
      <Closing title={c.closing[0]} sub={c.closing[1]} />
    </>
  );
}

function ProductHero({ product, c }: { product: Product; c: Content }) {
  return (
    <section className="lc-fill">
      <div className="lc-scheme-light relative overflow-hidden rounded-xl bg-[#0b1d0b]">
        {/* Faint grid, like the landing hero's tile lines. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }}
        />
        <div className="relative grid items-center gap-10 px-12 py-14 max-sm:px-5 max-sm:py-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <span className="inline-flex items-center gap-3 rounded-lg border border-white/30 py-1 pl-1.5 pr-3 font-mono text-sm text-stone-200">
              <span className="grid size-9 place-items-center rounded-md bg-black/40">
                <PixelIcon name={product.icon} size={28} mode="loop" />
              </span>
              free {product.name.toLowerCase()}
            </span>
            <h1 className="mt-6 max-w-[16ch] font-mono text-[clamp(2rem,1.5rem+2.4vw,3.25rem)] font-[350] leading-[1.05] tracking-tighter text-white">{c.title}</h1>
            <p className="mt-6 max-w-[48ch] text-balance text-xl leading-snug text-stone-200 max-sm:text-lg">{c.lead}</p>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[13px] text-stone-300">
              {["free", "no sign-up", c.tool === "tracker" ? "public address only" : "nothing leaves your browser"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="size-1.5 bg-[#a7e68f]" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            {c.tool === "tax" ? <TaxCalculator ukYears={UK_YEARS} /> : null}
            {c.tool === "profit" ? <ProfitCalculator /> : null}
            {c.tool === "tracker" ? (
              <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-white/12 bg-[#141210] p-4 shadow-2xl">
                  <p className="mb-3 px-1 text-sm text-stone-300">Paste a Solana wallet to try it</p>
                  <WalletBox label="Track my wallet" />
                </div>
                <TrackerPreview />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function WalletBand() {
  return (
    <section className="lc-fill">
      <div className="lc-card grid items-center gap-6 p-8 max-sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">Skip the typing.</h2>
          <p className="mt-2 text-[15px] text-(--lc-muted)">Paste a wallet and Writeoff reads every trade for you: priced, matched and ready to file. Free to check.</p>
        </div>
        <WalletBox />
      </div>
    </section>
  );
}

function FaqList({ items }: { items: Faq[] }) {
  return (
    <section className="lc-fill">
      <div className="lc-card p-8 max-sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">Questions people ask</h2>
          <Link href="/guide" className="text-sm text-(--lc-muted) underline underline-offset-4 hover:text-(--lc-main)">Read the full tax guide</Link>
        </div>
        <div className="mt-6 divide-y divide-(--lc-line) border-y border-(--lc-line)">
          {items.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[16px] font-medium text-(--lc-main) marker:hidden [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md border border-white/12 font-mono text-stone-400 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="max-w-[72ch] pb-5 text-[15px] leading-relaxed text-(--lc-subtle)">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
