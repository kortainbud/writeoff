"use client";
import { ECB_CURRENCIES, modeFor } from "@writeoff/shared";
import { LOCALES } from "@/lib/locale";

/** Any country (ISO alpha-2). "ZZ" = somewhere not listed: gains and losses in USD. */
export const OTHER = "ZZ";

export function currencyOf(cc: string): string {
  return LOCALES[cc]?.currency ?? "USD";
}

/** Best guess from the browser's language region (en-NG → NG); UK otherwise. */
export function guessCountry(): string {
  if (typeof navigator === "undefined") return "GB";
  for (const l of navigator.languages ?? [navigator.language]) {
    const region = l.split("-")[1]?.toUpperCase();
    if (region && LOCALES[region]) return region;
  }
  return "GB";
}

/** One line on what the user will get for a country, in plain words. */
export function modeNote(cc: string): string {
  if (cc === "US") return "IRS rules in USD: short-term and long-term gains, ready for Form 8949 and Schedule D.";
  const cur = currencyOf(cc);
  if (cc === "GB") return "Full HMRC tax figures in GBP, with an estimate of what you owe.";
  const m = modeFor("INTL", cur);
  const inCur = m.currency === cur ? m.currency : `USD (daily ${cur} rates aren't available yet)`;
  return `Every gain and loss in ${inCur}, matching each sale with your oldest buys first. These are not tax figures.`;
}

export function CountrySelect({ value, onChange, id = "country" }: { value: string; onChange: (cc: string) => void; id?: string }) {
  const list = Object.values(LOCALES).sort((a, b) => a.country.localeCompare(b.country));
  return (
    <select id={id} className="lc-input w-full max-w-[320px] cursor-pointer py-2.5" value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((l) => (
        <option key={l.cc} value={l.cc}>
          {l.country} · {(ECB_CURRENCIES as readonly string[]).includes(l.currency) ? l.currency : "USD"}
        </option>
      ))}
      <option value={OTHER}>Somewhere else · USD</option>
    </select>
  );
}
