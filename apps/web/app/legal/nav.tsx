"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const LEGAL_DOCS: [string, string][] = [
  ["Privacy policy", "/legal/privacy"],
  ["Terms of service", "/legal/terms"],
  ["Refund policy", "/legal/refunds"],
  ["Disclaimer", "/legal/not-tax-advice"],
  ["Security", "/legal/security"],
  ["Cookie policy", "/legal/cookies"],
  ["Cookie preferences", "/legal/cookie-preferences"],
];

export function LegalNav() {
  const path = usePathname();
  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <p className="font-mono text-xs font-medium uppercase tracking-[.08em] text-stone-500">Legal</p>
      <ul className="mt-4 flex flex-col gap-1 max-lg:flex-row max-lg:flex-wrap max-lg:gap-2">
        {LEGAL_DOCS.map(([t, h]) => (
          <li key={h}>
            <Link
              href={h}
              aria-current={path === h ? "page" : undefined}
              className={`block rounded-lg px-3 py-2 text-sm no-underline transition-colors ${path === h ? "bg-white/8 text-(--lc-main)" : "text-(--lc-muted) hover:text-(--lc-main)"}`}
            >
              {t}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
