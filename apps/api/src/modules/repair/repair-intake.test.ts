import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import { customers, repairAttachments, repairStatusLogs, repairTickets, shopSettings } from "@baiki/db/schema";
import { OPEN_REPAIR_STATUSES, type RepairDetail, type RepairsPage } from "@baiki/shared";
import { bindTerminal, COUNTER_ORIGIN, type Jar, json, outletIdByCode, req, unlock } from "../../test/helpers";

const SIG = "data:image/png;base64,iVBORw0KGgo=";
const run = Date.now().toString().slice(-7);
const phoneA = `0198${run}`; // normalizes to 60198xxxxxxx
const normA = `60198${run}`;
const phoneB = `0197${run}`;
const created: string[] = [];
let counter: Jar;
let hq: string;
let kmm: string;

const call = (method: string, path: string, body?: unknown, jar: Jar = counter) =>
  req(method, `/api${path}`, { jar, body, origin: COUNTER_ORIGIN });

const intake = (over: Record<string, unknown> = {}) =>
  call("POST", "/repairs", {
    customer: { name: "Test Cust", phone: phoneA },
    deviceLabel: `TESTDEV-${run}`,
    reportedIssue: "Cracked screen",
    customerSignature: SIG,
    signedAt: new Date().toISOString(),
    estimatedCostSen: 15000,
    depositPaidSen: 5000,
    ...over,
  });

async function make(over: Record<string, unknown> = {}): Promise<RepairDetail> {
  const res = await intake(over);
  expect([200, 201]).toContain(res.status);
  const r = await json<RepairDetail>(res);
  created.push(r.id);
  return r;
}

beforeAll(async () => {
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
  hq = await outletIdByCode("KT-HQ");
  kmm = await outletIdByCode("KMM");
});

afterAll(async () => {
  if (created.length > 0) {
    await db.delete(repairAttachments).where(inArray(repairAttachments.ticketId, created));
    await db.delete(repairStatusLogs).where(inArray(repairStatusLogs.ticketId, created));
    await db.delete(repairTickets).where(inArray(repairTickets.id, created));
  }
  await db.delete(customers).where(inArray(customers.phone, [normA, `60197${run}`]));
});

describe("intake", () => {
  test("requires an unlocked counter", async () => {
    const body = {
      customer: { name: "X", phone: phoneA },
      deviceLabel: "D",
      reportedIssue: "I",
      customerSignature: SIG,
      signedAt: new Date().toISOString(),
    };
    const res = await req("POST", "/api/repairs", { body, origin: COUNTER_ORIGIN });
    expect(res.status).toBe(401);
    expect((await req("GET", "/api/repairs", { origin: COUNTER_ORIGIN })).status).toBe(401);
  });

  test("creates ticket, tokens, INTAKE log, attachments, customer upsert", async () => {
    const r = await make({ intakePhotoKeys: [`repairs/${run}-a.jpg`, `repairs/${run}-b.jpg`], passcode: "1234" });
    expect(r.ticketNumber).toMatch(/^R-\d{4}-\d{4}$/);
    expect(r.status).toBe("INTAKE");
    expect(r.outletId).toBe(hq);
    expect(r.customerPhone).toBe(normA);
    expect(r.trackingToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(r.techToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(r.trackingToken).not.toBe(r.techToken);
    expect(r.estimatedCostSen).toBe(15000);
    expect(r.depositPaidSen).toBe(5000);
    expect(r.statusLogs).toHaveLength(1);
    expect(r.statusLogs[0]).toMatchObject({ fromStatus: null, toStatus: "INTAKE" });
    expect(r.attachments.map((a) => a.stage)).toEqual(["INTAKE", "INTAKE"]);
    expect(r.customerSignature).toBe(SIG);

    // Same phone upserts the same customer (name updated), new ticket number.
    const r2 = await make({ customer: { name: "Renamed", phone: normA } });
    expect(r2.customerId).toBe(r.customerId);
    expect(r2.customerName).toBe("Renamed");
    expect(r2.ticketNumber).not.toBe(r.ticketNumber);
    const n1 = Number(r.ticketNumber.slice(-4));
    expect(Number(r2.ticketNumber.slice(-4))).toBe(n1 + 1);
  });

  test("signature is optional: omitted or null stores null", async () => {
    for (const customerSignature of [undefined, null]) {
      expect((await make({ customerSignature })).customerSignature).toBeNull();
    }
  });

  test("validation: bad signature, bad phone, foreign photo key", async () => {
    expect((await intake({ customerSignature: "nope" })).status).toBe(400);
    expect((await intake({ customer: { name: "x", phone: "12" } })).status).toBe(400);
    expect((await intake({ intakePhotoKeys: ["taxonomy/x.png"] })).status).toBe(400);
  });

  test("tnc snapshot is frozen at intake", async () => {
    const [s] = await db.select().from(shopSettings).limit(1);
    if (!s) throw new Error("shop settings missing");
    const original = s.tncContent;
    try {
      await db.update(shopSettings).set({ tncContent: `TNC v1 ${run}` }).where(eq(shopSettings.id, s.id));
      const r = await make();
      expect(r.tncSnapshot).toBe(`TNC v1 ${run}`);
      await db.update(shopSettings).set({ tncContent: `TNC v2 ${run}` }).where(eq(shopSettings.id, s.id));
      const again = await json<RepairDetail>(await call("GET", `/repairs/${r.id}`));
      expect(again.tncSnapshot).toBe(`TNC v1 ${run}`);
    } finally {
      await db.update(shopSettings).set({ tncContent: original }).where(eq(shopSettings.id, s.id));
    }
  });
});

describe("idempotency", () => {
  test("replay returns 200 with same ticket; no duplicates", async () => {
    const clientMutationId = `cm-${run}-1`;
    const first = await intake({ clientMutationId });
    expect(first.status).toBe(201);
    const a = await json<RepairDetail>(first);
    created.push(a.id);
    const second = await intake({ clientMutationId, reportedIssue: "different" });
    expect(second.status).toBe(200);
    const b = await json<RepairDetail>(second);
    expect(b.id).toBe(a.id);
    expect(b.reportedIssue).toBe("Cracked screen");
    const rows = await db.select().from(repairTickets).where(eq(repairTickets.clientMutationId, clientMutationId));
    expect(rows).toHaveLength(1);
  });

  test("concurrent replays collapse to one ticket", async () => {
    const clientMutationId = `cm-${run}-2`;
    const results = await Promise.all([1, 2, 3].map(() => intake({ clientMutationId })));
    const bodies = await Promise.all(results.map((r) => json<RepairDetail>(r)));
    for (const b of bodies) created.push(b.id);
    expect(new Set(bodies.map((b) => b.id)).size).toBe(1);
    expect(results.every((r) => r.status === 200 || r.status === 201)).toBe(true);
  });

  test("concurrent distinct intakes get unique sequential numbers", async () => {
    const rs = await Promise.all([1, 2, 3, 4].map(() => intake({ customer: { name: "C", phone: phoneB } })));
    const bodies = await Promise.all(rs.map((r) => json<RepairDetail>(r)));
    for (const b of bodies) created.push(b.id);
    expect(new Set(bodies.map((b) => b.ticketNumber)).size).toBe(4);
  });
});

describe("customer lookup", () => {
  test("returns customer for normalized phone or null", async () => {
    await make();
    const hit = await json<{ customer: { phone: string; name: string } | null }>(
      await call("GET", `/customers/lookup?phone=${phoneA}`),
    );
    expect(hit.customer?.phone).toBe(normA);
    const miss = await json<{ customer: unknown }>(await call("GET", "/customers/lookup?phone=0191111111"));
    expect(miss.customer).toBeNull();
    expect((await call("GET", "/customers/lookup?phone=abc")).status).toBe(400);
  });
});

describe("history", () => {
  test("search by ticket, name, phone, device, IMEI; status & pagination", async () => {
    const imei = `35${run}${run}`.slice(0, 15);
    const r = await make({ imeiOrSerial: imei, customer: { name: `Zed${run}`, phone: phoneB }, deviceLabel: `Zphone-${run}` });
    const search = async (q: string, extra = "") =>
      json<RepairsPage>(await call("GET", `/repairs?search=${encodeURIComponent(q)}${extra}`));
    for (const q of [r.ticketNumber, `Zed${run}`, `0197${run}`, `Zphone-${run}`, imei]) {
      const page = await search(q);
      expect(page.items.map((i) => i.id)).toContain(r.id);
    }
    expect((await search(`Zed${run}`, "&status=READY")).total).toBe(0);
    expect((await search(`Zed${run}`, "&status=INTAKE")).total).toBeGreaterThan(0);
    expect((await search(`Zed${run}`, "&open=true")).items.map((i) => i.id)).toContain(r.id);
    const open = await json<RepairsPage>(await call("GET", "/repairs?open=true&pageSize=100"));
    expect(open.items.every((i) => (OPEN_REPAIR_STATUSES as readonly string[]).includes(i.status))).toBe(true);
    const p = await json<RepairsPage>(await call("GET", "/repairs?pageSize=1&page=1"));
    expect(p.items).toHaveLength(1);
    expect(p.total).toBeGreaterThan(1);
    expect(p.pageSize).toBe(1);
  });

  test("outlet scoping: foreign outlet filter is 403; detail unknown is 404", async () => {
    expect((await call("GET", `/repairs?outletId=${kmm}`)).status).toBe(403);
    const own = await json<RepairsPage>(await call("GET", `/repairs?outletId=${hq}`));
    expect(own.items.every((i) => i.outletId === hq)).toBe(true);
    expect((await call("GET", `/repairs/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await call("GET", "/repairs/not-a-uuid")).status).toBe(400);
  });
});
