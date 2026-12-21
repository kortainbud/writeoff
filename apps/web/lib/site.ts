import type { IconKey } from "@/components/landing/icons";

/** Marketing-site structure: footer columns, product list and contact addresses. */

export interface Product {
  slug: string;
  name: string;
  /** One line for menus and cards. */
  line: string;
  /** Pixel icon shown in the Products menu and on the product page. */
  icon: IconKey;
}

export const PRODUCTS: Product[] = [
  { slug: "memecoin-tax-calculator", name: "Memecoin tax calculator", line: "Work out the tax on your trades, or get it from your wallets", icon: "report" },
  { slug: "profit-calculator", name: "Memecoin profit calculator", line: "Real profit on a trade after every fee and tip", icon: "coin" },
  { slug: "portfolio-tracker", name: "Memecoin portfolio tracker", line: "What you hold, what you paid and what you made, per token", icon: "wallet" },
];

export const FOOTER: { title: string; links: [string, string][] }[] = [
  { title: "Products", links: PRODUCTS.map((p) => [p.name, `/products/${p.slug}`]) },
  { title: "Resources", links: [["Pricing", "/pricing"], ["Help and support", "/help"], ["Tax guide", "/guide"], ["Glossary", "/glossary"]] },
  { title: "Company", links: [["About", "/about"], ["Partners", "/partners"], ["Affiliates", "/affiliates"]] },
  {
    title: "Legal",
    links: [
      ["Privacy policy", "/legal/privacy"],
      ["Terms of service", "/legal/terms"],
      ["Refund policy", "/legal/refunds"],
      ["Disclaimer", "/legal/not-tax-advice"],
      ["Security", "/legal/security"],
      ["Cookie preferences", "/legal/cookie-preferences"],
    ],
  },
];

/**
 * Contact addresses. null until the founder sets them up; pages then say the channel opens before
 * launch instead of showing a made-up address.
 */
/** Who runs Writeoff, for the legal pages. null = left out until there is one. */
export const COMPANY = {
  name: null as string | null,
  address: null as string | null,
  ico: null as string | null,
};

export const CONTACT = {
  support: null as string | null,
  partners: null as string | null,
  affiliates: null as string | null,
};
