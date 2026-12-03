"use client";
import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { IconKey } from "@/components/landing/icons";
import { PixelIcon } from "@/components/pixel-icon";
import { CATEGORY_COLOR, type Category, type Region } from "@/lib/guide/articles";

/** Guide hub: search, topic chips and a region switch over the article list (client-side). */
export interface ArticleMeta {
  slug: string;
  title: string;
  description: string;
  category: Category;
  region: Region;
  minutes: number;
}

const TOOLS: { href: string; icon: IconKey; title: string; body: string }[] = [
  { href: "/products/memecoin-tax-calculator", icon: "report", title: "Tax calculator", body: "Estimate the tax on your trades." },
  { href: "/products/profit-calculator", icon: "coin", title: "Profit calculator", body: "Real profit after fees and tips." },
  { href: "/products/portfolio-tracker", icon: "wallet", title: "Portfolio tracker", body: "Every token you traded, free." },
];

export function GuideHub({ articles, categories, startHere }: { articles: ArticleMeta[]; categories: Category[]; startHere: string }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "All">("All");
  const [region, setRegion] = useState<"All" | "UK" | "US">("All");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return articles.filter(
      (a) =>
        (cat === "All" || a.category === cat) &&
        (region === "All" || a.region === region || a.region === "Everywhere") &&
        (!needle || `${a.title} ${a.description} ${a.category}`.toLowerCase().includes(needle)),
    );
  }, [articles, q, cat, region]);

  const filtering = q.trim() !== "" || cat !== "All" || region !== "All";
  const first = articles.find((a) => a.slug === startHere)!;
  const next = articles.filter((a) => ["capital-gains-and-losses", "how-to-lower-your-crypto-taxes"].includes(a.slug));
  const count = (c: Category) => articles.filter((a) => a.category === c).length;

  return (
    <>
      <section className="lc-fill">
        <div className="lc-scheme-light relative overflow-hidden rounded-xl bg-[#0b1d0b]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }}
          />
          <div className="relative px-12 py-14 max-sm:px-5 max-sm:py-10">
            <span className="inline-flex rounded-lg border border-white/30 px-3 py-1 font-mono text-sm text-stone-200">tax guide</span>
            <h1 className="mt-6 max-w-[18ch] font-mono text-[clamp(2rem,1.5rem+2.4vw,3.25rem)] font-[350] leading-[1.05] tracking-tighter text-white">
              Memecoin tax, <span className="text-[#a7e68f]">explained.</span>
            </h1>
            <p className="mt-5 max-w-[56ch] text-xl leading-snug text-stone-200 max-sm:text-lg">
              {articles.length} plain-English guides to what&apos;s taxable, how gains are worked out, writing off losses and filing in the UK and US.
            </p>
            <div className="mt-8 flex max-w-[640px] items-center gap-3 rounded-xl border border-white/20 bg-black/40 px-4 transition-colors focus-within:border-white/50">
              <Search size={18} className="shrink-0 text-stone-400" aria-hidden />
              <label htmlFor="guide-search" className="sr-only">Search the guide</label>
              <input
                id="guide-search"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search the guide…"
                autoComplete="off"
                className="h-13 w-full bg-transparent text-[16px] text-white outline-none placeholder:text-stone-500"
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {([["Can I write off losses?", "loss"], ["Is swapping taxable?", "swap"], ["HMRC matching", "matching"], ["Rug pulls", "rug"]] as const).map(([s, word]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQ(word)}
                  className="rounded-md border border-white/15 px-2.5 py-1 text-[13px] text-stone-300 hover:border-white/40 hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {!filtering ? (
        <section className="lc-fill">
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Link href={`/guide/${first.slug}`} className="lc-card group flex flex-col justify-between p-8 no-underline transition-colors hover:bg-white/[0.03] max-sm:p-6">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[.08em] text-[#a7e68f]">Start here</span>
                <h2 className="mt-3 max-w-[22ch] text-[clamp(1.6rem,1.3rem+1vw,2.2rem)] font-semibold leading-tight tracking-tight text-(--lc-main)">{first.title}</h2>
                <p className="mt-3 max-w-[52ch] text-[15.5px] leading-relaxed text-(--lc-subtle)">{first.description}</p>
              </div>
              <span className="mt-8 inline-flex items-center gap-2 text-[15px] font-medium text-(--lc-main)">
                Read the guide <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" aria-hidden />
                <span className="ml-2 font-mono text-[12px] font-normal text-(--lc-muted)">{first.minutes} min</span>
              </span>
            </Link>
            <div className="grid gap-2">
              {next.map((a) => (
                <ArticleCard key={a.slug} a={a} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="lc-fill">
        <div className="lc-card p-6 max-sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Topic">
              {(["All", ...categories] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  aria-pressed={cat === c}
                  className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${
                    cat === c ? "border-transparent bg-[#e7e5e4] text-[#1c1917]" : "border-white/10 text-(--lc-muted) hover:text-(--lc-main)"
                  }`}
                >
                  {c !== "All" ? <span className="size-1.5" style={{ background: CATEGORY_COLOR[c] }} aria-hidden /> : null}
                  {c}
                  <span className="font-mono text-[11px] opacity-60">{c === "All" ? articles.length : count(c)}</span>
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg border border-white/10 bg-black/20 p-0.5" role="group" aria-label="Country">
              {(["All", "UK", "US"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  aria-pressed={region === r}
                  className={`h-8 rounded-md px-3 text-sm font-medium ${region === r ? "bg-[#e7e5e4] text-[#1c1917]" : "text-(--lc-muted) hover:text-(--lc-main)"}`}
                >
                  {r === "All" ? "All countries" : r}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 text-[13px] text-(--lc-muted)" aria-live="polite">
            {shown.length === articles.length ? `All ${articles.length} guides` : `${shown.length} of ${articles.length} guides`}
            {filtering ? (
              <button type="button" onClick={() => { setQ(""); setCat("All"); setRegion("All"); }} className="ml-3 underline underline-offset-4 hover:text-(--lc-main)">
                Clear
              </button>
            ) : null}
          </p>

          {shown.length ? (
            <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((a) => (
                <ArticleCard key={a.slug} a={a} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-dashed border-white/12 px-6 py-12 text-center">
              <p className="text-[15px] text-(--lc-main)">No guides match that yet.</p>
              <p className="mt-1 text-sm text-(--lc-muted)">
                Try another word, or check the <Link href="/glossary" className="underline underline-offset-4">glossary</Link>.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="lc-fill">
        <div className="grid gap-2 md:grid-cols-3">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} data-pixel-hover className="lc-card group flex items-center gap-4 p-5 no-underline transition-colors hover:bg-white/[0.03]">
              <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/30">
                <PixelIcon name={t.icon} size={36} />
              </span>
              <span>
                <span className="flex items-center gap-1.5 text-[16px] font-semibold tracking-tight text-(--lc-main)">
                  {t.title} <span className="text-(--lc-muted) transition-transform group-hover:translate-x-0.5" aria-hidden>→</span>
                </span>
                <span className="mt-0.5 block text-[13px] text-(--lc-muted)">{t.body}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function ArticleCard({ a }: { a: ArticleMeta }) {
  return (
    <Link
      href={`/guide/${a.slug}`}
      className="group flex flex-col rounded-xl border border-white/8 bg-[#1c1917] p-5 no-underline transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-white/25"
    >
      <span className="flex items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[.06em] text-(--lc-muted)">
        <span className="flex items-center gap-2">
          <span className="size-1.5" style={{ background: CATEGORY_COLOR[a.category] }} aria-hidden />
          {a.category}
        </span>
        <span>{a.region !== "Everywhere" ? `${a.region} · ` : ""}{a.minutes} min</span>
      </span>
      <span className="mt-3 text-[17px] font-semibold leading-snug tracking-tight text-(--lc-main)">{a.title}</span>
      <span className="mt-2 text-[14px] leading-relaxed text-(--lc-muted)">{a.description}</span>
      <span className="mt-auto pt-4 text-[13px] font-medium text-(--lc-subtle) group-hover:text-(--lc-main)">
        Read <span className="inline-block transition-transform group-hover:translate-x-0.5" aria-hidden>→</span>
      </span>
    </Link>
  );
}
