# Writeoff: Product Blueprint

**Version:** 0.2 (founder decisions of 26 Nov applied; see §18.2) · **Date:** 26 November 2026 · **Status:** Pre-implementation
**Name:** Writeoff (domain not final)
**Sources:** Founder brief `docs/brief/dev-brief-2026-11-26.pdf` (26 Nov 2026), plus the later decisions in the blueprint request. Where the two disagree, the later decisions win (see §2.5).

> **Not tax advice.** This document describes software that calculates tax figures. The tax rules here are an engineering reading of public HMRC and IRS guidance. Each one is marked **[ADVISER]** where a UK tax adviser (or, for the US, a CPA/EA) must confirm it before launch.

## How to read this document

| If you are… | Read first |
|---|---|
| The founder deciding scope | §0 Executive summary, §18 Decision register, §19 Readiness |
| An engineer or coding agent starting work | §16 Agent instructions, §6 Architecture, §7 Data model, §5.2 Requirements |
| Working on the calculation engine | §5.2 (ENG-*, TAX-*), §7, §12.3 |
| Working on UI | §9 Design system, §4 Flows, §5.2 (UI-*) |

**Labels used throughout**

| Label | Meaning |
|---|---|
| **[VERIFIED]** | Checked against a primary or reputable source (cited) on 26 Nov 2026 |
| **[ASSUMPTION]** | Our working belief, not yet validated |
| **[RECOMMENDATION]** | What this blueprint proposes; adopt unless the founder objects |
| **[APPROVAL]** | Needs a founder decision before it's built |
| **[ADVISER]** | Needs sign-off from a tax adviser |
| **[TBD]** | Unknown. The text says what's needed to settle it |

Requirement IDs follow `AREA-NNN` (for example `ENG-004`). They are stable: never renumber, only deprecate.

---

## 0. Executive summary

Writeoff is a tax calculator for Solana memecoin traders who make thousands of swaps a year. Users paste their wallets; Writeoff imports the full on-chain history through Helius. It works out each trade from balance changes, not one parser per DEX. It prices each memecoin from the SOL or USDC side of the trade, then applies UK rules (same-day, 30-day, Section 104) or US rules (FIFO/HIFO/Specific ID, per wallet). Every figure drills down to the matched lots and the transaction on Solscan. Pricing is a flat fee per tax year (£0 / £29 / £59 / £99), so heavy traders aren't penalised for volume.

**The product's real risk is correctness, not UI.** Three things decide whether Writeoff works:

1. **The balance-change engine** must classify ≥99% of swaps with no user input, across pump.fun, PumpSwap, Raydium, Meteora, Jupiter, Axiom, Photon, GMGN and Telegram bots. It must split out network fees, priority fees, Jito tips, platform fees and token-account rent.
2. **The UK engine** must be correct, including a SOL Section 104 pool, because every memecoin buy is also a SOL disposal. It must be signed off by a UK tax adviser before 11 Jan 2027.
3. **SOL cost basis at the edges.** Traders fund wallets from exchanges, and we can't see what they paid there. This is the largest unaddressed gap in the brief (§2.4, R-01). The blueprint proposes a default and a fix-it flow for it.

**The schedule is the main constraint.** Today is 26 Nov 2026. The UK launch is 11 Jan 2027: about 6.5 weeks, including Christmas, for one designer-engineer working with Claude Code. The plan in §15 makes that achievable only by:
- building the engine first, as a headless library with a CLI, and validating it on real wallets before any UI;
- booking the tax adviser **this week**, since it is the critical path;
- putting Solana Pay last (it may slip past launch, as already agreed);
- keeping AI out of the calculation path entirely (§8).

**MVP scope:** everything in the brief's MVP list plus the token page and settings. Solana Pay is the only piece allowed to slip. Rugged-token loss claims are specced but gated on approval (§5.2 FEAT-RUG).

---

## 1. Product idea and initial context (restated)

A condensed restatement, kept so this document stands alone. The full original text is in the brief.

- **Problem.** Mainstream crypto tax tools (Koinly, CoinTracker, CoinLedger) price tokens from CoinGecko/CoinMarketCap. Pump.fun and other small-cap tokens have no listing, so trades show "missing market price" and traders fix them by hand. Those tools bill per transaction, so heavy traders pay the most. They also mishandle Solana specifics: priority fees booked as SOL sales, failed transactions, token-account rent, self-transfers between a trader's wallets booked as sales, and spam tokens.
- **Solution.** Derive every trade from per-transaction balance deltas across all of a user's wallets, price from the SOL/USDC leg × SOL/USD at block time × USD/GBP, then apply jurisdiction rules with a full audit trail.
- **Wedge.** No missing prices · no per-trade pricing · a UI traders want to open.
- **Markets.** UK launch 11 Jan 2027 (for the 2025/26 return due 31 Jan 2027); US launch 15 Mar 2027 (for 2026 returns due 15 Apr 2027). Solana only.
- **Model.** Flat price per tax year. Pay by card (Stripe) or USDC/SOL (Solana Pay). Growth through share cards with referral links.
- **Team.** One designer-engineer plus Claude Code. Data cost under $1 per user.

---

## 2. Discovery and product understanding

### 2.1 Core questions answered

| Question | Answer |
|---|---|
| What problem is solved? | Producing a correct, filing-ready capital gains report from thousands of on-chain memecoin swaps, without manually pricing each trade, at a price that doesn't scale with volume. |
| Who has it? | UK and US residents who actively trade Solana memecoins, typically 1,000–100,000+ swaps a year across 3–10 wallets. |
| Why is it worth solving? | HMRC is actively writing to crypto holders. TaxAssist reports 81,000+ nudge letters in 2025/26 (per the brief). The UK cryptoasset reporting framework (CARF) brings exchange data-sharing from 2026. US DeFi trades aren't reported on 1099-DA, so traders must self-compute (§2.3). Errors mean penalties; overpaying means lost money. |
| How is it solved today? | (a) Koinly et al. plus hours of manual price fixes; (b) a spreadsheet or bot export, plus guesswork; (c) an accountant charging hourly; (d) not filing. |
| What's broken? | Missing prices for unlisted tokens; per-transaction pricing ($250–$2,000/yr at 10k swaps); fee and rent noise inflating transaction counts; self-transfers booked as disposals; spam tagging deleting real sales. |
| Proposed solution | Balance-change engine + trade-side pricing + jurisdiction engines + audit trail + flat price. |
| Meaningful difference | Correct memecoin pricing *by construction*, because the price comes from the trade itself, not a listing. Flat price is copyable (Recap and Defitax already do it); accuracy on memecoins plus the UX is the moat. |
| Primary value proposition | "Paste your wallets, get your tax report. Any number of swaps, one price." |
| Most important user outcome | A number they trust ("You owe about £2,140") and a report they or their accountant can file, in under 10 minutes from landing. |

### 2.2 Verified market context

| Finding | Status | Source |
|---|---|---|
| UK matching order for crypto: same-day, then 30-day ("bed and breakfast"), then Section 104 pool (TCGA 1992 s104, s105, s106A). | [VERIFIED] | [HMRC CRYPTO22200](https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22200); worked examples [CRYPTO22251–22257](https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22256); [ICAEW](https://www.icaew.com/technical/tax/tax-faculty/taxline/articles/2024/the-basics-of-taxing-cryptoassets) |
| UK 2025/26 CGT: annual exempt amount £3,000; rates 18% (basic band) / 24% (higher/additional). | [VERIFIED] | [GOV.UK CGT rates and allowances](https://www.gov.uk/guidance/capital-gains-tax-rates-and-allowances) |
| UK draft legislation exempts disposals of *eligible stablecoins* from CGT for individuals, **effective 6 April 2027**. Published 13 Jul 2026, still subject to the Finance Bill. | [VERIFIED] (draft) | [GOV.UK: Tax treatment of stablecoins](https://www.gov.uk/government/publications/tax-treatment-of-stablecoins); [draft legislation](https://www.gov.uk/government/publications/tax-treatment-of-stablecoins/draft-legislation-accessible-version) |
| A negligible value claim (TCGA s24) for crypto must cover the **whole Section 104 pool** of that token, and the claimant must still own the asset. | [VERIFIED] | [CRYPTO22500](https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22500); [CG13125](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg13125) |
| The US DeFi broker rule (1099-DA for non-custodial platforms) was nullified under the CRA in April 2025 and formally removed in June 2025. DEX trades remain self-reported. | [VERIFIED] | [RSM](https://rsmus.com/insights/tax-alerts/2025/congress-nullifies-irs-crypto-reporting-regulations-for-defi-platforms); [Thomson Reuters](https://tax.thomsonreuters.com/news/defi-crypto-regs-officially-removed/) |
| US cost basis must be tracked **per wallet/account** from 1 Jan 2025 (end of "universal" tracking); Rev. Proc. 2024-28 safe harbour for the transition. | [VERIFIED] | [IRS Rev. Proc. 2024-28](https://www.irs.gov/pub/irs-drop/rp-24-28.pdf); [RSM](https://www.rsmus.com/insights/tax-alerts/2024/end-universal-wallet-rev-proc-2024-28-safe-harbor-relief) |
| A US bill to apply wash-sale rules to digital assets (H.R. 9172) passed Ways & Means on 16 Sep 2026; **not enacted** as of our last source. | [VERIFIED] (pending) | [EY Tax News](https://taxnews.ey.com/news/2026-1972-ways-and-means-approves-digital-assets-tax-bill); [RSM](https://rsmus.com/insights/tax-alerts/2026/digital-asset-tax-reform-business-implications.html) |
| Helius `getTransactionsForAddress`: Developer plan or higher; up to 1,000 full transactions per call; 10 credits per 100 full transactions (10-credit minimum). Developer plan is $49/mo with 10M credits; overage is $5 per 1M credits. | [VERIFIED] (recheck the live page before build) | [Helius pricing](https://www.helius.dev/pricing); [Helius credits](https://www.helius.dev/docs/billing/credits); [method docs](https://www.helius.dev/docs/rpc/gettransactionsforaddress.md) |
| Sign In With Solana is part of Wallet Standard (`signIn` feature) and supported by Solana Wallet Adapter. Fallback is connect + `signMessage`. | [VERIFIED] | [Phantom SIWS spec](https://github.com/phantom/sign-in-with-solana); [Phantom docs](https://phantom.com/learn/developers/sign-in-with-solana) |

### 2.3 Competitor prices (date-stamped)

The brief requires competitor prices to be verified and date-stamped before showing them to users. Here is what was checkable on 26 Nov 2026:

| Tool | Brief's figure (~10k swaps/yr) | What we could verify | Status |
|---|---|---|---|
| Koinly | ~$299 (Pro, in-app quote) + 1k blocks | Newbie $49 (100 tx), Hodler $99 (1,000), Trader $199 (3,000), Pro above 3,000; extra transactions as Pro add-on. Pro price not publicly confirmed. | Partly verified ([Koinly help](https://support.koinly.io/en/articles/9489958-how-pricing-works-in-koinly)) |
| Recap (UK) | ~£219, no limit | Pro £219/yr unlimited; Basic £119 up to 5,000 tx | Verified ([Recap help](https://help.recap.io/en/articles/9866348-the-subscription)) |
| Awaken | $399 for 3,000 tx (via CoinLedger) | Scales by tx count; third-party says ~$69–$600/yr. Official 2026 list not retrieved. | **Unverified** ([Awaken pricing](https://faq.awaken.tax/pricing)) |
| Defitax | $199, no limit, USDC | Not found by search | **Unverified** |
| CoinTracker, CoinLedger, Summ, TokenTax | $499 / $499 / $249 / $1,999 | Not rechecked | **Unverified** |

**Rule (GRW-003):** the landing comparison strip shows only prices verified within 30 days, each with an "as of" date and a source link. Unverified prices aren't shown. Re-verify before launch (task in Phase 5). Comparative advertising must be accurate and verifiable (UK CAP Code; US FTC).

### 2.4 Gaps, ambiguities and missing business rules

These came out of reading the brief against how the engine has to work. Each maps to a decision in §18.

| # | Gap | Why it matters | Proposed handling |
|---|---|---|---|
| G-01 | **SOL that enters from outside the user's wallets** (CEX withdrawals, bridges, friends) has an unknown cost basis. Every memecoin buy disposes of SOL from the SOL pool, so this cost basis drives the SOL gain or loss on *thousands* of disposals. | Large hidden error source. Brief is silent. | Default: an inbound SOL transfer from an unlinked address = acquisition at market value at receipt time (cost = GBP value then). Show large inflows (>1 SOL or user-set threshold) in the fix-it queue: *"Where did this 40 SOL come from?"* → my exchange (keep market value or enter cost) / another wallet of mine (link it) / payment or income / gift. [ADVISER] confirm the default is a reasonable basis to present. |
| G-02 | **SOL sent out to a CEX** is a transfer to the user's own account, not a disposal. Its later sale is invisible to us. | Over- or under-reporting. | Fix-it: "Sent 25 SOL to an exchange deposit address" → mine (non-disposal; leaves the tracked pool with proportional cost) / payment to someone (disposal). The report states: "Sales made on exchanges aren't included; add your exchange report." Known CEX deposit-address registry is a P2 aid. |
| G-03 | **Definition of a "swap"** for plan limits isn't defined. | Plan auto-selection and limits depend on it. | **Decided (D-13):** a swap is one successful transaction that changes a token position (a buy or a sell) in the selected tax year, across all linked wallets. A token-to-token swap counts once. Failed transactions, transfers between the user's own wallets, spam, rent, fees, creator-fee claims and airdrops don't count. |
| G-04 | **Tax estimate needs the user's income band** (18% vs 24% split depends on taxable income) and brought-forward losses. | "You owe about £2,140" can't be computed without it. | Onboarding asks one optional question: "Roughly what's your income this year, excluding crypto?" with bands. If skipped, show a range: "£X–£Y, depending on your income." Brought-forward losses go in Settings. |
| G-05 | **"Same day" boundary.** HMRC rules use UK calendar days; on-chain times are UTC. | Matching results change around midnight in BST. | Compute matching days in `Europe/London`; US days in the user's chosen timezone (default `America/New_York`). [ADVISER] |
| G-06 | **Brief vs request on beta size:** brief says "beta with about 20 heavy traders"; request says closed testing with 2–3 heavy traders. | Scope of testing ops. | Request wins: 2–3 traders in closed test (Dec–Jan). Recommend opening to ~20 at launch week as a soft "early access" if time allows. |
| G-07 | **Token page and Settings** are in the brief's ten screens but not its MVP checklist. | Settings holds data deletion (legal requirement) and the US cost-basis method. | Both in MVP: Settings P0, Token page P1. |
| G-08 | **Previous-year reports gated to Unlimited** vs "Standard: full report". What does Standard include for earlier years? | Pricing clarity. | Every plan is bought *for one tax year* and unlocks that year's report. Unlimited bought for year N also unlocks reports for all years before N. Calculation always runs on full history regardless. **Decided (D-14):** one purchase per tax year (UK: 6 Apr–5 Apr; US: calendar year). |
| G-09 | **Upgrade when swap count grows** (e.g. user buys Standard in March for the current year, then trades past 3,000). | Billing edge case. | **Decided (D-14):** pay the difference to upgrade. The report stays available, but regenerating it after exceeding the limit requires the upgrade. |
| G-10 | **Referral reward** not defined. | Share-card loop needs an incentive. | **Decided (D-23):** the friend gets 20% off their first purchase; the referrer gets account credit worth 20% of what the friend paid, usable only against future Writeoff purchases. Never paid out as cash or USDC, which avoids fraud and admin. |
| G-11 | **Airdrops and unsolicited tokens** (non-spam) have no defined treatment. | Income vs capital. | UK: non-solicited airdrops generally not income; acquisition cost per HMRC guidance [ADVISER]. Default: acquisition at £0 cost, flagged. Spam (dust, known scam mints) is hidden, never deleted. |
| G-12 | **Creator fees**: income or capital gains? | Brief says income + adviser review. | Classify as `creator_fee_income`, value at receipt; show separately; report section "Flagged for your adviser". [ADVISER] open question. |
| G-13 | **Trading as a trade** (badges of trade): very high-frequency trading might be taxed as income. | Could invalidate the CGT report for some users. | Report includes a plain-English warning when swaps > a threshold (e.g. 10,000/yr) and recommends adviser review; [ADVISER] to word it. |
| G-14 | **VAT / US sales tax** on our own sales. Not mentioned. | UK VAT registration threshold is £90,000 of taxable turnover; 1,500 users at ~£60 average is ~£90k. US states tax digital goods variably. | Use Stripe Tax from day one. Prices shown VAT-inclusive in the UK. [APPROVAL] Founder to confirm business entity and VAT status. |
| G-15 | **Stablecoin exemption** (open question in the brief). | Applies from 6 Apr 2027, so it doesn't affect the 2025/26 or 2026/27 tax years. | Build the rule as a dated jurisdiction flag (`uk.eligible_stablecoin_exempt_from = 2027-04-06`), off by default. No MVP impact. Revisit when the Finance Bill passes. |
| G-16 | **Token-2022 transfer fees, wSOL wrap/unwrap, LP positions, staking, perps.** | Edge cases in the engine. | wSOL = SOL. Token-2022 transfer fees = allowable cost. LP add/remove, staking and lending are out of scope for MVP: classified as `unsupported_defi` and shown in fix-it with "we don't calculate this yet" plus the raw deltas. |
| G-17 | **Anonymous use from the hero wallet box**: does the free preview need sign-in? | Friction vs abuse and Helius cost. | No sign-in for the preview (anonymous session, rate-limited). Sign-in is required to save, pay, share, or add more than 3 wallets. |
| G-18 | **Ownership of pasted wallets.** Anyone can paste anyone's public wallet. | Privacy and reputational risk (e.g. computing a public figure's PnL). | Data is public on-chain, so calculating is allowed. Share cards never show a wallet address by default. Accountant links are only for signed-in owners. Ownership proof (SIWS) is optional, and a "verified owner" badge appears on share cards only when proven. |
| G-19 | **Memecoins traded against USDC, not SOL** (found 26 Nov in the first real test wallet: 68 of ~100 trades were memecoin↔USDC via Jupiter-routed swaps). | Before 6 Apr 2027 USDC is a cryptoasset, so every USDC-funded buy is also a **disposal of USDC**, with small gains/losses from USD/GBP movement. The blueprint only described a SOL pool. | Generalise TAX-UK-002 to **quote-asset pools**: SOL, USDC, USDT, USD1 (and any token used as the paying side) each get their own Section 104 pool with same-day/30-day matching. Stablecoin exemption flag (G-15) switches stablecoin disposals off from 6 Apr 2027. [ADVISER] question 13. |
| G-20 | **Gasless / relayer-paid transactions** (same wallet: 109 of 156 transactions had their network fee paid by a third-party fee payer, mostly one relayer, via an unidentified router program `6Vo3…uTAB`). | The user paid no SOL network fee, so there's no fee cost to allow; the platform's charge may instead be taken from the USDC/token leg, and token-account rent may be funded by the relayer (40 accounts opened, none paid visibly by the user). | ENG-002/003: when the fee payer is outside the user set, record no network fee; detect platform charges taken in the quote token via the venue registry; treat relayer-funded rent as not the user's deposit (no rent refund owed to the user's SOL pool). Identify the router and relayer and add them to `venue_registry`. |

### 2.5 Contradictions resolved

| Brief says | Later decision says | Resolution |
|---|---|---|
| Beta with ~20 heavy traders | Closed testing with 2–3 heavy traders | 2–3 (G-06) |
| Solana Pay in MVP alongside Stripe | Solana Pay built last, may slip | Solana Pay is the last item in the build order and is non-blocking |
| (Implied) report for the tax year | Always import and calculate full history | Full history always; reports gated per year (G-08) |
| Stablecoin exemption "for 2026/27"? | n/a | Draft is effective 6 Apr 2027, so not 2026/27 (G-15) |

### 2.6 Assumptions needing validation

| ID | Assumption | How to validate | By |
|---|---|---|---|
| A-01 | Balance-change classification reaches ≥99% of swaps with no user input on real heavy-trader wallets. | Run the engine CLI on 3 real wallets and 10+ public heavy wallets; measure the auto-classification rate. **26 Nov, first heavy wallet (54,003 tx, Jul–Nov 2026, SOL-quoted, 96% version 1):** before any classifier rules, 94.4% of non-failed transactions already have a clean single-token buy or sell shape (32,660 buys, 15,239 sells); 6% failed (fee only); the remaining ~5.6% (dust sells where fees exceed proceeds, transfers, stablecoin legs) need rules. 3,393 token accounts opened vs 342 closed. **Classifier v0.1.0 (same day):** heavy wallet 48,039 trades, 3,255 failed, 1,525 transfers out, 1,104 transfers in, 78 no-change, **2 unknown (0.004%)**; founder's wallet (156 tx, USDC-quoted, gasless) 97 trades, **2 unknown** (USDC buys that also received a dust token). Transfer and unknown items go to the fix-it queue. **Pricing v0.1 (same day):** heavy wallet **48,037 of 48,039 trades priced automatically (99.996%)**, the 2 misses being token→token swaps awaiting PRC-003; founder's wallet **97 of 97 (100%)**. Cold price cache for 4.7 months of activity: 177 Coinbase requests; warm cache: 0 requests. Plan a one-off full SOL/USD backfill job so imports never wait on price providers. **UK engine v0.1 (same day):** HMRC worked examples CRYPTO22251–22256 reproduced exactly; heavy wallet 101,101 disposals (token sales, SOL spent on buys, SOL spent on fees) across 3,095 assets computed in 3.7 s; matches: 101,043 same-day, 45,970 thirty-day, 185 pool. Founder's wallet: 144 disposals, 2026-27 net loss £188.12. | 12 Dec |
| A-02 | Helius returns full history for wallets with 100k+ transactions within the time budget. | Load test with public high-volume wallets. **26 Nov:** 54,003 real trader transactions fetched sequentially in 77 s (699 tx/s, ~5,400 credits, 65 MB gzipped); engine delta pass over all of them in 3 s. Sequential fetch alone uses most of the 2-minute budget, so ING-002 should split history into slot ranges fetched in parallel. | 8 Dec |
| A-03 | Minute-level SOL/USD from a public exchange source is acceptable to HMRC as a "reasonable and consistent" valuation. | Adviser. | Adviser session |
| A-04 | Traders will pay £29–£99 when Recap is £219 unlimited and some free Solana tools exist. | Waitlist conversion, closed-test interviews, first-week revenue. | Launch +7d |
| A-05 | Share cards drive referrals (traders post PnL). | Referral attribution rate. | Launch +14d |
| A-06 | Total data cost < $1/user for a 25k-swap trader. | Measure credits per import in load tests (§6.7 estimate: ~$0.05). | 8 Dec |
| A-07 | Users trust a report whose SOL basis defaults to market value at inflow. | Closed-test interviews; adviser. | Jan |

### 2.7 Biggest risks

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R-01 | Wrong numbers (engine bug, SOL basis gap, misclassified venue) | High without controls | Severe (reputational, refunds, liability) | Engine-first build; reconciliation invariants (§12.3); real-wallet closed test; adviser sign-off; PI insurance; "not tax advice" plus review prompts. |
| R-02 | Adviser not booked in time | Medium | Blocks UK launch | Book this week; send a test pack by 15 Dec. |
| R-03 | Schedule (6.5 weeks incl. Christmas, solo) | High | Miss the January window, losing the season's peak | Strict build order; Solana Pay and rug detection non-blocking; feature freeze 3 Jan. |
| R-04 | Helius changes pricing or the method, or outage at deadline peak | Low–Med | Imports fail in the final week | Store raw transactions (ADR-006); retry/backoff; status banner; fallback via standard RPC `getSignaturesForAddress` + `getTransaction` (slower, more credits). |
| R-05 | Security incident (exposure of wallets ↔ identity ↔ tax figures) | Low–Med | Severe (doxxing risk for traders) | §11 controls from closed test; minimal PII; RLS; no private keys ever. |
| R-06 | HMRC treats a high-frequency trader as trading (income) | Low–Med per user | Report invalid for that user | Warning plus adviser recommendation (G-13). |
| R-07 | Competitor copies the flat price | High | Low (price is not the moat) | Compete on accuracy and UX. |

---

## 3. Product strategy and positioning

**Vision.** The default way an on-chain trader settles up with the taxman: open it, trust it, file it.

**Mission.** Turn any amount of on-chain trading into a correct, explainable tax report in minutes, for one flat price.

**Problem statement.** High-volume Solana memecoin traders can't get a correct tax report from mainstream tools without hours of manual price fixing, and they pay more the more they trade.

**Positioning statement.** For Solana memecoin traders who make thousands of swaps a year, Writeoff is the tax calculator that prices every trade automatically from the trade itself. Unlike Koinly and CoinTracker, it never shows "missing price", treats fees, rent and self-transfers correctly, and charges one flat price however much you trade.

**Unique value proposition.** *No missing prices. No per-trade pricing. Built for the trenches.*

**Segments and ICPs**

| Segment | ICP | Size signal | Priority |
|---|---|---|---|
| UK heavy trader | 5k–30k swaps/yr, 3–10 wallets, mostly Axiom, files Self Assessment, has an HMRC letter or fears one | 34% of sampled active wallets >3k swaps; 18.3% >10k (uwuu.ai sample, indicative only) | Primary (launch 11 Jan) |
| US heavy trader | Same behaviour; files Form 8949 / Schedule D, uses TurboTax or a CPA | Larger market; no 1099-DA for DEX trades | Secondary (launch 15 Mar) |
| Coin launcher | Launches on pump.fun; creator-fee income on top of trading | Small but high-value; complex | Tertiary (supported, flagged for adviser) |
| Accountant | Prepares returns for the above | Influencer/channel | Viewer only in MVP |

**Primary use cases.** (1) File this year's return before the deadline. (2) Answer an HMRC letter about past years. (3) See realised PnL and estimated tax during the year. (4) Hand the accountant a clean pack.

**Competitive landscape**

| | Pricing model | Memecoin pricing | Solana noise handling | UX |
|---|---|---|---|---|
| Koinly / CoinTracker / CoinLedger / Summ / TokenTax | Per transaction | Listing-based; missing prices | Weak (per brief and uwuu.ai review) | Accounting software |
| Awaken | Per transaction | Strong on Solana | Strong | Good |
| Recap (UK) | Flat £219 unlimited | Listing-based [ASSUMPTION] | Unknown | Accounting software |
| Defitax | Flat ~$199 USDC [unverified] | Unknown | Unknown | Unknown |
| **Writeoff** | Flat £29–£99 | From the trade (by construction) | Designed for it | Trading terminal |

**Differentiation to protect:** (1) auto-pricing rate ≥99%, a measured and published number; (2) the audit trail (every figure → lots → Solscan); (3) speed (25k swaps < 2 min); (4) the look (share cards traders post).

**Business objectives (first season, to 15 Apr 2027):** 300 paying users (floor), 1,500 (goal); ~10% free-to-paid conversion; <0.3 tickets per paying user; refunds <3%.

**Revenue.** Plan sales per tax year; upsell to Unlimited for HMRC-letter users (past years); later: B2B embedded/API for terminals, launchpads and bots (P3).

**What Writeoff should become:** the trusted ledger layer for on-chain traders, then an embedded tax widget inside the venues they already use.

**What it must not become:** a general multi-chain portfolio tracker (dilutes accuracy); a tax-advice service (regulatory and liability exposure); a per-transaction biller; a product that holds keys or funds (never custodial); an AI that "decides" tax treatment.

**Key assumptions to validate:** see §2.6.

---

## 4. User personas and experience

### 4.1 Personas

| | **"Deano", UK trencher** (primary) | **"Kai", US trader** (secondary) | **"Mo", coin launcher** (tertiary) | **"Priya", accountant** (viewer) | **Anonymous visitor** |
|---|---|---|---|---|---|
| Description | 27, trades full-time-ish on Axiom, 18k swaps last year over 6 wallets plus 2 bots | 31, day job, trades evenings via Photon and BonkBot, 7k swaps | Launches 2–5 tokens/month on pump.fun, trades too | Small practice, a handful of crypto clients | Came from a share card or X |
| Goals | File by 31 Jan without overpaying; reply to an HMRC letter | Get Form 8949 into TurboTax | Report creator fees correctly | Check figures quickly, trust the method | See their own PnL instantly |
| Frustrations | Koinly "missing price" on everything; £300+ quotes | Per-tx pricing; FIFO vs HIFO confusion | No tool understands creator fees | Clients send chaos; can't audit the tool's maths | Sign-up walls |
| Responsibilities | Owns the return; answers fix-it items | Picks the cost-basis method | Confirms income items | Reviews only | None |
| Permissions | Owner of their workspace | Owner | Owner | Read-only via share link (no account) | Anonymous preview session |
| Key needs | Big trustworthy number; zero fix-its; HMRC SA108 boxes | 8949 CSV, TurboTax import | Income section, adviser flags | Light, printable view; method notes; drill-down | Instant result, no friction |

### 4.2 Roles and permissions

| Action | Anonymous | Owner (signed in) | Accountant link | Internal admin |
|---|---|---|---|---|
| Paste wallets, run preview import | ✓ (≤3 wallets, rate-limited) | ✓ (≤50 wallets) | — | — |
| See dashboard, PnL, estimate, fix-it | ✓ (session only) | ✓ | ✓ (read-only, no fix-it) | Support view only with user consent (§11) |
| Answer fix-it items, link wallets | ✓ (session) | ✓ | — | — |
| Download PDF/CSV report | — | ✓ if plan covers year | ✓ if owner's plan covers year | — |
| Create/revoke accountant link | — | ✓ (Trencher+) | — | — |
| Make share card | — | ✓ (any plan, incl. free) | — | — |
| Pay | — | ✓ | — | Refund only |
| Delete all data | ✓ (session) | ✓ | — | Only on user request, logged |

Teams and organisations are **out of scope** for MVP (P3: accountant multi-client workspace).

### 4.3 Core journey

```mermaid
flowchart LR
  A[Land / share card] --> B[Paste wallet in hero]
  B --> C[Onboarding: more wallets, country, income band]
  C --> D[Suggested linked wallets: confirm]
  D --> E[Import: live counts, 4 steps]
  E --> F[Dashboard: You owe about £X]
  F --> G{Fix-it items?}
  G -- yes --> H[Fix-it queue] --> F
  G -- no --> I[Report preview]
  I --> J{Plan covers year?}
  J -- no --> K[Sign in + checkout] --> I
  J -- yes --> L[Download PDF/CSV · accountant link]
  L --> M[Share card → referral]
  M -.-> A
```

### 4.4 Flow details

**Entry points.** Landing hero box · share card referral link (`/r/:code`) · direct sign-in · accountant link (`/a/:token`, viewer only).

**Onboarding (UI-ONB).**
1. Wallets textarea (one per line, accepts commas and spaces; validates base58 32–44 chars; dedupes; shows a count). Or "Sign in with wallet" adds the connected wallet.
2. Country: UK / US (US disabled with "Coming 15 March" until US launch; US users can join a waitlist).
3. Optional: income band (UK) or filing status and bracket (US) for the estimate. "Skip, show me a range" is allowed.
4. Linked-wallet suggestions run in parallel with import step 1. Shown as *"We found 4 wallets that look like yours"*, with evidence chips ("funded this wallet 12 times", "received 340 SOL from it"). One click to confirm each, or confirm all.

**Import (UI-IMP).** Full screen. A per-wallet progress bar. A four-step indicator (Fetching → Reading trades → Pricing → Calculating). Live counters for swaps, tokens and fees (count up). Survives a page reload (job state is server-side). On completion, totals tick into place and the dashboard routes in.

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Next.js API
  participant Q as Job queue (pg-boss)
  participant W as Worker
  participant H as Helius
  participant DB as Postgres
  participant S as Object storage
  U->>API: POST /api/imports {wallets}
  API->>DB: create import_job (queued)
  API->>Q: enqueue fetch per wallet
  API-->>U: 202 {jobId}
  U->>DB: subscribe import_job:jobId (Realtime)
  W->>H: getTransactionsForAddress (paged, parallel)
  W->>S: put raw pages (gzip)
  W->>DB: progress counters
  W->>DB: balance deltas → events (classify)
  W->>DB: price events (SOL/USD × FX)
  W->>DB: calc run (UK/US engine) → disposals, matches
  W->>DB: import_job = done
  DB-->>U: progress + done events
```

**Fix-it (UI-FIX).** One item at a time or a list. Each item has a one-line explanation, evidence (amounts, counterparty, Solscan link), 2–4 one-click answers, and an "I'm not sure" option that applies the safe default and leaves a note in the report. The counter reads "3 things left". Answering triggers an incremental recalculation (target < 5 s). Questions are shown in groups (possible missing wallets, SOL out, SOL in, tokens out, tokens in, couldn't read), biggest first, with size and token filters and one answer for many ticked questions. Unread transactions offer answers built from what moved: "I bought X" for each token that arrived when only SOL/stablecoins went out, "I sold X" for each that left when only SOL/stablecoins came in, and "Leave it out of my figures" (the default, which records nothing). An explained transaction is recalculated as that buy or sell, priced from its SOL or stablecoin leg; other tokens in it are side legs.

**Item types (MVP):** unknown inbound SOL/token transfer (G-01) · outbound to unknown address (G-02) · possible own wallet · token-to-token swap with no price · unsupported DeFi interaction (G-16) · possible creator fee needing confirmation · large unexplained balance mismatch (reconciliation failure).

**Report (UI-REP).** Preview is always visible (blurred figures past the summary on Free). Download needs a plan covering that year.

**Error scenarios (selected).**

| Scenario | Behaviour |
|---|---|
| Invalid address pasted | Inline per-line error; other lines proceed |
| Wallet with 0 transactions | Row shows "No activity found"; not counted |
| Helius rate-limit or outage | Automatic retry with backoff; after 3 min of failure, show "Our data provider is slow, we'll keep going and email you" (if email given) |
| Import exceeds 10 min | Continue in the background; user can leave; notify on completion |
| Reconciliation mismatch (computed balance ≠ on-chain balance) | Fix-it item, non-blocking; report notes it |
| Payment succeeded, webhook delayed | Show "Confirming payment…" and poll; entitlement granted on webhook or Solana Pay confirmation |
| Accountant link revoked or expired | Neutral page: "This link is no longer active" |

**Empty states.** No wallets: hero box. No trades in year: "No trades in 2025/26. Switch year?". Zero fix-its: "Nothing needs you. Your report's ready." (a success state, celebrated quietly).

**Exit points.** Report downloaded · accountant link sent · share card posted · data deleted.

---

## 5. Product Requirements Document

### 5.1 Overview

**Description.** Web app that imports Solana wallet histories, classifies and prices every trade, and produces UK (MVP) and US (15 Mar) capital gains reports with a full audit trail.

**Goals.** See §0 and §3 objectives. Product-level KPIs: auto-priced ≥99%; 25k swaps < 2 min; adviser sign-off; <0.3 tickets per payer; refunds <3%.

**Non-goals (MVP).** Other chains · CEX CSV import · perps · LP/staking/lending calculations · tax filing on the user's behalf · tax advice · mobile app · teams · AU/CA/DE · embedded API.

**Scope.** UK full; US engine and exports by 15 Mar; Solana only.

### 5.2 Functional requirements

Format: **ID · Name** (Priority). Each block lists description, inputs → outputs, rules, edge cases, errors and acceptance criteria (AC). Dependencies use IDs.

#### Ingestion

**ING-001 · Wallet input and validation** (P0)
- Accept 1–50 addresses (3 anonymous). Base58 decode to 32 bytes. Reject program and token-mint addresses with a hint. Dedupe.
- Output: `wallets` rows (owned=true, source=pasted|siws).
- AC: pasting 10 mixed-valid lines shows per-line status in <100 ms; duplicates collapse; a mint address is rejected with "That's a token address, not a wallet".

**ING-002 · Full-history fetch via Helius** (P0) · deps ING-001
- `getTransactionsForAddress`, full transactions, paginated 1,000 at a time, from genesis of the wallet. Wallets fetched in parallel within the plan's rate limit (Developer: 50 RPS, shared across all jobs via a token bucket).
- Raw pages are gzipped to object storage (`raw/{wallet}/{slot_from}-{slot_to}.json.gz`). Each signature is recorded in `transactions` (dedupe across wallets: one tx touching two user wallets is stored once).
- Incremental re-import: fetch only after the last stored slot.
- Rules: include failed transactions (fee only). Commitment `finalized`.
- Edge cases: wallet >200k transactions (bots) → warn "This looks like a bot wallet, import may take ~N min". Program-owned PDAs pasted by mistake.
- Errors: 429 → backoff (exp, jitter, max 60 s); 5xx → retry 5×; persistent → job `stalled` + alert.
- AC: 25k-swap wallet (~40k tx incl. failed) fetched in ≤45 s on Developer plan; re-import of an unchanged wallet makes ≤1 call; killing the worker mid-import resumes without duplicates.

**ING-003 · Live progress** (P0) · deps ING-002
- `import_jobs` row with per-wallet counters (tx fetched, swaps found, tokens, fees) and `stage` ∈ {fetching, reading, pricing, calculating, done, failed}. Pushed via Supabase Realtime; client falls back to polling every 2 s.
- AC: counters update at least every 1 s while work progresses; reload restores the exact view.

#### Engine: classification

**ENG-001 · Balance-delta extraction** (P0)
- For each transaction: compute per-(owner, mint) deltas from `meta.preBalances/postBalances` (lamports) and `meta.preTokenBalances/postTokenBalances`, restricted to accounts whose **owner is a user wallet** (system accounts plus token accounts owned by user wallets).
- wSOL token accounts count as SOL. Lamports held in user-owned token accounts count as the user's "rent deposits" (sub-ledger), not lost SOL.
- Output: `balance_deltas(tx, wallet, mint, delta_raw, decimals)`.
- AC: for any tx, Σ deltas over all accounts reconciles with the chain (sum of lamport changes = −fee); unit-tested over the fixture corpus (§12).

**ENG-002 · Fee decomposition** (P0)
- Network base fee and priority fee from `meta.fee` (base = 5,000 lamports × signatures; priority = remainder). Cross-check: version 1 transactions carry `message.transactionConfig.priorityFee`; legacy/v0 use compute-budget instructions. Fee payer is the user's wallet.
- Jito tips: SOL transfers to the published Jito tip accounts (registry, data not code).
- Platform fees: SOL/token transfers to registered venue fee accounts (Axiom, Photon, GMGN, BonkBot, Trojan, pump.fun protocol fee…) → `venue_registry` table, maintained as data. Unregistered fee-like small outflows in a swap tx to a non-pool address → `platform_fee_unattributed`.
- AC: on the fixture corpus, every fee component is assigned; Σ components + trade legs + rent = total SOL delta (exact, in lamports).

**ENG-003 · Rent handling** (P0)
- Token-account creation moves ~0.00203928 SOL from wallet to the new user-owned token account. Record it as `rent_deposit` (non-taxable move). On close, the refund is `rent_refund` (non-taxable). Rent paid for accounts *not* owned by the user (e.g. bot-created accounts the user doesn't own) is a cost of the trade.
- AC: a buy-then-close sequence produces zero gain from rent; dust left after rent reclaim is classified correctly.

**ENG-004 · Event classification** (P0) · deps ENG-001–003
- After removing fees and rent, net legs per tx are classified:
  - **buy**: SOL/USDC out, one token in · **sell**: token out, SOL/USDC in · **swap_token_token**: token out, token in, no quote leg · **transfer_in / transfer_out**: single leg, counterparty outside the user set · **self_transfer**: both sides inside the user set · **failed**: `meta.err` ≠ null (fee only) · **creator_fee_income**: SOL in from a registered creator-fee vault/claim instruction · **airdrop / spam**: token in with no consideration (spam rules ENG-007) · **unsupported_defi**: LP/stake/lend program interactions (registry) · **unknown**: anything else → fix-it.
  - **Routing leftovers (classifier 0.3.0):** when more than one token moves, a token leg the user gained or lost less than 1% of, while far more of it moved through the transaction, is a side leg rather than a second asset (aggregator routes leave slivers of the intermediate token). Received leftovers are acquired at £0 cost; given-up leftovers are disposed of for £0. On stored data this turned 466 of 476 unread transactions into ordinary buys (and 6 into sells).
- Venue label from program IDs (registry) for display only; classification never depends on venue.
- AC: ≥99% of swap txs in the validation set auto-classified (A-01); every tx has exactly one primary class; the classification for a fixture never changes without a fixture update (snapshot test).

**ENG-005 · Wallet linking suggestions** (P1) · deps ING-002
- Candidates: addresses that funded a user wallet ≥N times or ≥X SOL; that received funds and later sent back; that share a funding parent; plus reuse of the existing bundle-checker side-wallet heuristics (port as a package; [TBD] owner to provide code).
- Output: suggestions with score and evidence; user confirms → wallet added (owned=true) and imported; rejected suggestions remembered.
- AC: confirming a suggestion re-classifies affected transfers as self-transfers within one recalculation.

**ENG-006 · Self-transfer handling** (P0)
- Transfers between owned wallets are non-disposals in both jurisdictions. UK: the pool is per person, so nothing moves. US: lots move wallet to wallet with original basis and dates (per-wallet tracking).
- AC: moving 100 tokens between two owned wallets creates no disposal and changes no UK pool cost.

**ENG-007 · Spam handling** (P0)
- Hide incoming tokens with zero consideration that match spam rules (no liquidity/price evidence, mass-airdropped mints, known-scam registry, dust below threshold). Rows are hidden, never deleted; "Show hidden" toggle; the audit trail keeps them. User can unhide.
- If the user later *sells* a hidden token, it's automatically unhidden and treated normally (prevents "spam tagging deleted a real sale").
- AC: hidden tokens never appear in totals unless disposed; disposal of a previously hidden token appears in the report.

#### Engine: pricing

**PRC-001 · Trade-side pricing** (P0)
- Value of the token leg = quote leg (SOL or USDC, gross of fees, excluding fees/tips/rent) × quote/USD at block time × USD/GBP (UK) or ×1 (US).
- SOL/USD: minute close from the shared cache (PRC-002), at the minute containing `block_time`.
- USDC/USD treated as 1.00 [ASSUMPTION; ADR-009 alternative: USDC/USD market].
- AC: a pump.fun buy of 1.5 SOL at a minute with SOL/USD 180.00 and GBP/USD 1.25 values the tokens at £216.00 cost before fees.

**PRC-002 · Shared price cache** (P0)
- `price_sol_usd_minute` from genesis of the earliest user activity (backfill 2020-03 onward on demand, cached forever); `fx_rates_daily` (Bank of England USD/GBP, daily only; weekends and holidays use the previous business day). Provider per ADR-009.
- AC: cache hit rate >99% after warm-up; missing minute → nearest earlier minute within 5 min, else fail loudly into an ops alert (never a silent zero).

**PRC-003 · Token-to-token pricing** (P1)
- If no SOL/USDC leg: use the CoinGecko historical price of either side (prefer the more liquid side); else infer via the same token's nearest SOL-priced trade within ±10 min in the user's own history; else fix-it ("Enter what this was worth").
- AC: Jupiter routes that net to token→token resolve automatically in ≥90% of fixture cases.

**PRC-004 · Holdings valuation** (P1)
- Current value of open positions (for the dashboard and rugged detection) from the last trade price or a market API (DexScreener/Birdeye, [APPROVAL] provider). Display only; never used in a tax figure except FEAT-RUG.

#### Engine: tax

**TAX-UK-001 · UK matching** (P0) · [ADVISER]
- Per person, per token (by mint): order disposals chronologically on UK calendar days; match (1) same-day acquisitions (all same-day acquisitions and disposals aggregated per CRYPTO22200), (2) acquisitions in the next 30 days, FIFO by date, (3) Section 104 pool at average cost.
- Allowable costs: acquisition consideration + incidental costs (platform fee, network/priority fee, Jito tip apportioned to the trade) [ADVISER confirms each fee type].
- Output: `disposals` with `matches[]` (rule, quantity, cost, source acquisition or pool snapshot), gain or loss, and a one-line rule explanation.
- AC: reproduces HMRC worked examples CRYPTO22251–22257 to the penny; property tests (§12.3) hold.

**TAX-UK-002 · SOL pool and other quote-asset pools** (P0) · [ADVISER] (see G-19: the same treatment applies to USDC/USDT/USD1 when they're the paying side)
- SOL is a cryptoasset with its own pool. Each buy of a token with SOL = disposal of that SOL at market value (same GBP value as the token's cost). Each sell for SOL = acquisition of SOL at that value. Fees paid in SOL are disposals of SOL too [ADVISER: de minimis treatment of fees as disposals vs allowable cost only; both computed, method selectable by config, default per adviser].
- Same-day/30-day rules apply to SOL as well (heavy traders will have massive same-day matching).
- AC: a round trip (SOL → token → SOL) within a day yields token gain + SOL same-day match consistent with hand calculation in the test pack.

**TAX-UK-003 · Tax estimate** (P0)
- Total gains − losses − brought-forward losses (user-entered) − AEA (£3,000 for 2025/26) → taxable gain. Apply 18%/24% by remaining basic-rate band from the income band (G-04), or show a range.
- Rates and allowances in a dated `tax_parameters` table (not code constants).
- AC: matches GOV.UK examples for given inputs; parameter change requires no deploy.

**TAX-UK-004 · SA108 mapping** (P0) · [ADVISER]
- Map to SA108 cryptoasset boxes for 2025/26 [TBD: exact box numbers from the 2025/26 SA108 form, to verify against the published form]: number of disposals, disposal proceeds, allowable costs, gains before losses, losses.
- AC: summary page shows each box with the value and a "how we got this" link.

**TAX-US-001 · US lot engine** (P0 for US launch)
- Per wallet (G-§2.2, Rev. Proc. 2024-28): FIFO (default), HIFO, or Specific ID (user picks lots; MVP supports "Specific ID = HIFO/LIFO standing order" [APPROVAL]) chosen per year. Short vs long term (>1 year). Wash sale: not applied (not law, §2.2); feature flag ready.
- AC: golden tests vs hand-computed cases; switching method recalculates in <10 s for 25k swaps.

**TAX-US-002 · Form 8949 / Schedule D / TurboTax export** (P0 for US launch)
- 8949 Part I/II with box C/F (no 1099-DA), Schedule D totals, and a TurboTax-compatible CSV [TBD: confirm the current TurboTax crypto CSV spec at build time].

**TAX-INC-001 · Creator fee income** (P1) · [ADVISER]
- Detect claims from registered creator-fee sources (pump.fun creator vault, PumpSwap creator fees, other launchpads as data). Value at receipt. A separate "Income, flagged for your adviser" section; not included in the CGT estimate by default.

**FEAT-RUG · Rugged/dead token loss claims** (P2) · **[APPROVAL] proposed, not approved**
- Detect held tokens with no trade or liquidity for ≥30 days or price ≤1% of pool average cost. Show "Potential tax saving: ~£X if you claim these as worthless".
- UK: generate a negligible value claim schedule per token covering the **whole pool** (CRYPTO22500); the claimant must still hold the tokens; deemed disposal and reacquisition at negligible value; user picks the claim date (within the TCGA s24(2) window [ADVISER]).
- US: worthless-asset / abandonment treatment [ADVISER/CPA]; alternative is selling for dust.
- Designed so no rework is needed: engine supports a `deemed_disposal` event type from day one (ENG-004 enum), and the UI fix-it pattern is reused.

#### Accounts, payments and growth

**AUTH-001 · Sign in with Solana** (P0) — SIWS via Wallet Standard `signIn`; fallback `signMessage`; server-generated nonce; session cookie. See §6.4.
**AUTH-002 · Optional email** (P1) — magic link to add email (receipts, import-done notices, account recovery for multi-wallet users).
**AUTH-003 · Anonymous preview session** (P0) — Supabase anonymous sign-in (httpOnly session cookie); data carries over when the user signs in (identity linking, ADR-007); purged after 30 days inactive.

**PAY-001 · Plan auto-selection** (P0) — swaps in the chosen tax year (D-13 definition) → cheapest plan that covers it; user can pick a higher one. Currency by country (GBP UK, USD US).
**PAY-002 · Stripe Checkout** (P0) — one-off payment per (user, tax year, plan); Stripe Tax enabled; webhook `checkout.session.completed` → `entitlements`. Upgrades charge the difference (D-14), minus any credits.
**PAY-003 · Solana Pay** (P1, **last in build order, may slip**) — transfer request (USDC-SPL or SOL) with a unique `reference` key; SOL amount quoted from SOL/USD, valid 10 min; server verifies via `findReference` + `validateTransfer` (recipient, amount, mint, reference) at `finalized`; idempotent entitlement grant.
**PAY-004 · Refunds** (P1) — admin-initiated via Stripe; crypto refunds manual; entitlement revoked; policy text [APPROVAL].

**GRW-001 · Share cards** (P1) — two templates, 1200×675 PNG: *PnL card* (realised PnL, win rate, top token, tax year) and *"Tax season survived"* (report done, swaps count, "priced automatically: 100%"). Never shows wallet addresses unless toggled on; amounts can be shown as % only. Embedded referral URL and QR. Generated server-side (Satori/`@vercel/og`).
**GRW-002 · Referrals** (P1) — `/r/:code` sets a 60-day first-touch cookie; attribution on first paid purchase. Reward (D-23): 20% off the friend's first purchase (Stripe coupon / Solana Pay price adjustment); referrer receives credit = 20% of the friend's net payment, written to `account_credits` once the friend's payment is final (after the refund window, or immediately with clawback on refund). Credit is applied automatically at the referrer's next checkout, converted at the BoE daily rate if the currencies differ, and never cashed out. Self-referral blocked (same user, same wallet set, same payment fingerprint).
**GRW-003 · Comparison strip** (P1) — §2.3 rule.

#### Reports and sharing

**REP-001 · PDF report** (P0) — light theme; cover summary (SA108 or 8949/Sched D totals), method notes (each rule in one line), per-token schedule, disposals list (paginated; full detail in CSV), fix-it decisions appendix, "not tax advice" and adviser-review notice, data snapshot ID and engine version. Readable in black and white.
**REP-002 · CSV exports** (P0) — disposals (with match details), all events, income, HMRC-friendly summary; US 8949 CSV.
**REP-003 · Accountant share link** (P1, Trencher+) — read-only, per tax year, unguessable token (≥128-bit), optional expiry (default 30 days), revocable, view logged; light theme; drill-down allowed, no edits; no wallet addresses hidden (accountant needs them).
**REP-004 · Report snapshots** (P0) — generating a report freezes `calc_run_id`, engine version, parameters and fix-it answers; re-generation creates a new version; old versions downloadable.

#### Screens and settings

**UI-LND** landing · **UI-ONB** onboarding · **UI-IMP** import · **UI-DSH** dashboard · **UI-TRD** trades table · **UI-TOK** token page (P1) · **UI-FIX** fix-it queue · **UI-REP** report · **UI-CHK** checkout · **UI-SET** settings (P0: wallets/labels, country, currency, income band, brought-forward losses, US method, data deletion). Specs in §9.3.

**SET-DEL-001 · Data deletion** (P0) — deletes all user rows and raw objects (raw tx pages are shared across users when the same wallet is imported by two people: delete the user's *link* only; garbage-collect unreferenced raw pages nightly). Confirmation by typing "delete". Payments records retained for statutory accounting periods (UK: 6 years) in a minimal form, unlinked from wallet data.

### 5.3 User stories (selected, with measurable AC)

| ID | Story | Acceptance criteria |
|---|---|---|
| US-01 | As a UK trader, I want to paste my wallets and see what I owe, so that I know my exposure before paying anything. | From landing to first "You owe about £X" in ≤3 min for a 25k-swap wallet; no sign-in required. |
| US-02 | As a trader, I want transfers between my own wallets ignored, so that they aren't taxed as sales. | After confirming a linked wallet, 0 disposals are generated from transfers between owned wallets (test). |
| US-03 | As a trader, I want every pump.fun trade priced automatically, so that I don't fix prices by hand. | ≥99% of swaps priced with no input across the validation set; remaining items appear in fix-it with one-click answers. |
| US-04 | As a trader, I want to click any figure and see the trades behind it, so that I can trust and defend it. | Every report figure is a link to a filtered list of disposals → matches → Solscan; 100% coverage checked by an e2e test. |
| US-05 | As a trader with an HMRC letter, I want reports for past years, so that I can reply. | Unlimited plan unlocks all years ≤ purchased year; reports render for each. |
| US-06 | As an accountant, I want a clean read-only view, so that I can review without an account. | Link opens a light-theme view in <2 s; no write actions are exposed; view is logged. |
| US-07 | As a trader, I want to post my PnL, so that I can flex (and the product spreads). | A card generates in <3 s, 1200×675, contains a working referral link, and shows no address by default. |
| US-08 | As a US trader, I want a Form 8949 CSV I can import into TurboTax, so that I can file myself. | The CSV imports into the current TurboTax with no manual edits (verified in closed test, US). |
| US-09 | As a user, I want to delete everything, so that my trading data isn't kept. | Deletion completes in <1 min; subsequent reads return 404; audit log records it. |

### 5.4 Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-PERF-1 | Performance | 25k swaps imported, priced and calculated in <120 s p90 (Developer Helius plan). |
| NFR-PERF-2 | Performance | Dashboard first contentful paint <1.5 s on 4G after login; trades table scrolls 100k rows at 60 fps (virtualised). |
| NFR-PERF-3 | Performance | Fix-it answer → updated totals <5 s p90. |
| NFR-SCALE-1 | Scalability | 200 concurrent imports in the last week of January without degrading p90 beyond 2×; worker horizontally scalable; global Helius rate limiter. |
| NFR-AVAIL-1 | Availability | 99.5% monthly for the web app; 99.9% target 20–31 Jan; status page. |
| NFR-REL-1 | Reliability | Imports are idempotent and resumable; calculations deterministic (same inputs + engine version → identical outputs, byte-for-byte). |
| NFR-A11Y-1 | Accessibility | WCAG 2.2 AA; visible focus; colour never the only signal (±, labels); PDF legible in greyscale; keyboard-complete fix-it. |
| NFR-SEC-1 | Security | §11 controls in place before the closed test. |
| NFR-PRIV-1 | Privacy | UK GDPR; data stored in the UK/EU region; minimal PII (email optional); no wallet addresses in analytics. |
| NFR-MAINT-1 | Maintainability | Engine is a pure package with ≥90% branch coverage; registries (venues, fee accounts, spam) are data, editable without a deploy. |
| NFR-COMPAT-1 | Compatibility | Latest 2 versions of Chrome, Safari, Firefox, Edge; iOS Safari 17+; Phantom, Solflare, Backpack wallets. |
| NFR-I18N-1 | i18n | en-GB and en-US copy variants, currency, date formats, tax-year conventions (6 Apr–5 Apr vs calendar). No other languages. |
| NFR-NUM-1 | Numerics | No floating point in money or quantities: raw integer base units (bigint) for chain amounts; decimal (≥28 significant digits) for fiat; rounding only at presentation and at defined report points (HMRC: whole pounds on the return). |

### 5.5 Prioritisation

| Priority | Items |
|---|---|
| **P0** (product doesn't function without it) | ING-001–003, ENG-001–004, ENG-006–007, PRC-001–002, TAX-UK-001–004, AUTH-001, AUTH-003, PAY-001–002, REP-001, REP-002, REP-004, SET-DEL-001, UI-LND/ONB/IMP/DSH/TRD/FIX/REP/CHK/SET. US: TAX-US-001–002 (P0 for the 15 Mar launch) |
| **P1** (essential for a strong first release) | ENG-005 linking suggestions, PRC-003 token-token, PRC-004, TAX-INC-001, AUTH-002, PAY-003 Solana Pay (may slip), PAY-004, GRW-001–003, REP-003, UI-TOK |
| **P2** | FEAT-RUG (on approval), CEX deposit-address registry, tax-loss alerts, saved filters, multi-year comparison |
| **P3** | CEX CSV imports, other chains, AU/CA/DE, embedded API/widget, accountant multi-client workspace, mobile app |

**Smallest viable product** (if the schedule collapses): paste wallets → import → UK engine → dashboard → fix-it → PDF/CSV → Stripe. Everything else can follow within days of launch. This is the "lifeboat scope" referenced in §15.

---

## 6. System architecture and technical decisions

### 6.1 Overview

```mermaid
flowchart TB
  subgraph Client
    B[Browser: Next.js app<br/>Wallet Standard / SIWS]
  end
  subgraph Vercel["Vercel (lhr1)"]
    W[Next.js App Router<br/>RSC pages + route handlers]
    OG[Share-card renderer<br/>@vercel/og]
  end
  subgraph Supabase["Supabase (London, eu-west-2)"]
    PG[(Postgres<br/>app data + pg-boss queue)]
    RT[Realtime]
    AU[Auth: Web3 SIWS,<br/>anonymous, email]
    ST[(Storage: raw tx pages,<br/>PDF/CSV, cards)]
  end
  subgraph Worker["Worker (Fly.io lhr, Node 22)"]
    WK[Import · classify · price · calculate · render PDF]
  end
  H[Helius RPC<br/>getTransactionsForAddress]
  PX[Price sources<br/>Coinbase/Binance 1m, BoE FX, CoinGecko]
  SP[Stripe + Stripe Tax]
  SOL[Solana RPC<br/>Solana Pay verification]
  B <--> W
  B <-.realtime.-> RT
  W <--> AU
  W <--> PG
  W -->|enqueue| PG
  WK <-->|poll jobs| PG
  WK --> ST
  WK --> H
  WK --> PX
  W <--> SP
  SP -->|webhook| W
  W --> SOL
  W --> OG
```

The **engine is a pure TypeScript package** (`packages/engine`) with no I/O. The worker feeds it inputs (transactions, prices, registries, user answers) and persists outputs. The same package runs in tests, the CLI and the worker.

### 6.2 Frontend

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router), TypeScript strict** | Founder preference; RSC for fast dashboards; route handlers for the API; Vercel-native share cards. |
| Rendering | Marketing pages static (SSG); app pages server-rendered shell + client data islands; accountant view SSR | Fast first paint; app data is per-user and live. |
| Styling | **Tailwind CSS v4** with CSS-variable tokens (§9.4) | Tokens map directly to code; no runtime CSS-in-JS. |
| Components | Own component library on **Radix primitives** (dialog, popover, tabs, tooltip). No off-the-shelf themed kit. | Accessibility for free; the look stays ours. |
| Tables | **TanStack Table + TanStack Virtual** | 100k-row virtualised tables, grouping, column filters. |
| Charts | **TradingView Lightweight Charts** for cumulative PnL; small inline SVG sparklines hand-rolled | Canvas, fast on 25k points; looks native to traders. |
| Server state | **TanStack Query** | Caching, background refresh after fix-it answers. |
| URL state | **nuqs** (tax year, wallet filter, table filters/sort in the URL) | Shareable, reload-safe, back-button-correct (owner's "never break flows" rule). |
| Client state | React state; no global store unless needed | Avoid unnecessary dependencies. |
| Forms | React Hook Form + **Zod** (schemas shared with the API) | One validation source. |
| Wallets | `@solana/wallet-adapter` (Wallet Standard, `signIn` feature) | SIWS support and fallback. |
| Motion | CSS transitions; Motion (Framer) only for number tick and import counters | 150–200 ms, no bounce (§9.6). |

### 6.3 Backend

- **API:** Next.js route handlers under `/api/*` (REST + JSON, Zod-validated). Server Actions only for simple form posts inside the app (settings), never for webhooks.
- **Business logic organisation:**
  - `packages/engine`: classification, pricing application, UK/US engines, invariants. Pure.
  - `packages/chain`: Helius client, rate limiter, raw-page storage, tx normalisation.
  - `packages/db`: schema, migrations, typed queries.
  - `packages/shared`: Zod schemas, types, money/number utils, tax-year helpers.
  - `apps/worker`: job handlers composing the packages.
  - `apps/web`: UI and API.
- **Background jobs:** **pg-boss** queue in Supabase Postgres. Jobs: `import.fetch_wallet`, `import.classify`, `import.price`, `calc.run`, `report.render`, `prices.backfill`, `linking.suggest`, `gc.raw_pages`, `solanapay.watch`. Each is idempotent with a deterministic job key.
- **Realtime:** Supabase Realtime on `import_jobs` (RLS-protected). Fallback polling.
- **Global Helius limiter:** token bucket in Postgres (advisory lock) or Redis, shared by all worker instances, sized to the plan's RPS.

### 6.4 Authentication and authorisation

| Concern | Decision |
|---|---|
| Provider | **Supabase Auth**: Web3 "Sign in with Solana" (SIWS message, nonce, domain binding), **anonymous sign-ins** for the preview, email magic link as optional second identity. [VERIFY] current Supabase Web3 auth API at build time; fallback is a custom SIWS verifier (tweetnacl ed25519) issuing a Supabase-compatible JWT. |
| Sessions | Supabase session in httpOnly, Secure, SameSite=Lax cookies via `@supabase/ssr`; 1 h access token, rotating refresh token. |
| Anonymous → account | Anonymous user's data is kept when they sign in (identity linking), so no copy step. |
| Authorisation | Postgres **RLS** on every user-scoped table: `user_id = auth.uid()`. Shared public-chain tables (`transactions`, `tokens`, prices, registries) are read-only for `authenticated`, written by the worker's service role only. |
| Roles | `anon-session`, `owner`, `accountant-link` (token-scoped server route, no Supabase session), `admin` (separate role, MFA, IP-allowlisted dashboard; P1). |
| Orgs/teams | None in MVP. |
| Recovery | Wallet sign-in can't be "recovered"; adding email lets a user sign in by magic link and re-link a new wallet. Message shown at onboarding: "Add an email so you don't get locked out." |
| Security | Nonce single-use, 5-min TTL; SIWS `domain` and `uri` checked; rate-limit sign-in; never request transaction signing for auth. |

### 6.5 Infrastructure

| Concern | Choice |
|---|---|
| Web hosting | Vercel (functions region `lhr1`), preview deployments per PR |
| Worker | **Fly.io** Machines, region `lhr` (same region as Supabase London to avoid cross-region round trips during imports), 2× shared-cpu-4x / 4 GB at launch, autoscale on queue depth |
| Database | Supabase Postgres (London), Pro plan, PITR enabled |
| Object storage | Supabase Storage, private buckets: `raw-tx`, `reports`, `share-cards` (public-read via signed or CDN URL for cards only) |
| CDN | Vercel Edge for app/static; Supabase CDN for public share-card images |
| Environments | `local` (Supabase CLI + Docker), `staging`, `production`: separate Supabase projects, Stripe test vs live, Helius keys per env |
| Secrets | Vercel env vars and Fly secrets; never in repo; `.env.example` lists names only |
| Logging | Structured JSON (pino) from worker and API → Better Stack (or Axiom) [APPROVAL]; request IDs propagate to jobs |
| Monitoring | Sentry (web + worker), uptime checks, queue-depth and Helius-error dashboards, status page |
| Email | Resend (magic links, import-done, receipts) |
| Rate limiting | Upstash Redis via Vercel Marketplace (`@upstash/ratelimit`) |

### 6.6 Third-party integrations

| Integration | Purpose | Data exchanged | Auth | Failure scenarios | Alternatives |
|---|---|---|---|---|---|
| **Helius** | Transaction history | Wallet address out; full tx JSON in | API key (server only) | 429/5xx, outage, method change, credit exhaustion | Triton/QuickNode RPC with `getSignaturesForAddress`+`getTransaction` (slower, costlier); our raw store limits re-fetch |
| **SOL/USD 1-min** (ADR-009) | Pricing | Coinbase SOL-USD candles (primary); Binance SOLUSDT candles (fallback) | None | Gaps, API limits, pre-listing history | Each falls back to the other; a gap of more than 5 min raises an ops alert |
| **Bank of England** (USD/GBP daily) | FX | Public series | None | Late publication (use previous business day) | ECB reference rates; HMRC monthly rates |
| **CoinGecko** | Token-token fallback, token metadata | Mint/ids, timestamps | Pro API key | Unlisted token (expected); rate limit | Birdeye, DexScreener |
| **Stripe** (+Tax) | Card payments, tax calc, refunds | Amount, plan, email (optional), country | Secret key; webhook signing secret | Webhook delay or duplicates (idempotent handler) | Paddle (merchant of record, handles VAT; consider if VAT burden is too high) [APPROVAL] |
| **Solana Pay** | USDC/SOL payments | Payment URL; reference pubkey; tx signature | None (on-chain verification) | Underpayment, wrong mint, late confirmation, quote expiry | Manual review queue |
| **Supabase** | DB, Auth, Storage, Realtime | All app data | Service role (worker), anon key + JWT (web) | Regional outage | PITR restore; documented DR |
| **Solscan** | Deep links only | Signature in URL | None | Site down (links only) | Solana Explorer link as secondary |
| **Resend** | Email | Email address, content | API key | Bounce | Postmark |
| **Sentry, PostHog (EU)** | Errors, product analytics | Pseudonymous IDs, no addresses | Keys | — | — |
| **Bundle-checker side-wallet code** (internal) | Linking heuristics | — | — | Not yet provided | Build heuristics fresh (ENG-005) [TBD] |

### 6.7 Cost model (per heavy user, 25k swaps)

**2 Dec 2026 recheck and plan change (founder decision):** Helius pricing unchanged (10 credits per 100 full transactions; Developer $49/mo for 10M credits). At ~2.4 transactions per swap, 10,000 swaps ≈ 2,400 credits ≈ $0.012 and 50,000 swaps ≈ $0.06 at overage rates; the $49 plan's credits cover ~4,000 imports of 10,000 swaps a month. Card fees, not data, are the largest per-sale cost. Plan limits are therefore a pricing choice: **Standard £29 up to 10,000 swaps, Trencher £59 up to 50,000, Unlimited £99** (was 3,000 / 25,000).

[ESTIMATE] A 25k-swap trader ≈ 60k transactions including failed ones (18%), transfers, account closes and bot noise. Full fetch = 60,000 / 100 × 10 = **6,000 credits ≈ $0.03** at overage rates. Raw storage ≈ 60k × ~1.2 KB gzipped ≈ **72 MB ≈ $0.002/month**. Postgres ≈ 60k events × ~1 KB with indexes ≈ 60 MB. Total data cost is far below $1. Watch-items: bots with 500k+ transactions and repeated full re-imports, so re-imports are always incremental.

**Verified 26 Nov:** `filters.tokenAccounts: "balanceChanged"` returns transactions that reference the wallet *or* change the balance of a token account it owns, so incoming SPL transfers are included in one query. Requests must set `maxSupportedTransactionVersion: 1` (version 1 transactions are live; without it Helius returns error -32015) and `transactionDetails: "full"`. Pagination uses `paginationToken` (`slot:position`); `sortOrder: "asc"` gives chronological replay. A sample of 200 real transactions matched the engine's input shape: balance arrays align with static + loaded keys, and lamports are conserved (Σ deltas = −fee) in all 200.

### 6.8 Architecture Decision Records

Status: **Approved** = decided by the founder (in the brief or later decisions) · **Recommended** = adopt unless the founder objects · **[APPROVAL]** = needs a decision.

| ADR | Decision | Context | Alternatives | Reasoning / trade-offs | Status |
|---|---|---|---|---|---|
| ADR-001 | Balance-change engine, no per-DEX parsers | Many venues, frequent program upgrades | Per-protocol decoders (Awaken-style); Helius enhanced tx types | Venue-agnostic, robust to new venues; trade-off: venue/fee attribution needs a small data registry; complex DeFi (LP) not covered | Approved |
| ADR-002 | Next.js + TypeScript on Vercel | Solo builder; founder preference | Remix, SvelteKit | Familiar, agent-friendly, OG images built in | Approved |
| ADR-003 | Worker in **Node/TypeScript**, not Rust | Brief allows either | Rust worker | Shared types/engine with the web app; one language for a solo dev; 25k swaps is small compute. Revisit only if profiling shows the engine >20 s | Recommended |
| ADR-004 | **pg-boss** queue in Postgres | Need durable jobs; already on Supabase | BullMQ + Redis; Inngest/Trigger.dev; Vercel Queues/Workflow | No extra infra; transactional enqueue; good enough for hundreds of concurrent jobs. Trade-off: Postgres load (separate schema, monitor) | Recommended |
| ADR-004a | **Revised 26 Nov:** the queue is the `import_jobs` table itself, claimed with `FOR UPDATE SKIP LOCKED` | Only one job type (import/refresh/recalculate) | pg-boss | No new dependency; incremental fetch makes every recalculation an import job (~1 Helius call per wallet); safe with many workers | Approved recommendation |
| ADR-005 | Postgres on Supabase (London) | Brief; UK data residency | Neon, RDS | Auth + Storage + Realtime + RLS in one; London region | Approved |
| ADR-006 | **Store raw transactions** (gzipped JSON in object storage) and re-fetch only incrementally | Brief open question | Re-fetch on demand | Storage cost is negligible (§6.7); enables deterministic recalculation when the engine changes, reproducible audits, and resilience to Helius outages in deadline week. Trade-off: data-deletion GC complexity for shared pages | Recommended (answers open question) |
| ADR-007 | Supabase Auth: Web3 SIWS + anonymous + email | Brief: SIWS with optional email | Custom SIWS + own sessions; Privy/Dynamic | RLS integrates with `auth.uid()`; anonymous preview without custom session code. Fallback: custom verifier | Recommended ([VERIFY] API) |
| ADR-008 | **Drizzle ORM** + SQL migrations (drizzle-kit) | Need typed access, numeric/bigint, partitions, RLS policies in SQL | Prisma; raw SQL (Kysely) | Lighter and closer to SQL; fast large batch inserts (hundreds of thousands of rows per user); first-class Postgres types; RLS/partitions expressible; clean with Supabase | **Approved** |
| ADR-009 | Price sources: SOL/USD **Coinbase SOL-USD 1-min** candles primary; **Binance SOLUSDT 1-min** fallback (for gaps and for minutes before Coinbase listed SOL), with USDT taken as $1.00 and the row tagged `binance_usdt`; USD/GBP **Bank of England daily rate** (previous business day on weekends/holidays); USDC = $1.00. Cached once, shared across users | Need minute-level history, shared | CoinGecko (coarse for old data); Pyth; minute-level FX (overkill) | Free, deep history (**verified 26 Nov:** Coinbase SOL-USD candles start 17 Jun 2021; Binance SOLUSDT starts 11 Aug 2020); Coinbase prices in real USD, not USDT; an official daily FX rate is easy to defend as a reasonable, consistent method. Source recorded per price row. [ADVISER] confirms as part of the method review; [VERIFY] API terms permit storage/commercial use | **Approved** |
| ADR-010 | Numbers: chain amounts as `bigint`/`numeric(78,0)` base units; fiat as `numeric(38,18)` in DB and `decimal.js` in TS; banker's rounding only at presentation | Accuracy, determinism | Floats | Floats cause penny drift across 25k matches | Recommended |
| ADR-011 | Engine is pure, versioned (`ENGINE_VERSION` semver), deterministic; calc runs record engine version + input hash | Audit and reproducibility | Logic spread across worker/DB | Golden tests; old reports reproducible | Recommended |
| ADR-012 | **No AI/LLM in classification, pricing or tax calculation** | Correctness and auditability | LLM-assisted classification | See §8 | Recommended |
| ADR-013 | Share cards rendered with Satori (`@vercel/og`) | 1200×675 PNG, brand fonts | Puppeteer screenshots | Fast, cheap, edge-friendly | Recommended |
| ADR-014 | PDF via `@react-pdf/renderer` in the worker | Light-theme, multi-page, tables | Headless Chromium | No browser binary; deterministic; trade-off: CSS subset | Recommended |
| ADR-015 | Registries (venues, fee accounts, Jito tips, creator vaults, spam mints, CEX deposits) are **data tables**, seeded from versioned JSON in repo | Venues change often | Hard-coded constants | Update without deploy; still reviewed via PR seed file | Recommended |
| ADR-016 | Worker on Fly.io (lhr) | Long-running, memory-heavy jobs | Railway, Render, Vercel Functions (long duration) + Vercel Queues | Predictable long jobs and memory; same London region as Supabase, so no slow round trips during a 25,000-swap import | **Approved** |
| ADR-017 | Monorepo with **pnpm workspaces** (no Turborepo until needed) | 2 apps + 4 packages | Polyrepo; Turborepo | Simplest; add Turbo only if CI time hurts | Recommended |
| ADR-018 | Payments: Stripe Checkout (one-off) + Stripe Tax; evaluate Paddle as merchant of record | VAT/sales tax obligations (G-14) | Paddle, Lemon Squeezy | Stripe is approved; MoR would offload VAT but adds fees and review risk for crypto products | Stripe approved; MoR **[APPROVAL]** |

---

## 7. Database and data architecture

### 7.1 Principles

1. **Public chain data is shared; user interpretation is private.** `transactions`, `raw_pages`, `tokens`, prices and registries have no user link. Everything that says "this wallet is *mine*" or "this is *my* gain" is user-scoped under RLS.
2. **Append-only facts, derived results.** User answers (`user_overrides`) and payments are append-only. Calculation outputs (`disposals`, `matches`…) belong to a `calc_run` and are replaceable.
3. **Every figure traces back.** `year_summaries` → `disposals` → `matches` → `events` → `transactions.signature` → Solscan.
4. **Partition the big user tables** (`events`, `event_legs`, `disposals`, `matches`) by `hash(user_id)` into 16 partitions.

### 7.2 Entity relationship diagram

```mermaid
erDiagram
  users ||--o{ wallets : owns
  users ||--o{ wallet_link_suggestions : receives
  users ||--o{ import_jobs : runs
  users ||--o{ events : has
  users ||--o{ fixit_items : has
  users ||--o{ user_overrides : makes
  users ||--o{ calc_runs : has
  users ||--o{ reports : generates
  users ||--o{ share_links : creates
  users ||--o{ share_cards : creates
  users ||--o{ purchases : makes
  users ||--o{ entitlements : holds
  users ||--o{ referrals : refers
  chain_wallets ||--o{ raw_pages : fetched_as
  chain_wallets ||--o{ wallets : "address of"
  raw_pages ||--o{ transactions : contains
  transactions ||--o{ events : "interpreted as"
  events ||--|{ event_legs : has
  tokens ||--o{ event_legs : "mint of"
  calc_runs ||--o{ disposals : produces
  calc_runs ||--o{ year_summaries : produces
  calc_runs ||--o{ income_items : produces
  disposals ||--|{ matches : "matched by"
  events ||--o{ disposals : "disposal event"
  events ||--o{ matches : "acquisition event"
  calc_runs ||--o{ reports : "frozen in"
  purchases ||--o| entitlements : grants
  purchases ||--o| solana_pay_intents : "paid via"
  fixit_items ||--o{ user_overrides : "answered by"
```

### 7.3 Core entities

Types: `uuid` PKs (v7, time-ordered) unless noted; `ts` = timestamptz; amounts per ADR-010. Every user-scoped table has `user_id uuid not null references users on delete cascade` and an RLS policy.

| Table | Key columns (purpose) | Constraints / indexes |
|---|---|---|
| `users` | `id` (= auth.users.id), `country` (UK/US), `display_currency`, `income_band` (nullable, G-04), `us_filing_status`, `timezone`, `bf_losses_gbp` (brought-forward losses), `referral_code` (unique), `referred_by_code`, `is_anonymous`, `created_at` | unique `referral_code` |
| `wallets` | `address`, `label`, `source` (pasted/siws/suggestion), `verified_owner` (signed via SIWS), `created_at` | unique (`user_id`,`address`); idx `address` |
| `wallet_link_suggestions` | `candidate_address`, `score`, `evidence` jsonb, `status` (pending/accepted/rejected) | unique (`user_id`,`candidate_address`) |
| `chain_wallets` (shared) | `address` PK, `last_slot`, `last_fetched_at`, `tx_count` | Lets two users importing the same wallet share fetched pages |
| `raw_pages` (shared) | `address`, `slot_from`, `slot_to`, `object_key`, `tx_count`, `sha256`, `fetched_at` | unique (`address`,`slot_from`) |
| `transactions` (shared) | `signature` PK (text), `slot`, `block_time`, `fee_lamports`, `failed` bool, `fee_payer`, `program_ids` text[], `raw_page_id` | idx (`slot`) |
| `import_jobs` | `status`, `stage`, `progress` jsonb (per wallet counters), `error`, `started_at`, `finished_at` | idx (`user_id`,`created_at desc`) |
| `events` (partitioned) | `signature` FK, `wallet_id` (primary user wallet), `block_time`, `kind` enum (buy, sell, swap_token_token, transfer_in, transfer_out, self_transfer, failed, creator_fee_income, airdrop, spam, rent_deposit, rent_refund, unsupported_defi, deemed_disposal, unknown), `venue`, `quote_mint`, `quote_amount_raw`, `fee_base`, `fee_priority`, `jito_tip`, `platform_fee`, `rent_delta` (lamports), `value_usd`, `value_gbp`, `price_source` enum, `sol_usd_rate`, `fx_rate`, `hidden` bool, `hidden_reason`, `classifier_version` | unique (`user_id`,`signature`); idx (`user_id`,`block_time`), (`user_id`,`kind`) |
| `event_legs` (partitioned) | `event_id`, `wallet_id`, `mint`, `amount_raw` (signed), `decimals` | idx (`user_id`,`mint`,`event_id`) |
| `tokens` (shared) | `mint` PK, `symbol`, `name`, `decimals`, `icon_url`, `token_program` (spl/2022), `is_spam`, `spam_reason`, `first_seen_at` | — |
| `price_sol_usd_minute` (shared) | `minute` PK, `close`, `source` | BRIN on `minute` |
| `fx_rates_daily` (shared) | (`date`,`pair`) PK, `rate`, `source` | — |
| `token_prices` (shared) | (`mint`,`ts`) PK, `usd`, `source` | CoinGecko fallback cache |
| `venue_registry` (shared) | `address` PK, `kind` (program/fee_account/jito_tip/creator_vault/cex_deposit/spam_mint/defi_program), `venue`, `label`, `valid_from`, `valid_to`, `source_note` | — |
| `fixit_items` | `kind`, `event_id` (nullable), `payload` jsonb (evidence), `status` (open/answered/defaulted), `answer` jsonb, `answered_at` | idx (`user_id`,`status`) |
| `user_overrides` (append-only) | `target_type` (event/wallet/token/transfer), `target_id`, `field`, `value` jsonb, `fixit_item_id`, `created_at`, `superseded_by` | Engine applies latest non-superseded override |
| `calc_runs` | `jurisdiction`, `engine_version`, `input_hash`, `params` jsonb (method, tax params), `status`, `is_current`, `created_at` | partial unique (`user_id`,`jurisdiction`) where `is_current` |
| `disposals` (partitioned) | `calc_run_id`, `event_id`, `mint`, `wallet_id` (US), `disposed_at`, `tax_year`, `quantity_raw`, `proceeds`, `allowable_cost`, `gain`, `term` (US), `kind` (normal/deemed) | idx (`calc_run_id`,`tax_year`), (`calc_run_id`,`mint`) |
| `matches` (partitioned) | `disposal_id`, `rule` (same_day/thirty_day/s104/fifo/hifo/spec_id), `acquisition_event_id` (nullable), `pool_snapshot_id` (nullable), `quantity_raw`, `cost`, `explain` text | idx (`disposal_id`) |
| `pool_snapshots` | `calc_run_id`, `mint`, `after_event_id`, `quantity_raw`, `cost` | for drill-down "pool before this sale" |
| `income_items` | `calc_run_id`, `event_id`, `kind` (creator_fee/airdrop/other), `value_gbp`, `value_usd`, `tax_year` | — |
| `year_summaries` | `calc_run_id`, `tax_year`, counts, proceeds, costs, gains, losses, net, `swaps_count`, `fees_total`, `estimate_low`, `estimate_high`, `auto_priced_pct` | PK (`calc_run_id`,`tax_year`) |
| `reports` | `tax_year`, `jurisdiction`, `calc_run_id`, `version`, `pdf_key`, `csv_keys` jsonb, `created_at` | Pinned calc_run is never deleted while the report exists |
| `share_links` | `tax_year`, `token_hash` (SHA-256), `expires_at`, `revoked_at`, `view_count`, `last_viewed_at` | unique `token_hash` |
| `share_cards` | `template`, `tax_year`, `image_key`, `amount_mode` (gbp/percent/hidden), `show_address` bool, `created_at` | — |
| `referrals` | `referrer_user_id`, `referee_user_id`, `first_touch_at`, `purchase_id`, `reward_status` | unique `referee_user_id` |
| `account_credits` (append-only ledger) | `amount_minor` (+ grant / − spend / − clawback), `currency`, `reason` (referral/refund_clawback/manual), `referral_id`, `purchase_id`, `created_at` | Balance = sum; never negative at checkout; credits are not cash (D-23) |
| `purchases` | `tax_year`, `jurisdiction`, `plan`, `amount_minor`, `currency`, `method` (stripe/solana_pay), `provider_ref` (unique), `status`, `refunded_at` | Retained 6 years (statutory), anonymised on account deletion |
| `solana_pay_intents` | `purchase_id`, `reference_pubkey` (unique), `mint`, `amount_raw`, `quote_rate`, `expires_at`, `status`, `tx_signature` | — |
| `entitlements` | `tax_year`, `jurisdiction`, `plan`, `purchase_id`, `granted_at`, `revoked_at` | Derived "covers year Y" = plan entitlement for Y, or Unlimited for any year ≥ Y |
| `audit_log` (append-only) | `actor_type`, `actor_id`, `action`, `target`, `metadata` jsonb, `ip_hash`, `created_at` | No update/delete grants |
| `tax_parameters` | (`jurisdiction`,`tax_year`,`key`) PK, `value`, `source_url` | AEA, rates, band thresholds, flags (stablecoin exemption date) |

**Not invented:** each column exists to serve a requirement above. Balance deltas are *not* persisted as a table; they're recomputed from raw pages when the classifier version changes (saves the largest table).

**2 Dec 2026, worldwide "gains and losses" mode (founder decision; migration `0004_global_pnl_mode`):**
- `jurisdiction` enum gains `INTL`. `users.country` holds the rule set (UK / US / INTL); new `users.country_code` holds the ISO 3166-1 alpha-2 country picked; `users.display_currency` the ISO 4217 currency.
- `calc_runs.currency` (default `GBP`) is the currency of every money column the run wrote. The `*_gbp` column names are historical: they hold amounts in `calc_runs.currency`. Renaming them is deferred.
- Mode rules live in `@writeoff/shared` `modeFor()`: GB → UK rules in GBP; anywhere else (US until US rules ship) → FIFO, calendar years, UTC days, in the user's currency if the ECB publishes it, else USD. No tax estimates outside the UK. FX for non-GBP currencies comes from ECB reference rates (`fx_rates_daily` pair `USD<CUR>`, source `ecb_exr`); USD needs none.
- One current calculation per user regardless of rule set; changing country recalculates.
- No new tables, so RLS is unchanged (new columns are covered by the existing table policies).

> **3 Dec 2026, migration 0005:** index `event_legs(event_id)`. The `events → event_legs` cascade needs it: without it, replacing a 143k-event user's events exceeded the 2-minute statement timeout. Deletes also remove legs by `user_id` first.

> **3 Dec 2026, migration 0006:** `events.signature` no longer has a foreign key to `transactions`, and the worker no longer writes `transactions` (it was never read; 832k rows, 348 MB). The raw pages in storage (`raw_pages` + bucket `raw-tx`) remain the record of every transaction. The table and its RLS policy are kept, empty (cleared with founder approval, 3 Dec 2026).

### 7.4 Data flow

```mermaid
flowchart LR
  H[Helius] -->|raw JSON pages| RS[(raw-tx storage)]
  RS --> N[normalise → transactions]
  N --> C[classify: deltas → events + legs]
  REG[(registries)] --> C
  OV[(user_overrides)] --> C
  C --> P[price: SOL/USD × FX]
  PR[(price cache)] --> P
  P --> E[engine: UK / US]
  OV --> E
  TP[(tax_parameters)] --> E
  E --> D[(disposals · matches · pools · summaries)]
  D --> UI[Dashboard / tables]
  D --> R[Report snapshot → PDF/CSV]
  C --> F[(fixit_items)]
  F -->|answers| OV
```

Recalculation triggers: new import data, fix-it answer, wallet linked or unlinked, settings change (method, income band), engine version bump (lazy: on next visit).

### 7.5 Sensitive data and access boundaries

| Data | Sensitivity | Boundary |
|---|---|---|
| Link between a person (email, IP, payment) and wallet addresses | **High**: doxxing and physical-security risk for traders with large balances | RLS; email optional; IP stored only hashed in audit; never in analytics; admin access logged |
| Tax figures | High | RLS; accountant links scoped to one year, revocable |
| Wallet addresses alone | Public on-chain, but sensitive in combination | Not in analytics or logs (log a hash) |
| Payment data | Card data never touches us (Stripe) | — |
| Raw chain data | Public | Shared tables; no user link |

### 7.6 Retention, audit and deletion

- Anonymous sessions: purged 30 days after last activity.
- Accounts: retained while the account exists; users are told to keep downloaded reports (HMRC can enquire for 4 years, longer for careless/deliberate errors).
- Deletion: hard delete of user-scoped rows, overrides and reports objects immediately; purchases anonymised and retained 6 years; shared raw pages garbage-collected when unreferenced (nightly). Audit log keeps a minimal "account deleted" record without wallet addresses.
- Soft deletion: only for `wallets` (unlinking keeps history until recalculated) and `share_links` (revoked_at). No soft delete for accounts.
- Migrations: forward-only drizzle-kit SQL files, reviewed in PR, applied to staging then prod by CI with manual approval (§14). Backups: Supabase daily + PITR (7 days on Pro; extend to 14+ during January).

---

## 8. AI and automation architecture

### 8.1 Position: no AI in the product's critical path

Writeoff's value is **correct, explainable, reproducible numbers**. Every step (balance deltas, fee splitting, pricing, matching) is deterministic and specifiable. An LLM would add non-determinism, cost and an unexplainable step to a document a user files with HMRC. **Conventional logic is preferable everywhere in the calculation path (ADR-012).**

| Candidate use | Verdict | Reason |
|---|---|---|
| Classifying transactions | **No** | Balance deltas + registries are exact; unknowns go to the user, not a model. |
| Pricing | **No** | Price comes from the trade. |
| Applying tax rules | **No** | Statutory, deterministic, adviser-signed. |
| Wallet-linking suggestions | **No (heuristics)** | Funding-graph heuristics are explainable ("funded 12 times"). |
| Explaining a rule or a figure in plain English | **Maybe, P3** | Templates with variables already do this (one-line rule explanations). |
| Support assistant / FAQ | **P2–P3** | Could reduce tickets (<0.3 target). Must never give tax advice; retrieval only over our own help docs and the user's own computed figures. |
| Venue/registry curation (internal) | **Yes, offline, human-reviewed** | An internal script can propose new fee-account or program addresses from unknown events; a human approves the registry PR. |
| Engineering workflow | **Yes** | Claude Code builds the product (§16). |

### 8.2 If a support assistant is added (P2+, design only)

- **Problem:** "What does same-day mean?", "Why is this a loss?", "How do I give my accountant access?"
- **Model:** latest Claude Sonnet-class model via the Anthropic API, behind a server route; no client keys.
- **Context:** retrieval over `docs/help/*.md` (static, versioned) + **read-only tool calls** returning the user's own computed figures (e.g. `get_disposal(id)`, `get_year_summary(year)`). No write tools.
- **Output:** text answer + cited help-doc IDs + links into the app. Structured output for any figure reference (IDs only, so the UI renders the real number, never model-generated numbers).
- **Guardrails:** system prompt forbids tax advice and figure arithmetic; any figure shown comes from the database; refuse and offer a human for "should I…" questions; log conversations (pseudonymised) for evaluation.
- **Human-in-the-loop:** the assistant never changes data or answers fix-it items.
- **Fallback:** "I can't answer that, here's how to reach us."
- **Cost/latency:** short context; <$0.01 per conversation target; streaming.
- **Evaluation:** a 100-question golden set (rule explanations, navigation, refusal cases); pass rate ≥95% and 100% on refusal cases before release.

**Autonomy boundaries:** nothing AI-driven runs autonomously against user data or tax figures. Registry updates proposed by internal tooling require human PR approval.

---

## 9. UI/UX and design system

### 9.1 Direction

*It feels like a trading terminal and reads like a bank statement.* Dark, dense and fast, with one accent and big, confident numbers. References: Axiom/Phantom (terminal feel), Linear (precision, speed), Revolut (money shown clearly).

**Personality in three words:** precise, unbothered, on-side. It's the friend who's good at numbers, not an accountant and not a degen meme.

**Avoid:** gradients, glow effects, glassmorphism, emoji, icon-in-a-tile feature grids, purple-to-blue anything, sparkle "AI" iconography, celebratory confetti, spinners on blank pages, "Realised gains summary"-style accounting copy.

### 9.2 Information architecture

```mermaid
flowchart TB
  subgraph Public
    L[/ Landing/] --- PR[/pricing anchor/] --- FAQ[/faq anchor/]
    RF[/r/:code referral/] --> L
    AC[/a/:token accountant view/]
    LEG[/legal: terms · privacy · not-tax-advice/]
  end
  subgraph App["/app (anonymous or signed in)"]
    ON[/app/start onboarding/] --> IM[/app/import/:jobId/]
    IM --> DS[/app dashboard/]
    DS --- TR[/app/trades/]
    DS --- TK[/app/tokens/:mint/]
    DS --- FX[/app/fix/]
    DS --- RP[/app/report/]
    RP --> CK[/app/checkout/]
    DS --- ST[/app/settings/]
  end
```

**App shell:** left nav (Dashboard, Trades, Tokens, Fix-it with a count badge, Report, Settings); top bar (tax-year switcher, wallet filter, country chip, primary "Download report"). On mobile: bottom tab bar (Dashboard, Fix-it, Report, More) and a top bar with the year switcher.

**Global URL state:** `?year=2025-26&wallets=all|id,id` persists across app routes.

### 9.3 Screen inventory (MVP)

| Screen | Purpose / user | Main content and components | Actions | Loading / empty / error | Responsive |
|---|---|---|---|---|---|
| **Landing** `/` | Convert visitors | Hero: "Any number of swaps. One price." + wallet box (primary action); taglines; how it works (3 steps with real UI crops, not icons); comparison strip (verified prices only, dated); pricing table; FAQ; "not tax advice" footer | Paste and go; sign in; jump to pricing | n/a; invalid address inline | Single column <768px; wallet box stays in first viewport |
| **Onboarding** `/app/start` | Set up | Wallet textarea with live per-line validation; country segmented control; income band (optional); linked-wallet suggestions list with evidence chips | Add/remove wallets; sign in with wallet; confirm suggestions; Start import | Suggestions skeleton while scanning; "None found" quietly hidden | Full width; textarea grows |
| **Import** `/app/import/:id` | Show progress, build trust | 4-step indicator; per-wallet progress bars; big live counters (swaps, tokens, fees); a small live ticker of recent trades read | Leave and get notified; cancel | Stalled state with explanation; failure with retry; reload-safe | Counters stack on mobile |
| **Dashboard** `/app` | "What do I owe and why" | Estimated tax hero card (48–56px); taxable gain, realised PnL, swaps, fees paid; cumulative PnL chart; fix-it card next to chart; biggest winners and losers; recent trades | Change year/wallets; review fix-its; download report; make share card | Skeletons in exact layout; zero-trade year empty state; recalculating badge (totals dim, then tick) | Key numbers above the fold at 1440px; mobile: hero, fix-it, PnL, winners, trades as cards |
| **Trades** `/app/trades` | Audit every trade | Virtualised table (36–40px rows): time, token (icon, ticker, short CA), side, amount, SOL, £ value, fees, gain/loss, rule chip, venue, ↗ Solscan; row expand → matched lots; group by token | Search CA/ticker; filter wallet/venue/rule/kind; show hidden; export CSV | Skeleton rows; "No trades match" with clear filters | Desktop-first; mobile: card list with key fields |
| **Token** `/app/tokens/:mint` | One token's story | Header (icon, ticker, CA copy, venue mix); timeline of buys/sells; pool cost and quantity over time; gain per sale; fees | Jump to trades filtered; open on Solscan | Unknown metadata: show mint with "Unknown token" | Timeline vertical on mobile |
| **Fix-it** `/app/fix` | Resolve what needs the user | Counter ("3 things left"); item card: plain question, evidence, 2–4 answer buttons, "not sure" default; done list | Answer; undo (last 10); skip | Zero state: "Nothing needs you." Answer error: inline retry | Fully usable on phone, keyboard shortcuts 1–4 on desktop |
| **Report** `/app/report` | Get the filing pack | UK: SA108 box summary with "how we got this" links; per-token schedule; method notes; income section (flagged); warnings (G-13). US: 8949 parts, Schedule D totals | Download PDF/CSV; create accountant link; buy plan if not covered | Generating state with progress; locked figures blurred on Free with clear plan CTA | Summary fully usable on phone |
| **Checkout** `/app/checkout` | Pay | Auto-selected plan from swap count (with the count shown); compare plans; currency by country; card (Stripe) or USDC/SOL (Solana Pay QR + wallet button) | Pay; switch plan; apply referral | Pending confirmation; quote expired → refresh; failure messaging | Stacked on mobile |
| **Settings** `/app/settings` | Control | Wallets (labels, remove, add); country; income band; brought-forward losses; US cost-basis method per year; email; share links list; data deletion | Edit; revoke links; delete everything (typed confirm) | Saving inline; errors per field | Single column |
| **Accountant view** `/a/:token` | Review | Light theme; summary; disposals with drill-down; method notes; generated-at and engine version | Download PDF/CSV (if entitled) | Expired/revoked page | Responsive |
| **Share card** (modal) | Growth | Template picker, amount mode (£ / % / hidden), address toggle (off), preview at true ratio | Copy image; post to X (intent URL); copy link | Rendering skeleton | Works on phone |

### 9.4 Design tokens

```css
/* Dark (default app) */
--bg: #0A0B0D;  --panel: #121418;  --panel-2: #171A1F;  --border: #1F232A;  --border-strong: #2A2F37;
--text: #E8EAED;  --text-quiet: #8A919C;  --text-faint: #5D636D;
--accent: #7CFFB2;  --accent-ink: #062B19;  /* text on accent */
--gain: #3FD68A;  --loss: #FF5C7A;  --warn: #F5B94A;  --info: #7AB8FF;
--focus: #7CFFB2;  /* 2px ring + 2px offset */

/* Light (PDF, accountant view): tinted neutral, never pure white */
--bg: #F5F6F3;  --panel: #FCFCFA;  --border: #DCDFD8;  --text: #111318;  --text-quiet: #5A616B;
--accent: #0B7A4B;  --gain: #0F7A47;  --loss: #C2213F;
```

- **Accent rule:** mint marks the single primary action per view, focus rings and active nav only. Never gains (gains use `--gain`), never large fills.
- **Signs:** every gain/loss is prefixed `+` / `−` (U+2212). Colour never carries meaning alone (NFR-A11Y-1).
- **Contrast** [to verify with a checker during build]: text on `--bg` and `--panel` ≥ 4.5:1 for `--text`, `--text-quiet`, `--gain`, `--loss`; `--text-faint` only for non-essential labels ≥ 3:1.

**Typography**

| Token | Use | Spec |
|---|---|---|
| `font-sans` | UI | **Geist** (400/500/600) |
| `font-mono` | Addresses, mints, signatures | **Geist Mono**, middle-truncated `7xKp…9fQ2`, copy on click |
| `num` | Every figure | `font-variant-numeric: tabular-nums slashed-zero` |
| Scale | — | 12 · 13 (table) · 14 (body) · 16 · 20 · 24 · 32 · 48/56 (hero figures; 40 on mobile) |
| Line height | — | 1.2 figures, 1.45 body |

**Spacing:** 4px base: 4, 8, 12, 16, 20, 24, 32, 40, 56, 80. **Grid:** 12-col, 24px gutters, max content 1440px; app nav 220px (collapsible to 64px). **Breakpoints:** 480 / 768 / 1024 / 1280 / 1440. **Radii:** 6 (inputs, chips), 10 (panels, cards), pill for buttons and segmented controls. **Elevation:** dark UI separates surfaces with 1px borders plus a value step; only overlays (popover, dialog, toast) get a layered shadow: `0 1px 2px rgb(0 0 0 / .5), 0 8px 24px rgb(0 0 0 / .45)`. Light theme: layered, tinted shadows (`rgb(20 30 25 / .06)` close + `.08` wide). **Icons:** Lucide at 16/20px, 1.5px stroke, used sparingly and never decoratively. **Table rows:** 36px compact, 40px default.

### 9.5 Component conventions

`Figure` (value, currency, sign, size, tick animation), `Address` (mono, truncated, copy, Solscan), `TokenBadge` (icon, ticker, short CA), `RuleChip` (same-day / 30-day / pool / FIFO… with one-line tooltip explaining the rule), `StatCard`, `DataTable` (virtualised), `FixItCard`, `ProgressStep`, `YearSwitcher`, `WalletFilter`, `EmptyState`, `Skeleton`, `ShareCardPreview`. Every interactive component ships with hover, focus-visible, active, disabled, loading and error states.

### 9.6 Interaction and motion

- Transitions 150–200 ms, `cubic-bezier(.2,.8,.2,1)` (ease-out). No bounce, no `scale(0)` entrances, no ease-in on UI.
- **Import:** counters count up continuously (requestAnimationFrame, tabular figures so width doesn't jitter).
- **Totals:** tick into place (roll each digit) when a calculation completes; while recalculating, figures dim to 60% with a quiet "Recalculating" label. Never show a stale figure as if it were fresh ("weight maps to truth").
- **Skeletons** mirror the final layout; no spinners on blank pages.
- **Confirmations:** only for destructive or irreversible actions: delete all data (typed), revoke accountant link, remove a wallet (explains recalculation). Fix-it answers are undoable instead of confirmed.
- **Progressive disclosure:** dashboard, then a figure, then disposals, then matched lots, then Solscan. Each rule explained in one line where it's applied: *"30-day rule: you bought this back within 30 days, so this sale is matched to that buy, not your average cost."*
- `prefers-reduced-motion`: disable counters/ticks (jump to final values).

### 9.7 Copy principles

Plain English, trench-fluent, never cringe. "You owe about £2,140" · "3 things need you" · "We read 41,203 transactions. 38 were failed, we kept their fees." Always say *about* for estimates. Never say "guaranteed", "HMRC-approved" or "accurate to the penny" for tax due. The footer and report say: *"Writeoff is software, not tax advice. Check your return with a qualified adviser."*

### 9.8 Accessibility

WCAG 2.2 AA; full keyboard paths (table navigation, fix-it shortcuts); visible focus; landmarks and headings; tables with proper headers and `aria-sort`; live regions for import progress (polite, throttled to every 5 s); charts have a tabular alternative; PDF tagged where the library allows and legible in greyscale (signs, not colour); minimum touch target 44px on mobile.

---

## 10. API and integration specification

### 10.1 Conventions

- REST over HTTPS, JSON, `camelCase` fields; amounts as **strings** (decimal) with explicit `currency` or `decimals`; timestamps ISO-8601 UTC.
- Auth: Supabase session cookie (owner and anonymous). Accountant routes use the share token in the path only (no cookie), are rate-limited and expose read-only data.
- Validation: Zod schemas in `packages/shared`, used by client and server.
- Errors: `{"error":{"code":"WALLET_INVALID","message":"That's a token address, not a wallet.","details":{...},"requestId":"..."}}` with HTTP 400/401/403/404/409/422/429/500. Codes enumerated in `packages/shared/errors.ts`.
- Pagination: cursor-based, `?cursor=<opaque>&limit=100` (max 500), stable ordering (`blockTime desc, signature`).
- Idempotency: `Idempotency-Key` header on POSTs that create jobs or payments.
- Versioning: `/api/*` is internal (same-deploy client), so no URL version. The public API (P3) will be `/v1`.

### 10.2 Endpoints

| Method & path | Purpose | Request | Response | AuthZ |
|---|---|---|---|---|
| `POST /api/wallets` | Add wallets | `{addresses: string[]}` | `{wallets: Wallet[], rejected: {address, code}[]}` | owner/anon (limits) |
| `PATCH /api/wallets/:id` | Label | `{label}` | `Wallet` | owner |
| `DELETE /api/wallets/:id` | Unlink (triggers recalc) | — | `204` | owner |
| `POST /api/imports` | Start/refresh import | `{walletIds?: string[]}` | `202 {jobId}` | owner/anon |
| `GET /api/imports/:id` | Job state (fallback to Realtime) | — | `{status, stage, wallets:[{id, fetched, swaps, tokens, fees, pct}], startedAt}` | owner |
| `GET /api/link-suggestions` | Linked-wallet candidates | — | `[{id, address, score, evidence:[{type, count, solAmount}]}]` | owner |
| `POST /api/link-suggestions/:id/{accept,reject}` | Confirm/reject | — | `204` | owner |
| `GET /api/summary` | Dashboard numbers | `?year=2025-26&wallets=all` | `{estimate:{low, high, currency}, taxableGain, realisedPnl, swaps, feesPaid, autoPricedPct, pnlSeries:[[t, v]], winners:[], losers:[], fixitCount, calcRunId, stale:boolean}` | owner/anon |
| `GET /api/events` | Trades table | `?year&wallets&kind&mint&venue&rule&q&hidden&cursor&limit` | `{items: Event[], nextCursor}` | owner/anon |
| `GET /api/disposals/:id` | Matched lots | — | `{disposal, matches:[{rule, quantity, cost, acquisition?:{signature, time}, poolBefore?}], explain}` | owner/anon/accountant |
| `GET /api/tokens/:mint` | Token page | `?year` | `{token, timeline, pool, totals}` | owner/anon |
| `GET /api/fixit` | Queue | `?status=open` | `{items: FixItItem[], counts}` | owner/anon |
| `POST /api/fixit/:id/answer` | Answer | `{answer: {choice, value?}}` | `202 {calcJobId}` | owner/anon |
| `POST /api/fixit/:id/undo` | Undo | — | `202 {calcJobId}` | owner/anon |
| `GET /api/plans/quote` | Plan for year | `?year` | `{swaps, recommended, plans:[{id, price, currency, limit}]}` | owner/anon |
| `POST /api/checkout/stripe` | Create Checkout Session | `{year, plan}` | `{url}` | owner |
| `POST /api/webhooks/stripe` | Payment events | Stripe payload | `200` | Stripe signature |
| `POST /api/checkout/solana-pay` | Create intent | `{year, plan, asset:"USDC"\|"SOL"}` | `{url, reference, amount, expiresAt}` | owner |
| `GET /api/checkout/solana-pay/:reference` | Poll status | — | `{status: pending\|confirmed\|expired\|underpaid}` | owner |
| `POST /api/reports` | Generate report snapshot | `{year}` | `202 {reportId}` | owner (entitled) |
| `GET /api/reports/:id/download` | Signed download | `?format=pdf\|csv:disposals\|csv:events\|csv:8949` | `302` to 5-min signed URL | owner (entitled) / accountant |
| `POST /api/share-links` | Accountant link | `{year, expiresInDays?}` | `{url}` (token shown once) | owner (Trencher+) |
| `DELETE /api/share-links/:id` | Revoke | — | `204` | owner |
| `GET /api/a/:token/summary`, `/events`, `/disposals/:id` | Accountant reads | as above | as above | token |
| `POST /api/share-cards` | Render card | `{template, year, amountMode, showAddress}` | `{imageUrl, shareUrl}` | owner |
| `GET /api/me` / `PATCH /api/me` | Profile/settings | settings fields | `User` | owner |
| `DELETE /api/me` | Delete all data | `{confirm:"delete"}` | `202` | owner/anon |
| `GET /r/:code` | Referral landing | — | sets cookie, `302 /` | public |

**Example: fix-it item**
```json
{
  "id": "01JD…",
  "kind": "unknown_inbound_sol",
  "question": "Where did this 40 SOL come from?",
  "evidence": { "signature": "5Xk…", "time": "2025-07-14T09:12:03Z", "from": "9WzD…AWWM", "amount": "40", "valueGbp": "5120.44" },
  "choices": [
    { "id": "own_exchange", "label": "My exchange account", "needs": "optional cost" },
    { "id": "own_wallet", "label": "Another wallet of mine" },
    { "id": "income", "label": "Payment or income" },
    { "id": "gift", "label": "A gift" }
  ],
  "default": { "choice": "own_exchange", "note": "Valued at market price when received" }
}
```

### 10.3 Rate limits

| Scope | Limit |
|---|---|
| Anonymous imports | 3 per IP per hour; ≤3 wallets each |
| Owner imports | 10 per hour; concurrent jobs 1 per user |
| Reads (`/api/events` etc.) | 120/min per user |
| Accountant link | 60/min per token; 1,000/day |
| Share cards | 20/hour per user |
| Auth nonce/sign-in | 10/min per IP |
| Global Helius | Token bucket at plan RPS (Developer: 50 RPS), priority to paid users in peaks |

### 10.4 Webhooks and background processing

- **Stripe:** `checkout.session.completed` → purchase `paid` → entitlement; `charge.refunded` → revoke; signature verified; idempotent on `event.id` (stored); out-of-order safe.
- **Solana Pay:** the worker polls `getSignaturesForAddress(reference)` every 3 s for active intents (≤15 min), then `validateTransfer` (recipient, amount ≥ quote, mint, reference) at `finalized` → entitlement. Overpayment is accepted and logged. Underpayment → `underpaid`, manual review.
- **Job contracts:** each job writes progress to `import_jobs` and emits a terminal status; failures carry a `code` from a fixed list (HELIUS_UNAVAILABLE, RECONCILE_FAILED…).

---

## 11. Security, privacy and governance

Applies from the **first closed test** (approved decision): these are real wallets and real tax figures.

### 11.1 Threat model (critical workflows)

| Workflow | Threat | Safeguard |
|---|---|---|
| Sign in (SIWS) | Replay or phishing of signed messages; signing a transaction disguised as login | Server nonce (single-use, 5 min); domain/URI binding; Wallet Standard `signIn` shows a structured message; we **never** request transaction signatures except Solana Pay payments, which are clearly labelled |
| Anonymous preview | Abuse of Helius credits; scraping others' wallets at scale | IP + device rate limits; ≤3 wallets; Turnstile challenge after the first import; Helius budget alerts |
| Data access | IDOR across users; RLS gaps | RLS on every user table (CI test that every table with `user_id` has a policy); API never takes `userId` from the client; service role only in the worker |
| Accountant link | Token leak or guessing | 128-bit random token, stored hashed; scoped to one user and year; expiry; revocation; view logging; `noindex`; `Referrer-Policy: no-referrer` |
| Share cards | Accidental doxxing (address + PnL) | Address hidden by default; % or hidden amount modes; preview before posting |
| Payments | Forged webhooks; double grants; Solana Pay spoofing | Stripe signature check + idempotency; Solana Pay validated on-chain (recipient, mint, amount, reference) at finalized; entitlement grant in one transaction with a unique constraint |
| Report integrity | Tampering or "fake receipts" claims | Report embeds snapshot ID, engine version and input hash; server can re-verify a PDF's figures by ID |
| Supply chain | Malicious npm package (high risk in crypto) | Minimal deps; lockfile; `pnpm audit` + Socket/Dependabot in CI; pin versions; no install scripts by default (`ignore-scripts`, allowlist) |
| Secrets | Key leak (Helius, Stripe, service role) | Env-only; least-privilege keys; rotate on any suspicion; service role never in the browser bundle (CI grep check) |
| Admin access | Insider misuse | No admin UI in MVP beyond Supabase dashboard; MFA on all vendor accounts; support access to user data only with user consent, logged in `audit_log` |
| Injection | SQL or HTML injection via token names/symbols (attacker-controlled on-chain metadata!) | Parameterised queries only; React escaping; token names sanitised and length-capped; never render token metadata as HTML; PDF text escaped; CSV formula-injection guard (prefix `'` for `= + - @`) |
| Malicious token metadata | Phishing URLs in token names; huge images | Strip URLs from names; proxy and size-limit icons; image content-type check |
| File uploads | n/a in MVP | No user uploads (CEX CSV is P3) |

### 11.2 Controls checklist (gate for the closed test)

- [ ] RLS enabled and tested on all user-scoped tables; anonymous role can't read other anonymous users' data
- [ ] Security headers: CSP (allowlist Vercel, Supabase, Stripe, wallet adapters), HSTS, `X-Content-Type-Options`, `frame-ancestors 'none'`
- [ ] Encryption at rest (Supabase default) and in transit (TLS only); private storage buckets; signed URLs ≤5 min
- [ ] Rate limits live (§10.3)
- [ ] Audit log for: sign-in, wallet add/remove, report generated/downloaded, share link created/viewed/revoked, payment, refund, deletion, admin data access
- [ ] Sentry scrubbing of addresses, emails and tokens; logs hash addresses
- [ ] Backups + PITR verified by a restore drill on staging
- [ ] Dependency audit clean; secrets scan (gitleaks) in CI
- [ ] Data deletion end-to-end tested

### 11.3 Privacy and regulatory

| Area | Requirement | Status |
|---|---|---|
| UK GDPR / DPA 2018 | Lawful basis (contract); privacy notice; DSAR and erasure in-product; processors listed (Supabase, Vercel, Fly, Helius, Stripe, Resend, Sentry, PostHog) with DPAs; UK/EU data residency where possible | Must do before closed test |
| ICO registration | UK controllers processing personal data pay the annual data protection fee | **Decided:** register now (Phase 0 business task, before the closed test) |
| PECR / cookies | Analytics cookies need consent; PostHog configured cookieless or behind consent | Must do |
| Not tax advice | Terms, footer, report cover; wording reviewed by the adviser | [ADVISER] |
| Professional indemnity insurance | In place before launch (approved) | [APPROVAL] founder to procure; blocks launch |
| Consumer law (UK CCRs) | Digital content: 14-day cancellation right waived only with express consent and acknowledgement at checkout | Checkout copy + checkbox |
| VAT / US sales tax | Stripe Tax; registration thresholds monitored (G-14) | [APPROVAL] |
| Advertising (CAP Code, FTC) | Comparison claims verifiable and dated (GRW-003) | Must do |
| US privacy (CCPA etc.) | Likely under thresholds at launch; publish a US privacy notice anyway | Before US launch |
| Crypto receipts as revenue | Solana Pay receipts are crypto income for the business; bookkeeping per accountant | [APPROVAL] |

### 11.4 Operations that need explicit human approval

- Production database migrations; any `DROP`, `TRUNCATE`, mass `DELETE`/`UPDATE`
- Changes to RLS policies, auth configuration, payment configuration, webhook endpoints
- Rotating or creating production secrets; changing Helius plan
- Refunds; manual entitlement grants
- Registry changes that alter classification (`venue_registry` seed PRs)
- `tax_parameters` changes and `ENGINE_VERSION` major/minor bumps (they change users' figures)
- Bulk recalculation of all users
- Deleting a user's data on their behalf (support)

---

## 12. Testing and quality assurance

### 12.1 Strategy by layer

| Layer | Tooling | Scope |
|---|---|---|
| Unit | **Vitest** | Engine (classification, fees, rent, pricing math, UK/US matching), money/number utils, tax-year helpers |
| Property-based | **fast-check** | Engine invariants (§12.3) over generated trade sequences |
| Fixture/snapshot | Vitest + recorded mainnet transactions | One fixture per venue/pattern (§12.2); snapshot of classified events |
| Golden | Vitest | HMRC CRYPTO22251–22257 examples; adviser-reviewed test pack; US hand-computed cases |
| Integration | Vitest + Supabase local (Docker) | Worker jobs end-to-end against a real Postgres; RLS policy tests (as anon/owner/other) |
| API/contract | Vitest + Zod | Request/response schemas; error codes; auth matrix |
| E2E | **Playwright** | Landing → paste → import (mocked Helius from fixtures) → dashboard → fix-it → checkout (Stripe test) → report download; accountant link; deletion |
| UI / visual | Playwright screenshots at 375 / 768 / 1440 widths, dark + light | Key screens; review diffs |
| Accessibility | axe-core in Playwright; manual keyboard pass; contrast checker | All MVP screens |
| Security | RLS tests; ZAP baseline scan on staging; dependency + secret scans; manual review of auth and payments | Before closed test and before launch |
| Performance | k6 for API; worker benchmark with a 25k-swap and a 100k-tx wallet | NFR-PERF-1..3, NFR-SCALE-1 |
| Real-wallet validation | Closed test with 2–3 heavy traders + 10 public heavy wallets | A-01, reconciliation, adviser pack |

### 12.2 Fixture corpus (must exist before ENG work is called done)

pump.fun bonding-curve buy/sell · pump.fun migration · PumpSwap buy/sell · Raydium AMM v4, CPMM, CLMM · Meteora DLMM, DAMM · Jupiter multi-hop (SOL→X, X→Y with no SOL leg) · Axiom buy/sell (with platform fee) · Photon · GMGN · BonkBot / Trojan / Maestro-style bot trades · failed swap · Jito-tipped swap · priority-fee-heavy swap · ATA create + close (rent) · wSOL wrap/unwrap · Token-2022 with transfer fee · self-transfer between owned wallets · CEX withdrawal in · transfer out to CEX · spam airdrop · creator-fee claim (pump.fun/PumpSwap) · LP add/remove (should classify as `unsupported_defi`) · multi-wallet tx (two owned wallets in one tx).

A `pnpm fixture:add <signature>` script (skill §16.3) fetches a transaction, stores it under `packages/engine/fixtures/`, and generates a pending snapshot for human review.

### 12.3 Engine invariants (property and reconciliation tests)

1. **Conservation:** for every tx, Σ(trade legs) + fees + tips + platform fees + rent moves = on-chain SOL and token deltas, exactly in base units.
2. **Holdings reconciliation:** after processing a wallet's full history, computed holdings per mint (including rent deposits) = current on-chain balances (fetched once at import end). Mismatch → fix-it item + metric.
3. **Pool consistency (UK):** pool quantity never negative; pool cost ≥ 0; quantity × average cost = pool cost (within decimal precision).
4. **Matching completeness:** Σ matched quantities = disposal quantity for every disposal; no acquisition quantity used more than once across same-day/30-day/pool.
5. **Determinism:** same inputs + engine version → identical output hash (run twice in CI).
6. **Self-transfer neutrality:** adding a self-transfer anywhere in a sequence never changes UK gains.
7. **Order independence of ingestion:** shuffling the input order (then sorting by slot/index) gives identical results.
8. **Currency consistency:** GBP figures = USD figures × the recorded FX rate per event.

### 12.4 Key test scenarios

| Feature | Scenario | Expected |
|---|---|---|
| ENG-002 | Swap with 0.001 SOL priority fee + 0.0001 Jito tip + 1% Axiom fee | Each component separate; trade leg excludes them; costs allowable per config |
| ENG-003 | Buy (ATA created) → sell all → close ATA | Rent deposit and refund net to 0; no gain from rent |
| ENG-004 | Failed buy | Only the fee recorded; no acquisition |
| ENG-006 | Buy in wallet A, move to wallet B, sell in B | UK: one acquisition, one disposal, pool unaffected by the move; US: lot carries basis to B |
| ENG-007 | Spam token received, later sold | Hidden until sold; sale reported |
| TAX-UK-001 | Buy 100 @ £1 (day 1), sell 100 @ £2 (day 10), buy 100 @ £1.5 (day 20) | Sale matched to day-20 buy (30-day rule): gain £50 |
| TAX-UK-001 | Multiple buys and sells same day | Aggregated same-day matching per CRYPTO22200 |
| TAX-UK-002 | SOL → token → SOL within a day, SOL price moved | SOL same-day match produces a SOL gain/loss consistent with hand calc |
| TAX-UK-003 | Gains £20,000, income band "higher" | Estimate = (20,000 − 3,000) × 24% = £4,080 |
| PRC-002 | Missing minute in cache | Nearest earlier within 5 min used and recorded; >5 min → loud failure, never zero |
| PAY-002 | Webhook delivered twice | One entitlement |
| PAY-003 | Underpaid USDC | Status `underpaid`; no entitlement; ops alert |
| REP-003 | Revoked link opened | Neutral expired page; view not counted as success |
| SET-DEL-001 | Delete account with a shared wallet imported by another user | The other user's data is intact; this user's rows gone; raw pages retained (still referenced) |

### 12.5 Quality gates (definition of done)

A feature is done only when:
1. Acceptance criteria in §5 are met and demonstrated (screenshot or test output).
2. `pnpm typecheck` (tsc --noEmit across the workspace), `pnpm lint`, `pnpm test` pass; engine coverage ≥90% branches.
3. New engine behaviour has fixtures and invariant coverage; snapshots reviewed by a human.
4. UI verified by screenshot at 375 and 1440 widths, dark (and light where applicable), with all states (loading, empty, error).
5. axe has no serious/critical violations.
6. Schema changes have a reviewed migration and RLS policy.
7. No new dependency without a one-line justification in the PR.
8. Docs updated where behaviour changed (§17).

**Launch gates (UK):** adviser sign-off on the method and test pack · PI insurance bound · ≥99% auto-priced on the validation set · reconciliation passes on all closed-test wallets (or mismatches explained) · security checklist §11.2 complete · restore drill passed · competitor strip re-verified.

---

## 13. Analytics and product measurement

**Tooling:** PostHog (EU cloud), cookieless or consented; server-side events for money and jobs. **Never send wallet addresses, signatures, emails, token mints tied to a user, or exact tax figures.** Figures go in as bands (e.g. `swaps_band: "10k-25k"`).

### 13.1 Metrics

| Category | Metric | Target |
|---|---|---|
| Activation | % of visitors who paste a wallet; % of imports reaching the dashboard; time from landing to first estimate | 25% / 90% / <3 min p50 |
| Quality | Auto-priced % per import; fix-it items per user; reconciliation pass rate | ≥99% / median 0 / ≥98% |
| Engagement | Fix-it completion rate; trades-table drill-down rate; report previews | — |
| Conversion | Free → paid (per tax year); plan mix; Solana Pay share | ~10% |
| Growth | Share cards created; card → visit CTR; referral-attributed purchases | — |
| Retention | Returning users in season; next-year repurchase (2027/28) | — |
| Business | Paying users; revenue; refund rate; tickets per payer | 300–1,500; <3%; <0.3 |
| Operational | Import p50/p90 duration; Helius error rate; job failure rate; credits per import | <60 s / <120 s; <1%; <1%; <10k |

### 13.2 Event specification

| Event | Trigger | Properties | Purpose / metric |
|---|---|---|---|
| `landing_viewed` | Landing load | `ref_code?`, `utm_*` | Funnel top |
| `wallets_submitted` | Paste submitted | `wallet_count`, `source` (hero/onboarding/siws), `invalid_count` | Activation |
| `import_started` | Job created | `wallet_count`, `is_anonymous` | Activation |
| `import_completed` | Job done | `duration_ms`, `tx_band`, `swaps_band`, `auto_priced_pct`, `fixit_count`, `reconcile_ok` | Quality, ops |
| `import_failed` | Job failed | `stage`, `error_code` | Ops |
| `link_suggestion_answered` | Confirm/reject | `accepted`, `score_band` | Linking quality |
| `dashboard_viewed` | First view per session | `country`, `year`, `has_fixits` | Engagement |
| `fixit_answered` | Answer | `kind`, `choice`, `was_default` | Quality, UX |
| `disposal_drilldown_opened` | Expand row / figure link | `rule` | Trust/engagement |
| `report_previewed` | Report page view | `year`, `entitled` | Conversion |
| `checkout_started` | Checkout opened | `plan`, `recommended_plan`, `method` | Conversion |
| `purchase_completed` | Server, on entitlement | `plan`, `currency`, `method`, `amount_band`, `referred` | Revenue |
| `report_downloaded` | Download | `format`, `year` | Value delivered |
| `share_link_created` / `share_link_viewed` | Create / view | `expires_days` / `view_n` | Feature adoption |
| `share_card_created` | Render | `template`, `amount_mode`, `show_address` | Growth |
| `referral_visit` | `/r/:code` | `template?` | Growth |
| `account_deleted` | Deletion | `had_purchase` | Churn/privacy |

User context: pseudonymous PostHog distinct ID (random, not the Supabase ID), `country`, `plan`, `is_anonymous`.

---

## 14. Deployment and operations

| Area | Spec |
|---|---|
| Environments | **local** (Supabase CLI, Helius fixtures/mock by default, real Helius key optional), **staging** (separate Supabase project, Stripe test, Helius dev key, Fly app `writeoff-worker-staging`), **production** |
| Version control | GitHub private repo [`kortainbud/writeoff`](https://github.com/kortainbud/writeoff); trunk-based: `main` always deployable; short-lived branches `feat/…`, `fix/…`, `chore/…`; conventional commits |
| CI (GitHub Actions) | On PR: install (frozen lockfile), typecheck, lint, unit + property + fixture tests, integration tests with Supabase local, Playwright smoke on preview URL, dependency and secret scans, RLS policy test |
| CD | Vercel preview per PR; merge to `main` → staging (web + worker + migrations); production promotion is a manual approval (GitHub Environment protection) that runs migrations then deploys worker then web |
| Env vars | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`), `SUPABASE_SECRET_KEY` (`sb_secret_…`, worker/server only), `DATABASE_URL`, `HELIUS_API_KEY`, `HELIUS_RPS`, `COINGECKO_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SOLANA_PAY_RECIPIENT`, `SOLANA_RPC_URL`, `RESEND_API_KEY`, `SENTRY_DSN`, `POSTHOG_KEY`, `UPSTASH_REDIS_REST_URL/TOKEN`, `ENGINE_VERSION` (from package), `APP_URL` |
| Migrations | drizzle-kit generates SQL; humans review; expand-and-contract for breaking changes; never edit an applied migration; prod migrations only through the approved pipeline |
| Rollback | Web: Vercel instant rollback. Worker: Fly release rollback. DB: forward-fix migrations; PITR for disasters (approval required). Engine: `ENGINE_VERSION` pinned per calc run, so old reports stay reproducible; roll back the engine and recalculate |
| Backups | Supabase daily + PITR; storage buckets versioned for `reports`; monthly restore drill; extra snapshot before every prod migration |
| Monitoring and alerts | Sentry errors (web, worker) → email/Telegram; alerts: import failure rate >2% over 15 min, queue depth >200 for 10 min, Helius 429/5xx >5%, price cache gaps, webhook failures, reconcile-failure rate >5%, Helius credits at 80% of budget |
| Incident response | Severity levels (S1: wrong figures in reports or data exposure; S2: imports or payments down; S3: degraded). S1: freeze report generation (feature flag), status banner, notify affected users, root cause, fix, re-run calcs, post-mortem. Data breach: ICO notification within 72 h if required |
| Peak readiness (20–31 Jan) | Scale worker to N instances; consider temporary Helius Business plan; pre-warm price cache; code freeze except fixes from 20 Jan |

**Safe AI-assisted change workflow:**
1. Agents work on branches only, never on `main`, and never with production credentials locally (`.env.local` uses staging/local).
2. Every change lands via PR with CI green and a human review; the agent states what it verified and how.
3. Production migrations, secrets, RLS, payments and registry changes require explicit human approval (§11.4); agents propose and humans apply.
4. Supabase MCP (if used) is connected **read-only** to staging; never to production.
5. Destructive commands (`DROP`, `TRUNCATE`, `rm -rf`, `git push --force`, bucket deletes) are blocked by a Claude Code hook in this repo's `.claude/settings.json` [to configure in Phase 0].

---

## 15. Development roadmap and implementation plan

**Today:** Thu 26 Nov 2026. **UK launch:** Mon 11 Jan 2027. **US launch:** Mon 15 Mar 2027.
"First full build in early December" is read as *the full build starts in early December*. Phase 0 runs now.

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Business (critical path)
  Book UK adviser · PI insurance quotes · entity/VAT/ICO :crit, b1, 2026-11-26, 5d
  Adviser review of method + test pack :crit, b2, 2026-12-16, 14d
  PI insurance bound :b3, 2026-12-01, 30d
  section Build
  P0 Foundations :p0, 2026-11-26, 5d
  P1 Engine core + CLI :crit, p1, 2026-12-01, 11d
  P2 UK tax engine + adviser pack :crit, p2, 2026-12-07, 10d
  P3 App core screens :p3, 2026-12-10, 14d
  P4 Reports, payments, growth :p4, 2026-12-17, 14d
  P5 Closed test + hardening :crit, p5, 2026-12-28, 13d
  P6 Solana Pay (may slip) :p6, 2027-01-06, 5d
  UK launch :milestone, 2027-01-11, 0d
  P7 US engine + exports :p7, 2027-02-01, 40d
  US launch :milestone, 2027-03-15, 0d
```

**Critical path:** adviser booked (this week) → UK engine correct on fixtures (11 Dec) → test pack to adviser (16 Dec) → adviser sign-off (by ~30 Dec) → closed-test fixes → launch. The engine, not the UI, gates everything.

**Lifeboat scope** (if behind on 28 Dec): ship §5.5 "smallest viable product", and move token page, share cards, referrals, accountant link and Solana Pay into the week after launch.

### Phase 0: Foundations (26–30 Nov)
- **Objective:** a repo and environments an agent can build in safely; de-risk the unknowns.
- **Engineering:** pnpm monorepo skeleton (§16.1); Supabase staging + local; Vercel project; Fly app; CI with typecheck/lint/test; Claude Code hooks for destructive commands; split this blueprint into `docs/*` (§17).
- **Spikes (answer before Phase 1):** Helius `getTransactionsForAddress` on a 100k-tx wallet (time, credits, token-account coverage, §6.7 [VERIFY]); Supabase Web3 auth API (ADR-007); SOL/USD minute source terms and gaps (ADR-009).
- **Data:** start the fixture corpus (§12.2) from public transactions.
- **Business:** book the adviser; PI insurance quotes; confirm entity and VAT; **register with the ICO and pay the data protection fee**; create the Stripe 20% referral coupon; recruit 2–3 closed testers; obtain bundle-checker code.
- **Done when:** CI is green on an empty app; spikes are written up in `docs/architecture-decisions.md`; the adviser date is confirmed.

### Phase 1: Engine core + CLI (1–11 Dec)
- **Features:** ING-002 (fetch, raw store, incremental), ENG-001–004, ENG-006, ENG-007, PRC-001, PRC-002 (backfill), reconciliation invariant, venue/fee/Jito registries (seed JSON).
- **Deliverable:** `pnpm writeoff calc --wallets a,b,c --out ./out` produces events, holdings reconciliation and an auto-priced % report.
- **Database:** `transactions`, `raw_pages`, `chain_wallets`, `events`, `event_legs`, `tokens`, price tables, registries.
- **Testing:** the full fixture corpus passes; invariants 1, 2, 5, 7 pass; validation on 3 real and 10 public heavy wallets.
- **Done when:** auto-classified ≥97% on the validation set (99% by launch) and reconciliation passes on ≥90% of wallets with every mismatch explained.

### Phase 2: UK tax engine + adviser pack (7–16 Dec)
- **Features:** TAX-UK-001–004, SOL pool, `tax_parameters`, calc runs, disposals/matches/pool snapshots, year summaries.
- **Testing:** HMRC worked examples; invariants 3, 4, 6, 8; hand-calculated scenarios (§12.4).
- **Deliverable:** **Adviser test pack**: method statement (one page per rule, plain English), 12 worked scenarios with inputs and outputs, the list of [ADVISER] questions (§18.3), and a sample report for a real (consenting) wallet.
- **Done when:** the pack has been sent to the adviser (16 Dec).

### Phase 3: App core (10–23 Dec)
- **Features:** AUTH-001, AUTH-003, ING-001, ING-003 (Realtime), UI-LND (static first), UI-ONB, UI-IMP, UI-DSH, UI-TRD, UI-FIX, UI-SET (incl. deletion), ENG-005 (linking suggestions).
- **Design:** tokens and components (§9.4–9.5) first, then screens; screenshot-verify each at 375/1440.
- **Done when:** a tester can go from landing to dashboard to clearing fix-it items on staging with their real wallets.

### Phase 4: Reports, payments, growth (17–30 Dec)
- **Features:** REP-001, REP-002, REP-004, PAY-001, PAY-002, PAY-004, REP-003, GRW-001–003, UI-TOK, UI-REP, UI-CHK, TAX-INC-001, PRC-003.
- **Done when:** a Stripe test purchase unlocks a downloadable PDF/CSV; an accountant link works; a share card renders with a working referral.

### Phase 5: Closed test and hardening (28 Dec–9 Jan)
- 2–3 heavy traders on real wallets (with consent and NDA-lite); a daily triage of their findings.
- Adviser feedback applied; engine version bumped; re-run test pack.
- Security checklist §11.2; ZAP scan; restore drill; load test (200 concurrent imports); competitor strip re-verified; legal pages; Stripe live mode.
- **Feature freeze: 3 Jan.** Only fixes after that.
- **Done when:** all launch gates in §12.5 pass.

### Phase 6: Solana Pay (6–10 Jan, may slip)
- PAY-003 end-to-end on mainnet with small amounts. If not ready, it ships after launch with no other impact.

### Launch week and season (11–31 Jan)
- Monitor imports, auto-priced %, reconcile failures, tickets; daily engine patch window; peak scaling (§14).

### Phase 7: US (1 Feb–12 Mar)
- TAX-US-001–002 (FIFO/HIFO/Spec ID per wallet, short/long term), USD pricing paths, 8949/Schedule D PDF, TurboTax CSV (spec verified), US copy and legal, US privacy notice, CPA/EA review of the method, US closed test. Wash-sale flag ready if H.R. 9172 is enacted (§2.2).

### Later (P2/P3, in order)
FEAT-RUG (if approved; could ship for UK in late January as a P2 add-on) · CEX deposit registry · tax-loss alerts before 5 April · embedded widget/API for terminals and launchpads · CEX CSV imports · other chains · more countries · accountant workspace.

---

## 16. AI coding agent implementation instructions

### 16.1 Project conventions

**Folder structure**
```
writeoff/
├─ apps/
│  ├─ web/                 # Next.js App Router (UI + /api route handlers)
│  │  ├─ app/(marketing)/  # landing, legal
│  │  ├─ app/app/          # authenticated/anonymous product routes
│  │  ├─ app/a/[token]/    # accountant view
│  │  ├─ app/api/          # route handlers
│  │  ├─ components/       # ui/ (primitives) · features/ (screen sections)
│  │  └─ lib/              # supabase clients, auth, query hooks
│  └─ worker/              # pg-boss job handlers, CLI entry (writeoff calc)
├─ packages/
│  ├─ engine/              # PURE: classify, fees, rent, pricing math, uk/, us/, invariants; fixtures/
│  ├─ chain/               # Helius client, rate limiter, raw storage, normalisation
│  ├─ db/                  # drizzle schema, migrations/, RLS policies (SQL), seed/ (registries JSON)
│  └─ shared/              # zod schemas, types, errors, money/decimal, tax-year utils
├─ docs/                   # §17
├─ .claude/                # skills/, settings.json (hooks)
├─ CLAUDE.md · README.md
```

**Naming:** files `kebab-case.ts`; React components `PascalCase.tsx`; types and interfaces `PascalCase`; functions `camelCase`; DB tables and columns `snake_case`; enums as TS string unions mirrored by Postgres enums; job names `area.verb_noun`; env vars `SCREAMING_SNAKE`.

**Code style:** TypeScript `strict`, `noUncheckedIndexedAccess`; ESLint + Prettier; no `any` (use `unknown` + Zod); no default exports except Next.js pages/layouts; amounts never as `number` (use `bigint` or the `Decimal` wrapper from `packages/shared/money`).

**Error handling:** typed error classes with codes from `packages/shared/errors.ts`; route handlers map errors to the §10.1 envelope; the engine never throws for data problems: it returns `fixit` items and `warnings`; it throws only on programmer errors and invariant violations.

**Logging:** pino JSON with `requestId`/`jobId`/`userIdHash`; never log addresses, emails, tokens or keys in clear.

**Documentation:** each package has a short README; public functions in `engine` have TSDoc with a rule reference (e.g. `@see HMRC CRYPTO22200`); decisions go in `docs/architecture-decisions.md`.

### 16.2 Agent behaviour (copy into CLAUDE.md)

1. Read `CLAUDE.md`, then the relevant `docs/*` (this blueprint split per §17) before implementing. For engine work, read `docs/tax-engine.md` and the fixture README first.
2. Inspect the repository before changing it; never assume a file, function, table or endpoint exists without checking.
3. Follow the approved architecture (§6.8). Ask before any material architectural change, new service, or new dependency category.
4. Ask when a business or tax rule is ambiguous; never invent tax treatment. Items tagged [ADVISER] stay configurable and default to the documented choice.
5. Verify version-sensitive APIs (Helius, Supabase Auth, Stripe, Solana Pay, Next.js, TurboTax format) against current docs before coding against them.
6. Never fabricate functionality, data, prices or test results. Never hard-code a price or FX rate as a fallback.
7. Never silently change the database schema: every change is a migration file plus RLS policy plus a note in `docs/database-schema.md`.
8. Destructive operations (dropping or truncating data, deleting storage, force-pushing, prod migrations, secret changes) require explicit human approval.
9. Implement incrementally: small PRs, each with tests; engine changes come with fixtures.
10. Before declaring done: run `pnpm typecheck` (tsc --noEmit), `pnpm lint`, `pnpm test`; for UI, screenshot-verify at 375 and 1440 in the states listed in §9.3.
11. Report honestly: list what's incomplete, what wasn't verified, and any test that was skipped or failed.
12. Keep money as decimals or base-unit bigints. A float in a money path is a bug.
13. Bumping `ENGINE_VERSION` (minor or major) changes users' figures: document why in `docs/engine-changelog.md`.

### 16.3 Project skills to create (`.claude/skills/`)

| Skill | Purpose | Activates when | Key instructions / docs | Expected behaviour |
|---|---|---|---|---|
| `engine-change` | Safe changes to classification, pricing or tax rules | Editing `packages/engine/**` | Read `docs/tax-engine.md`, invariants §12.3, fixture workflow; cite the HMRC/IRS reference; add fixtures; run property tests; update the engine changelog | Never changes a snapshot without explaining the diff; flags [ADVISER] impacts |
| `fixture-add` | Capture a mainnet transaction as a test fixture | "add fixture", unknown event in validation | Script `pnpm fixture:add <sig> --label …`; scrub nothing (public data); write the expected classification by hand, then compare | Produces fixture + pending snapshot for human review |
| `db-migration` | Schema changes | Editing `packages/db/schema/**` | drizzle-kit generate; review SQL; add RLS; update `docs/database-schema.md`; never apply to prod | Migration PR with RLS test |
| `ui-verify` | Visual and state verification | Any UI change | Design tokens §9.4; screenshot 375/1440, dark/light; check `getBoundingClientRect` alignment; axe run | Screenshots attached; states checklist |
| `registry-update` | Add venue/fee/Jito/creator/spam addresses | New venue or fee account | Evidence (≥3 tx signatures), source link, `valid_from`; seed JSON PR only | Human approves; no direct DB writes |
| `release` | Staging → prod promotion | "release", "deploy prod" | Checklist: CI green, migrations reviewed, backup snapshot, approval, smoke tests, rollback plan | Stops at the approval step |

### 16.4 MCP integrations

| MCP | Contribution | Boundary |
|---|---|---|
| Supabase MCP | Inspect schema, run read queries, check RLS on **staging/local** | Read-only; never production |
| Vercel MCP (already connected) | Deployment status, build and runtime logs, env inspection | No prod env edits without approval |
| Stripe MCP | Products/prices setup, test-mode checkouts, webhook inspection | Test mode by default |
| Sentry MCP | Pull errors into debugging sessions | Read-only |
| Chrome DevTools MCP (already connected) | Screenshot and DOM verification of UI states | Local/staging only |
| Helius docs / MCP [VERIFY availability] | Up-to-date RPC method docs during ingestion work | Docs only; no keys in prompts |
| Figma MCP (already connected) | Only if screens are designed in Figma first | — |

Not recommended: any MCP with write access to production data; generic web-scraping MCPs for pricing (prices come from defined sources only).

---

## 17. Project documentation deliverables

| File | Responsibility | References |
|---|---|---|
| `README.md` | What it is, how to run locally, scripts, links to docs | CLAUDE.md, docs/ |
| `CLAUDE.md` | Agent rules (§16.2), commands, guardrails, doc map | all docs |
| `docs/BLUEPRINT.md` | This document: the source of truth until split; afterwards an index plus decision register | — |
| `docs/product-overview.md` | §0, §1, §3 | PRD |
| `docs/product-requirements.md` | §5 (IDs are canonical here) | flows, design |
| `docs/user-flows.md` | §4 diagrams and states | PRD IDs |
| `docs/tax-engine.md` | **(added)** Rules per jurisdiction, [ADVISER] items, invariants, numeric policy, fixture workflow | HMRC/IRS sources |
| `docs/architecture.md` | §6.1–6.7 | ADRs |
| `docs/architecture-decisions.md` | §6.8 ADRs plus new ones (append-only) | — |
| `docs/database-schema.md` | §7 (mirrors `packages/db/schema`) | migrations |
| `docs/api-specification.md` | §10 | shared Zod schemas |
| `docs/design-system.md` | §9.1, §9.4–9.8 | `apps/web` tokens |
| `docs/security.md` | §11 | ops |
| `docs/testing-strategy.md` | §12 | tax-engine |
| `docs/analytics.md` | §13 | — |
| `docs/deployment.md` | §14 | security |
| `docs/implementation-roadmap.md` | §15 (living, with dates and status) | PRD IDs |
| `docs/engine-changelog.md` | **(added)** Every ENGINE_VERSION change and its user impact | tax-engine |
| `docs/brief/` | Founder brief (immutable input) | — |

Rule: each fact lives in one file; others link to it by section or requirement ID.

---

## 18. Final review and decision register

### 18.1 Critical review

| Type | Finding |
|---|---|
| **Missing requirements** | SOL cost basis for exchange inflows (G-01) and exchange outflows (G-02); swap definition (G-03); estimate inputs (G-04); UK-day boundary (G-05); VAT/sales tax (G-14); refund policy text; referral reward (G-10); ICO registration; consumer-law checkout consent |
| **Contradictions** | Beta size (resolved: 2–3); Solana Pay timing (resolved: last); "previous years" vs "full report" (proposed G-08) |
| **Unnecessary complexity to avoid** | Rust worker; Redis queue; per-DEX parsers; AI anywhere in calc; teams/orgs; multi-currency beyond GBP/USD; real-time price streaming |
| **Technical risks** | Helius token-account coverage [VERIFY]; minute price gaps pre-2021; bot wallets with 500k+ tx; Token-2022 edge cases; Supabase Web3 auth maturity; Postgres row growth (mitigated by partitioning and not persisting deltas) |
| **Product risks** | Trust when defaults are applied (G-01); "trading vs investment" status of extreme traders (G-13); flat-price copycats |
| **Unvalidated assumptions** | §2.6 A-01…A-07 |
| **Security issues** | Identity ↔ wallet ↔ tax linkage is the crown jewel (§7.5); malicious token metadata; supply-chain attacks targeting crypto devs |
| **Cost risks** | Peak-week Helius overage (still small); a Business plan upgrade for RPS if concurrency demands ($499/mo for a month) |
| **Scalability concerns** | 200 concurrent imports in late January: worker autoscale + global rate limiter |
| **Postpone** | Solana Pay (allowed to slip), FEAT-RUG (pending approval), support assistant, token page if behind, Unlimited prior-year reports for years before the user's first activity (no-op) |

### 18.2 Decision register

| # | Decision | Recommendation | Reason | Status |
|---|---|---|---|---|
| D-01 | Engine approach | Balance-change engine, no per-DEX parsers | Venue-agnostic, cheaper to maintain | Approved |
| D-02 | MVP scope | Brief MVP + token page + settings; Solana Pay last | Founder decision; settings needed for deletion | Approved |
| D-03 | Full-history calculation; prior-year reports gated to Unlimited | As decided | S104 needs full history | Approved |
| D-04 | Security from closed test | §11.2 gate before testers | Real wallets and figures | Approved |
| D-05 | Store raw transactions | Store (gzipped), re-fetch incrementally | Negligible cost; reproducibility; outage resilience | Approved recommendation (answers brief open question) |
| D-06 | Worker language | Node/TypeScript | Shared engine code; solo dev | Approved recommendation |
| D-07 | Job queue | pg-boss on Supabase | No extra infra | Approved recommendation |
| D-08 | ORM | Drizzle | Lighter, closer to SQL, handles large batch inserts, clean with Supabase | **Approved** (26 Nov) |
| D-09 | Worker hosting | Fly.io London, with Supabase in London | Same region avoids slow round trips during large imports | **Approved** (26 Nov) |
| D-10 | Price sources | Coinbase SOL-USD 1-min, Binance fallback; Bank of England daily USD/GBP; USDC = $1; cached once, shared | Free, deep history, real USD; an official daily FX rate is a reasonable, consistent method | **Approved** (26 Nov); adviser confirms in method review |
| D-11 | Auth | Supabase Auth Web3 SIWS + anonymous + email | RLS integration; anonymous preview | Approved recommendation (verified 26 Nov: Supabase "Sign in with Web3" supports all Solana wallets via an EIP-4361-style signed message; validates signature, 10-min timestamp window, domain/URI against redirect URLs; enable Solana only, plus Web3 rate limits) |
| D-12 | No AI in calc path | Deterministic engine only | Correctness and auditability | Approved recommendation |
| D-13 | Swap definition for plan limits | A successful transaction that changes a token position (buy or sell); failed txs, own-wallet transfers and spam don't count | Users never feel penalised for things they didn't do | **Approved** (26 Nov) |
| D-14 | Plan years and upgrades | One purchase per tax year (UK 6 Apr–5 Apr); Unlimited also unlocks earlier years (brief); upgrade = pay the difference | Matches the brief; fair and simple in Stripe | **Approved** (26 Nov) |
| D-15 | Default for unknown inbound SOL | Acquisition at market value at receipt, surfaced in fix-it above a threshold | Only workable default without CEX data | Requires validation (adviser) |
| D-16 | Outbound to unknown address | Fix-it: own exchange (non-disposal) vs payment (disposal); default non-disposal for known CEX deposit addresses, otherwise ask | Avoids phantom disposals | Requires validation (adviser) |
| D-17 | Fees as allowable costs vs SOL disposals | Engine supports both; default per adviser | Treatment uncertain for priority fees/tips | Requires validation (adviser) |
| D-18 | UK day boundary | Europe/London calendar days | HMRC rules are UK-day based | Requires validation (adviser) |
| D-19 | Creator fees | Income, separate section, flagged | Brief + open question | Requires validation (adviser) |
| D-20 | High-frequency "trading" warning | Show above a threshold, adviser-worded | Badges-of-trade risk | Requires validation (adviser) |
| D-21 | Stablecoin exemption | Dated flag from 6 Apr 2027, off; no impact on 2025/26 or 2026/27 | Draft legislation effective date | Approved recommendation (re-check after Finance Bill) |
| D-22 | Rugged/dead token loss claims (FEAT-RUG) | Build as P2 after launch; engine supports `deemed_disposal` now | Valuable but not launch-critical; adviser needed | Requires my approval |
| D-23 | Referral reward | 20% off for the friend; 20% credit for the referrer (purchase credit only) | Simple, margin-safe; cash/USDC rewards bring fraud and admin | **Approved** (26 Nov) |
| D-24 | Competitor strip | Only verified, dated prices | Advertising rules; brief requirement | Approved recommendation |
| D-25 | VAT/sales tax handling | Stripe Tax now; evaluate a merchant of record | Threshold proximity | Requires my approval |
| D-26 | Anonymous preview without sign-in | Yes, ≤3 wallets, rate-limited | Hero box = product | Approved recommendation |
| D-27 | Share-card privacy defaults | Address off; amounts on (toggle to %/hidden) | Doxxing risk | Approved recommendation |
| D-28 | Fonts | Geist + Geist Mono | Brief allows Inter or Geist; Geist is less generic | Approved recommendation |
| D-29 | Repo name and visibility | `kortainbud/writeoff` | Product renamed to Writeoff on 26 Nov | **Approved** (26 Nov) |
| D-30 | Closed-test cohort | 2–3 heavy traders now; widen to ~20 at launch week if stable | Request overrides brief | Approved |
| D-31 | Specific ID (US) in MVP | Standing-order Spec ID (HIFO/LIFO) only; lot-picking UI later | Scope | Requires my approval |
| D-32 | Holdings price provider (PRC-004) | DexScreener or Birdeye | Display only | Requires further research |

### 18.3 Questions for the UK tax adviser (send with the test pack)

1. Is the SOL Section 104 pool approach (every SOL→token buy is a SOL disposal at the token's GBP cost) correct, including same-day/30-day matching for SOL?
2. Are network fees, priority fees, Jito tips and platform fees allowable costs of the trade? Is SOL spent on fees itself a disposal?
3. Is a minute-level SOL/USD (exchange source) × daily BoE USD/GBP a reasonable and consistent valuation basis?
4. Default for SOL received from an exchange with unknown cost: market value at receipt. Acceptable as a presented default with disclosure?
5. Creator fees: income (miscellaneous/trading) or capital? How should they be presented?
6. At what activity level should we warn that the user may be trading (income)? Suggested wording?
7. Token-account rent deposit and refund: confirm it's not a disposal or acquisition.
8. Airdrops and unsolicited tokens: acquisition cost and income treatment.
9. Negligible value claims for dead tokens: whole-pool requirement, claim timing (s24(2)), and evidence standard.
10. SA108 2025/26 cryptoasset box mapping and required attachments/computations.
11. Wording of "not tax advice" and the report's adviser-review notice.
12. Any impact of the draft stablecoin exemption before 6 Apr 2027 (expect none).
13. When memecoins are bought and sold with USDC (G-19), is each USDC spend a disposal of USDC matched under same-day/30-day/S104, with GBP gains from USD/GBP movement? Any simplification HMRC accepts for stablecoins before 6 Apr 2027?
14. Gasless trades (G-20): if a platform takes its fee from the USDC leg rather than as a SOL network fee, is it an allowable incidental cost?

---

## 19. Closing summary

1. **Executive product summary:** see §0. Writeoff turns any number of Solana memecoin swaps into a correct, explainable UK (then US) tax report, priced from the trade itself, for one flat price per year.
2. **Recommended MVP scope:** P0 + P1 in §5.5. Solana Pay may slip; FEAT-RUG awaits approval. Lifeboat scope is defined in §15.
3. **Technology stack:** Next.js + TypeScript + Tailwind v4 on Vercel · Node/TS worker on Fly.io with pg-boss · Supabase (Postgres, Auth with SIWS + anonymous, Storage, Realtime) in London · Drizzle · Helius · Coinbase (Binance fallback) + Bank of England pricing · Stripe (+Tax) and Solana Pay · Sentry, PostHog EU, Resend, Upstash. Justified in §6 and ADRs.
4. **System architecture overview:** §6.1 diagram. A pure, versioned engine package is fed by an ingestion worker; results are stored per calc run and every figure traces to Solscan.
5. **Critical decisions:** approved on 26 Nov: D-08 Drizzle, D-09 Fly London, D-10 prices, D-13 swap definition, D-14 plan years/upgrades, D-23 referrals, ICO registration. Still open: D-11 auth (spike), D-15–D-20 adviser validations, D-22 rug claims, D-25 VAT, D-31 Spec ID, D-32 holdings prices.
6. **Outstanding questions and assumptions:** §2.4 gaps, §2.6 assumptions, §18.3 adviser questions; business items: adviser booking, PI insurance, entity/VAT, ICO registration (decided, to do), product name and domain, bundle-checker code.
7. **Implementation roadmap:** §15. Engine (1–11 Dec) → UK engine + adviser pack (16 Dec) → app (to 23 Dec) → reports/payments (to 30 Dec) → closed test + freeze (3 Jan) → Solana Pay → launch 11 Jan → US 15 Mar.

### 8. Readiness assessment

| Area | Ready to build? | Blocker / next step |
|---|---|---|
| Repo, environments, CI | **Yes** | None (repo is `kortainbud/writeoff`) |
| Ingestion (Helius) | **Yes, after a 1-day spike** | Verify token-account coverage and 100k-tx timing |
| Balance-change engine | **Yes** | Fixture corpus capture starts now |
| Pricing | **Yes** | D-10 approved; verify Coinbase/Binance API terms and the Coinbase history start date in the Phase 0 spike |
| UK tax engine | **Yes to build; no to ship** | Adviser sign-off required; the adviser isn't booked yet (critical path) |
| US tax engine | Not yet (Feb) | TurboTax CSV spec; CPA/EA review |
| App screens | **Yes** | Design tokens defined; no Figma needed unless the founder wants it |
| Auth | **Yes, after a short spike** | Confirm Supabase Web3 auth API |
| Payments (Stripe) | **Mostly** | Entity, VAT approach (D-25), refund policy text |
| Solana Pay | Yes (scheduled last) | Recipient wallet; bookkeeping approach |
| Share cards and referrals | **Yes** | D-23 approved |
| Legal and compliance | **No** | PI insurance, ICO registration (decided, file this week), privacy notice, terms, adviser-approved disclaimers |
| FEAT-RUG | No | Founder approval + adviser input |

**Bottom line:** engineering can start today on Phase 0 and the engine. The launch is gated by business items more than by code: booking the adviser this week and binding PI insurance are the two things that can't slip.
