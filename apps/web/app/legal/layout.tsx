import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand";
import { LegalNav } from "./nav";

/** Legal pages: same frame as the site, a side list of documents, readable text column. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lc">
      <div className="lc-frame flex min-h-dvh flex-col">
        <nav className="lc-nav px-4 backdrop-blur-xl" aria-label="Main">
          <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
            <Link href="/" className="flex select-none items-center gap-1.5 rounded-md">
              <BrandMark className="h-8 w-8" />
              <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
            </Link>
            <Link href="/app/start" className="lc-btn lc-btn-dark px-4 py-2 text-sm">Start free</Link>
          </div>
        </nav>
        <main className="lc-cell grid flex-1 gap-12 py-14 max-sm:py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
          <LegalNav />
          <article className="legal max-w-[72ch]">{children}</article>
        </main>
        <footer className="lc-cell border-t border-(--lc-line) py-8 font-mono text-xs text-stone-500">
          © 2026 Writeoff. Software, not tax advice.
        </footer>
      </div>
    </div>
  );
}
