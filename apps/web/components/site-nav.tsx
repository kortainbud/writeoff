import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { PixelIcon } from "@/components/pixel-icon";
import { PRODUCTS } from "@/lib/site";

/** Products menu: opens on hover and on keyboard focus (no script needed). */
export function ProductsMenu() {
  return (
    <div className="group relative max-sm:hidden">
      <button type="button" className="flex items-center gap-1 font-medium text-(--lc-subtle) hover:text-(--lc-main) group-focus-within:text-(--lc-main)">
        Products
        <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden className="mt-0.5 opacity-70"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      </button>
      <div className="invisible absolute left-1/2 top-full z-50 w-[380px] -translate-x-1/2 pt-3 opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <div className="rounded-xl border border-(--lc-line) bg-[#1c1917] p-2 shadow-2xl">
          {PRODUCTS.map((p) => (
            <Link key={p.slug} href={`/products/${p.slug}`} data-pixel-hover className="flex items-center gap-3.5 rounded-lg px-3 py-2.5 no-underline hover:bg-white/5 focus-visible:bg-white/5">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/30">
                <PixelIcon name={p.icon} size={30} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-(--lc-main)">{p.name}</span>
                <span className="block text-[13px] leading-5 text-(--lc-muted)">{p.line}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Top bar for the marketing pages outside the landing page. */
export function SiteNav() {
  return (
    <nav className="lc-nav px-4 backdrop-blur-xl" aria-label="Main">
      <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
        <Link href="/" className="flex select-none items-center gap-1.5 rounded-md">
          <BrandMark className="h-8 w-8" />
          <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
        </Link>
        <div className="flex items-center gap-6 max-sm:gap-3">
          <div className="flex items-center gap-6 font-medium text-(--lc-subtle) max-sm:gap-4 [&_a:hover]:text-(--lc-main)">
            <ProductsMenu />
            <Link href="/pricing">Pricing</Link>
            <Link className="max-sm:hidden" href="/guide">Tax guide</Link>
            <Link className="max-sm:hidden" href="/app">Log in</Link>
          </div>
          <Link href="/app/start" className="lc-btn lc-btn-dark px-4 py-2 text-sm max-sm:px-3">Start free</Link>
        </div>
      </div>
    </nav>
  );
}
