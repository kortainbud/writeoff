import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cascadia_Mono, Inter } from "next/font/google";
import { GeistPixelCircle } from "geist/font/pixel/circle";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const cascadia = Cascadia_Mono({ subsets: ["latin"], variable: "--font-cascadia", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Writeoff: Solana memecoin tax calculator", template: "%s · Writeoff" },
  description: "Work out the tax on your Solana memecoin trades. Paste your wallets, see what you owe under HMRC rules, and get the figures for your Self Assessment return. One price per tax year.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0C0A09" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${cascadia.variable} ${GeistPixelCircle.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
