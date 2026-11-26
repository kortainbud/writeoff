import { Dec } from "@writeoff/shared";
import type { UkDisposal } from "./build";

/**
 * TAX-UK-003 · Year summaries and the tax estimate (BLUEPRINT §5.2).
 * Rates and allowances come from `tax_parameters` (passed in), never hard-coded in callers.
 * [ADVISER] Estimate only: it ignores other gains, reliefs and the interaction with income tax bands
 * beyond the simple "remaining basic-rate band" input.
 */

export interface UkYearSummary {
  taxYear: string;
  disposals: number;
  disposalDays: number;
  proceeds: Dec;
  costs: Dec;
  gains: Dec;
  losses: Dec;
  net: Dec;
  /** Split by role so stablecoin/SOL disposals made to pay for trades can be shown separately. */
  netTokens: Dec;
  netQuote: Dec;
}

export function summariseUk(disposals: UkDisposal[]): Map<string, UkYearSummary> {
  const out = new Map<string, UkYearSummary>();
  const days = new Map<string, Set<string>>();
  for (const d of disposals) {
    const s =
      out.get(d.taxYear) ??
      ({
        taxYear: d.taxYear,
        disposals: 0,
        disposalDays: 0,
        proceeds: new Dec(0),
        costs: new Dec(0),
        gains: new Dec(0),
        losses: new Dec(0),
        net: new Dec(0),
        netTokens: new Dec(0),
        netQuote: new Dec(0),
      } satisfies UkYearSummary);
    s.disposals++;
    const key = `${d.asset}|${d.day}`;
    const set = days.get(d.taxYear) ?? new Set<string>();
    set.add(key);
    days.set(d.taxYear, set);
    s.proceeds = s.proceeds.plus(d.proceeds);
    s.costs = s.costs.plus(d.cost);
    if (d.gain.isPositive()) s.gains = s.gains.plus(d.gain);
    else s.losses = s.losses.plus(d.gain.abs());
    s.net = s.net.plus(d.gain);
    if (d.assetRole === "token") s.netTokens = s.netTokens.plus(d.gain);
    else s.netQuote = s.netQuote.plus(d.gain);
    out.set(d.taxYear, s);
  }
  for (const [y, s] of out) s.disposalDays = days.get(y)?.size ?? 0;
  return out;
}

export interface UkTaxParams {
  annualExemptAmount: string; // e.g. "3000" for 2025-26
  basicRate: string; // "0.18"
  higherRate: string; // "0.24"
}

export interface UkEstimate {
  taxableGain: Dec;
  lossesCarriedForward: Dec;
  /** When the remaining basic-rate band is unknown: all at basic rate (low) vs all at higher (high). */
  low: Dec;
  high: Dec;
}

export function estimateUkTax(
  net: Dec,
  params: UkTaxParams,
  opts: { broughtForwardLosses?: Dec; basicBandRemaining?: Dec } = {},
): UkEstimate {
  if (net.isNegative() || net.isZero()) {
    return { taxableGain: new Dec(0), lossesCarriedForward: net.abs().plus(opts.broughtForwardLosses ?? 0), low: new Dec(0), high: new Dec(0) };
  }
  // Brought-forward losses only reduce gains down to the annual exempt amount (TCGA s3(5A)).
  const aea = new Dec(params.annualExemptAmount);
  const bf = opts.broughtForwardLosses ?? new Dec(0);
  const usableBf = Dec.max(0, Dec.min(bf, net.minus(aea)));
  const taxable = Dec.max(0, net.minus(usableBf).minus(aea));
  const atHigher = taxable.mul(params.higherRate);
  let low = taxable.mul(params.basicRate);
  let high = atHigher;
  if (opts.basicBandRemaining !== undefined) {
    const inBasic = Dec.min(taxable, Dec.max(0, opts.basicBandRemaining));
    const exact = inBasic.mul(params.basicRate).plus(taxable.minus(inBasic).mul(params.higherRate));
    low = exact;
    high = exact;
  }
  return { taxableGain: taxable, lossesCarriedForward: bf.minus(usableBf), low, high };
}
