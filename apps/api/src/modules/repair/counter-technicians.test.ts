import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import { eq } from "drizzle-orm";
import type { ApiError, CounterTechnicianDto } from "@baiki/shared";
import { cleanup, COUNTER_ORIGIN, createTempStaff, type Jar, json, req, userIdByEmail } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar, makeTicket } from "./repair-test-utils";

let counter: Jar;
let hqTech: string;
let kmmTech: string;
let frontdesk: string;
let inactiveTech: string;

beforeAll(async () => {
  counter = await counterJar("3333");
  hqTech = await userIdByEmail("tech.kt@afixgadget.my");
  kmmTech = (await createTempStaff({ role: "TECHNICIAN", outletCode: "KMM" })).id;
  frontdesk = await userIdByEmail("frontdesk.kt@afixgadget.my");
  inactiveTech = (await createTempStaff({ role: "TECHNICIAN", outletCode: "KT-HQ" })).id;
  await db.update(users).set({ status: "INACTIVE" }).where(eq(users.id, inactiveTech));
});

afterAll(async () => {
  await cleanupRepairs();
  await cleanup();
});

describe("GET /api/counter/technicians", () => {
  test("requires an unlocked counter", async () => {
    const res = await req("GET", "/api/counter/technicians", { origin: COUNTER_ORIGIN });
    expect(res.status).toBe(401);
  });

  test("lists only active technicians of the terminal outlet", async () => {
    const res = await counterCall(counter, "GET", "/counter/technicians");
    expect(res.status).toBe(200);
    const list = await json<CounterTechnicianDto[]>(res);
    const ids = list.map((t) => t.id);
    expect(ids).toContain(hqTech);
    expect(ids).not.toContain(kmmTech);
    expect(ids).not.toContain(frontdesk);
    expect(ids).not.toContain(inactiveTech);
    expect(list.every((t) => t.role === "TECHNICIAN")).toBe(true);
    const seeded = list.find((t) => t.id === hqTech);
    expect(seeded?.phone).toBe("60123456789");
  });
});

describe("intake assignedTechId validation", () => {
  const intakeBody = (assignedTechId: string) => ({
    customer: { name: "Tech Test", phone: "0194000111" },
    deviceLabel: "TECH-VALIDATION",
    reportedIssue: "Dead screen",
    customerSignature: "data:image/png;base64,iVBORw0KGgo=",
    signedAt: new Date().toISOString(),
    assignedTechId,
  });

  const expectInvalid = async (techId: string) => {
    const res = await counterCall(counter, "POST", "/repairs", intakeBody(techId));
    expect(res.status).toBe(400);
    expect((await json<ApiError>(res)).error.code).toBe("INVALID_TECHNICIAN");
  };

  test("rejects a technician from another outlet", () => expectInvalid(kmmTech));
  test("rejects a non-technician", () => expectInvalid(frontdesk));
  test("rejects an inactive technician", () => expectInvalid(inactiveTech));

  test("accepts an active technician of the same outlet", async () => {
    const ticket = await makeTicket(counter, { assignedTechId: hqTech });
    expect(ticket.assignedTechId).toBe(hqTech);
  });
});
