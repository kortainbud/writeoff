"use client";
import { useEffect, useState } from "react";

/** Thin bar under the nav showing how far through the article you are. */
export function ReadingProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const el = document.getElementById("article-body");
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      setP(Math.min(1, Math.max(0, -r.top / Math.max(total, 1))));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-[3px]" aria-hidden>
      <div className="h-full origin-left bg-[#a7e68f]" style={{ transform: `scaleX(${p})` }} />
    </div>
  );
}

/** Contents list that highlights the section you're reading. */
export function Toc({ items }: { items: { id: string; heading: string }[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-90px 0px -65% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="On this page">
      <p className="font-mono text-[11px] uppercase tracking-[.08em] text-(--lc-muted)">On this page</p>
      <ol className="mt-3 space-y-0.5 border-l border-white/10">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "location" : undefined}
              className={`-ml-px block border-l py-1.5 pl-4 text-[13.5px] leading-snug no-underline transition-colors ${
                active === i.id ? "border-[#a7e68f] text-(--lc-main)" : "border-transparent text-(--lc-muted) hover:text-(--lc-main)"
              }`}
            >
              {i.heading}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
