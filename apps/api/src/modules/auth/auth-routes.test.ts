import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets, users } from "@baiki/db/schema";
import {
  cleanup,
  COUNTER_ORIGIN,
  cookieAttrs,
  Jar,
  json,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  outletIdByCode,
  req,
  resetLimiters,
} from "../../test/helpers";

beforeAll(cleanup);
afterAll(cleanup);
afterEach(resetLimiters);

const bind = async (body: unknown, origin: string | null = COUNTER_ORIGIN, jar?: Jar) =>
  req("POST", "/api/auth/terminal/bind", { body, origin, jar });

describe("POST /api/auth/terminal/bind", () => {
  test("binds with owner credentials and sets a signed HttpOnly cookie", async () => {
    const res = await bind({ email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId: await outletIdByCode("KT-HQ") });
    expect(res.status).toBe(200);
    const body = await json<{ terminal: { outlet: { code: string } } }>(res);
    expect(body.terminal.outlet.code).toBe("KT-HQ");
    const attrs = cookieAttrs(res, "baiki_terminal_outlet");
    expect(attrs).toMatch(/HttpOnly/i);
    expect(attrs).toMatch(/SameSite=Lax/i);
    expect(attrs).toContain("Path=/api");
    expect(attrs).toContain("Max-Age=31536000");
    const value = attrs.split(";")[0]?.split("=").slice(1).join("=") ?? "";
    expect(decodeURIComponent(value)).toMatch(/\}\.[A-Za-z0-9+/]+/);
  });

  test("wrong password and unknown email give identical 401 bodies", async () => {
    const outletId = await outletIdByCode("KT-HQ");
    const a = await bind({ email: OWNER_EMAIL, password: "wrong-password", outletId });
    const b = await bind({ email: "nobody@example.test", password: "wrong-password", outletId });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(await a.text()).toBe(await b.text());
  });

  test("manager credentials get 403", async () => {
    const res = await bind({ email: MANAGER_EMAIL, password: MANAGER_PASSWORD, outletId: await outletIdByCode("KT-HQ") });
    expect(res.status).toBe(403);
  });

  test("INACTIVE owner gets 403", async () => {
    const outletId = await outletIdByCode("KT-HQ");
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.email, OWNER_EMAIL));
    try {
      const res = await bind({ email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId });
      expect(res.status).toBe(403);
    } finally {
      await db.update(users).set({ status: "ACTIVE" }).where(eq(users.email, OWNER_EMAIL));
    }
  });

  test("unknown and inactive outlets give 404", async () => {
    const unknown = await bind({ email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId: Bun.randomUUIDv7() });
    expect(unknown.status).toBe(404);
    const outletId = await outletIdByCode("BSU");
    await db.update(outlets).set({ isActive: false }).where(eq(outlets.id, outletId));
    try {
      const res = await bind({ email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId });
      expect(res.status).toBe(404);
    } finally {
      await db.update(outlets).set({ isActive: true }).where(eq(outlets.id, outletId));
    }
  });

  test("malformed body gives 400 without echoing the password", async () => {
    const res = await bind({ email: "not-an-email", password: "SuperSecret-Do-Not-Echo", outletId: "nope" });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).not.toContain("SuperSecret-Do-Not-Echo");
    expect(text).not.toContain("not-an-email");
    expect(JSON.parse(text).error.code).toBe("VALIDATION");
  });

  test("evil Origin is 403, missing Origin is allowed", async () => {
    const body = { email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId: await outletIdByCode("KT-HQ") };
    expect((await bind(body, "http://evil.test")).status).toBe(403);
    expect((await bind(body, null)).status).toBe(200);
  });

  test("6th failed bind for the same email is 429 with Retry-After", async () => {
    const outletId = await outletIdByCode("KT-HQ");
    for (let i = 0; i < 5; i++) {
      expect((await bind({ email: OWNER_EMAIL, password: "wrong-password", outletId })).status).toBe(401);
    }
    const res = await bind({ email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("Better Auth coexistence", () => {
  test("GET /api/auth/get-session still reaches Better Auth", async () => {
    const res = await req("GET", "/api/auth/get-session");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("null");
  });
});
