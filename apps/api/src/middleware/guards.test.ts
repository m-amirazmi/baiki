import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { Elysia } from "elysia";
import { db } from "@baiki/db";
import { outlets, users } from "@baiki/db/schema";
import { counterCookieConfig } from "../lib/cookies";
import { errorHandler, HttpError } from "../lib/errors";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  cleanup,
  COUNTER_ORIGIN,
  cookieClears,
  createTempStaff,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  outletIdByCode,
  req,
  resetLimiters,
  signIn,
  unlock,
} from "../test/helpers";
import { guards, requireRole } from "./guards";

const target = new Elysia({ cookie: counterCookieConfig })
  .use(errorHandler)
  .use(guards)
  .get("/api/__t/counter", ({ outletId, staff }) => ({ outletId, role: staff.role }), { counterAuth: true })
  .post("/api/__t/counter", ({ outletId }) => ({ outletId }), { counterAuth: true })
  .get("/api/__t/counter-tech", ({ staffId }) => ({ staffId }), { counterAuth: ["TECHNICIAN"] })
  .get("/api/__t/admin", ({ actor }) => actor, { adminAuth: true })
  .post("/api/__t/admin", ({ actor }) => actor, { adminAuth: true })
  .get("/api/__t/admin-owner", ({ actor }) => actor, { adminAuth: ["OWNER"] });

const call = (method: string, path: string, jar?: Jar, origin?: string) =>
  req(method, `/api/__t/${path}`, { jar, origin, target });
const code = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

beforeAll(cleanup);
afterAll(cleanup);
afterEach(resetLimiters);

describe("requireRole", () => {
  test("true allows all, listed passes, unlisted and empty deny", () => {
    expect(() => requireRole("FRONTDESK", true)).not.toThrow();
    expect(() => requireRole("OWNER", ["OWNER", "TECHNICIAN"])).not.toThrow();
    expect(() => requireRole("FRONTDESK", ["OWNER"])).toThrow(HttpError);
    try {
      requireRole("FRONTDESK", []);
      throw new Error("should deny");
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError);
      expect((e as HttpError).status).toBe(403);
      expect((e as HttpError).code).toBe("FORBIDDEN");
    }
  });
});

describe("counterAuth", () => {
  test("no cookies gives 401 TERMINAL_NOT_BOUND", async () => {
    const res = await call("GET", "counter");
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("TERMINAL_NOT_BOUND");
  });

  test("bound but locked gives 401 STAFF_LOCKED without clearing terminal cookie", async () => {
    const jar = await bindTerminal("KT-HQ");
    const res = await call("GET", "counter", jar);
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("STAFF_LOCKED");
    expect(cookieClears(res, "baiki_terminal_outlet")).toBe(false);
    expect(cookieClears(res, "baiki_staff_session")).toBe(true);
  });

  test("KT-HQ 3333 resolves outlet and role", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    const res = await call("GET", "counter", jar);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ outletId: await outletIdByCode("KT-HQ"), role: "FRONTDESK" });
  });

  test("owner on DGN terminal gets outletId DGN", async () => {
    const jar = await bindTerminal("DGN");
    await unlock(jar, "1111");
    const res = await call("GET", "counter", jar);
    expect(res.status).toBe(200);
    expect((await json<{ outletId: string }>(res)).outletId).toBe(await outletIdByCode("DGN"));
  });

  test("tampered cookie gives 401 INVALID_SESSION", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    const raw = jar.get("baiki_staff_session") ?? "";
    jar.set("baiki_staff_session", raw.slice(0, -2) + (raw.endsWith("AA") ? "BB" : "AA"));
    const res = await call("GET", "counter", jar);
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("INVALID_SESSION");
  });

  test("staff cookie replayed on another terminal gives 401 STAFF_LOCKED", async () => {
    const a = await bindTerminal("KT-HQ");
    await unlock(a, "3333");
    const b = await bindTerminal("KT-HQ");
    b.set("baiki_staff_session", a.get("baiki_staff_session") ?? "");
    const res = await call("GET", "counter", b);
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("STAFF_LOCKED");
  });

  test("staff deactivated mid-session gives 401", async () => {
    const staff = await createTempStaff({ role: "FRONTDESK", outletCode: "KT-HQ" });
    const jar = await bindTerminal("KT-HQ");
    expect((await unlock(jar, staff.pin)).status).toBe(200);
    expect((await call("GET", "counter", jar)).status).toBe(200);
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.id, staff.id));
    expect((await call("GET", "counter", jar)).status).toBe(401);
  });

  test("inactive outlet gives 401 TERMINAL_NOT_BOUND and clears both cookies", async () => {
    const jar = await bindTerminal("BSU");
    await unlock(jar, "1111");
    const id = await outletIdByCode("BSU");
    await db.update(outlets).set({ isActive: false }).where(eq(outlets.id, id));
    try {
      const res = await call("GET", "counter", jar);
      expect(res.status).toBe(401);
      expect(await code(res)).toBe("TERMINAL_NOT_BOUND");
      expect(cookieClears(res, "baiki_terminal_outlet")).toBe(true);
      expect(cookieClears(res, "baiki_staff_session")).toBe(true);
    } finally {
      await db.update(outlets).set({ isActive: true }).where(eq(outlets.id, id));
    }
  });

  test("role list: FRONTDESK 403, TECHNICIAN 200", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    const denied = await call("GET", "counter-tech", jar);
    expect(denied.status).toBe(403);
    expect(await code(denied)).toBe("FORBIDDEN");
    await unlock(jar, "4444");
    expect((await call("GET", "counter-tech", jar)).status).toBe(200);
  });

  test("POST origin check", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    expect((await call("POST", "counter", jar, "http://evil.example")).status).toBe(403);
    expect((await call("POST", "counter", jar, COUNTER_ORIGIN)).status).toBe(200);
  });

  test("Better Auth session alone does not satisfy counterAuth", async () => {
    const jar = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
    const res = await call("GET", "counter", jar);
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("TERMINAL_NOT_BOUND");
  });
});

describe("adminAuth", () => {
  test("no session gives 401 UNAUTHENTICATED", async () => {
    const res = await call("GET", "admin");
    expect(res.status).toBe(401);
    expect(await code(res)).toBe("UNAUTHENTICATED");
  });

  test("owner 200", async () => {
    const res = await call("GET", "admin", await signIn(OWNER_EMAIL, OWNER_PASSWORD));
    expect(res.status).toBe(200);
    expect((await json<{ role: string }>(res)).role).toBe("OWNER");
  });

  test("manager 200 with outlet KT-HQ; denied on owner-only", async () => {
    const jar = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
    const res = await call("GET", "admin", jar);
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ role: "OUTLET_MANAGER", outletId: await outletIdByCode("KT-HQ") });
    expect((await call("GET", "admin-owner", jar)).status).toBe(403);
  });

  test("counter-only jar gives 401", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "1111");
    expect((await call("GET", "admin", jar)).status).toBe(401);
  });

  test("inactive manager gives 403", async () => {
    const mgr = await createTempStaff({ role: "OUTLET_MANAGER", outletCode: "KT-HQ", password: true });
    const jar = await signIn(mgr.email, mgr.password ?? "");
    expect((await call("GET", "admin", jar)).status).toBe(200);
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.id, mgr.id));
    expect((await call("GET", "admin", jar)).status).toBe(403);
  });

  test("POST origin check", async () => {
    const jar = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
    expect((await call("POST", "admin", jar, "http://evil.example")).status).toBe(403);
    expect((await call("POST", "admin", jar, ADMIN_ORIGIN)).status).toBe(200);
  });
});
