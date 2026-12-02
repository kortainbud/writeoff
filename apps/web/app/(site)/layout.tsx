import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";

/** Marketing pages (products, resources, company): site nav, content, site footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lc">
      <div className="lc-frame flex min-h-dvh flex-col">
        <SiteNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </div>
    </div>
  );
}
