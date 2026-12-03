import type { Metadata } from "next";
import { ARTICLES, CATEGORIES, START_HERE } from "@/lib/guide/articles";
import { Closing } from "../blocks";
import { GuideHub } from "./hub";

export const metadata: Metadata = {
  title: "Memecoin tax guide",
  description: "Plain-English guides to memecoin and crypto tax: what's taxable, calculating gains, writing off losses, lowering your tax and filing in the UK and US.",
};

/** Tax guide hub. Articles live in lib/guide/articles.tsx; general information, not tax advice. */
export default function Guide() {
  const meta = ARTICLES.map(({ slug, title, description, category, region, minutes }) => ({ slug, title, description, category, region, minutes }));
  return (
    <>
      <GuideHub articles={meta} categories={CATEGORIES} startHere={START_HERE} />
      <Closing title="Rather not do it by hand?" sub="Paste your wallets and Writeoff works it all out. Free to check." />
    </>
  );
}
