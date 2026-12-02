import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { LegalNav } from "./nav";

/** Legal pages: same frame as the site, a side list of documents, readable text column. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lc">
      <div className="lc-frame flex min-h-dvh flex-col">
        <SiteNav />
        <main className="lc-cell grid flex-1 gap-12 py-14 max-sm:py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
          <LegalNav />
          <article className="legal max-w-[72ch]">{children}</article>
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
