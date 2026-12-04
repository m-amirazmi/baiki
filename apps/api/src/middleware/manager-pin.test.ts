import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import { HttpError } from "../lib/errors";
import { cleanup, createTempStaff, outletIdByCode, resetLimiters, userIdByEmail } from "../test/helpers";
import { verifyManagerPin } from "./manager-pin";

beforeAll(cleanup);
afterAll(cleanup);
afterEach(resetLimiters);

async function failure(outletId: string, pin: string): Promise<HttpError> {
  try {
    await verifyManagerPin(outletId, pin);
  } catch (e) {
    expect(e).toBeInstanceOf(HttpError);
    expect((e as HttpError).status).not.toBe(401);
    return e as HttpError;
  }
  throw new Error("expected verifyManagerPin to throw");
}

describe("verifyManagerPin", () => {
  test("KT-HQ manager PIN resolves the manager", async () => {
    const r = await verifyManagerPin(await outletIdByCode("KT-HQ"), "2222");
    expect(r).toEqual({ managerId: await userIdByEmail("manager.kt@afixgadget.my"), role: "OUTLET_MANAGER" });
  });

  test("owner PIN works at any outlet", async () => {
    const r = await verifyManagerPin(await outletIdByCode("DGN"), "1111");
    expect(r).toEqual({ managerId: await userIdByEmail("owner@afixgadget.my"), role: "OWNER" });
  });

  test("manager of another outlet and non-manager PINs get 403", async () => {
    const dgn = await outletIdByCode("DGN");
    const kt = await outletIdByCode("KT-HQ");
    for (const [outlet, pin] of [[dgn, "2222"], [kt, "3333"], [kt, "4444"]] as const) {
      const e = await failure(outlet, pin);
      expect(e.status).toBe(403);
      expect(e.code).toBe("INVALID_MANAGER_PIN");
    }
  });

  test("inactive manager is rejected", async () => {
    const mgr = await createTempStaff({ role: "OUTLET_MANAGER", outletCode: "BSU" });
    const bsu = await outletIdByCode("BSU");
    expect((await verifyManagerPin(bsu, mgr.pin)).managerId).toBe(mgr.id);
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.id, mgr.id));
    expect((await failure(bsu, mgr.pin)).status).toBe(403);
  });

  test("malformed and empty PINs get 403 and consume attempts", async () => {
    const kt = await outletIdByCode("KT-HQ");
    const a = await failure(kt, "12a4");
    const b = await failure(kt, "");
    expect(a.status).toBe(403);
    expect(b.status).toBe(403);
    expect(a.extra.remainingAttempts).toBe(4);
    expect(b.extra.remainingAttempts).toBe(3);
  });

  test("5 wrong PINs lock the outlet even for the correct PIN; other outlets unaffected", async () => {
    const kt = await outletIdByCode("KT-HQ");
    for (let i = 0; i < 5; i++) {
      const e = await failure(kt, "9999");
      expect(e.status).toBe(403);
      expect(e.extra.remainingAttempts).toBe(4 - i);
    }
    const locked = await failure(kt, "2222");
    expect(locked.status).toBe(429);
    expect(locked.code).toBe("PIN_LOCKED");
    expect(locked.extra.retryAfterSeconds).toBeGreaterThan(0);
    expect((await verifyManagerPin(await outletIdByCode("DGN"), "1111")).role).toBe("OWNER");
  });

  test("a successful PIN refunds its attempt", async () => {
    const kt = await outletIdByCode("KT-HQ");
    for (let i = 0; i < 4; i++) await failure(kt, "9999");
    await verifyManagerPin(kt, "2222");
    expect((await failure(kt, "9999")).status).toBe(403);
  });
});
