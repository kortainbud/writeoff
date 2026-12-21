import { describe, expect, it } from "vitest";
import { field, line, matching, quantity, saleHeader, saleRow, usHeader, usRow } from "./csv";

describe("report CSV", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(line(["a,b", 'say "hi"', "x\ny", null, 3])).toBe('"a,b","say ""hi""","x\ny",,3\r\n');
  });
  it("stops token names running as formulas but keeps negative numbers", () => {
    expect(field("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(field("+SUM(1)")).toBe("'+SUM(1)");
    expect(field("-cmd")).toBe("'-cmd");
    expect(field("-12.50")).toBe("-12.50");
  });
  it("writes exact quantities", () => {
    expect(quantity("123456789012345678901", 9)).toBe("123456789012.345678901");
    expect(quantity("5", 6)).toBe("0.000005");
    expect(quantity("5", null)).toBe("5");
  });
  it("names each matching rule once", () => {
    expect(matching([{ rule: "same_day" }, { rule: "s104" }, { rule: "s104" }])).toBe("Same day + Pool");
  });
});

describe("Form 8949 rows", () => {
  const base = { day: "2026-02-01", name: "BONK", asset: "mint", decimals: 2, quantityRaw: "1050", proceeds: "10.005", cost: "3.333", gain: "6.672", shortfallRaw: "0", signature: "sig" };
  it("puts one buy date, the term and box, and a gain that adds up to the cent", () => {
    expect(usRow({ ...base, matches: [{ rule: "fifo", acquisitionDay: "2025-01-31" }] }).slice(0, 10)).toEqual(["10.5 BONK", "01/31/2025", "02/01/2026", "10.01", "3.33", "", "", "6.68", "Long-term", "L"]);
    expect(usRow({ ...base, matches: [{ rule: "fifo", acquisitionDay: "2025-02-01" }] }).slice(8, 10)).toEqual(["Short-term", "I"]);
  });
  it("says VARIOUS for several buy dates and leaves the date blank when no buy was found", () => {
    expect(usRow({ ...base, matches: [{ rule: "fifo", acquisitionDay: "2025-12-01" }, { rule: "fifo", acquisitionDay: "2025-12-02" }] })[1]).toBe("VARIOUS");
    const none = usRow({ ...base, matches: [], shortfallRaw: "1050" });
    expect([none[1], none[8], none[11]]).toEqual(["", "Short-term", "10.5"]);
  });
  it("has as many columns as its header", () => {
    expect(usRow({ ...base, matches: [] })).toHaveLength(usHeader.length);
    expect(saleRow({ ...base, matches: [] })).toHaveLength(saleHeader("GBP").length);
  });
});
