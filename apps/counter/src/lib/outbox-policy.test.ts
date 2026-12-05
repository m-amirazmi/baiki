import { describe, expect, test } from "bun:test";
import { REWORK_NOT_ELIGIBLE, TRACKING_TOKEN_CONFLICT } from "@baiki/shared";
import { canDropReworkLink, canReplay, classifyReplayError, isManuallyRetryable, needsReprint } from "./outbox-policy";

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

describe("sale replay policy", () => {
  const sale = { kind: "SALE" as const };
  test("fixable 409s fail but are manually retryable", () => {
    for (const code of ["INSUFFICIENT_STOCK", "UNIT_NOT_AVAILABLE", "TICKET_NOT_READY", "REPAIR_DEPOSIT_EXCEEDS_TOTAL", "ITEM_INACTIVE", "PRICE_CHANGED"]) {
      expect(classifyReplayError(sale, err(409, code))).toBe("FAIL");
      expect(isManuallyRetryable(code)).toBe(true);
    }
  });
  test("permanent errors fail with no retry", () => {
    for (const [status, code] of [[409, "CLIENT_MUTATION_CONFLICT"], [400, "TENDER_INSUFFICIENT"], [400, "DISCOUNT_EXCEEDS_SUBTOTAL"], [403, "FORBIDDEN"], [404, "ITEM_NOT_FOUND"]] as const) {
      expect(classifyReplayError(sale, err(status, code))).toBe("FAIL");
      expect(isManuallyRetryable(code)).toBe(false);
    }
  });
  test("transient errors stop the loop; sales never regenerate tokens", () => {
    expect(classifyReplayError(sale, err(0, "NETWORK", true))).toBe("RETRY_LATER");
    expect(classifyReplayError(sale, err(503))).toBe("RETRY_LATER");
    expect(classifyReplayError(sale, conflict)).toBe("FAIL");
  });
  test("legacy rows without a code stay retryable", () => {
    expect(isManuallyRetryable(null)).toBe(true);
  });
});

describe("canReplay", () => {
  test("only the ringing cashier (or legacy null) replays", () => {
    expect(canReplay({ staffId: "a" }, "a")).toBe(true);
    expect(canReplay({ staffId: "a" }, "b")).toBe(false);
    expect(canReplay({ staffId: "a" }, null)).toBe(false);
    expect(canReplay({ staffId: null }, "b")).toBe(true);
  });
});

describe("refused warranty rework", () => {
  test("fails without a plain retry, but a failed intake may drop the link", () => {
    expect(classifyReplayError({ kind: "REPAIR_INTAKE" }, err(409, REWORK_NOT_ELIGIBLE))).toBe("FAIL");
    expect(isManuallyRetryable(REWORK_NOT_ELIGIBLE)).toBe(false);
    expect(canDropReworkLink({ kind: "REPAIR_INTAKE", status: "FAILED", errorCode: REWORK_NOT_ELIGIBLE })).toBe(true);
  });

  test("not offered for other failures, other states or sales", () => {
    expect(canDropReworkLink({ kind: "REPAIR_INTAKE", status: "FAILED", errorCode: "VALIDATION" })).toBe(false);
    expect(canDropReworkLink({ kind: "REPAIR_INTAKE", status: "QUEUED", errorCode: REWORK_NOT_ELIGIBLE })).toBe(false);
    expect(canDropReworkLink({ kind: "SALE", status: "FAILED", errorCode: REWORK_NOT_ELIGIBLE })).toBe(false);
  });
});
