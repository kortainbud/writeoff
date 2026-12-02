import type { Metadata } from "next";
import { CONTACT } from "@/lib/site";
import { Cards, Closing, Hero, Steps } from "../blocks";

export const metadata: Metadata = { title: "Partners", description: "Accountants, tax firms and trading tools: work with Writeoff." };

export default function Partners() {
  return (
    <>
      <Hero
        tag="partners"
        title="Bring memecoin clients without the spreadsheet weekend."
        lead="For accountants, tax firms and the tools traders already use. Writeoff turns thousands of Solana trades into figures you can check line by line."
        cta={false}
      />
      <Cards
        title="Why partner with Writeoff"
        items={[
          { tag: "Accountants and tax firms", color: "#4AB35A", art: "lines", body: "Your client pastes their wallets; you get every disposal, how it was matched and the totals for the return, each traceable to the transaction on Solscan." },
          { tag: "Trading tools and communities", color: "#A97DE7", art: "orbits", body: "Give your users a straight answer at tax time. Writeoff reads trades from any Solana app, so it works with whatever they trade on." },
          { tag: "Built to be checked", color: "#01B39F", art: "radial", body: "No black box: every figure opens down to the trades behind it, and anything uncertain is asked, not guessed." },
        ]}
      />
      <Steps
        title="How partnering works"
        items={[
          ["Tell us about your practice or product", "Who your clients or users are and how many trade Solana memecoins."],
          ["We set you up", "A walkthrough of the report and the accountant view, and a way to send clients to Writeoff."],
          ["Your clients file with confidence", "They see their figures free first, and you get a report you can check."],
        ]}
      />
      <Closing
        title="Become a partner."
        sub={CONTACT.partners ? `Email ${CONTACT.partners} and we'll be in touch.` : "Partner applications open before launch."}
        href={CONTACT.partners ? `mailto:${CONTACT.partners}?subject=Partner%20with%20Writeoff` : "/help#contact"}
        label={CONTACT.partners ? "Get in touch" : "Contact us"}
      />
    </>
  );
}
