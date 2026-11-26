import { describe, expect, it } from "vitest";
import { Dec, fromBaseUnits, toBaseUnits, signed } from "./money";
import { dayKey, ukTaxYear, usTaxYear, UK_TIMEZONE } from "./tax-year";

describe("money", () => {
  it("converts base units without float drift", () => {
    expect(fromBaseUnits(2_039_280n, 9).toString()).toBe("0.00203928");
    expect(toBaseUnits(new Dec("0.00203928"), 9)).toBe(2_039_280n);
    expect(fromBaseUnits(123_456_789_012_345_678_901n, 6).toString()).toBe("123456789012345.678901");
  });

  it("refuses to drop precision", () => {
    expect(() => toBaseUnits(new Dec("0.0000000001"), 9)).toThrow(RangeError);
  });

  it("adds exactly where floats would not", () => {
    expect(new Dec("0.1").plus("0.2").equals("0.3")).toBe(true);
  });

  it("formats signs with a true minus", () => {
    expect(signed(new Dec("2140.5"))).toBe("+2140.50");
    expect(signed(new Dec("-12.345"))).toBe("−12.34");
    expect(signed(new Dec("0"))).toBe("0.00");
  });
});

describe("tax years", () => {
  it("starts the UK tax year on 6 April, UK time", () => {
    // 5 Apr 2026 23:30 BST = 22:30 UTC: still 2025-26
    expect(ukTaxYear(new Date("2026-04-05T22:30:00Z"))).toBe("2025-26");
    // 5 Apr 2026 23:30 UTC = 6 Apr 00:30 BST: 2026-27
    expect(ukTaxYear(new Date("2026-04-05T23:30:00Z"))).toBe("2026-27");
    expect(ukTaxYear(new Date("2026-01-31T12:00:00Z"))).toBe("2025-26");
    expect(ukTaxYear(new Date("2099-12-31T12:00:00Z"))).toBe("2099-00");
  });

  it("uses UK calendar days for same-day matching across BST midnight", () => {
    // 23:30 UTC on 14 Jul is 00:30 on 15 Jul in London
    expect(dayKey(new Date("2025-07-14T23:30:00Z"), UK_TIMEZONE)).toBe("2025-07-15");
    // In winter (GMT) the boundary is UTC midnight
    expect(dayKey(new Date("2025-12-14T23:30:00Z"), UK_TIMEZONE)).toBe("2025-12-14");
  });

  it("uses the calendar year for the US", () => {
    expect(usTaxYear(new Date("2027-01-01T03:00:00Z"))).toBe("2026"); // still 31 Dec in New York
    expect(usTaxYear(new Date("2027-01-01T06:00:00Z"))).toBe("2027");
  });
});
