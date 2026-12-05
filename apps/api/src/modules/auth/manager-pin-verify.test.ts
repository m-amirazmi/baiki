import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import {
  bindTerminal,
  cleanup,
  COUNTER_ORIGIN,
  createTempStaff,
  type Jar,
  json,
  req,
  resetLimiters,
  unlock,
  userIdByEmail,
} from "../../test/helpers";

let counter: Jar;

beforeAll(async () => {
  await resetLimiters();
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
});
afterEach(resetLimiters);
afterAll(cleanup);

const verify = (jar: Jar, pin: string) =>
  req("POST", "/api/auth/manager-pin/verify", { jar, body: { pin }, origin: COUNTER_ORIGIN });
const errOf = async (res: Response) => (await json<{ error: { code: string; retryAfterSeconds?: number } }>(res)).error;

describe("POST /api/auth/manager-pin/verify", () => {
  test("KT-HQ manager PIN approves and names the approver", async () => {
    const res = await verify(counter, "2222");
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      approverId: await userIdByEmail("manager.kt@afixgadget.my"),
      approverName: expect.any(String),
      role: "OUTLET_MANAGER",
    });
  });

  test("owner PIN approves", async () => {
    const res = await verify(counter, "1111");
    expect(res.status).toBe(200);
    expect((await json<{ role: string }>(res)).role).toBe("OWNER");
  });

  test("front desk PIN and another outlet's manager get 403 INVALID_MANAGER_PIN", async () => {
    const dgnManager = await createTempStaff({ role: "OUTLET_MANAGER", outletCode: "DGN" });
    for (const pin of ["3333", dgnManager.pin]) {
      const res = await verify(counter, pin);
      expect(res.status).toBe(403);
      expect((await errOf(res)).code).toBe("INVALID_MANAGER_PIN");
      await resetLimiters();
    }
  });

  test("5 wrong PINs lock out with 429 PIN_LOCKED", async () => {
    for (let i = 0; i < 5; i++) expect((await verify(counter, "9999")).status).toBe(403);
    const res = await verify(counter, "2222");
    expect(res.status).toBe(429);
    const e = await errOf(res);
    expect(e.code).toBe("PIN_LOCKED");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
  });

  test("401 without a staff session and 400 for a malformed PIN", async () => {
    expect((await verify(await bindTerminal("KT-HQ"), "2222")).status).toBe(401);
    expect((await verify(counter, "12")).status).toBe(400);
  });
});
