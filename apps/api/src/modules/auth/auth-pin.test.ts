import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import type { StaffPayload } from "../../lib/cookies";
import {
  bindTerminal,
  cleanup,
  COUNTER_ORIGIN,
  cookieAttrs,
  createTempStaff,
  json,
  outletIdByCode,
  req,
  resetLimiters,
  unlock,
  userIdByEmail,
} from "../../test/helpers";
import { resolveStaff } from "./pin.service";

beforeAll(cleanup);
afterAll(cleanup);
afterEach(resetLimiters);

interface Me {
  terminal: { terminalId: string; outlet: { code: string } } | null;
  staff: { id: string; role: string } | null;
  staffExpiresAt: string | null;
  lockedStaff: { id: string; name: string } | null;
}
const me = async (jar: Awaited<ReturnType<typeof bindTerminal>>) => json<Me>(await req("GET", "/api/auth/me", { jar }));

describe("POST /api/auth/pin/unlock", () => {
  test("without a terminal cookie gives 401 TERMINAL_NOT_BOUND", async () => {
    const res = await req("POST", "/api/auth/pin/unlock", { body: { pin: "3333" }, origin: COUNTER_ORIGIN });
    expect(res.status).toBe(401);
    expect((await json<{ error: { code: string } }>(res)).error.code).toBe("TERMINAL_NOT_BOUND");
  });

  test("tampered terminal cookie gives 401 and is cleared", async () => {
    const jar = await bindTerminal("KT-HQ");
    const raw = jar.get("baiki_terminal_outlet") ?? "";
    jar.set("baiki_terminal_outlet", raw.slice(0, -2) + (raw.endsWith("AA") ? "BB" : "AA"));
    const res = await unlock(jar, "3333");
    expect(res.status).toBe(401);
    expect(cookieAttrs(res, "baiki_terminal_outlet")).toContain("Max-Age=0");
  });

  test("KT-HQ resolves frontdesk, technician, manager and owner PINs", async () => {
    const jar = await bindTerminal("KT-HQ");
    for (const [pin, role] of [["3333", "FRONTDESK"], ["4444", "TECHNICIAN"], ["2222", "OUTLET_MANAGER"], ["1111", "OWNER"]] as const) {
      const res = await unlock(jar, pin);
      expect(res.status).toBe(200);
      const body = await json<{ staff: { role: string } }>(res);
      expect(body.staff.role).toBe(role);
      expect(cookieAttrs(res, "baiki_staff_session")).toContain("Max-Age=43200");
      expect(JSON.stringify(body)).not.toMatch(/pin/i);
    }
  });

  test("DGN terminal rejects KT-HQ staff PIN but accepts the owner PIN", async () => {
    const jar = await bindTerminal("DGN");
    expect((await unlock(jar, "3333")).status).toBe(401);
    expect((await unlock(jar, "1111")).status).toBe(200);
  });

  test("5 wrong PINs, then 429 even for the right PIN; other terminals unaffected", async () => {
    const jar = await bindTerminal("KT-HQ");
    for (let i = 4; i >= 0; i--) {
      const res = await unlock(jar, "9999");
      expect(res.status).toBe(401);
      expect((await json<{ error: { remainingAttempts: number } }>(res)).error.remainingAttempts).toBe(i);
    }
    const locked = await unlock(jar, "3333");
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
    const other = await bindTerminal("KT-HQ");
    expect((await unlock(other, "3333")).status).toBe(200);
  });
});

describe("GET /api/auth/me and lock", () => {
  test("reports none, terminal-only, then unlocked state", async () => {
    const none = await json<Me>(await req("GET", "/api/auth/me"));
    expect(none).toEqual({ terminal: null, staff: null, staffExpiresAt: null, lockedStaff: null });
    const jar = await bindTerminal("KT-HQ");
    const bound = await me(jar);
    expect(bound.terminal?.outlet.code).toBe("KT-HQ");
    expect(bound.staff).toBeNull();
    await unlock(jar, "3333");
    const open = await req("GET", "/api/auth/me", { jar });
    const text = await open.text();
    expect(text).not.toMatch(/pinHash|pin_hash/);
    expect((JSON.parse(text) as Me).staff?.role).toBe("FRONTDESK");
  });

  test("lock/unlock keeps the terminal and swaps staff", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    const first = await me(jar);
    const lock = await req("POST", "/api/auth/pin/lock", { jar, origin: COUNTER_ORIGIN });
    expect(lock.status).toBe(200);
    expect((await req("POST", "/api/auth/pin/lock", { jar, origin: COUNTER_ORIGIN })).status).toBe(200);
    const locked = await me(jar);
    expect(locked.staff).toBeNull();
    expect(locked.lockedStaff?.id).toBe(first.staff?.id ?? "");
    expect((await req("POST", "/api/auth/pin/switch", { jar, origin: COUNTER_ORIGIN })).status).toBe(200);
    expect((await me(jar)).lockedStaff).toBeNull();
    expect(locked.terminal?.terminalId).toBe(first.terminal?.terminalId ?? "");
    await unlock(jar, "4444");
    const second = await me(jar);
    expect(second.staff?.role).toBe("TECHNICIAN");
    expect(second.terminal?.terminalId).toBe(first.terminal?.terminalId ?? "");
  });

  test("staff cookie from terminal A with terminal cookie B yields no staff", async () => {
    const a = await bindTerminal("KT-HQ");
    await unlock(a, "3333");
    const b = await bindTerminal("KT-HQ");
    b.set("baiki_staff_session", a.get("baiki_staff_session") ?? "");
    const state = await me(b);
    expect(state.terminal).not.toBeNull();
    expect(state.staff).toBeNull();
  });

  test("deactivated staff is no longer returned", async () => {
    const temp = await createTempStaff({ role: "FRONTDESK", outletCode: "KT-HQ" });
    const jar = await bindTerminal("KT-HQ");
    expect((await unlock(jar, temp.pin)).status).toBe(200);
    expect((await me(jar)).staff?.id).toBe(temp.id);
    await db.update(users).set({ status: "INACTIVE" }).where(eq(users.id, temp.id));
    expect((await me(jar)).staff).toBeNull();
  });
});

describe("lock, switch and unbind", () => {
  test("a locked counter only accepts the PIN of the person who locked it", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    await req("POST", "/api/auth/pin/lock", { jar, origin: COUNTER_ORIGIN });
    expect((await unlock(jar, "4444")).status).toBe(401);
    expect((await unlock(jar, "1111")).status).toBe(401);
    const res = await unlock(jar, "3333");
    expect(res.status).toBe(200);
    const after = await me(jar);
    expect(after.staff?.role).toBe("FRONTDESK");
    expect(after.lockedStaff).toBeNull();
  });

  test("a lock never expires and anyone can switch staff from it without a PIN", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    await req("POST", "/api/auth/pin/lock", { jar, origin: COUNTER_ORIGIN });
    expect((await me(jar)).lockedStaff).not.toBeNull();
    expect((await req("POST", "/api/auth/pin/switch", { jar, origin: COUNTER_ORIGIN })).status).toBe(200);
    expect((await unlock(jar, "4444")).status).toBe(200);
  });

  test("switch staff keeps the terminal bound and lets anyone sign in", async () => {
    const jar = await bindTerminal("KT-HQ");
    await unlock(jar, "3333");
    expect((await req("POST", "/api/auth/pin/switch", { jar, origin: COUNTER_ORIGIN })).status).toBe(200);
    const state = await me(jar);
    expect(state.terminal).not.toBeNull();
    expect(state.staff).toBeNull();
    expect(state.lockedStaff).toBeNull();
    expect((await unlock(jar, "4444")).status).toBe(200);
  });

  test("only an owner session can unbind the terminal", async () => {
    const jar = await bindTerminal("KT-HQ");
    const anon = await req("POST", "/api/auth/terminal/unbind", { jar, origin: COUNTER_ORIGIN });
    expect(anon.status).toBe(403);
    await unlock(jar, "2222");
    expect((await req("POST", "/api/auth/terminal/unbind", { jar, origin: COUNTER_ORIGIN })).status).toBe(403);
    expect((await me(jar)).terminal).not.toBeNull();
    await unlock(jar, "1111");
    const res = await req("POST", "/api/auth/terminal/unbind", { jar, origin: COUNTER_ORIGIN });
    expect(res.status).toBe(200);
    expect(cookieAttrs(res, "baiki_terminal_outlet")).toContain("Max-Age=0");
    expect((await me(jar)).terminal).toBeNull();
  });
});

describe("resolveStaff expiry", () => {
  test("expires after 12 hours", async () => {
    const staffId = await userIdByEmail("frontdesk.kt@afixgadget.my");
    const outletId = await outletIdByCode("KT-HQ");
    const terminalId = Bun.randomUUIDv7();
    const terminal = { terminalId, outletId, outletCode: "KT-HQ", outletName: "x", boundById: staffId, boundAt: new Date().toISOString() };
    const issued = Date.now();
    const payload: StaffPayload = { v: 1, staffId, outletId, terminalId, issuedAt: new Date(issued).toISOString() };
    expect(await resolveStaff(terminal, payload, issued + 12 * 3600_000)).not.toBeNull();
    expect(await resolveStaff(terminal, payload, issued + 12 * 3600_000 + 1000)).toBeNull();
    expect(await resolveStaff(terminal, null)).toBeNull();
  });
});
