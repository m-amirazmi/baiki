import { describe, expect, test } from "bun:test";
import { TRACKING_TOKEN_CONFLICT } from "@baiki/shared";
import { classifyReplayError, needsReprint } from "./outbox-policy";

const err = (status: number, code = "X", network = false) => ({ status, code, network });
const conflict = err(409, TRACKING_TOKEN_CONFLICT);

describe("classifyReplayError", () => {
  test("token conflict regenerates up to 3 times then fails", () => {
    expect(classifyReplayError({ tokenRegenerations: 0 }, conflict)).toBe("REGENERATE");
    expect(classifyReplayError({ tokenRegenerations: 2 }, conflict)).toBe("REGENERATE");
    expect(classifyReplayError({ tokenRegenerations: 3 }, conflict)).toBe("FAIL");
  });

  test("backfilled row without counter still regenerates", () => {
    expect(classifyReplayError({}, conflict)).toBe("REGENERATE");
  });

  test("transient errors retry later", () => {
    for (const e of [err(401), err(429), err(500), err(503), err(0, "NETWORK", true)]) {
      expect(classifyReplayError({}, e)).toBe("RETRY_LATER");
    }
  });

  test("mutation conflict and validation fail", () => {
    expect(classifyReplayError({}, err(409, "CLIENT_MUTATION_CONFLICT"))).toBe("FAIL");
    expect(classifyReplayError({}, err(400, "VALIDATION"))).toBe("FAIL");
  });
});

describe("needsReprint", () => {
  const entry = (reprintRequired: boolean) => ({ reprintRequired, payload: { trackingToken: "aaa" } as never });
  test("differing returned token requires reprint", () => {
    expect(needsReprint(entry(false), "bbb")).toBe(true);
    expect(needsReprint(entry(false), "aaa")).toBe(false);
    expect(needsReprint(entry(true), "aaa")).toBe(true);
  });
});
