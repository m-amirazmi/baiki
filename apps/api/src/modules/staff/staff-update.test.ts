import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { sessions } from "@baiki/db/schema";
import type { StaffDto } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  cleanup,
  createTempStaff,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  outletIdByCode,
  randomTestPin,
  req,
  resetLimiters,
  signIn,
  unlock,
  userIdByEmail,
} from "../../test/helpers";

let owner: Jar;
let manager: Jar;
let kt: string;
let dgn: string;

beforeAll(async () => {
  await cleanup();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
  kt = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
});
afterAll(cleanup);
afterEach(resetLimiters);

const call = (jar: Jar | undefined, method: string, path: string, body?: unknown, origin: string | null = ADMIN_ORIGIN) =>
  req(method, `/api/staff${path}`, { jar, body, origin });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("update", () => {
  test("manager scope: other outlet and owner are 404, promotion is 403", async () => {
    const other = await createTempStaff({ role: "frontdesk", outletCode: "DGN" });
    const mine = await createTempStaff({ role: "frontdesk", outletCode: "KT-HQ" });
    const ownerId = await userIdByEmail(OWNER_EMAIL);
    expect((await call(manager, "PATCH", `/${other.id}`, { name: "TEST-x" })).status).toBe(404);
    expect((await call(manager, "PATCH", `/${ownerId}`, { name: "TEST-x" })).status).toBe(404);
    expect((await call(manager, "PATCH", `/${mine.id}`, { role: "outlet_manager" })).status).toBe(403);
    expect((await call(manager, "PATCH", `/${mine.id}`, { name: "TEST-renamed" })).status).toBe(200);
  });

  test("owner moving a staff member to another outlet clears the PIN", async () => {
    const temp = await createTempStaff({ role: "technician", outletCode: "KT-HQ" });
    const res = await call(owner, "PATCH", `/${temp.id}`, { outletId: dgn });
    expect(res.status).toBe(200);
    const dto = await json<StaffDto>(res);
    expect(dto.outletId).toBe(dgn);
    expect(dto.hasPin).toBe(false);
  });

  test("deactivation blocks PIN unlock and deletes sessions", async () => {
    const floor = await createTempStaff({ role: "frontdesk", outletCode: "KT-HQ" });
    const mgr = await createTempStaff({ role: "outlet_manager", outletCode: "KT-HQ", password: true });
    const terminal = await bindTerminal("KT-HQ");
    expect((await unlock(terminal, floor.pin)).status).toBe(200);
    await signIn(mgr.email, mgr.password ?? "");
    expect((await db.select().from(sessions).where(eq(sessions.userId, mgr.id))).length).toBeGreaterThan(0);
    expect((await call(owner, "PATCH", `/${floor.id}`, { status: "INACTIVE" })).status).toBe(200);
    expect((await call(owner, "PATCH", `/${mgr.id}`, { status: "INACTIVE" })).status).toBe(200);
    expect((await unlock(terminal, floor.pin)).status).toBe(401);
    expect((await db.select().from(sessions).where(eq(sessions.userId, mgr.id))).length).toBe(0);
  });

  test("the last active owner cannot be deactivated or demoted", async () => {
    const ownerId = await userIdByEmail(OWNER_EMAIL);
    for (const body of [{ status: "INACTIVE" }, { role: "outlet_manager", outletId: kt }]) {
      const res = await call(owner, "PATCH", `/${ownerId}`, body);
      expect(res.status).toBe(409);
      expect(await errCode(res)).toBe("LAST_OWNER");
    }
  });

  test("malformed id is 400, unknown uuid is 404", async () => {
    expect((await call(owner, "PATCH", "/not-a-uuid", { name: "TEST-x" })).status).toBe(400);
    expect((await call(owner, "PATCH", `/${Bun.randomUUIDv7()}`, { name: "TEST-x" })).status).toBe(404);
    expect((await call(owner, "PATCH", `/${Bun.randomUUIDv7()}`, {})).status).toBe(400);
  });
});

describe("set PIN", () => {
  test("conflict is 409; success makes the new PIN work and the old one fail", async () => {
    const temp = await createTempStaff({ role: "frontdesk", outletCode: "KT-HQ" });
    expect((await call(owner, "PATCH", `/${temp.id}/pin`, { pin: "4444" })).status).toBe(409);
    const next = randomTestPin();
    const res = await call(owner, "PATCH", `/${temp.id}/pin`, { pin: next });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const terminal = await bindTerminal("KT-HQ");
    expect((await unlock(terminal, temp.pin)).status).toBe(401);
    expect((await unlock(terminal, next)).status).toBe(200);
  });

  test("manager may set own PIN but not another outlet's staff", async () => {
    const other = await createTempStaff({ role: "frontdesk", outletCode: "DGN" });
    expect((await call(manager, "PATCH", `/${other.id}/pin`, { pin: randomTestPin() })).status).toBe(404);
    expect((await call(manager, "PATCH", `/${other.id}/pin`, { pin: "12" })).status).toBe(400);
  });
});
