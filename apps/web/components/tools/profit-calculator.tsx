"use client";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Dec } from "@writeoff/shared";
import { grouped, money, parseAmount } from "./money";

/**
 * Free memecoin profit calculator (product page): one trade in SOL, after priority fees, Jito tips and
 * an optional platform fee. Optional SOL price to show the result in money. Decimal maths only.
 */
export function ProfitCalculator() {
  const uid = useId();
  const [spent, setSpent] = useState("2");
  const [received, setReceived] = useState("5.4");
  const [tips, setTips] = useState("0.012");
  const [platformPct, setPlatformPct] = useState("1");
  const [solPrice, setSolPrice] = useState("");

  const r = useMemo(() => {
    const s = parseAmount(spent);
    const rec = parseAmount(received) ?? new Dec(0);
    if (!s || s.isZero()) return null;
    const tip = parseAmount(tips) ?? new Dec(0);
    const pctFee = (parseAmount(platformPct) ?? new Dec(0)).div(100);
    const platform = s.plus(rec).mul(pctFee);
    const fees = tip.plus(platform);
    const profit = rec.minus(s).minus(fees);
    const cost = s.plus(fees);
    const roi = profit.div(cost).mul(100);
    const multiple = rec.div(s);
    // Break-even: received - spent - tips - (spent + received) * p = 0  →  received = (spent(1 + p) + tips) / (1 - p)
    const breakEven = pctFee.gte(1) ? null : s.mul(pctFee.plus(1)).plus(tip).div(new Dec(1).minus(pctFee));
    const price = parseAmount(solPrice);
    return { s, rec, fees, platform, tip, profit, roi, multiple, breakEven, price };
  }, [spent, received, tips, platformPct, solPrice]);

  const up = r ? !r.profit.isNegative() : true;
  const total = r ? Dec.max(r.rec, r.s.plus(r.fees)) : new Dec(1);
  const w = (d: Dec) => (total.isZero() ? "0%" : `${d.div(total).mul(100).toDecimalPlaces(2).toString()}%`);

  return (
    <div className="rounded-xl border border-white/12 bg-[#141210] text-left shadow-2xl">
      <div className="grid gap-3 px-5 pt-5 sm:grid-cols-2">
        <Field id={`${uid}-s`} label="SOL spent buying" unit="SOL" value={spent} onChange={setSpent} />
        <Field id={`${uid}-r`} label="SOL received selling" unit="SOL" value={received} onChange={setReceived} />
        <Field id={`${uid}-t`} label="Priority fees and tips" unit="SOL" value={tips} onChange={setTips} hint="Both sides of the trade" />
        <Field id={`${uid}-p`} label="Platform fee" unit="%" value={platformPct} onChange={setPlatformPct} hint="Your trading app's cut, if any" />
      </div>
      <div className="px-5 pb-4 pt-3">
        <Field id={`${uid}-x`} label="SOL price (optional)" unit="per SOL" value={solPrice} onChange={setSolPrice} hint="To see the result in money" />
      </div>

      <div className="rounded-b-xl border-t border-white/8 bg-[#0b1d0b] px-5 py-5" aria-live="polite">
        {r ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[.08em] text-stone-400">{up ? "Profit after fees" : "Loss after fees"}</p>
                <p className={`mt-2 font-pixel text-[40px] leading-none ${up ? "text-white" : "text-[#ff8a7a]"}`}>
                  {r.profit.isNegative() ? "−" : "+"}
                  {grouped(r.profit, 4)} <span className="text-2xl text-stone-400">SOL</span>
                </p>
                {r.price ? <p className="mt-2 font-mono text-sm text-stone-300">{money(r.profit.mul(r.price), "", { signed: true })} at that SOL price</p> : null}
              </div>
              <dl className="grid grid-cols-3 gap-5 font-mono text-sm">
                <div>
                  <dt className="text-[11px] uppercase tracking-[.06em] text-stone-500">Return</dt>
                  <dd className={up ? "text-[#a7e68f]" : "text-[#ff8a7a]"}>{r.roi.isNegative() ? "−" : "+"}{grouped(r.roi, 1)}%</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[.06em] text-stone-500">Multiple</dt>
                  <dd className="text-white">{grouped(r.multiple, 2)}x</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[.06em] text-stone-500">Fees</dt>
                  <dd className="text-white">{grouped(r.fees, 4)}</dd>
                </div>
              </dl>
            </div>

            {/* What went in vs what came out */}
            <div className="mt-5 space-y-2" aria-hidden>
              <div className="flex h-3 overflow-hidden rounded-sm bg-white/5">
                <span className="bg-stone-400" style={{ width: w(r.s) }} />
                <span className="bg-[#F0ED92]" style={{ width: w(r.fees) }} />
              </div>
              <div className="flex h-3 overflow-hidden rounded-sm bg-white/5">
                <span className={up ? "bg-[#a7e68f]" : "bg-[#ff8a7a]"} style={{ width: w(r.rec) }} />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-stone-400">
              <span className="flex items-center gap-1.5"><i className="size-2 rounded-[2px] bg-stone-400" />Spent</span>
              <span className="flex items-center gap-1.5"><i className="size-2 rounded-[2px] bg-[#F0ED92]" />Fees and tips</span>
              <span className="flex items-center gap-1.5"><i className={`size-2 rounded-[2px] ${up ? "bg-[#a7e68f]" : "bg-[#ff8a7a]"}`} />Received</span>
            </div>

            <p className="mt-4 border-t border-white/10 pt-3 text-[13.5px] text-stone-300">
              {r.breakEven ? <>You needed to get back <span className="font-mono text-white">{grouped(r.breakEven, 4)} SOL</span> just to break even. </> : null}
              {up && !r.profit.isZero() ? (
                <>A profit may be taxable. <Link href="/products/memecoin-tax-calculator" className="text-[#a7e68f] underline underline-offset-4">Work out the tax</Link></>
              ) : null}
            </p>
          </>
        ) : (
          <p className="text-sm text-stone-300">Enter what you spent to see your profit.</p>
        )}
      </div>
    </div>
  );
}

function Field({ id, label, unit, value, onChange, hint }: { id: string; label: string; unit: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const bad = value.trim() !== "" && parseAmount(value) === null;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[13px] text-(--lc-subtle)">{label}</label>
      <div className={`flex h-11 items-center rounded-md border bg-black/30 px-3 transition-colors focus-within:border-white/40 ${bad ? "border-[#ff8a7a]/70" : "border-white/12"}`}>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-invalid={bad || undefined}
          aria-describedby={hint ? `${id}-h` : undefined}
          className="w-full min-w-0 bg-transparent font-mono text-[15px] text-(--lc-main) outline-none placeholder:text-stone-600"
        />
        <span className="ml-2 shrink-0 font-mono text-[13px] text-stone-500">{unit}</span>
      </div>
      {hint ? <p id={`${id}-h`} className="mt-1 text-[12px] text-stone-500">{hint}</p> : null}
    </div>
  );
}
