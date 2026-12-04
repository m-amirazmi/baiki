import { describe, expect, test } from "bun:test";
import { hashPin, verifyPin } from "./pin";
import { createPinRateLimiter } from "./rate-limit";

describe("pin rate limiter", () => {
  test("5 allowed then 6th denied with retryAfter 60", () => {
    const rl = createPinRateLimiter();
    for (let i = 0; i < 5; i++) expect(rl.consume("k", 0).allowed).toBe(true);
    const denied = rl.consume("k", 0);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBe(60);
  });

  test("lockout lasts 60s from the 5th failure", () => {
    const rl = createPinRateLimiter();
    for (let i = 0; i < 4; i++) rl.consume("k", 0);
    rl.consume("k", 10_000);
    expect(rl.consume("k", 69_000).allowed).toBe(false);
    expect(rl.consume("k", 69_000).retryAfterSeconds).toBe(1);
    expect(rl.consume("k", 70_000).allowed).toBe(true);
  });

  test("sliding window drops old failures", () => {
    const rl = createPinRateLimiter();
    for (let i = 0; i < 4; i++) rl.consume("k", 0);
    const r = rl.consume("k", 61_000);
    expect(r.allowed).toBe(true);
    expect(r.remainingAttempts).toBe(4);
  });

  test("succeed refunds the slot", () => {
    const rl = createPinRateLimiter();
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(rl.consume("k", 0).attemptId);
    const fifth = rl.consume("k", 0);
    rl.succeed("k", fifth.attemptId);
    expect(rl.consume("k", 1).allowed).toBe(true);
  });

  test("keys are isolated", () => {
    const rl = createPinRateLimiter();
    for (let i = 0; i < 6; i++) rl.consume("a", 0);
    expect(rl.consume("b", 0).allowed).toBe(true);
  });

  test("concurrent wrong attempts admit exactly 5", async () => {
    const rl = createPinRateLimiter();
    const hash = await hashPin("1234");
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const r = rl.consume("k");
        if (!r.allowed) return false;
        await verifyPin("0000", hash);
        return true;
      }),
    );
    expect(results.filter(Boolean).length).toBe(5);
  });

  test("sweep clears expired entries", () => {
    const rl = createPinRateLimiter();
    for (let i = 0; i < 5; i++) rl.consume("k", 0);
    rl.consume("x", 0);
    expect(rl.size).toBe(2);
    rl.sweep(200_000);
    expect(rl.size).toBe(0);
  });
});
