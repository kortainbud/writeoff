"use client";
import { Plus, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { estimateUkTax } from "@writeoff/engine";
import { Dec } from "@writeoff/shared";
import { Segmented } from "@/components/ui";
import { grouped, money, parseAmount } from "./money";

/**
 * Free memecoin tax calculator (product page). Adds up trades typed in by hand and nets gains against
 * losses. UK: the tax estimate comes from the engine's estimateUkTax with the registry's rates for the
 * chosen tax year (the same function and figures the app uses). US and elsewhere: gains and losses only,
 * because Writeoff has no verified tax rates for them (CLAUDE.md rule 3).
 *
 * Deliberately simple: no HMRC same-day / 30-day matching across trades, no prices. The page says so
 * and points at the wallet import for the real figure.
 */
export interface UkYear {
  year: string; // "2025-26"
  annualExemptAmount: string;
  basicRate: string;
  higherRate: string;
  verified: boolean;
}

type Where = "uk" | "us" | "other";
interface Row {
  id: number;
  token: string;
  cost: string;
  proceeds: string;
  fees: string;
  longTerm: boolean;
}

const MAX_ROWS = 20;
const yearLabel = (y: string) => y.replace("-", "/");
const pct = (r: string) => `${new Dec(r).mul(100).toString()}%`;

export function TaxCalculator({ ukYears }: { ukYears: UkYear[] }) {
  const uid = useId();
  const [where, setWhere] = useState<Where>("uk");
  const [year, setYear] = useState(ukYears.find((y) => y.verified)?.year ?? ukYears[0]?.year ?? "");
  const [nextId, setNextId] = useState(3);
  const [rows, setRows] = useState<Row[]>([
    { id: 1, token: "BONK", cost: "800", proceeds: "9400", fees: "40", longTerm: true },
    { id: 2, token: "WIF", cost: "1200", proceeds: "150", fees: "12", longTerm: false },
  ]);
  const [broughtForward, setBroughtForward] = useState("");
  const sym = where === "uk" ? "£" : where === "us" ? "$" : "";

  const params = ukYears.find((y) => y.year === year);

  const result = useMemo(() => {
    let gains = new Dec(0);
    let losses = new Dec(0);
    let shortTerm = new Dec(0);
    let longTerm = new Dec(0);
    const perRow = new Map<number, Dec | null>();
    for (const r of rows) {
      const cost = parseAmount(r.cost);
      const proceeds = parseAmount(r.proceeds);
      const fees = parseAmount(r.fees) ?? new Dec(0);
      if (!cost && !proceeds) {
        perRow.set(r.id, null);
        continue;
      }
      const g = (proceeds ?? new Dec(0)).minus(cost ?? 0).minus(fees);
      perRow.set(r.id, g);
      if (g.isPositive() && !g.isZero()) gains = gains.plus(g);
      else losses = losses.plus(g.abs());
      if (r.longTerm) longTerm = longTerm.plus(g);
      else shortTerm = shortTerm.plus(g);
    }
    const net = gains.minus(losses);
    const uk =
      where === "uk" && params
        ? estimateUkTax(net, params, { broughtForwardLosses: parseAmount(broughtForward) ?? new Dec(0) })
        : null;
    return { gains, losses, net, perRow, uk, shortTerm, longTerm };
  }, [rows, where, params, broughtForward]);

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = () => {
    if (rows.length >= MAX_ROWS) return;
    setRows((rs) => [...rs, { id: nextId, token: "", cost: "", proceeds: "", fees: "", longTerm: false }]);
    setNextId((n) => n + 1);
  };
  const remove = (id: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));

  const { net, uk } = result;

  return (
    <div className="rounded-xl border border-white/12 bg-[#141210] text-left shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
        <Segmented
          label="Where you pay tax"
          value={where}
          onChange={setWhere}
          options={[
            { value: "uk", label: "UK" },
            { value: "us", label: "US" },
            { value: "other", label: "Elsewhere" },
          ]}
        />
        {where === "uk" && ukYears.length > 1 ? (
          <label className="flex items-center gap-2 text-sm text-(--lc-muted)">
            Tax year
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="h-9 rounded-md border border-white/12 bg-black/30 px-2 font-mono text-sm text-(--lc-main) outline-none focus-visible:border-white/40"
            >
              {ukYears.map((y) => (
                <option key={y.year} value={y.year}>
                  {yearLabel(y.year)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* Trades */}
      <div className="px-5 pt-4">
        <div className="hidden grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,1fr))_28px] gap-2 pb-2 font-mono text-[11px] uppercase tracking-[.06em] text-stone-500 sm:grid">
          <span>Token</span>
          <span>You paid</span>
          <span>You sold for</span>
          <span>Fees</span>
          <span />
        </div>
        <ul className="space-y-2">
          {rows.map((r, i) => {
            const g = result.perRow.get(r.id);
            return (
              <li key={r.id} className="rounded-lg border border-white/8 bg-black/20 p-2 sm:border-0 sm:bg-transparent sm:p-0">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,1fr))_28px] sm:items-center">
                  <Field id={`${uid}-t${r.id}`} label="Token" value={r.token} onChange={(v) => update(r.id, { token: v.slice(0, 16) })} placeholder={`Trade ${i + 1}`} className="col-span-2 sm:col-span-1" text />
                  <Field id={`${uid}-c${r.id}`} label="You paid" prefix={sym} value={r.cost} onChange={(v) => update(r.id, { cost: v })} placeholder="0" />
                  <Field id={`${uid}-p${r.id}`} label="You sold for" prefix={sym} value={r.proceeds} onChange={(v) => update(r.id, { proceeds: v })} placeholder="0" />
                  <Field id={`${uid}-f${r.id}`} label="Fees" prefix={sym} value={r.fees} onChange={(v) => update(r.id, { fees: v })} placeholder="0" />
                  <button
                    type="button"
                    onClick={() => remove(r.id)}
                    disabled={rows.length === 1}
                    aria-label={`Remove trade ${i + 1}`}
                    className="grid h-10 place-items-center rounded-md text-stone-500 hover:bg-white/5 hover:text-(--lc-main) disabled:opacity-30 max-sm:justify-self-end max-sm:px-3 sm:size-7"
                  >
                    <X size={15} aria-hidden />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-3 px-0.5 text-[12.5px]">
                  {where === "us" ? (
                    <label className="flex items-center gap-2 text-(--lc-muted)">
                      <input type="checkbox" checked={r.longTerm} onChange={(e) => update(r.id, { longTerm: e.target.checked })} className="accent-[#a7e68f]" />
                      Held over a year
                    </label>
                  ) : (
                    <span />
                  )}
                  {g ? (
                    <span className={`font-mono ${g.isNegative() ? "text-[#ff8a7a]" : "text-[#a7e68f]"}`}>
                      {money(g, sym, { signed: true })}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <button type="button" onClick={add} disabled={rows.length >= MAX_ROWS} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-(--lc-subtle) hover:bg-white/5 hover:text-(--lc-main) disabled:opacity-40">
            <Plus size={15} aria-hidden /> Add a trade
          </button>
          {where === "uk" ? (
            <div className="flex items-center gap-2">
              <span aria-hidden className="text-[13px] text-(--lc-muted)">Losses from earlier years</span>
              <div className="w-32">
                <Field id={`${uid}-bf`} label="Losses from earlier years" hideLabel prefix="£" value={broughtForward} onChange={setBroughtForward} placeholder="0" />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Result */}
      <div className="rounded-b-xl border-t border-white/8 bg-[#0b1d0b] px-5 py-5" aria-live="polite">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[.08em] text-stone-400">{net.isNegative() ? "Net loss" : "Net gain"}</p>
            <p className={`mt-2 font-pixel text-[40px] leading-none ${net.isNegative() ? "text-[#ff8a7a]" : "text-white"}`}>{money(net, sym)}</p>
            <p className="mt-2 text-[13px] text-stone-400">
              {money(result.gains, sym)} in gains, {money(result.losses, sym)} in losses
            </p>
          </div>
          <div className="text-[14px] leading-relaxed text-stone-300">
            {where === "uk" && uk && params ? (
              uk.taxableGain.isZero() ? (
                <>
                  <p className="text-white">No Capital Gains Tax to pay.</p>
                  <p className="mt-1">
                    {net.isZero()
                      ? "Add a trade to see your figures."
                      : net.isNegative()
                      ? `Report the loss to HMRC and you can set ${money(uk.lossesCarriedForward, "£")} against future gains.`
                      : `Your gain is within the £${grouped(new Dec(params.annualExemptAmount), 0)} tax-free allowance for ${yearLabel(params.year)}.`}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Taxable after the £{grouped(new Dec(params.annualExemptAmount), 0)} allowance: <span className="font-mono text-white">{money(uk.taxableGain, "£")}</span>
                  </p>
                  <p className="mt-2 text-white">
                    Tax of about <span className="font-mono">{money(uk.low, "£")}</span> at {pct(params.basicRate)}, up to <span className="font-mono">{money(uk.high, "£")}</span> at {pct(params.higherRate)}
                  </p>
                  <p className="mt-1 text-[13px] text-stone-400">Which rate applies depends on your income. Higher-rate taxpayers pay {pct(params.higherRate)} on all of it.</p>
                </>
              )
            ) : where === "us" ? (
              <>
                <p>
                  Short-term (held a year or less): <span className="font-mono text-white">{money(result.shortTerm, "$", { signed: true })}</span>
                </p>
                <p className="mt-1">
                  Long-term (held over a year): <span className="font-mono text-white">{money(result.longTerm, "$", { signed: true })}</span>
                </p>
                <p className="mt-2 text-[13px] text-stone-400">
                  Short-term gains are taxed as ordinary income; long-term gains at 0%, 15% or 20% depending on income. Net losses offset up to $3,000 of other income a year.
                </p>
              </>
            ) : (
              <p>
                Rules differ by country, so we show the gain or loss, not a tax figure. Most countries tax this as a capital gain; check your local rules or an adviser.
              </p>
            )}
          </div>
        </div>
        {where === "uk" && params && !params.verified ? (
          <p className="mt-4 border-t border-white/10 pt-3 text-[12.5px] text-[#F0ED92]">
            Rates for {yearLabel(params.year)} aren&apos;t confirmed by HMRC yet. This uses the {yearLabel(ukYears.find((y) => y.verified)?.year ?? "")} figures.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  prefix,
  className,
  text,
  hideLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  prefix?: string;
  className?: string;
  text?: boolean;
  hideLabel?: boolean;
}) {
  const bad = !text && value.trim() !== "" && parseAmount(value) === null;
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1 block text-[11.5px] text-stone-500 sm:sr-only"}>
        {label}
      </label>
      <div className={`flex h-10 items-center rounded-md border bg-black/30 px-2.5 transition-colors focus-within:border-white/40 ${bad ? "border-[#ff8a7a]/70" : "border-white/12"}`}>
        {prefix ? <span className="mr-1 font-mono text-sm text-stone-500">{prefix}</span> : null}
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          inputMode={text ? "text" : "decimal"}
          autoComplete="off"
          aria-invalid={bad || undefined}
          className={`w-full min-w-0 bg-transparent text-[15px] text-(--lc-main) outline-none placeholder:text-stone-600 ${text ? "" : "font-mono"}`}
        />
      </div>
    </div>
  );
}
