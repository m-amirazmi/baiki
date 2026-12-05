import { describe, expect, test } from "bun:test";
import { clientTrackingTokenSchema, generateRepairToken, REPAIR_TOKEN_REGEX } from "./tokens";

describe("repair tokens", () => {
  test("generates unique, well-formed 32-char tokens", () => {
    const tokens = Array.from({ length: 1000 }, generateRepairToken);
    for (const t of tokens) {
      expect(t).toHaveLength(32);
      expect(REPAIR_TOKEN_REGEX.test(t)).toBe(true);
    }
    expect(new Set(tokens).size).toBe(1000);
  });

  test("accepts generated tokens", () => {
    expect(clientTrackingTokenSchema.safeParse(generateRepairToken()).success).toBe(true);
  });

  test("rejects malformed and weak tokens", () => {
    const ok = generateRepairToken();
    const bad = [ok.slice(1), `${ok}A`, `${ok.slice(1)}+`, `${ok.slice(1)}/`, `${ok.slice(1)}=`, `${ok.slice(1)} `, "A".repeat(32)];
    for (const s of bad) expect(clientTrackingTokenSchema.safeParse(s).success).toBe(false);
  });
});
