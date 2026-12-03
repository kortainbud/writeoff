import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Tax guide articles. General information, not advice (BLUEPRINT §1).
 * - UK and US facts are limited to settled rules or items marked [VERIFIED] in BLUEPRINT §1, with the
 *   official source in `sources`. Where the answer depends on someone's circumstances, the article says
 *   so and points to an adviser instead of choosing for them (CLAUDE.md rule 3).
 * - Figures in examples are illustrations, worked out in full in the text.
 * - When a rate or allowance changes, update it here and in the engine registry together.
 */

export type Category = "Basics" | "Calculating" | "Losses" | "Lowering your tax" | "Reporting";
export type Region = "UK" | "US" | "Everywhere";

export interface Section {
  id: string;
  heading: string;
  body: ReactNode;
}

export interface Article {
  slug: string;
  title: string;
  description: string;
  category: Category;
  region: Region;
  minutes: number;
  updated: string; // display date
  takeaways: string[];
  sections: Section[];
  /** Optional tool to try, shown as a card after the second section. */
  tool?: "tax" | "profit" | "tracker";
  sources: [string, string][];
  related: string[];
}

export const CATEGORIES: Category[] = ["Basics", "Calculating", "Losses", "Lowering your tax", "Reporting"];

export const CATEGORY_COLOR: Record<Category, string> = {
  Basics: "#ADEDA5",
  Calculating: "#9D8FE6",
  Losses: "#FF9857",
  "Lowering your tax": "#F0ED92",
  Reporting: "#96E7FE",
};

const UPDATED = "3 Dec 2026";

const SRC = {
  hmrcManual: ["HMRC Cryptoassets Manual", "https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual"],
  hmrcMatching: ["HMRC CRYPTO22200: pooling and matching", "https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22200"],
  hmrcNegligible: ["HMRC CRYPTO22500: negligible value claims", "https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22500"],
  hmrcRates: ["GOV.UK: Capital Gains Tax rates and allowances", "https://www.gov.uk/guidance/capital-gains-tax-rates-and-allowances"],
  hmrcCryptoGuide: ["GOV.UK: Check if you need to pay tax when you sell cryptoassets", "https://www.gov.uk/guidance/check-if-you-need-to-pay-tax-when-you-sell-cryptoassets"],
  hmrcSelfAssessment: ["GOV.UK: Self Assessment tax returns", "https://www.gov.uk/self-assessment-tax-returns"],
  hmrcStablecoins: ["GOV.UK: Tax treatment of stablecoins (draft)", "https://www.gov.uk/government/publications/tax-treatment-of-stablecoins"],
  irsDigital: ["IRS: Digital assets", "https://www.irs.gov/filing/digital-assets"],
  irsTopic409: ["IRS Topic 409: Capital gains and losses", "https://www.irs.gov/taxtopics/tc409"],
  irsRevProc: ["IRS Rev. Proc. 2024-28 (per-wallet basis)", "https://www.irs.gov/pub/irs-drop/rp-24-28.pdf"],
  rsmDefi: ["RSM: Congress nullifies DeFi broker reporting rule", "https://rsmus.com/insights/tax-alerts/2025/congress-nullifies-irs-crypto-reporting-regulations-for-defi-platforms"],
  eyWash: ["EY Tax News: Ways and Means approves digital assets tax bill", "https://taxnews.ey.com/news/2026-1972-ways-and-means-approves-digital-assets-tax-bill"],
} satisfies Record<string, [string, string]>;

const Tool = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href}>{children}</Link>;

export const ARTICLES: Article[] = [
  {
    slug: "which-crypto-transactions-are-taxable",
    title: "Which crypto transactions are taxable?",
    description: "Selling, swapping and spending usually are. Buying with cash and moving coins between your own wallets usually aren't.",
    category: "Basics",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Selling a token, swapping it for another token or spending it is usually a taxable disposal.",
      "Swapping one memecoin for another counts, even if no money reaches your bank.",
      "Buying with cash and moving tokens between your own wallets are usually not taxable.",
    ],
    sections: [
      {
        id: "property",
        heading: "Crypto is treated as property",
        body: (
          <>
            <p>
              In the UK and the US, tokens are treated as assets you own, not as money. When you get rid of one, the tax office looks at what you
              received for it and what it cost you. That getting rid of it is called a <strong>disposal</strong>, and the difference is a gain or a loss.
            </p>
          </>
        ),
      },
      {
        id: "taxable",
        heading: "Usually taxable",
        body: (
          <ul>
            <li><strong>Selling a token</strong> for pounds, dollars or a stablecoin.</li>
            <li><strong>Swapping one token for another</strong>, including memecoin to memecoin and memecoin to SOL.</li>
            <li><strong>Buying a token with SOL or USDC.</strong> That&apos;s a disposal of the SOL or USDC you spent.</li>
            <li><strong>Spending tokens</strong> on goods or services.</li>
            <li><strong>Giving tokens away</strong>, except in the UK to a spouse or civil partner you live with.</li>
          </ul>
        ),
      },
      {
        id: "not-taxable",
        heading: "Usually not taxable",
        body: (
          <ul>
            <li><strong>Buying with cash</strong> (pounds or dollars). Nothing is disposed of until you later sell or swap.</li>
            <li><strong>Moving tokens between your own wallets.</strong> You still own them. The network fee may be a tiny disposal of the SOL that paid it.</li>
            <li><strong>Holding.</strong> Prices going up or down don&apos;t create a gain or loss until you dispose.</li>
          </ul>
        ),
      },
      {
        id: "income",
        heading: "Sometimes it's income instead",
        body: (
          <p>
            Tokens you receive for doing something, like being paid in crypto or some rewards, can be taxed as income when you receive them, and
            then as a capital gain when you dispose of them. See <Link href="/guide/when-crypto-is-income">when crypto is income</Link>.
          </p>
        ),
      },
      {
        id: "memecoins",
        heading: "What this means for memecoin traders",
        body: (
          <p>
            On Solana almost every trade is a disposal of something: the token you sold, or the SOL or USDC you paid with. A busy trader can have
            thousands of disposals in a year, across several wallets and trading apps. That&apos;s why doing it by hand rarely works.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcCryptoGuide, SRC.hmrcManual, SRC.irsDigital],
    related: ["capital-gains-and-losses", "transfers-between-your-own-wallets", "when-crypto-is-income"],
  },
  {
    slug: "capital-gains-and-losses",
    title: "How to calculate capital gains and losses on memecoins",
    description: "Proceeds minus cost minus fees, in your currency at the time of each trade. Here's how it works when you trade in SOL.",
    category: "Calculating",
    region: "Everywhere",
    minutes: 5,
    updated: UPDATED,
    takeaways: [
      "Gain or loss = what you received − what it cost you − the fees on both sides.",
      "Everything is valued in your currency at the moment of each trade, even when you trade in SOL.",
      "Which buys a sale is matched against depends on your country's rules.",
    ],
    sections: [
      {
        id: "formula",
        heading: "The basic sum",
        body: (
          <>
            <p>For every disposal:</p>
            <p><strong>Gain or loss = proceeds − cost − fees</strong></p>
            <ul>
              <li><strong>Proceeds:</strong> the value of what you received, in your currency, when you disposed.</li>
              <li><strong>Cost:</strong> what the tokens cost you when you got them, in your currency at that time.</li>
              <li><strong>Fees:</strong> the costs of buying and selling, such as network fees and trading-app fees.</li>
            </ul>
          </>
        ),
      },
      {
        id: "sol",
        heading: "When you trade in SOL",
        body: (
          <>
            <p>
              Most memecoin trades are paid for in SOL, so each side has to be turned into your currency using SOL&apos;s price at that minute.
              An example:
            </p>
            <ul>
              <li>You buy a token with 2 SOL when SOL is £120. Your cost is <strong>£240</strong>, plus a £0.50 fee: <strong>£240.50</strong>.</li>
              <li>You sell it for 5.4 SOL when SOL is £110. Your proceeds are <strong>£594</strong>, and the fee is £0.60.</li>
              <li>Gain: £594 − £240.50 − £0.60 = <strong>£352.90</strong>.</li>
            </ul>
            <p>
              Notice that SOL&apos;s price moved between the two trades. Spending the 2 SOL was also a disposal of SOL, with its own gain or loss
              against what that SOL cost you.
            </p>
          </>
        ),
      },
      {
        id: "matching",
        heading: "Which buys does a sale use?",
        body: (
          <>
            <p>If you bought the same token several times at different prices, the rules decide which cost goes with each sale:</p>
            <ul>
              <li><strong>UK:</strong> same-day buys first, then buys in the next 30 days, then the average cost of everything else you hold. See <Link href="/guide/hmrc-matching-rules">HMRC&apos;s matching rules</Link>.</li>
              <li><strong>US:</strong> you can identify specific lots; if you don&apos;t, the oldest are used first. Since 1 January 2025 this is tracked per wallet or account.</li>
              <li><strong>Elsewhere:</strong> rules vary. Oldest-first is common, but check your own country.</li>
            </ul>
          </>
        ),
      },
      {
        id: "net",
        heading: "Adding it up for the year",
        body: (
          <p>
            Add your gains, subtract your losses, and you have your net gain or loss for the tax year. In the UK an annual allowance comes off
            next; in the US short-term and long-term results are kept apart because they&apos;re taxed differently.
          </p>
        ),
      },
    ],
    tool: "profit",
    sources: [SRC.hmrcMatching, SRC.irsTopic409, SRC.irsRevProc],
    related: ["hmrc-matching-rules", "fees-priority-fees-and-tips", "can-you-write-off-crypto-losses"],
  },
  {
    slug: "hmrc-matching-rules",
    title: "HMRC's matching rules, with a worked example",
    description: "Same day, next 30 days, then the pool. How the UK decides what your tokens cost, step by step.",
    category: "Calculating",
    region: "UK",
    minutes: 5,
    updated: UPDATED,
    takeaways: [
      "UK sales are matched with same-day buys first, then buys in the next 30 days, then the pool.",
      "The pool is the average cost of everything else you hold of that token.",
      "The 30-day rule means selling and buying back quickly doesn't lock in a loss the way you might expect.",
    ],
    sections: [
      {
        id: "order",
        heading: "The three rules, in order",
        body: (
          <ol>
            <li><strong>Same day.</strong> A sale is matched first with buys of the same token on the same day.</li>
            <li><strong>Next 30 days.</strong> Then with buys in the 30 days after the sale, earliest first.</li>
            <li><strong>The pool.</strong> Anything left comes out of the Section 104 pool: the total cost of all the other tokens you hold, divided by how many you hold.</li>
          </ol>
        ),
      },
      {
        id: "example",
        heading: "A worked example",
        body: (
          <>
            <ul>
              <li>1 May: buy 1,000 tokens for £100.</li>
              <li>10 June: buy 1,000 more for £300. The pool is now 2,000 tokens costing £400, or £0.20 each.</li>
              <li>15 July: sell 1,500 for £600.</li>
              <li>1 August: buy 500 for £50.</li>
            </ul>
            <p>Matching the 15 July sale of 1,500:</p>
            <ol>
              <li>Same day: no buys on 15 July.</li>
              <li>Next 30 days: the 1 August buy of 500 is within 30 days, so 500 of the sale are matched with it, at a cost of £50.</li>
              <li>The pool: the other 1,000 come from the pool at £0.20 each, a cost of £200.</li>
            </ol>
            <p>
              Total cost £250, proceeds £600: a gain of <strong>£350</strong>. If you had used the average cost for all 1,500 you would have got a
              cost of £300 and a gain of £300, so the 30-day rule changed the answer. The pool is left with 1,000 tokens costing £200.
            </p>
          </>
        ),
      },
      {
        id: "why",
        heading: "Why the 30-day rule exists",
        body: (
          <p>
            It stops people selling at a loss and buying straight back just to create a loss on paper. If you buy back within 30 days, the sale is
            matched with the new buy instead of your older, more expensive tokens.
          </p>
        ),
      },
      {
        id: "wallets",
        heading: "Across all your wallets",
        body: (
          <p>
            The rules apply to everything you hold of a token, not wallet by wallet. A buy in one wallet can be matched with a sale in another.
            That&apos;s why Writeoff asks for every wallet you trade from and matches across all of them.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcMatching, SRC.hmrcManual],
    related: ["capital-gains-and-losses", "how-to-report-memecoin-tax-uk", "how-to-lower-your-crypto-taxes"],
  },
  {
    slug: "can-you-write-off-crypto-losses",
    title: "Can you write off crypto losses?",
    description: "Yes: losses reduce the tax on your gains. How it works in the UK and the US, and what you have to do to use them.",
    category: "Losses",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Losses on disposals reduce your gains for the same tax year.",
      "In the UK, unused losses carry forward, but only if you report them to HMRC.",
      "In the US, net losses can offset up to $3,000 of other income a year, and the rest carries forward.",
    ],
    sections: [
      {
        id: "same-year",
        heading: "Losses in the same year",
        body: (
          <p>
            A loss happens when you dispose of a token for less than it cost you, including fees. Your losses for the tax year are taken away from
            your gains for that year, so you&apos;re only taxed on the net amount.
          </p>
        ),
      },
      {
        id: "uk",
        heading: "In the UK",
        body: (
          <ul>
            <li>Losses in the year are used against gains in that year first.</li>
            <li>If you still have losses left, you can carry them forward to future years, but you must <strong>report them to HMRC</strong>, generally within four years of the end of the tax year they happened in.</li>
            <li>Losses carried forward only reduce later gains down to the annual allowance, so they aren&apos;t wasted on gains that would be tax-free anyway.</li>
          </ul>
        ),
      },
      {
        id: "us",
        heading: "In the US",
        body: (
          <ul>
            <li>Capital losses offset capital gains.</li>
            <li>If losses are bigger than gains, up to <strong>$3,000</strong> a year ($1,500 if married filing separately) can offset other income.</li>
            <li>Anything beyond that carries forward to future years.</li>
          </ul>
        ),
      },
      {
        id: "worthless",
        heading: "Tokens that went to zero",
        body: (
          <p>
            A token that rugged isn&apos;t a loss until something happens: you sell it (even for almost nothing) or, in the UK, make a claim that
            it&apos;s worthless. See <Link href="/guide/rug-pulls-and-worthless-tokens">rug pulls and worthless tokens</Link>.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcCryptoGuide, SRC.irsTopic409],
    related: ["rug-pulls-and-worthless-tokens", "how-to-lower-your-crypto-taxes", "what-is-a-tax-write-off"],
  },
  {
    slug: "rug-pulls-and-worthless-tokens",
    title: "Rug pulls and worthless tokens: claiming the loss",
    description: "A token that went to zero can still reduce your tax. What counts as a loss, and the UK negligible value claim.",
    category: "Losses",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Selling a dead token, even for almost nothing, gives you a loss you can use.",
      "In the UK you can claim a loss on a worthless token you still hold with a negligible value claim.",
      "A UK claim must cover all of that token you hold, and you must still own it.",
    ],
    sections: [
      {
        id: "sell",
        heading: "The simplest route: sell it",
        body: (
          <p>
            If the token can still be sold at all, selling it is a disposal. Proceeds of almost nothing minus what it cost you gives a loss for that
            tax year, worked out like any other trade.
          </p>
        ),
      },
      {
        id: "uk-claim",
        heading: "UK: the negligible value claim",
        body: (
          <>
            <p>
              If a token has become worthless and you can&apos;t sell it, UK tax law lets you claim that it&apos;s of negligible value. The claim treats
              you as having sold it and bought it back for that tiny value, which gives you the loss.
            </p>
            <ul>
              <li>You must still own the tokens when you claim.</li>
              <li>For crypto, the claim must cover your <strong>whole pool</strong> of that token, not just some of it.</li>
              <li>Whether a token is worthless is a question of fact. If you&apos;re unsure, ask an adviser.</li>
            </ul>
          </>
        ),
      },
      {
        id: "us",
        heading: "In the US",
        body: (
          <p>
            Selling the token, even for a fraction of a cent, is the clearest way to realise the loss. Other treatments of worthless tokens depend on
            the facts, so take advice before relying on them.
          </p>
        ),
      },
      {
        id: "scams",
        heading: "Scams and hacks",
        body: (
          <p>
            Tokens stolen from you or lost to a scam are treated differently from a token that simply lost its value, and the answer depends on what
            happened. Writeoff asks you about transfers it can&apos;t explain instead of guessing; for losses like these, talk to an adviser.
          </p>
        ),
      },
    ],
    sources: [SRC.hmrcNegligible, SRC.irsTopic409],
    related: ["can-you-write-off-crypto-losses", "how-to-lower-your-crypto-taxes", "hmrc-matching-rules"],
  },
  {
    slug: "when-crypto-is-income",
    title: "When crypto is income, not a capital gain",
    description: "Being paid in tokens, rewards and some airdrops can be income. How it's taxed, and what happens when you sell.",
    category: "Calculating",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Tokens you get for doing something can be income, valued when you receive them.",
      "That value then becomes your cost when you later sell or swap them.",
      "Airdrops depend on why you got them, so Writeoff asks you instead of guessing.",
    ],
    sections: [
      {
        id: "what",
        heading: "What can count as income",
        body: (
          <ul>
            <li><strong>Being paid in crypto</strong> for work or services.</li>
            <li><strong>Staking and similar rewards.</strong></li>
            <li><strong>Some airdrops</strong>, particularly when you did something to receive them.</li>
          </ul>
        ),
      },
      {
        id: "two-steps",
        heading: "Taxed twice? No: two separate events",
        body: (
          <p>
            Income is valued in your currency when you receive the tokens. That value becomes their cost. When you later sell or swap them, you work
            out a capital gain or loss against that cost as usual. You&apos;re taxed on the income, then only on any change in value after that.
          </p>
        ),
      },
      {
        id: "uk",
        heading: "In the UK",
        body: (
          <p>
            HMRC&apos;s view is that airdrops you receive without doing anything in return are generally not income, though you still work out a
            capital gain or loss when you dispose of them. Tokens you get for doing something are generally income. The detail depends on your
            circumstances, so check HMRC&apos;s guidance or an adviser.
          </p>
        ),
      },
      {
        id: "us",
        heading: "In the US",
        body: (
          <p>
            The IRS treats crypto received as payment, staking rewards and airdrops as income when you gain control of them, valued at that time.
            Income goes on your return separately from capital gains.
          </p>
        ),
      },
      {
        id: "writeoff",
        heading: "How Writeoff handles it",
        body: (
          <p>
            Writeoff doesn&apos;t decide this for you. Tokens that arrive without a trade show up as Fix-it questions, where you say what they were.
            Spam tokens sent to your wallet that you never touched are hidden by default.
          </p>
        ),
      },
    ],
    sources: [SRC.hmrcManual, SRC.irsDigital],
    related: ["which-crypto-transactions-are-taxable", "capital-gains-and-losses", "crypto-tax-forms"],
  },
  {
    slug: "how-to-lower-your-crypto-taxes",
    title: "How to lower your crypto taxes, legally",
    description: "Use your allowance, claim every fee, record every loss and know the timing rules. Practical steps for UK and US traders.",
    category: "Lowering your tax",
    region: "Everywhere",
    minutes: 6,
    updated: UPDATED,
    takeaways: [
      "Count every fee and every loss: they're the easiest savings and the most often missed.",
      "UK: use your annual allowance and report losses so they carry forward.",
      "US: holding over a year moves gains to lower long-term rates.",
    ],
    sections: [
      {
        id: "fees",
        heading: "1. Count every fee",
        body: (
          <p>
            Network fees, priority fees, Jito tips and trading-app fees are part of what your trades cost. On thousands of trades they add up to real
            money, and each one lowers your gains. See <Link href="/guide/fees-priority-fees-and-tips">fees, priority fees and tips</Link>.
          </p>
        ),
      },
      {
        id: "losses",
        heading: "2. Don't lose your losses",
        body: (
          <p>
            Every losing trade reduces your gains. Missing a wallet means missing its losses too. In the UK, report losses even in years you have no
            tax to pay, or you can&apos;t carry them forward. Tokens that went to zero may still give you a loss (see{" "}
            <Link href="/guide/rug-pulls-and-worthless-tokens">rug pulls</Link>).
          </p>
        ),
      },
      {
        id: "allowance",
        heading: "3. UK: use your annual allowance",
        body: (
          <p>
            Gains up to the annual exempt amount (£3,000 in 2025/26) are tax-free each year. It can&apos;t be carried forward, so spreading disposals
            across tax years can use more of it. The tax year ends on 5 April.
          </p>
        ),
      },
      {
        id: "spouse",
        heading: "4. UK: spouses and civil partners",
        body: (
          <p>
            Transfers between spouses or civil partners who live together don&apos;t create a gain or loss. Each of you has your own allowance and your
            own rate band, which can matter if your incomes differ.
          </p>
        ),
      },
      {
        id: "holding",
        heading: "5. US: the one-year line",
        body: (
          <p>
            Gains on tokens held a year or less are taxed as ordinary income; held for more than a year, they&apos;re taxed at long-term rates of 0%, 15%
            or 20%. For most memecoin trades that&apos;s not realistic, but for longer holds the date can matter.
          </p>
        ),
      },
      {
        id: "timing",
        heading: "6. Know the rebuy rules",
        body: (
          <p>
            In the UK, selling at a loss and buying back within 30 days matches the sale with the new buy, so the loss may not be what you expect (see{" "}
            <Link href="/guide/hmrc-matching-rules">matching rules</Link>). In the US, the wash-sale rule doesn&apos;t currently apply to crypto; a bill to
            change that passed committee in September 2026 but isn&apos;t law.
          </p>
        ),
      },
      {
        id: "accurate",
        heading: "7. Get the cost right",
        body: (
          <p>
            Unpriced tokens and missing buys are often recorded at a cost of zero, which overstates your gains. Make sure every buy is priced and every
            wallet is included before you file.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcRates, SRC.hmrcMatching, SRC.irsTopic409, SRC.eyWash],
    related: ["can-you-write-off-crypto-losses", "fees-priority-fees-and-tips", "what-is-a-tax-write-off"],
  },
  {
    slug: "fees-priority-fees-and-tips",
    title: "Are trading fees, priority fees and Jito tips deductible?",
    description: "Fees you pay to make a trade are part of its cost. What that covers on Solana, and how failed transactions and rent work.",
    category: "Lowering your tax",
    region: "Everywhere",
    minutes: 3,
    updated: UPDATED,
    takeaways: [
      "Fees to buy and sell are allowable costs that reduce your gain.",
      "On Solana that includes network fees, priority fees and trading-app fees.",
      "Account rent you get back is a deposit, not a cost or a gain.",
    ],
    sections: [
      {
        id: "allowable",
        heading: "Fees reduce your gain",
        body: (
          <p>
            The costs of buying and selling a token, like transaction fees and exchange or app fees, are part of the trade. Buy-side fees add to your
            cost; sell-side fees come off your proceeds. Either way your gain goes down.
          </p>
        ),
      },
      {
        id: "solana",
        heading: "On Solana",
        body: (
          <ul>
            <li><strong>Network (base) fees</strong> and <strong>priority fees</strong> are paid to get your transaction onto the chain.</li>
            <li><strong>Jito tips</strong> are paid to get your transaction included quickly. Writeoff treats them the same way as priority fees.</li>
            <li><strong>Trading-app fees</strong>, the percentage your trading app takes, are part of the trade&apos;s cost.</li>
          </ul>
        ),
      },
      {
        id: "failed",
        heading: "Failed transactions",
        body: (
          <p>
            A failed transaction doesn&apos;t trade anything, but you still paid its fee. Writeoff keeps only the fee from failed transactions and shows
            how much they cost you on the Costs page.
          </p>
        ),
      },
      {
        id: "rent",
        heading: "Account rent",
        body: (
          <p>
            Opening a token account on Solana locks a small amount of SOL as rent, which you get back when the account closes. It&apos;s a deposit, so
            it isn&apos;t a cost and getting it back isn&apos;t a gain.
          </p>
        ),
      },
    ],
    tool: "profit",
    sources: [SRC.hmrcManual, SRC.irsDigital],
    related: ["capital-gains-and-losses", "how-to-lower-your-crypto-taxes", "why-memecoin-tax-is-hard"],
  },
  {
    slug: "crypto-tax-forms",
    title: "Crypto tax forms: what you file and who sends you what",
    description: "SA108 in the UK; Form 8949 and Schedule D in the US. Why trading on a DEX means no form arrives for you.",
    category: "Reporting",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "UK: crypto gains go on the Capital Gains summary pages (SA108) of Self Assessment.",
      "US: each disposal goes on Form 8949, totalled on Schedule D.",
      "Trades on Solana DEXs and trading apps don't come with a tax form: you report them yourself.",
    ],
    sections: [
      {
        id: "uk",
        heading: "UK",
        body: (
          <ul>
            <li>Gains and losses are reported on the <strong>Capital Gains summary (SA108)</strong>, part of your Self Assessment return.</li>
            <li>Crypto income, if you have any, goes in the income sections of the same return.</li>
            <li>See <Link href="/guide/how-to-report-memecoin-tax-uk">how to report in the UK</Link>.</li>
          </ul>
        ),
      },
      {
        id: "us",
        heading: "US",
        body: (
          <ul>
            <li><strong>Form 8949</strong> lists each sale or swap, with dates, proceeds, cost and the gain or loss.</li>
            <li><strong>Schedule D</strong> totals them, split into short-term and long-term.</li>
            <li><strong>Form 1040</strong> asks whether you received or disposed of any digital assets during the year.</li>
          </ul>
        ),
      },
      {
        id: "sent",
        heading: "Forms you might be sent",
        body: (
          <p>
            Centralised exchanges increasingly report customers&apos; transactions to tax authorities, and in the US custodial brokers send Form 1099-DA.
            Decentralised exchanges and on-chain trading apps don&apos;t: the US rule that would have required it was repealed in 2025. If you trade
            memecoins on Solana, you&apos;ll generally get no form for those trades, but you still have to report them.
          </p>
        ),
      },
      {
        id: "writeoff",
        heading: "Where Writeoff fits",
        body: (
          <p>
            Writeoff builds the list of every disposal, with how each was matched, from the chain itself. In the UK the report gives you the figures
            for your return; elsewhere you get every gain and loss to report the way your tax office asks.
          </p>
        ),
      },
    ],
    sources: [SRC.hmrcSelfAssessment, SRC.irsDigital, SRC.rsmDefi],
    related: ["how-to-report-memecoin-tax-uk", "how-to-report-crypto-us", "records-to-keep"],
  },
  {
    slug: "how-to-report-memecoin-tax-uk",
    title: "How to report memecoin tax in the UK",
    description: "When you need to report, the deadlines, and the steps from your wallets to your Self Assessment return.",
    category: "Reporting",
    region: "UK",
    minutes: 5,
    updated: UPDATED,
    takeaways: [
      "The tax year runs 6 April to 5 April; the online return and payment are due by 31 January after.",
      "Report if your gains are over the allowance, or your disposals were worth more than £50,000 in total.",
      "Report losses too, even with no tax to pay, so you can carry them forward.",
    ],
    sections: [
      {
        id: "need",
        heading: "Do you need to report?",
        body: (
          <ul>
            <li>Your net gains for the year are more than the annual exempt amount (£3,000 in 2025/26), or</li>
            <li>The total you received from disposals was more than £50,000, even if your gains were small, or</li>
            <li>You want to claim losses to carry forward.</li>
          </ul>
        ),
      },
      {
        id: "dates",
        heading: "Key dates",
        body: (
          <ul>
            <li><strong>5 April:</strong> the tax year ends.</li>
            <li><strong>5 October:</strong> register for Self Assessment if you haven&apos;t before.</li>
            <li><strong>31 January:</strong> online return and payment due.</li>
          </ul>
        ),
      },
      {
        id: "steps",
        heading: "Step by step",
        body: (
          <ol>
            <li>Collect every wallet you traded from during the year, including trading-app and burner wallets.</li>
            <li>Work out every disposal: proceeds, cost and fees in pounds, matched under HMRC&apos;s rules.</li>
            <li>Total your gains and losses for the year.</li>
            <li>Fill in the Capital Gains summary (SA108) with your disposals, proceeds, costs, gains and losses.</li>
            <li>Keep your records and the full list of disposals in case HMRC asks.</li>
          </ol>
        ),
      },
      {
        id: "rates",
        heading: "How much tax?",
        body: (
          <p>
            For 2025/26, gains above the £3,000 allowance are taxed at 18% within your basic-rate band and 24% above it. Which applies depends on your
            income. Try the <Tool href="/products/memecoin-tax-calculator">free tax calculator</Tool> for an estimate.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcCryptoGuide, SRC.hmrcRates, SRC.hmrcSelfAssessment],
    related: ["hmrc-matching-rules", "crypto-tax-forms", "stablecoins-and-uk-tax-2027"],
  },
  {
    slug: "how-to-report-crypto-us",
    title: "How to report crypto on your US tax return",
    description: "Form 8949, Schedule D, the digital asset question and per-wallet cost basis. An overview for memecoin traders.",
    category: "Reporting",
    region: "US",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Each sale or swap goes on Form 8949; totals go on Schedule D.",
      "Short-term (a year or less) and long-term gains are reported and taxed separately.",
      "Since 2025, cost basis is tracked per wallet or account.",
    ],
    sections: [
      {
        id: "forms",
        heading: "The forms",
        body: (
          <ul>
            <li><strong>Form 8949:</strong> every disposal, with acquisition date, sale date, proceeds, cost basis and gain or loss.</li>
            <li><strong>Schedule D:</strong> the totals, short-term and long-term.</li>
            <li><strong>Form 1040:</strong> answer the digital asset question.</li>
            <li>Crypto income, such as rewards, is reported as income separately.</li>
          </ul>
        ),
      },
      {
        id: "basis",
        heading: "Per-wallet cost basis",
        body: (
          <p>
            From 1 January 2025, cost basis has to be tracked separately for each wallet or account, rather than across everything you own. The IRS
            gave a safe harbour for moving to the new method. If you trade from several wallets, this matters.
          </p>
        ),
      },
      {
        id: "dex",
        heading: "No form for DEX trades",
        body: (
          <p>
            Custodial brokers send Form 1099-DA, but decentralised exchanges and on-chain trading apps don&apos;t, after the rule that would have
            required it was repealed in 2025. You still report those trades.
          </p>
        ),
      },
      {
        id: "writeoff",
        heading: "Writeoff in the US",
        body: (
          <p>
            Writeoff shows every gain and loss from your Solana wallets, with the buys each sale was matched against. It doesn&apos;t produce IRS forms
            yet, so use the list with your tax software or preparer.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.irsDigital, SRC.irsTopic409, SRC.irsRevProc, SRC.rsmDefi],
    related: ["crypto-tax-forms", "can-you-write-off-crypto-losses", "capital-gains-and-losses"],
  },
  {
    slug: "why-memecoin-tax-is-hard",
    title: "Why reporting memecoin tax is so hard",
    description: "Thousands of swaps, tokens with no price, several wallets and no forms. What makes it difficult, and how to make it manageable.",
    category: "Basics",
    region: "Everywhere",
    minutes: 4,
    updated: UPDATED,
    takeaways: [
      "Memecoin traders make far more taxable trades than most investors.",
      "Most memecoins never get a market price, so ordinary tools leave them at zero.",
      "Missing wallets and transfers are the most common cause of wrong figures.",
    ],
    sections: [
      {
        id: "volume",
        heading: "The volume",
        body: <p>A busy trader can make thousands of swaps a year, and each one is a disposal of something. Doing that by hand isn&apos;t realistic.</p>,
      },
      {
        id: "prices",
        heading: "Tokens with no price",
        body: (
          <p>
            Most tax tools look up a market price for every token. Most memecoins never get one: they launch and die between price-list updates. The
            reliable price is the trade itself: the SOL or USDC that changed hands.
          </p>
        ),
      },
      {
        id: "sol",
        heading: "Two disposals per trade",
        body: <p>Buying a memecoin with SOL disposes of SOL. Selling it for SOL disposes of the memecoin. Both sides need valuing in your currency.</p>,
      },
      {
        id: "wallets",
        heading: "Several wallets and apps",
        body: (
          <p>
            Trading apps often use their own wallets, and many traders use burners. Leave one out and transfers look like sales, or sales look like
            they came from nowhere. A balance check that compares your history with what each wallet holds catches this.
          </p>
        ),
      },
      {
        id: "noise",
        heading: "Fees, failures and spam",
        body: (
          <p>
            Priority fees, tips, failed transactions, account rent and spam tokens all need handling the right way, and each is easy to get wrong.
            See <Link href="/guide/fees-priority-fees-and-tips">fees and tips</Link>.
          </p>
        ),
      },
      {
        id: "manageable",
        heading: "Making it manageable",
        body: (
          <ol>
            <li>Add every wallet you trade from.</li>
            <li>Price every trade from the trade itself.</li>
            <li>Check the balances add up, and answer anything that can&apos;t be worked out from the chain.</li>
          </ol>
        ),
      },
    ],
    tool: "tracker",
    sources: [SRC.hmrcManual, SRC.irsDigital],
    related: ["transfers-between-your-own-wallets", "fees-priority-fees-and-tips", "records-to-keep"],
  },
  {
    slug: "transfers-between-your-own-wallets",
    title: "Do transfers between your own wallets count?",
    description: "Moving tokens between wallets you own isn't a sale, but your tax tool has to know they're yours.",
    category: "Basics",
    region: "Everywhere",
    minutes: 3,
    updated: UPDATED,
    takeaways: [
      "Moving tokens between your own wallets isn't a disposal.",
      "The SOL fee for the transfer can be a tiny disposal of SOL.",
      "If your tax tool doesn't know a wallet is yours, the transfer can look like a sale.",
    ],
    sections: [
      {
        id: "not-sale",
        heading: "Not a sale",
        body: <p>You owned the tokens before and you own them after, so nothing was disposed of. Your cost carries across with them.</p>,
      },
      {
        id: "fee",
        heading: "The fee",
        body: <p>The network fee for the transfer is paid in SOL, so spending that SOL can be a very small disposal. Writeoff includes it automatically.</p>,
      },
      {
        id: "problem",
        heading: "Where it goes wrong",
        body: (
          <p>
            If you only add one wallet, tokens leaving it look like they went to someone else, and tokens arriving look like they came from nowhere,
            with no cost. Both make your figures wrong. Writeoff asks about transfers to addresses it doesn&apos;t know, and you can mark them as your
            own wallet, an exchange account or a payment, one by one or many at once.
          </p>
        ),
      },
    ],
    tool: "tracker",
    sources: [SRC.hmrcCryptoGuide, SRC.irsDigital],
    related: ["which-crypto-transactions-are-taxable", "why-memecoin-tax-is-hard", "capital-gains-and-losses"],
  },
  {
    slug: "stablecoins-and-uk-tax-2027",
    title: "Stablecoins and UK tax: the 2027 change",
    description: "Draft legislation would exempt eligible stablecoin disposals from Capital Gains Tax from 6 April 2027. What it does and doesn't change.",
    category: "Calculating",
    region: "UK",
    minutes: 3,
    updated: UPDATED,
    takeaways: [
      "Today, swapping USDC for a memecoin is a disposal of USDC.",
      "Draft legislation would exempt eligible stablecoin disposals from 6 April 2027.",
      "It isn't law yet, and it doesn't change 2025/26 or 2026/27.",
    ],
    sections: [
      {
        id: "now",
        heading: "The rule now",
        body: (
          <p>
            Stablecoins are cryptoassets like any other for Capital Gains Tax. Spending USDC on a memecoin is a disposal of the USDC. Because its value
            barely moves, the gain or loss is usually tiny, but on many trades the record-keeping is not.
          </p>
        ),
      },
      {
        id: "draft",
        heading: "The proposed change",
        body: (
          <p>
            In July 2026 the government published draft legislation to exempt disposals of eligible stablecoins from Capital Gains Tax for individuals,
            from 6 April 2027. It still has to pass in a Finance Bill, and which stablecoins are eligible is set out in the draft.
          </p>
        ),
      },
      {
        id: "now-years",
        heading: "What it doesn't change",
        body: <p>The 2025/26 and 2026/27 tax years are unaffected. Memecoins and SOL aren&apos;t stablecoins, so their disposals stay taxable either way.</p>,
      },
    ],
    sources: [SRC.hmrcStablecoins],
    related: ["how-to-report-memecoin-tax-uk", "which-crypto-transactions-are-taxable", "hmrc-matching-rules"],
  },
  {
    slug: "what-is-a-tax-write-off",
    title: "What is a tax write-off, for crypto traders?",
    description: "A write-off is anything that legitimately reduces what you're taxed on. For traders, that's mostly losses and costs.",
    category: "Lowering your tax",
    region: "Everywhere",
    minutes: 3,
    updated: UPDATED,
    takeaways: [
      "A write-off reduces the amount you're taxed on, not the tax directly.",
      "For crypto traders the main write-offs are losses and the fees on each trade.",
      "A token you still hold isn't a write-off until you dispose of it (or claim it's worthless in the UK).",
    ],
    sections: [
      {
        id: "meaning",
        heading: "What it means",
        body: (
          <p>
            &quot;Write-off&quot; is everyday language for a deduction: something that lowers the amount your tax is worked out on. If you have £10,000 of
            gains and £4,000 of losses, you&apos;re taxed on £6,000.
          </p>
        ),
      },
      {
        id: "crypto",
        heading: "For crypto traders",
        body: (
          <ul>
            <li><strong>Losses</strong> on disposals reduce your gains (<Link href="/guide/can-you-write-off-crypto-losses">more on losses</Link>).</li>
            <li><strong>Fees</strong> on buying and selling are part of each trade&apos;s cost (<Link href="/guide/fees-priority-fees-and-tips">fees and tips</Link>).</li>
            <li><strong>Worthless tokens</strong> can give you a loss in some cases (<Link href="/guide/rug-pulls-and-worthless-tokens">rug pulls</Link>).</li>
          </ul>
        ),
      },
      {
        id: "not",
        heading: "What isn't a write-off",
        body: (
          <p>
            A token that has fallen in value but that you still hold doesn&apos;t give you a loss yet. Neither does money you put into a wallet. Only
            disposals, and the specific claims tax law allows, count.
          </p>
        ),
      },
    ],
    tool: "tax",
    sources: [SRC.hmrcCryptoGuide, SRC.irsTopic409],
    related: ["can-you-write-off-crypto-losses", "how-to-lower-your-crypto-taxes", "fees-priority-fees-and-tips"],
  },
  {
    slug: "records-to-keep",
    title: "What records to keep for crypto tax",
    description: "Dates, amounts, values in your currency, wallets and what each transaction was. Why the chain alone isn't enough.",
    category: "Reporting",
    region: "Everywhere",
    minutes: 3,
    updated: UPDATED,
    takeaways: [
      "Keep the date, type, amount and value in your currency of every transaction.",
      "Keep a list of every wallet you own, and what transfers between them were.",
      "Keep how your costs were worked out, including your pool, in case you're asked.",
    ],
    sections: [
      {
        id: "what",
        heading: "What to keep",
        body: (
          <ul>
            <li>The type of transaction: buy, sell, swap, transfer, income.</li>
            <li>The date, the tokens and the amounts.</li>
            <li>The value in your currency at the time, and how you got it.</li>
            <li>The fees.</li>
            <li>Your running cost records, such as the UK pool for each token.</li>
            <li>Your wallet addresses, and notes on transfers to people or services.</li>
          </ul>
        ),
      },
      {
        id: "chain",
        heading: "Why the chain isn't enough",
        body: (
          <p>
            The blockchain records what moved, but not what it was worth in pounds or dollars, which wallets are yours, or why a transfer happened.
            Those are the parts a tax office asks about.
          </p>
        ),
      },
      {
        id: "writeoff",
        heading: "Your Writeoff report",
        body: (
          <p>
            The report lists every disposal with its date, proceeds, cost, fees and how it was matched, with a link to the transaction. Keep it with
            your return.
          </p>
        ),
      },
    ],
    sources: [SRC.hmrcManual, SRC.irsDigital],
    related: ["crypto-tax-forms", "how-to-report-memecoin-tax-uk", "how-to-report-crypto-us"],
  },
];

export const articleBySlug = (slug: string) => ARTICLES.find((a) => a.slug === slug);

/** The article shown first on the guide page. */
export const START_HERE = "which-crypto-transactions-are-taxable";
