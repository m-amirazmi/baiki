import { describe, expect, test } from "bun:test";
import { parseImeis } from "./imei";

describe("parseImeis", () => {
  test("splits on whitespace, commas and semicolons, and uppercases", () => {
    const r = parseImeis("abc12345\n def-6789,  GHI00001;jkl00002");
    expect(r.imeis).toEqual(["ABC12345", "DEF-6789", "GHI00001", "JKL00002"]);
    expect(r.invalid).toEqual([]);
  });

  test("reports duplicates and invalid tokens without dropping valid ones", () => {
    const r = parseImeis("AAAAA1 aaaaa1 bad! BBBBB2");
    expect(r.imeis).toEqual(["AAAAA1", "BBBBB2"]);
    expect(r.duplicates).toEqual(["AAAAA1"]);
    expect(r.invalid).toEqual(["bad!"]);
  });

  test("empty input has no serials", () => {
    expect(parseImeis("  \n ").imeis).toEqual([]);
  });
});
