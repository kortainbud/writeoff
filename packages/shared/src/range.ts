/**
 * Smallest and largest value in a list, without spreading it into Math.min/max: spreading passes every
 * element as a function argument, which overflows the call stack above roughly 100,000 items (a heavy
 * trader's wallet has several hundred thousand events).
 */
export function minMax(values: readonly number[]): { min: number; max: number } | null {
  if (values.length === 0) return null;
  let min = values[0]!;
  let max = min;
  for (let i = 1; i < values.length; i++) {
    const v = values[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}
