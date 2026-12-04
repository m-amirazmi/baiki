import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { repairStatusLogs } from "@baiki/db/schema";
import type { TechTicket } from "@baiki/shared";
import { pinRateLimiter } from "../../lib/rate-limit";
import {
  cleanup as cleanupStaff,
  cookieAttrs,
  createTempStaff,
  Jar,
  json,
  techReq,

} from "../../test/helpers";
import { cleanupRepairs, counterJar, forceStatus, makeTicket, techPath, techUnlock } from "./repair-test-utils";

let counter: Jar;
beforeAll(async () => {
  counter = await counterJar();
});
afterAll(async () => {
  await cleanupRepairs();
  await cleanupStaff();
});

const unlockReq = (token: string, pin: string, opts: { origin?: string | null } = {}) =>
  techReq(new Jar(), "POST", techPath(token, "/unlock"), { pin }, opts);
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("tech unlock", () => {
  test("PIN 4444 unlocks and sets a path-scoped strict HttpOnly cookie", async () => {
    const t = await makeTicket(counter);
    const res = await unlockReq(t.techToken, "4444");
    expect(res.status).toBe(200);
    const c = cookieAttrs(res, "baiki_tech_session");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
    expect(c).toContain(`Path=/api/public/tech-tickets/${t.techToken}`);
    const body = await json<{ ticket: TechTicket; staff: { role: string } }>(res);
    expect(body.staff.role).toBe("TECHNICIAN");
    expect(JSON.stringify(body)).not.toContain(t.trackingToken);
  });

  test("rejects FRONTDESK, other-outlet technician, wrong origin, unknown token", async () => {
    const t = await makeTicket(counter);
    const kmm = await createTempStaff({ role: "TECHNICIAN", outletCode: "KMM" });
    expect((await unlockReq(t.techToken, "3333")).status).toBe(401);
    expect((await unlockReq(t.techToken, kmm.pin)).status).toBe(401);
    expect((await unlockReq(t.techToken, "4444", { origin: "http://evil.test" })).status).toBe(403);
    expect((await unlockReq("Z".repeat(32), "4444")).status).toBe(404);
    pinRateLimiter.reset(`pin:tech:${t.techToken}`);
  });

  test("5 bad PINs lock the token (429 + Retry-After) even for the right PIN; reset recovers", async () => {
    const t = await makeTicket(counter);
    for (let i = 0; i < 5; i++) expect((await unlockReq(t.techToken, "0000")).status).toBe(401);
    const locked = await unlockReq(t.techToken, "4444");
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).not.toBeNull();
    pinRateLimiter.reset(`pin:tech:${t.techToken}`);
    expect((await unlockReq(t.techToken, "4444")).status).toBe(200);
  });

  test("closed tickets cannot be unlocked", async () => {
    for (const status of ["CANCELLED", "COMPLETED"] as const) {
      const t = await makeTicket(counter);
      await forceStatus(t.id, status);
      const res = await unlockReq(t.techToken, "4444");
      expect(res.status).toBe(409);
      expect(await errCode(res)).toBe("TICKET_CLOSED");
    }
  });

  test("cookie is bound to its ticket; no cookie is 401", async () => {
    const a = await makeTicket(counter);
    const b = await makeTicket(counter);
    const { jar } = await techUnlock(a.techToken);
    expect((await techReq(jar, "GET", techPath(a.techToken))).status).toBe(200);
    const res = await techReq(jar, "GET", techPath(b.techToken));
    expect(res.status).toBe(401);
    expect(await errCode(res)).toBe("TECH_LOCKED");
    expect((await techReq(new Jar(), "GET", techPath(a.techToken))).status).toBe(401);
  });

  test("lock clears the cookie", async () => {
    const t = await makeTicket(counter);
    const { jar } = await techUnlock(t.techToken);
    const res = await techReq(jar, "POST", techPath(t.techToken, "/lock"));
    expect(res.status).toBe(200);
    expect(jar.get("baiki_tech_session")).toBeUndefined();
  });
});

describe("tech status flow", () => {
  test("INTAKE -> READY logs each step and assigns the technician", async () => {
    const t = await makeTicket(counter);
    const { jar } = await techUnlock(t.techToken);
    const patch = (body: unknown) => techReq(jar, "PATCH", techPath(t.techToken, "/status"), body);
    let last: TechTicket | undefined;
    for (const status of ["DIAGNOSING", "WAITING_PARTS", "IN_REPAIR", "READY"] as const) {
      const res = await patch({ status });
      expect(res.status).toBe(200);
      last = await json<TechTicket>(res);
      expect(last.status).toBe(status);
    }
    expect(last?.assignedTechId).not.toBeNull();
    expect(last?.statusLogs).toHaveLength(5);
    expect((await patch({ status: "DIAGNOSING" })).status).toBe(409);
    expect((await patch({ status: "CANCELLED", note: "x" })).status).toBe(403);
    expect((await patch({ status: "COMPLETED" })).status).toBe(403);
    const notes = await patch({ diagnosticNotes: "  Board is fine  " });
    expect(notes.status).toBe(200);
    expect((await json<TechTicket>(notes)).diagnosticNotes).toBe("Board is fine");
    expect(await db.select().from(repairStatusLogs).where(eq(repairStatusLogs.ticketId, t.id))).toHaveLength(5);
    expect((await patch({})).status).toBe(400);
  });
});
