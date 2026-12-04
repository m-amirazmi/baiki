import { afterAll, describe, expect, test } from "bun:test";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import { eq } from "drizzle-orm";
import { app } from "./app";

const ORIGIN = "http://localhost:14200";
const OWNER = "owner@afixgadget.my";
const PASSWORD = "Owner1234!";
let ipCounter = 0;

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  ipCounter++;
  return app.handle(
    new Request(`http://localhost:14000/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:14100",
        "x-forwarded-for": `10.9.0.${ipCounter}`,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

async function userCount() {
  return (await db.select({ id: users.id }).from(users)).length;
}

afterAll(async () => {
  await db.update(users).set({ status: "ACTIVE" }).where(eq(users.email, OWNER));
});

describe("better-auth hardening", () => {
  test("owner sign-in sets HttpOnly SameSite=Lax session cookie, no pinHash", async () => {
    const res = await post("/sign-in/email", { email: OWNER, password: PASSWORD });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("baiki.session_token=");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(await res.json())).not.toContain("pinHash");
  });

  test("get-session returns owner profile without pinHash", async () => {
    const ip = `10.8.0.${++ipCounter}`;
    const signIn = await post("/sign-in/email", { email: OWNER, password: PASSWORD }, { "x-forwarded-for": ip });
    const token = /baiki\.session_token=[^;]+/.exec(signIn.headers.get("set-cookie") ?? "")?.[0];
    expect(token).toBeDefined();
    const res = await app.handle(
      new Request("http://localhost:14000/api/auth/get-session", {
        headers: { cookie: token ?? "", origin: "http://localhost:14100", "x-forwarded-for": ip },
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: Record<string, unknown> };
    expect(body.user.role).toBe("owner");
    expect(body.user.outletId ?? null).toBeNull();
    expect(body.user.status).toBe("ACTIVE");
    expect("pinHash" in body.user).toBe(false);
  });

  test("wrong password returns 401", async () => {
    const res = await post("/sign-in/email", { email: OWNER, password: "wrong-password" });
    expect(res.status).toBe(401);
  });

  test("sign-up is rejected and creates no user", async () => {
    const before = await userCount();
    const res = await post("/sign-up/email", { email: "new@example.com", password: "Password123!", name: "New" });
    expect([400, 403]).toContain(res.status);
    expect(await userCount()).toBe(before);
  });

  test("INACTIVE user cannot sign in (403)", async () => {
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.email, OWNER));
    const res = await post("/sign-in/email", { email: OWNER, password: PASSWORD });
    expect(res.status).toBe(403);
    await db.update(users).set({ status: "ACTIVE" }).where(eq(users.email, OWNER));
  });

  test("untrusted Origin is rejected (403)", async () => {
    const res = await post("/sign-in/email", { email: OWNER, password: PASSWORD }, { origin: "http://evil.test", cookie: "baiki.session_token=x" });
    expect(res.status).toBe(403);
  });

  test("preflight from counter allows credentials", async () => {
    const res = await app.handle(
      new Request("http://localhost:14000/api/auth/sign-in/email", {
        method: "OPTIONS",
        headers: { origin: ORIGIN, "access-control-request-method": "POST" },
      }),
    );
    expect(res.headers.get("access-control-allow-credentials")).toBe("true");
  });
});
