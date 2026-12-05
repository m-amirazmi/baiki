import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems } from "@baiki/db/schema";
import type { PublicRepair } from "@baiki/shared";
import { cleanupStockTestData, createTestItem } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, json, outletIdByCode, req, type Jar } from "../../test/helpers";
import {
  adminStockIn,
  cleanupRepairs,
  counterJar,
  makeTicket,
  managerJar,
  RUN,
  SIG,
  techPath,
  techUnlock,
} from "./repair-test-utils";
import { techReq } from "../../test/helpers";

const COST = 7771;
let counter: Jar;
const IMEI = `35${RUN}00099887`;

beforeAll(async () => {
  counter = await counterJar();
});
afterAll(async () => {
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

const getPublic = (token: string) => req("GET", `/api/public/repairs/${token}`);

describe("public tracker", () => {
  test("valid token returns exactly the allow-listed keys", async () => {
    const t = await makeTicket(counter);
    const res = await getPublic(t.trackingToken);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json<PublicRepair>(res);
    expect(Object.keys(body).sort()).toEqual(
      [
        "attachments", "createdAt", "deviceLabel", "diagnosticNotes", "estimatedCostSen", "finalTotalSen",
        "items", "outletName", "outletPhone", "reworkOfTicketNumber", "shopInfo", "statusLogs", "status", "ticketNumber",
      ].sort(),
    );
    expect(body.status).toBe("INTAKE");
    expect(body.ticketNumber).toBe(t.ticketNumber);
    expect(body.reworkOfTicketNumber).toBeNull();
  });

  test("strips sensitive data and signs attachment urls", async () => {
    const admin = await managerJar();
    const hq = await outletIdByCode("KT-HQ");
    const part = await createTestItem(admin, { itemType: "PART" });
    await db.update(catalogItems).set({ costPriceSen: COST }).where(eq(catalogItems.id, part.id));
    await adminStockIn(admin, hq, part.id, 3);
    const t = await makeTicket(counter, { passcode: "9876", imeiOrSerial: IMEI });
    const { jar } = await techUnlock(t.techToken);
    const key = `repairs/${RUN}-pub.png`;
    expect((await techReq(jar, "POST", techPath(t.techToken, "/items"), { itemId: part.id, quantity: 1 })).status).toBe(201);
    expect(
      (await techReq(jar, "POST", techPath(t.techToken, "/attachments"), { stage: "DIAGNOSTIC", objectKey: key })).status,
    ).toBe(201);
    const res = await getPublic(t.trackingToken);
    const raw = JSON.stringify(await res.json());
    for (const secret of [t.techToken, "9876", IMEI, SIG, String(COST), t.customerPhone, "pinHash"]) {
      expect(raw).not.toContain(secret);
    }
    for (const k of ["passcode", "techToken", "costPriceSen", "pinHash", "customerSignature"]) {
      expect(raw).not.toContain(`"${k}"`);
    }
    const body = JSON.parse(raw) as PublicRepair;
    const att = body.attachments[0];
    expect(att?.url).toContain(key);
    expect(att?.url).toContain("X-Amz-Signature");
    expect(body.items).toHaveLength(1);
  });

  test("malformed token 400, unknown token 404", async () => {
    expect((await getPublic("short")).status).toBe(400);
    expect((await getPublic("A".repeat(32))).status).toBe(404);
  });

  test("unknown well-formed tokens return an identical, uncacheable 404", async () => {
    const a = await getPublic("A".repeat(32));
    const b = await getPublic("B".repeat(32));
    const expected = { error: { code: "REPAIR_NOT_FOUND", message: "Repair ticket not found" } };
    expect(await a.json()).toEqual(expected);
    expect(await b.json()).toEqual(expected);
    expect(a.headers.get("cache-control")).toBe("no-store");
    expect((await getPublic("short")).status).toBe(400);
  });
});
