import type { Metadata } from "next";
import { Cards, Closing, Hero } from "../blocks";

export const metadata: Metadata = { title: "About", description: "Why Writeoff exists and how it works." };

export default function About() {
  return (
    <>
      <Hero
        tag="about"
        title="Tax software for people who trade a thousand times a year."
        lead="Writeoff exists because memecoin traders were being failed by tools built for people who buy Bitcoin twice a year. Per-transaction pricing, missing token prices and spreadsheets that take weekends to fix."
        cta={false}
      />
      <Cards
        title="What we believe"
        items={[
          { tag: "Price it from the trade", color: "#4AB35A", art: "radial", body: "A memecoin's value is whatever you paid for it in SOL or USDC. We read that from the chain instead of hoping a price list knows the token." },
          { tag: "Show the working", color: "#A97DE7", art: "lines", body: "Every figure can be opened down to the trades behind it, with a Solscan link. If you can't check a number, you shouldn't have to trust it." },
          { tag: "One fair price", color: "#01B39F", art: "orbits", body: "Heavy traders shouldn't pay more per trade than everyone else. One price per tax year, and you see your figures before you pay." },
        ]}
      />
      <Closing title="Try it on your own wallets." sub="The preview is free and needs no sign-up." />
    </>
  );
}
