import type { Metadata } from "next";
import { CONTACT } from "@/lib/site";
import { Cards, Closing, Hero, Steps } from "../blocks";

export const metadata: Metadata = { title: "Affiliates", description: "Recommend Writeoff to the traders who follow you." };

/** Commission terms are not decided yet (BLUEPRINT D-23 covers user referrals only), so none are stated. */
export default function Affiliates() {
  return (
    <>
      <Hero
        tag="affiliates"
        title="Recommend Writeoff to traders who need it."
        lead="Creators, callers and communities: your followers trade thousands of memecoins and dread tax season. Point them to a tool that actually handles it."
        cta={false}
      />
      <Cards
        title="Why recommend Writeoff"
        items={[
          { tag: "Easy to say yes to", color: "#4AB35A", art: "radial", body: "Your audience sees their own figures free, with no sign-up, before they pay anything." },
          { tag: "Made for heavy traders", color: "#A97DE7", art: "lines", body: "One flat price per year, however many swaps, and every pump.fun token priced from the trade itself." },
          { tag: "Nothing to explain", color: "#01B39F", art: "orbits", body: "Paste wallets, answer a few questions, download. Your followers won't come back to you with questions." },
        ]}
      />
      <Steps
        title="How it works"
        items={[
          ["Apply", "Tell us where you post and roughly how many traders you reach."],
          ["Get your link", "A personal link that tracks the traders you send."],
          ["Earn when they buy", "Commission terms are shared when you're approved."],
        ]}
      />
      <Closing
        title="Become an affiliate."
        sub={CONTACT.affiliates ? `Email ${CONTACT.affiliates} to apply.` : "Affiliate applications open before launch."}
        href={CONTACT.affiliates ? `mailto:${CONTACT.affiliates}?subject=Writeoff%20affiliate` : "/help#contact"}
        label={CONTACT.affiliates ? "Apply" : "Contact us"}
      />
    </>
  );
}
