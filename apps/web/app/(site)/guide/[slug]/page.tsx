import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import type { IconKey } from "@/components/landing/icons";
import { PixelIcon } from "@/components/pixel-icon";
import { ARTICLES, articleBySlug, CATEGORY_COLOR, type Article } from "@/lib/guide/articles";
import { Closing } from "../../blocks";
import { ArticleCard } from "../hub";
import { ReadingProgress, Toc } from "./reading";

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = articleBySlug((await params).slug);
  return a ? { title: a.title, description: a.description } : {};
}

const TOOLS: Record<NonNullable<Article["tool"]>, { href: string; icon: IconKey; title: string; body: string; cta: string }> = {
  tax: { href: "/products/memecoin-tax-calculator", icon: "report", title: "Try the free tax calculator", body: "Type in a few trades and see your gain and, in the UK, the tax.", cta: "Open the calculator" },
  profit: { href: "/products/profit-calculator", icon: "coin", title: "Try the free profit calculator", body: "See what a trade really made after fees, tips and your app's cut.", cta: "Open the calculator" },
  tracker: { href: "/products/portfolio-tracker", icon: "wallet", title: "See it on your own wallet", body: "Paste a Solana wallet and Writeoff reads every trade. Free, no sign-up.", cta: "Try the tracker" },
};

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = articleBySlug((await params).slug);
  if (!a) notFound();
  const related = a.related.map(articleBySlug).filter((x): x is Article => !!x);
  const tool = a.tool ? TOOLS[a.tool] : null;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    dateModified: "2026-12-03",
    author: { "@type": "Organization", name: "Writeoff" },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <ReadingProgress />

      <section className="lc-fill">
        <div className="lc-scheme-light relative overflow-hidden rounded-xl bg-[#0b1d0b]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }}
          />
          <div className="relative px-12 py-12 max-sm:px-5 max-sm:py-9">
            <nav aria-label="Breadcrumb" className="font-mono text-[13px] text-stone-400">
              <Link href="/guide" className="no-underline hover:text-white">Tax guide</Link>
              <span className="mx-2" aria-hidden>/</span>
              <span>{a.category}</span>
            </nav>
            <h1 className="mt-5 max-w-[24ch] font-mono text-[clamp(1.9rem,1.4rem+2vw,3rem)] font-[350] leading-[1.08] tracking-tighter text-white">{a.title}</h1>
            <p className="mt-5 max-w-[60ch] text-xl leading-snug text-stone-200 max-sm:text-lg">{a.description}</p>
            <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[13px] text-stone-300">
              <span className="flex items-center gap-2"><span className="size-1.5" style={{ background: CATEGORY_COLOR[a.category] }} aria-hidden />{a.category}</span>
              <span>{a.region === "Everywhere" ? "UK, US and elsewhere" : a.region}</span>
              <span>{a.minutes} min read</span>
              <span>Updated {a.updated}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="lc-fill">
        <div className="lc-card grid gap-10 px-8 py-10 max-sm:px-5 max-sm:py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="max-lg:hidden">
            <div className="sticky top-24">
              <Toc items={a.sections.map(({ id, heading }) => ({ id, heading }))} />
              <Link href="/guide" className="mt-8 block text-[13px] text-(--lc-muted) no-underline hover:text-(--lc-main)">← All guides</Link>
            </div>
          </aside>

          <div id="article-body" className="min-w-0 max-w-[72ch]">
            <div className="rounded-xl border border-[#a7e68f]/30 bg-[#a7e68f]/[0.05] p-6 max-sm:p-5">
              <p className="font-mono text-[11px] uppercase tracking-[.08em] text-[#a7e68f]">Key points</p>
              <ul className="mt-3 space-y-2.5">
                {a.takeaways.map((t) => (
                  <li key={t} className="flex gap-3 text-[15.5px] leading-relaxed text-(--lc-main)">
                    <span className="mt-2.5 size-1.5 shrink-0 bg-[#a7e68f]" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <article className="legal mt-4">
              {a.sections.map((s, i) => (
                <Fragment key={s.id}>
                  <h2 id={s.id} className="scroll-mt-24">{s.heading}</h2>
                  {s.body}
                  {i === 1 && tool ? (
                    <Link
                      href={tool.href}
                      data-pixel-hover
                      className="my-8 flex items-center gap-5 rounded-xl border border-white/10 bg-[#141210] p-5 no-underline transition-colors hover:border-white/25"
                    >
                      <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/30">
                        <PixelIcon name={tool.icon} size={36} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold text-(--lc-main)">{tool.title}</span>
                        <span className="block text-[14px] text-(--lc-muted)">{tool.body}</span>
                      </span>
                      <span className="lc-btn lc-btn-green shrink-0 py-2.5 text-[14px] max-sm:hidden">{tool.cta}</span>
                    </Link>
                  ) : null}
                </Fragment>
              ))}

              <h2 id="sources">Sources</h2>
              <ul>
                {a.sources.map(([label, url]) => (
                  <li key={url}><a href={url} rel="noreferrer">{label}</a></li>
                ))}
              </ul>
              <p className="text-[14px]">
                General information, not tax advice. Rules change and depend on your circumstances; check with a qualified adviser if you&apos;re unsure. New to the terms? See the{" "}
                <Link href="/glossary">glossary</Link>.
              </p>
            </article>
          </div>
        </div>
      </section>

      {related.length ? (
        <section className="lc-fill">
          <h2 className="lc-cell lc-h2 pb-6 pt-10 max-sm:pt-6">Keep reading</h2>
          <div className="grid gap-2 md:grid-cols-3">
            {related.map((r) => (
              <ArticleCard key={r.slug} a={{ slug: r.slug, title: r.title, description: r.description, category: r.category, region: r.region, minutes: r.minutes }} />
            ))}
          </div>
        </section>
      ) : null}

      <Closing title="Your figures, worked out for you." sub="Paste your wallets. Checking is free." />
    </>
  );
}
