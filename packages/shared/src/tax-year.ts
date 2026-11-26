/**
 * Tax-year and calendar-day helpers.
 * UK: tax year runs 6 April to 5 April; matching days are UK calendar days (BLUEPRINT G-05, D-18).
 * US: calendar year; days in the user's chosen timezone.
 */

export type Jurisdiction = "UK" | "US";

export const UK_TIMEZONE = "Europe/London";
export const US_DEFAULT_TIMEZONE = "America/New_York";

export interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** The calendar date of an instant in a given timezone. */
export function calendarDate(instant: Date, timeZone: string): CalendarDate {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    if (!part) throw new Error(`missing ${type} for ${instant.toISOString()} in ${timeZone}`);
    return Number(part.value);
  };
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** Stable day key (YYYY-MM-DD) used for same-day matching. */
export function dayKey(instant: Date, timeZone: string): string {
  const { year, month, day } = calendarDate(instant, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** UK tax year label, e.g. "2025-26" for 6 Apr 2025 to 5 Apr 2026 (UK time). */
export function ukTaxYear(instant: Date): string {
  const { year, month, day } = calendarDate(instant, UK_TIMEZONE);
  const startYear = month > 4 || (month === 4 && day >= 6) ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** US tax year label, e.g. "2026", by calendar year in the given timezone. */
export function usTaxYear(instant: Date, timeZone: string = US_DEFAULT_TIMEZONE): string {
  return String(calendarDate(instant, timeZone).year);
}

export function taxYearFor(
  instant: Date,
  jurisdiction: Jurisdiction,
  timeZone?: string,
): string {
  return jurisdiction === "UK" ? ukTaxYear(instant) : usTaxYear(instant, timeZone);
}

/**
 * UTC bounds of a UK tax year label ("2025-26"): [6 Apr 00:00 London, next 6 Apr 00:00 London).
 * 6 April is always in British Summer Time (BST starts the last Sunday of March), so 00:00 London
 * is 23:00 UTC on 5 April.
 */
export function ukTaxYearBounds(label: string): { start: Date; end: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(label);
  if (!m) throw new RangeError(`not a UK tax year: ${label}`);
  const y = Number(m[1]);
  if ((y + 1) % 100 !== Number(m[2])) throw new RangeError(`not a UK tax year: ${label}`);
  return { start: new Date(Date.UTC(y, 3, 5, 23)), end: new Date(Date.UTC(y + 1, 3, 5, 23)) };
}
