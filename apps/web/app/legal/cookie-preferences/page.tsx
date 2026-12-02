import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Cookie preferences" };

const ROWS: [string, string, string][] = [
  ["Strictly necessary", "Always on", "Keeps you signed in and carries pasted wallets to the start page. The site can't work without these."],
  ["Analytics", "Not used", "We don't measure your visits with analytics tools."],
  ["Advertising", "Not used", "We don't use advertising or tracking cookies."],
];

export default function CookiePreferences() {
  return (
    <>
      <h1>Cookie preferences</h1>
      <p className="meta">Last updated 2 December 2026</p>
      <p>
        Writeoff only uses what it needs to work, so there is nothing to switch off. If we ever add optional cookies, they will be off until you turn
        them on here.
      </p>
      <div className="not-prose mt-6 overflow-hidden rounded-xl border border-(--lc-line)">
        {ROWS.map(([name, state, why]) => (
          <div key={name} className="flex items-start justify-between gap-6 border-b border-(--lc-line) px-5 py-4 last:border-0">
            <div>
              <p className="font-medium text-(--lc-main)">{name}</p>
              <p className="mt-1 text-sm text-(--lc-muted)">{why}</p>
            </div>
            <span className={`shrink-0 rounded-md border px-2.5 py-1 font-mono text-xs ${state === "Always on" ? "border-[#a7e68f]/40 text-[#a7e68f]" : "border-(--lc-line) text-(--lc-muted)"}`}>{state}</span>
          </div>
        ))}
      </div>
      <p>
        The full list of what we store is in the <Link href="/legal/cookies">cookie policy</Link>.
      </p>
    </>
  );
}
