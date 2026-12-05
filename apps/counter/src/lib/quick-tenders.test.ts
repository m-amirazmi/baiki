import { expect, test } from "bun:test";
import { quickTenders } from "./quick-tenders";

test("exact first, then distinct round-ups", () => {
  expect(quickTenders(1500)).toEqual([1500, 2000, 5000, 10000]);
  expect(quickTenders(1000)).toEqual([1000, 5000, 10000]);
  expect(quickTenders(10000)).toEqual([10000]);
  expect(quickTenders(0)).toEqual([]);
});
