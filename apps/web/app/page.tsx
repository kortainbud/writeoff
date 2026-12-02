import { BrandMark } from "@/components/brand";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpDown, Calculator, Check, FileText, Wallet } from "lucide-react";
import { AppDemo } from "@/components/landing/app-demo";
import { Halftone, type HalftoneVariant } from "@/components/landing/halftone";
import { HeroTiles } from "@/components/landing/tile-grid";
import { K, LandingKeys } from "@/components/landing/keys";
import { PixelField } from "@/components/dots";
import { PLANS } from "@/lib/plans";
import { headers } from "next/headers";
import { LOCALES, STRIP, localeFor, type Locale } from "@/lib/locale";

// Layout, classes and the lc-* design system follow www.localcan.com's markup (see scripts/html_sections.py).
// Copy, figures and art are Writeoff's own.

function faqFor(loc: Locale): [string, string][] {
  const uk = loc.tax === "uk";
  return [
    ["What do I get?", uk
      ? "Your capital gains and losses for the tax year, an estimate of the tax you owe, and the figures for the capital gains pages (SA108) of your Self Assessment return, with every sale listed and explained for your records or your accountant."
      : `Every gain and loss on your Solana memecoin trades for the year, in ${loc.currency}, with each sale listed and explained, ready for your tax return or your accountant.`],
    ["Is this tax advice?", "No. Writeoff is software that does the maths and shows its working. Check your return with a qualified adviser."],
    ["Which countries can use it?", "Anyone, anywhere. UK traders get full HMRC tax figures and US traders get IRS Form 8949 figures from 15 March 2027. Everywhere else you get every gain and loss in your own currency, ready for your tax return."],
    ["Which tax years can I do?", uk ? "The 2025/26 UK tax year is included in every paid plan. Unlimited adds previous years, for replying to an HMRC letter." : "The current tax year is included in every paid plan. Unlimited adds previous years."],
    ["Will moving coins between my own wallets count as selling?", "No. Add all your wallets and transfers between them are ignored."],
    ["What about fees, failed transactions and rent?", "Network fees, priority fees, Jito tips and platform cuts are split out. Failed transactions keep only their fee as a cost. Token-account rent is a deposit you get back, not a gain."],
    ["How do you price pump.fun trades?", `From the trade itself: the SOL or USDC you paid or received, at the SOL price for that minute, converted to ${loc.currency}. No price list to go missing.`],
    ["Do you need my keys?", "Never. We only read public transaction history from your wallet addresses."],
  ];
}

const KEYS = { S: "/app/start", P: "#pricing" };

function Chevron() {
  return (
    <svg className="lc-faq-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Mark() {
  return <BrandMark className="h-8 w-8" />;
}

function Feature({ n, title, lead, children }: { n: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section className="lc-fill">
      <div className="overflow-hidden rounded-xl bg-[#292524]">
        <div className="flex gap-6 px-16 pt-16 max-sm:px-9 max-sm:pt-8">
          <span className="font-mono text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-[350] leading-[1.05] tracking-tighter text-stone-500">{n}</span>
          <div>
            <h2 className="text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-semibold leading-[1.05] tracking-tighter text-(--lc-main)">{title}</h2>
            <p className="mt-5 max-w-[58ch] text-xl leading-snug text-(--lc-muted)">{lead}</p>
          </div>
        </div>
        <div className="mt-10 max-sm:mt-6">{children}</div>
      </div>
    </section>
  );
}

function Card({ color, tag, body, art }: { color: string; tag: string; body: string; art: HalftoneVariant }) {
  return (
    <div className="lc-card relative flex h-90 flex-col gap-5 overflow-hidden p-6 max-sm:h-70">
      <div className="pointer-events-none absolute left-1/2 top-[14%] -translate-x-1/2 max-sm:top-[8%]"><Halftone variant={art} color={color} size={180} /></div>
      <div className="mt-auto flex flex-col gap-4">
        <span className="lc-card-tag">
          <span className="lc-card-tag-mark" style={{ color }}>✲</span>
          {tag}
        </span>
        <p className="text-base leading-snug text-(--lc-card-body)">{body}</p>
      </div>
    </div>
  );
}

const RULES_ANY: [string, string][] = [
  ["Priced at the minute", "The SOL or USDC that changed hands, at that minute's SOL price."],
  ["Matched to its buys", "Each sale is matched with the buys it came from."],
  ["Fees", "Network fees and tips are costs that lower your gain."],
  ["Rent", "Token-account rent is a refundable deposit, not a gain."],
];
const RULES_UK: [string, string][] = [
  ["Same day", "Buys and sells of one token on the same day are matched first."],
  ["30 days", "Then a sell is matched with buys in the next 30 days."],
  ["Pool", "Anything left comes from your average cost for that token."],
  ["Fees and rent", "Fees are costs; rent is a refundable deposit, not a gain."],
];

/** Data sources, shown with their own marks (nominative use: we read their public data). */
const SOURCES: { name: string; logo: string; wordmark?: boolean; round?: boolean }[] = [
  { name: "Solana", logo: "/logos/solana.svg" },
  { name: "Helius", logo: "/logos/helius.svg" },
  { name: "Binance", logo: "/logos/binance.svg" },
  { name: "Coinbase", logo: "/logos/coinbase.svg" },
  { name: "Bank of England", logo: "/logos/bank-of-england.png", round: true },
];

export default async function Landing({ searchParams }: { searchParams: Promise<{ cc?: string }> }) {
  const q = (await searchParams).cc;
  const loc = localeFor(q ?? (await headers()).get("x-vercel-ip-country"));
  const uk = loc.tax === "uk", us = loc.tax === "us";
  const RULES = uk ? RULES_UK : RULES_ANY;
  const FAQ = faqFor(loc);
  const price = (p: (typeof PLANS)[number]) => (loc.priceIn === "gbp" ? `£${p.gbp}` : `$${p.usd}`);
  const demoCur = { sym: loc.sym, rate: loc.demoRate, numLocale: loc.numLocale, tax: loc.tax, currency: loc.currency };
  return (
    <>
      <LandingKeys map={KEYS} />
      <a href="#pricing" className="relative block w-full overflow-hidden bg-[#253f30] px-4 py-2.5 no-underline">
        <div className="relative z-10 flex items-center justify-start gap-2 sm:justify-center">
          <span className="shrink-0 rounded-full bg-lime-200 px-2 py-0.5 text-xs font-semibold text-[#253f30]">{uk ? "2025/26" : us ? "2026" : "Free"}</span>
          <span className="min-w-0 truncate text-sm font-medium text-lime-200">
            {uk ? (
              <>
                <span className="md:hidden"><b className="font-bold">Self Assessment:</b> due 31 January ⟶</span>
                <span className="max-md:hidden"><b className="font-bold">Self Assessment:</b> your 2025/26 return is due 31 January 2027 ⟶</span>
              </>
            ) : us ? (
              <>
                <span className="md:hidden"><b className="font-bold">Tax Day:</b> 15 April ⟶</span>
                <span className="max-md:hidden"><b className="font-bold">Tax Day:</b> your 2026 return is due 15 April 2027 ⟶</span>
              </>
            ) : (
              <>
                <span className="md:hidden"><b className="font-bold">Free preview:</b> no sign-up ⟶</span>
                <span className="max-md:hidden"><b className="font-bold">Free preview:</b> see your memecoin gains and losses in {loc.currency}, no sign-up ⟶</span>
              </>
            )}
          </span>
        </div>
      </a>

      <div className="lc">
        <main className="lc-frame">
          <nav className="lc-nav px-4 backdrop-blur-xl">
            <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
              <Link href="/" className="flex select-none items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2">
                <Mark />
                <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
              </Link>
              <div className="flex items-center gap-6 max-sm:gap-3">
                <div className="flex items-center gap-6 font-medium text-(--lc-subtle) max-sm:gap-4 [&_a:hover]:text-(--lc-main)">
                  <a className="max-sm:hidden" href="#how">How it works</a>
                  <a href="#pricing">Pricing</a>
                  <a className="max-sm:hidden" href="#faq">FAQ</a>
                  <Link className="max-sm:hidden" href="/app">Log In</Link>
                </div>
                <Link href="/app/start" className="lc-btn lc-btn-dark px-4 py-2 text-sm max-sm:px-3">
                  Start free <K k="S" />
                </Link>
              </div>
            </div>
          </nav>

          {/* Hero */}
          <section className="lc-fill">
            <div className="lc-scheme-light overflow-hidden rounded-xl bg-[#0b1d0b] p-4 max-sm:p-3">
              <div className="grid border border-white/30 lg:grid-cols-2">
                <div className="px-12 py-10 max-sm:px-6 max-sm:py-8">
                  <span className="inline-flex items-center gap-2 rounded-lg border border-white/30 py-1 pl-3 pr-3 font-mono text-sm text-stone-200">
                    memecoin tax software
                  </span>
                  <h1 className="mt-6 max-w-[16ch] font-mono text-[clamp(1.75rem,1.5rem+3vw,3.125rem)] font-[350] leading-none tracking-tighter text-white">
                    Memecoin tax,
                    <br />
                    worked out.
                  </h1>
                  <p className="mt-6 max-w-[38ch] text-balance text-xl leading-tight text-stone-200">
                    {loc.tax === "pnl"
                      ? "Writeoff calculates the gains and losses on your Solana memecoin trades for your tax return. Every swap, one flat price."
                      : "Writeoff calculates the tax on your Solana memecoin trades. Every swap, one flat price."}
                  </p>
                  <ul className="mt-5 space-y-2 text-[15px] text-stone-200">
                    {[
                      uk ? "HMRC Self Assessment (SA108)" : us ? "IRS Form 8949 & Schedule D, from 15 March" : `Every gain and loss in ${loc.currency}`,
                      "pump.fun, Axiom, Photon & any Solana wallet",
                      "Available worldwide",
                    ].map((b) => (
                      <li key={b} className="flex items-center gap-2.5">
                        <Check className="size-4 shrink-0 text-[#a7e68f]" strokeWidth={2.5} aria-hidden />
                        {b}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 flex flex-wrap items-center gap-4">
                    <Link href="/app/start" className="lc-btn lc-btn-light">Paste your wallets <K k="S" /></Link>
                    <a href="#pricing" className="lc-btn lc-btn-outline-light">Pricing <K k="P" /></a>
                  </div>
                  <p className="mt-5 text-sm text-white/70">See what you owe free, with no sign-up. We never need your keys.</p>
                </div>
                <HeroTiles />
              </div>
            </div>
          </section>

          {/* Worldwide strip: the visitor's country first, highlighted */}
          <section className="border-b border-(--lc-line)">
            <div className="lc-cell flex flex-wrap items-center justify-center gap-2 py-6">
              <span className="mr-2 font-mono text-sm font-medium text-(--lc-muted)">For memecoin traders in</span>
              {[loc.cc, ...STRIP.filter((c) => c !== loc.cc)].filter((c) => LOCALES[c]).slice(0, 6).map((c) => (
                <span key={c} className={`rounded-md border px-2.5 py-1 font-mono text-xs ${c === loc.cc ? "border-[#a7e68f]/50 text-[#a7e68f]" : "border-(--lc-line) text-(--lc-subtle)"}`}>
                  {LOCALES[c]!.country} · {LOCALES[c]!.currency}
                </span>
              ))}
              <span className="font-mono text-xs text-(--lc-muted)">and everywhere else</span>
            </div>
          </section>

          {/* Data sources strip + statement */}
          <section>
            <div className="lc-cell pb-3 pt-18 text-center max-sm:pt-12">
              <p className="font-mono text-sm font-medium text-(--lc-muted)">Built on public data from</p>
            </div>
            <div className="flex items-stretch border-t border-(--lc-line)">
              {SOURCES.map((src, i) => (
                <div
                  key={src.name}
                  className={`group flex flex-1 items-center justify-center gap-2.5 px-4 py-9 ${i ? "border-l border-(--lc-line)" : ""} ${i === 2 ? "max-[500px]:hidden" : ""} ${i === 3 ? "max-[680px]:hidden" : ""} ${i === 4 ? "max-[860px]:hidden" : ""}`}
                >
                  <img
                    src={src.logo}
                    alt={src.wordmark ? src.name : ""}
                    width={src.wordmark ? 108 : 26}
                    height={26}
                    className={`opacity-60 grayscale transition-[filter,opacity] duration-300 group-hover:opacity-100 group-hover:grayscale-0 ${src.wordmark ? "h-[22px] w-auto brightness-0 invert group-hover:brightness-100 group-hover:invert-0" : "size-[26px]"} ${src.round ? "rounded-full" : ""}`}
                  />
                  {src.wordmark ? null : <span className="whitespace-nowrap text-lg font-semibold tracking-tight text-(--lc-subtle) transition-colors group-hover:text-(--lc-main)">{src.name}</span>}
                </div>
              ))}
            </div>
            <div className="lc-fill lc-divide">
              <div className="flex items-start justify-between gap-10 px-16 py-20 max-md:flex-col max-sm:px-7 max-sm:py-12">
                <p className="max-w-175 text-[22px] font-medium leading-8 text-(--lc-main)">
                  Most crypto tax tools price a memecoin from a list that never heard of it, then charge you per transaction.{" "}
                  <mark className="lc-mark -mx-[0.22em] px-[0.22em] py-[0.12em]">Writeoff prices every trade from the trade itself</mark>{" "}
                  and charges one price for the whole tax year.
                </p>
              </div>
            </div>
          </section>

          <div id="how" className="scroll-mt-16">
            <Feature n="01" title="Paste your wallets" lead="Every wallet you trade from, including bot wallets. Moving coins between your own wallets is not a sale, so it never adds tax.">
              <AppDemo kind="paste" />
            </Feature>
          </div>
          <Feature n="02" title="We work out every gain and loss" lead={uk ? "Each trade is priced in pounds at the minute it happened and matched under HMRC's rules. Fees count as costs and lower your gain." : `Each trade is priced in ${loc.currency} at the minute it happened and matched with the buys it came from. Fees count as costs and lower your gain.`}>
            <AppDemo kind="trades" cur={demoCur} />
          </Feature>
          <Feature n="03" title="Get your tax figures" lead={uk ? "Answer any questions in one click. Then download the figures for your Self Assessment return and a full report for your accountant." : us ? "Answer any questions in one click. Then download your Form 8949 figures and a full report for your accountant." : "Answer any questions in one click. Then download every gain and loss for your tax return, with a full report for your accountant."}>
            <AppDemo kind="fix" cur={demoCur} />
          </Feature>

          {/* 04: the rules, dark split panel */}
          <section className="lc-fill">
            <div className="lc-scheme-light overflow-hidden rounded-xl bg-neutral-900 p-4 max-sm:p-3">
              <div className="grid border border-white/15 lg:grid-cols-2">
                <div className="flex flex-col">
                  <div className="flex grow gap-6 px-12 py-10 max-sm:px-6 max-sm:py-8">
                    <span className="font-mono text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-[350] leading-[1.05] tracking-tighter text-stone-500">04</span>
                    <div>
                      <h2 className="max-w-[18ch] font-mono text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-[350] leading-[1.05] tracking-tighter text-white">
                        {uk ? <>HMRC&apos;s rules, <span className="text-[#a7e68f]">trade by trade</span></> : <>Every sale, <span className="text-[#a7e68f]">shown working</span></>}
                      </h2>
                      <p className="mt-6 max-w-[38ch] text-balance text-xl leading-tight text-stone-400">
                        {uk ? "In the UK, crypto is taxed like shares. Each sale is matched with buys on the same day, then the next 30 days, then your average cost. Open any row to see how." : `Each sale is matched with the buys it came from and priced in ${loc.currency} at that minute. Open any row to see how.`}
                      </p>
                    </div>
                  </div>
                  <div>
                    {RULES.map(([t]) => (
                      <div key={t} className="flex w-full items-center gap-3 border-t border-white/15 px-12 py-3.5 font-mono text-sm text-stone-300 max-sm:px-6">
                        <span className="w-[2ch] shrink-0 text-[#a7e68f]">→</span>
                        {t}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="relative min-h-140 border-white/15 max-lg:border-t lg:border-l max-sm:min-h-0">
                  <div className="flex h-full flex-col justify-end gap-3 px-6 pb-5 pt-14 font-mono text-[clamp(11px,1.1vw,14px)] leading-[1.7]">
                    <p className="text-stone-500"># example: one sale, matched</p>
                    {RULES.map(([t, d], i) => (
                      <div key={t}>
                        <p className="text-stone-300"><span className="text-[#a7e68f]">{String(i + 1).padStart(2, "0")}</span> {t.toLowerCase()}</p>
                        <p className="pl-[3ch] text-stone-500">{d}</p>
                      </div>
                    ))}
                    <p className="text-stone-300"><span className="text-[#a7e68f]">✓</span> gain worked out in {uk ? "pounds" : loc.currency}, rule shown on the row</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Feature cards */}
          <section>
            <div className="lc-cell py-12 max-sm:py-10">
              <h2 className="lc-h2">Everything your tax return needs</h2>
            </div>
            <div className="lc-fill grid grid-cols-3 gap-2 max-lg:grid-cols-2 max-sm:grid-cols-1">
              <Card color="#01B39F" tag="Fix-it queue" body="Anything we can't decide on our own becomes one plain question, with the evidence and a Solscan link." art="radial" />
              <Card color="#A97DE7" tag="Accountant pack" body={uk ? "The SA108 figures, every disposal and how each was matched, ready to hand to whoever files your return." : "Every disposal and how each was matched, ready to hand to whoever files your return."} art="lines" />
              <Card color="#4AB35A" tag="All your wallets" body="Add every wallet you trade from. Transfers between them are ignored, so moving coins is never a sale." art="orbits" />
            </div>
          </section>

          {/* How it works board */}
          <section className="lc-fill">
            <div className="hiw-board">
              <div className="hiw-field">
                <div className="hiw-lattice" aria-hidden>
                  {Array.from({ length: 60 }, (_, i) => <i key={i} />)}
                </div>
                <svg className="hiw-diag" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
                  <line x1="0" y1="1" x2="1" y2="0" vectorEffect="non-scaling-stroke" />
                </svg>
                <h2 className="hiw-title">How it<br />works</h2>
                <div className="hiw-start">
                  <div className="hiw-pill">
                    <svg className="hiw-pillShape" viewBox="0 0 276 113" aria-hidden>
                      <path d="M191.325 0C204.332 0 216.95 4.433 226.994 12.697C242.282 25.276 264.694 44.044 274.502 53.879C275.184 54.562 275.569 55.509 275.569 56.5C275.569 57.491 275.184 58.439 274.502 59.121C267.521 66.121 243.454 86.382 227.15 99.964C216.995 108.424 204.197 113 190.979 113H56.5C25.296 113 0 87.704 0 56.5C0 25.296 25.296 0 56.5 0H191.325Z" fill="#FFDF85" />
                    </svg>
                    <Wallet className="hiw-pillGlobe text-black" strokeWidth={1.4} aria-hidden />
                    <p className="hiw-pillText">Wallets<br />Swaps<br />Transfers</p>
                  </div>
                </div>
                <div className="hiw-dotCell">
                  <span className="hiw-dot" />
                  <span className="hiw-dot hiw-dotB" />
                </div>
                <div className="hiw-edgeCell">
                  <div className="hiw-edge">
                    <span className="hiw-edgeFrame" />
                    <span className="hiw-slot hiw-slotIn" />
                    <span className="hiw-slot hiw-slotOut" />
                    <Calculator className="hiw-edgeIcon" strokeWidth={1.2} aria-hidden />
                    <span className="hiw-edgeBrand">
                      <span className="hiw-edgeName">Writeoff</span>
                      <span className="hiw-edgeSub">Engine</span>
                    </span>
                  </div>
                </div>
                <ul className="hiw-features">
                  <li>Same day</li>
                  <li>30 days</li>
                  <li>Pool</li>
                  <li>Fees and rent</li>
                </ul>
                <div className="hiw-links">
                  <span className="hiw-linkLabel">Priced<br />in GBP</span>
                  <svg className="hiw-linksH" viewBox="0 0 120 240" aria-hidden>
                    <g className="hiw-linkLocalhost" transform="translate(8 82) rotate(-15)">
                      <g fill="none" stroke="#fff" strokeDasharray="4 4" opacity="0.8">
                        <path d="M-4 -20C-4 -17.5 -2 -15.5 0.5 -15.5H101.5C104 -15.5 106 -17.5 106 -20" />
                        <path d="M-4 20C-4 17.5 -2 15.5 0.5 15.5H101.5C104 15.5 106 17.5 106 20" />
                      </g>
                      <line x2="110" stroke="#E7CD84" strokeWidth="2" />
                    </g>
                    <g className="hiw-linkSnapshot" transform="translate(8 158) rotate(15)">
                      <line x2="110" stroke="#E7CD84" strokeWidth="2" />
                    </g>
                  </svg>
                  <svg className="hiw-linksV" viewBox="0 0 480 240" aria-hidden>
                    <g className="hiw-linkLocalhost" transform="translate(120 8) rotate(90)">
                      <g fill="none" stroke="#fff" strokeDasharray="4 4" opacity="0.8">
                        <path d="M-4 -20C-4 -17.5 -2 -15.5 0.5 -15.5H183.5C186 -15.5 188 -17.5 188 -20" />
                        <path d="M-4 20C-4 17.5 -2 15.5 0.5 15.5H183.5C186 15.5 188 17.5 188 20" />
                      </g>
                      <line x2="192" stroke="#E7CD84" strokeWidth="2" />
                    </g>
                    <g className="hiw-linkSnapshot">
                      <line x1="138" y1="8" x2="360" y2="232" stroke="#E7CD84" strokeWidth="2" />
                    </g>
                  </svg>
                </div>
                <div className="hiw-target hiw-localhost">
                  <ArrowUpDown className="hiw-icon text-white" strokeWidth={1.2} aria-hidden />
                  <div className="hiw-label">
                    <div className="hiw-name">Your figures</div>
                    <div className="hiw-desc">Gains, losses and tax, live</div>
                  </div>
                </div>
                <div className="hiw-target hiw-snapshot">
                  <FileText className="hiw-icon text-white" strokeWidth={1.2} aria-hidden />
                  <div className="hiw-label">
                    <div className="hiw-name">Report</div>
                    <div className="hiw-desc">{uk ? "SA108 figures and every disposal" : "Every gain, loss and disposal"}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Price comparison (GRW-003: verified prices only, dated and sourced) */}
          <section className="lc-cell py-10 max-sm:py-8">
            <p className="mx-auto max-w-[60ch] text-center text-base text-(--lc-muted)">What a tax report for 10,000 swaps costs:</p>
            <div className="mx-auto mt-6 max-w-[760px] overflow-hidden rounded-xl border border-(--lc-line)">
              <table className="w-full text-left text-[15px]">
                <tbody className="divide-y divide-(--lc-line)">
                  <tr>
                    <td className="px-5 py-4 font-semibold text-(--lc-main)">Writeoff Standard</td>
                    <td className="px-5 py-4 font-mono text-[#a7e68f]">{price(PLANS[0]!)}</td>
                    <td className="px-5 py-4 text-(--lc-muted) max-sm:hidden">Flat, up to 10,000 swaps</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-4 text-(--lc-main)">Recap Pro</td>
                    <td className="px-5 py-4 font-mono text-(--lc-main)">£219</td>
                    <td className="px-5 py-4 text-(--lc-muted) max-sm:hidden">Flat, no limit</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-4 text-(--lc-main)">Koinly</td>
                    <td className="px-5 py-4 text-(--lc-muted)" colSpan={1}>Trader ($199) stops at 3,000; above that is Pro, price not published</td>
                    <td className="px-5 py-4 text-(--lc-muted) max-sm:hidden">Per transaction, per tax year</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-center font-mono text-xs text-stone-500">
              Prices as of 26 Nov 2026, from{" "}
              <a className="underline underline-offset-2 hover:text-(--lc-muted)" href="https://help.recap.io/en/articles/9866348-the-subscription" target="_blank" rel="noreferrer">Recap</a> and{" "}
              <a className="underline underline-offset-2 hover:text-(--lc-muted)" href="https://support.koinly.io/en/articles/9489958-how-pricing-works-in-koinly" target="_blank" rel="noreferrer">Koinly</a> help pages.
            </p>
          </section>

          {/* Pricing, in the reference's dark "teams" panel */}
          <section id="pricing" className="lc-fill scroll-mt-16">
            <div className="lc-scheme-light overflow-hidden rounded-xl bg-neutral-900 px-16 py-16 max-sm:px-6 max-sm:py-6">
              <div className="flex items-start justify-between gap-20 max-md:flex-col max-md:gap-8">
                <h2 className="lc-h4 text-pretty">
                  <span className="text-white">One price per tax year, however many swaps.</span>{" "}
                  <span className="text-stone-400">Pay by card, or in USDC or SOL with no card fees. We pick the plan from your swap count.</span>
                </h2>
                <div className="flex shrink-0 flex-col items-end gap-3 max-md:items-start">
                  <Link href="/app/start" className="lc-btn lc-btn-light">See your number first</Link>
                  <p className="text-right text-sm text-stone-400 max-md:text-left">The preview is free.<br />Pay only for the report.</p>
                </div>
              </div>
              <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/15 bg-white/15 sm:grid-cols-2 lg:grid-cols-4 max-sm:mt-6">
                {PLANS.map((p) => (
                  <div key={p.id} className="flex flex-col bg-neutral-900 p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="lc-card-tag">
                        <span className="lc-card-tag-mark" style={{ color: p.id === "trencher" ? "#a7e68f" : "#79716b" }}>✲</span>
                        {p.name}
                      </span>
                      {p.id === "trencher" ? <span className="font-mono text-xs text-[#a7e68f]">most traders</span> : null}
                    </div>
                    <p className="mt-6 font-mono text-[42px] font-[350] leading-none tracking-tighter text-white">{price(p)}</p>
                    <p className="mt-2 text-sm text-stone-400">{p.limitLabel}</p>
                    <ul className="mt-6 space-y-2 border-t border-white/15 pt-5 text-sm text-stone-300">
                      {p.includes.map((i) => <li key={i}>{i}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* FAQ */}
          <section id="faq" className="lc-cell scroll-mt-16 py-20 max-sm:py-14">
            <div className="grid grid-cols-[0.8fr_1.4fr] gap-12 max-lg:grid-cols-1 max-lg:gap-6">
              <h2 className="lc-h2">Frequently asked questions</h2>
              <div className="border-t border-(--lc-line)">
                {FAQ.map(([q, a]) => (
                  <details key={q} className="lc-faq-item border-b border-(--lc-line)">
                    <summary className="lc-faq-trigger">
                      <span>{q}</span>
                      <Chevron />
                    </summary>
                    <div className="lc-faq-content">
                      <div><p>{a}</p></div>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* Closing CTA on the pixel mound */}
          <section className="lc-fill">
            <div className="lc-scheme-light relative overflow-hidden rounded-xl bg-[#0b1d0b] px-12 py-14 max-sm:px-6 max-sm:pb-40 max-sm:pt-10">
              <PixelField className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full" cols={240} rows={60} cell={5} peak={0.78} seed={7} color="#a7e68f" />
              <div className="relative z-10 max-w-2xl">
                <h2 className="lc-h4 text-white">
                  See what you owe before you pay anything.{" "}
                  <span className="text-stone-400">Paste a wallet and get your tax estimate free, with no sign-up.</span>
                </h2>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link href="/app/start" className="lc-btn lc-btn-green">Paste your wallets <K k="S" /></Link>
                  <a href="#pricing" className="lc-btn lc-btn-outline-light">Pricing <K k="P" /></a>
                </div>
                <p className="mt-4 text-sm text-stone-400">Software, not tax advice. Check your return with a qualified adviser.</p>
              </div>
            </div>
          </section>

          <footer className="py-14">
            <div className="lc-cell flex gap-12 max-lg:flex-col">
              <div className="flex flex-col gap-2 lg:flex-1">
                <div className="-ml-1 flex select-none items-center gap-1 text-base font-bold tracking-tight text-(--lc-main)">
                  <BrandMark className="-mt-0.5 mr-1 h-6 w-6" />
                  Writeoff
                </div>
                <p className="max-w-[26ch] text-sm leading-5 text-(--lc-muted)">Crypto tax for Solana memecoin traders, worked out from the trades themselves.</p>
              </div>
              <div className="w-full max-w-[42rem] columns-2 gap-x-8 md:columns-3">
                {[
                  ["Product", [["Start free", "/app/start"], ["Pricing", "#pricing"], ["Dashboard", "/app"]]],
                  ["Help", [["How it works", "#how"], ["FAQ", "#faq"]]],
                  ["Legal", [["Privacy", "/legal/privacy"], ["Cookies", "/legal/cookies"], ["Terms", "/legal/terms"], ["Not tax advice", "/legal/not-tax-advice"]]],
                ].map(([h, links]) => (
                  <div key={h as string} className="mb-8 flex break-inside-avoid flex-col gap-3">
                    <div className="text-sm font-medium text-(--lc-main)">{h as string}</div>
                    {(links as [string, string][]).map(([t, href]) => (
                      <a key={t} href={href} className="text-sm text-(--lc-muted) no-underline transition-colors hover:text-(--lc-main)">{t}</a>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="lc-cell mt-6 font-mono text-xs text-stone-500">© 2026 Writeoff. Software, not tax advice.</div>
          </footer>
        </main>
      </div>
    </>
  );
}
