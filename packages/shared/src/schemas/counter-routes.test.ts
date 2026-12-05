import { describe, expect, test } from "bun:test";
import { intakeRouteSearchSchema } from "./counter-routes";

describe("intakeRouteSearchSchema", () => {
  test("keeps a valid Malaysian phone as typed", () => {
    expect(intakeRouteSearchSchema.parse({ phone: "0137770101" })).toEqual({ phone: "0137770101" });
    expect(intakeRouteSearchSchema.parse({ phone: "60137770101" })).toEqual({ phone: "60137770101" });
    expect(intakeRouteSearchSchema.parse({ phone: 60137770101 })).toEqual({ phone: "60137770101" });
  });

  test("drops a malformed phone instead of failing the route", () => {
    expect(intakeRouteSearchSchema.parse({ phone: "12" }).phone).toBeUndefined();
    expect(intakeRouteSearchSchema.parse({ phone: "013-777 0101" }).phone).toBeUndefined();
    expect(intakeRouteSearchSchema.parse({ phone: 137770101 }).phone).toBeUndefined();
    expect(intakeRouteSearchSchema.parse({ phone: true }).phone).toBeUndefined();
    expect(intakeRouteSearchSchema.parse({})).toEqual({});
  });
});
