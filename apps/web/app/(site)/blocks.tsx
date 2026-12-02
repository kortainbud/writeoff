import Link from "next/link";
import type { ReactNode } from "react";
import { Halftone, type HalftoneVariant } from "@/components/landing/halftone";

/** Building blocks for the marketing pages, in the landing page's lc style. */

export function Hero({ tag, title, lead, cta = true, children }: { tag: string; title: ReactNode; lead: ReactNode; cta?: boolean; children?: ReactNode }) {
  return (
    <section className="lc-fill">
      <div className="lc-scheme-light overflow-hidden rounded-xl bg-[#0b1d0b] px-12 py-14 max-sm:px-6 max-sm:py-10">
        <span className="inline-flex rounded-lg border border-white/30 px-3 py-1 font-mono text-sm text-stone-200">{tag}</span>
        <h1 className="mt-6 max-w-[22ch] font-mono text-[clamp(1.75rem,1.4rem+2.4vw,3rem)] font-[350] leading-[1.05] tracking-tighter text-white">{title}</h1>
        <p className="mt-6 max-w-[56ch] text-balance text-xl leading-snug text-stone-200 max-sm:text-lg">{lead}</p>
        {cta ? (
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/app/start" className="lc-btn lc-btn-light">Paste your wallets</Link>
            <Link href="/pricing" className="lc-btn lc-btn-outline-light">Pricing</Link>
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

export function Cards({ title, items }: { title?: string; items: { tag: string; body: string; color: string; art?: HalftoneVariant }[] }) {
  return (
    <section className="lc-fill">
      {title ? <h2 className="lc-cell lc-h2 pb-6 pt-10 max-sm:pt-6">{title}</h2> : null}
      <div className="grid gap-2 md:grid-cols-3">
        {items.map((c) => (
          <div key={c.tag} className="lc-card flex flex-col p-6">
            <span className="lc-card-tag">
              <span className="lc-card-tag-mark" style={{ color: c.color }}>✲</span>
              {c.tag}
            </span>
            <p className="mt-4 text-[15px] leading-relaxed text-(--lc-subtle)">{c.body}</p>
            {c.art ? (
              <div className="mt-auto flex justify-end pt-6" aria-hidden>
                <Halftone variant={c.art} color={c.color} size={96} />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Numbered steps, one per row. */
export function Steps({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <section className="lc-fill">
      <div className="lc-card p-8 max-sm:p-6">
        <h2 className="text-2xl font-semibold tracking-tight text-(--lc-main)">{title}</h2>
        <ol className="mt-6 divide-y divide-(--lc-line)">
          {items.map(([t, d], i) => (
            <li key={t} className="flex gap-5 py-4">
              <span className="font-mono text-sm text-[#a7e68f]">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <p className="font-medium text-(--lc-main)">{t}</p>
                <p className="mt-1 text-[15px] text-(--lc-muted)">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Closing({ title, sub, href = "/app/start", label = "Paste your wallets" }: { title: string; sub: string; href?: string; label?: string }) {
  return (
    <section className="lc-fill pb-2">
      <div className="lc-scheme-light flex items-center justify-between gap-8 rounded-xl bg-neutral-900 px-12 py-12 max-md:flex-col max-md:items-start max-sm:px-6">
        <h2 className="lc-h4 max-w-[40ch] text-pretty">
          <span className="text-white">{title}</span> <span className="text-stone-400">{sub}</span>
        </h2>
        <Link href={href} className="lc-btn lc-btn-green shrink-0">{label}</Link>
      </div>
    </section>
  );
}

/** Long-form text (guide, glossary, about) in the legal pages' typography. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <section className="lc-cell py-14 max-sm:py-10">
      <article className="legal mx-auto max-w-[72ch]">{children}</article>
    </section>
  );
}
