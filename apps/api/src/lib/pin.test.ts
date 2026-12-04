import { describe, expect, test } from "bun:test";
import { hashPin, verifyPin } from "./pin";

describe("pin", () => {
  test("hashPin produces argon2id and verifies", async () => {
    const hash = await hashPin("1234");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPin("1234", hash)).toBe(true);
    expect(await verifyPin("4321", hash)).toBe(false);
  });

  test("hashPin rejects bad formats", async () => {
    for (const bad of ["123", "12345", "12a4"]) {
      await expect(hashPin(bad)).rejects.toThrow();
    }
  });

  test("verifyPin returns false for null, empty or malformed hash", async () => {
    expect(await verifyPin("1234", null)).toBe(false);
    expect(await verifyPin("1234", "")).toBe(false);
    expect(await verifyPin("1234", "not-a-hash")).toBe(false);
  });
});
