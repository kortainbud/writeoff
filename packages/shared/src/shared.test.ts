import { describe, expect, it } from "vitest";
import { Dec, fromBaseUnits, toBaseUnits, signed } from "./money";
import { dayKey, ukTaxYear, usTaxYear, UK_TIMEZONE } from "./tax-year";
import { minMax } from "./range";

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

import { isSolanaAddress, parseWalletList, shortAddress } from "./address";

describe("Solana addresses", () => {
  it("accepts real 32-byte addresses and rejects everything else", () => {
    expect(isSolanaAddress("96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5")).toBe(true);
    expect(isSolanaAddress("11111111111111111111111111111111")).toBe(true); // system program, 32 zero bytes
    expect(isSolanaAddress("So11111111111111111111111111111111111111112")).toBe(true);
    expect(isSolanaAddress("0OIl" + "a".repeat(40))).toBe(false); // invalid base58 characters
    expect(isSolanaAddress("abc")).toBe(false);
    expect(isSolanaAddress("96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU59")).toBe(false); // 45 chars: too long
    expect(isSolanaAddress("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")).toBe(false); // decodes to 33 bytes
  });

  it("parses a pasted list, de-duplicating and keeping order", () => {
    const a = "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5";
    const b = "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe";
    expect(parseWalletList(`${a}\n${b}, ${a}  nope`)).toEqual({ valid: [a, b], invalid: ["nope"] });
  });

  it("shortens in the middle", () => {
    expect(shortAddress("96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5")).toBe("96gY…rZU5");
  });
});

import { ukTaxYearBounds } from "./tax-year";

describe("ukTaxYearBounds", () => {
  it("agrees with ukTaxYear at both edges", () => {
    const { start, end } = ukTaxYearBounds("2025-26");
    expect(ukTaxYear(start)).toBe("2025-26");
    expect(ukTaxYear(new Date(start.getTime() - 1))).toBe("2024-25");
    expect(ukTaxYear(new Date(end.getTime() - 1))).toBe("2025-26");
    expect(ukTaxYear(end)).toBe("2026-27");
    expect(() => ukTaxYearBounds("2025-27")).toThrow(RangeError);
  });
});

describe("minMax", () => {
  it("handles empty and small lists", () => {
    expect(minMax([])).toBeNull();
    expect(minMax([5, -2, 9])).toEqual({ min: -2, max: 9 });
  });
  it("handles a million values without overflowing the stack", () => {
    const big = Array.from({ length: 1_000_000 }, (_, i) => 1_700_000_000 + i);
    expect(minMax(big)).toEqual({ min: 1_700_000_000, max: 1_700_999_999 });
  });
});
