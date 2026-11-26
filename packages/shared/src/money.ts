import DecimalJs from "decimal.js";

/**
 * Decimal arithmetic for every fiat figure (BLUEPRINT ADR-010, NFR-NUM-1).
 * A float anywhere in a money path is a bug: use `Dec` for fiat and `bigint` for chain base units.
 */
export const Dec = DecimalJs.clone({ precision: 40, rounding: DecimalJs.ROUND_HALF_EVEN });
export type Dec = InstanceType<typeof Dec>;

/** Convert integer base units (lamports, token raw amounts) to a decimal quantity. */
export function fromBaseUnits(raw: bigint, decimals: number): Dec {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    throw new RangeError(`invalid decimals: ${decimals}`);
  }
  return new Dec(raw.toString()).div(new Dec(10).pow(decimals));
}

/** Convert a decimal quantity back to integer base units. Throws if precision would be lost. */
export function toBaseUnits(value: Dec, decimals: number): bigint {
  const scaled = value.mul(new Dec(10).pow(decimals));
  if (!scaled.isInteger()) {
    throw new RangeError(`${value.toString()} has more than ${decimals} decimal places`);
  }
  return BigInt(scaled.toFixed(0));
}

export const LAMPORTS_PER_SOL = 1_000_000_000n;
export const SOL_DECIMALS = 9;

/** Round for presentation only (half-even). Never round intermediate tax figures. */
export function roundForDisplay(value: Dec, places = 2): string {
  return value.toDecimalPlaces(places, Dec.ROUND_HALF_EVEN).toFixed(places);
}

/** Signed display with a true minus sign (U+2212), as the design system requires. */
export function signed(value: Dec, places = 2): string {
  const abs = roundForDisplay(value.abs(), places);
  if (value.isZero()) return abs;
  return value.isNegative() ? `−${abs}` : `+${abs}`;
}
