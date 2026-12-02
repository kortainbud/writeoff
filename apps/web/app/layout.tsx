import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cascadia_Mono, Inter } from "next/font/google";
import { GeistPixelCircle } from "geist/font/pixel/circle";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const cascadia = Cascadia_Mono({ subsets: ["latin"], variable: "--font-cascadia", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Writeoff: Solana memecoin tax, one price", template: "%s · Writeoff" },
  description: "Paste your wallets, get your tax report. Any number of swaps, one price.",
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
