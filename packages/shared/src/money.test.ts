import { describe, expect, test } from "bun:test";
import { formatSen, parseSen } from "./money";

describe("formatSen", () => {
  test("formats integer sen", () => {
    expect(formatSen(0)).toBe("RM 0.00");
    expect(formatSen(5)).toBe("RM 0.05");
    expect(formatSen(15000)).toBe("RM 150.00");
    expect(formatSen(123456)).toBe("RM 1,234.56");
    expect(formatSen(-150)).toBe("-RM 1.50");
    expect(formatSen(15000, { symbol: false })).toBe("150.00");
  });

  test("rejects non-integers", () => {
    expect(() => formatSen(1.5)).toThrow(RangeError);
  });
});

describe("parseSen", () => {
  test("parses valid amounts", () => {
    expect(parseSen("150")).toBe(15000);
    expect(parseSen("150.5")).toBe(15050);
    expect(parseSen("RM 1,234.56")).toBe(123456);
    expect(parseSen("0.01")).toBe(1);
    expect(parseSen("-1.50")).toBe(-150);
  });

  test("rejects invalid amounts", () => {
    expect(() => parseSen("1.234")).toThrow(RangeError);
    expect(() => parseSen("")).toThrow(RangeError);
    expect(() => parseSen("abc")).toThrow(RangeError);
    expect(() => parseSen("99999999")).toThrow(RangeError);
  });
});
