import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { FOOTER } from "@/lib/site";

/** Site-wide footer: Products, Resources, Company, Legal. */
export function SiteFooter() {
  return (
    <footer className="border-t border-(--lc-line) py-14">
      <div className="lc-cell flex gap-12 max-lg:flex-col">
        <div className="flex flex-col gap-2 lg:w-64 lg:shrink-0">
          <Link href="/" className="-ml-1 flex select-none items-center gap-1 text-base font-bold tracking-tight text-(--lc-main) no-underline">
            <BrandMark className="-mt-0.5 mr-1 h-6 w-6" />
            Writeoff
          </Link>
          <p className="max-w-[26ch] text-sm leading-5 text-(--lc-muted)">Crypto tax for Solana memecoin traders, worked out from the trades themselves.</p>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4">
          {FOOTER.map((col) => (
            <div key={col.title} className="flex flex-col gap-3">
              <div className="text-sm font-medium text-(--lc-main)">{col.title}</div>
              {col.links.map(([t, href]) => (
                <Link key={href} href={href} className="text-sm text-(--lc-muted) no-underline transition-colors hover:text-(--lc-main)">
                  {t}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="lc-cell mt-10 font-mono text-xs text-stone-500">© 2026 Writeoff. Software, not tax advice.</div>
    </footer>
  );
}
