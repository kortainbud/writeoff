/** Marketing-site structure: footer columns, product list and contact addresses. */

export interface Product {
  slug: string;
  name: string;
  /** One line for menus and cards. */
  line: string;
}

export const PRODUCTS: Product[] = [
  { slug: "crypto-tax-calculator", name: "Crypto tax calculator", line: "Tax figures for every Solana wallet you trade from" },
  { slug: "memecoin-tax-calculator", name: "Memecoin tax calculator", line: "pump.fun and new tokens priced from the trade itself" },
  { slug: "portfolio-tracker", name: "Memecoin portfolio tracker", line: "What you hold, what you paid and what you made, per token" },
  { slug: "profit-calculator", name: "Memecoin profit calculator", line: "Real profit per trade and per token, after fees" },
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
export const CONTACT = {
  support: null as string | null,
  partners: null as string | null,
  affiliates: null as string | null,
};
