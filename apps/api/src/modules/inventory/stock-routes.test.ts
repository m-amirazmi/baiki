import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { serializedUnits, stockMovements } from "@baiki/db/schema";
import type { AdjustResult, StockInResult, TransferResult } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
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
  userIdByEmail,
} from "../../test/helpers";
import { cleanupStockTestData, createTestItem, liveUnitCount, stockQty } from "./stock-test-utils";

let manager: Jar;
let owner: Jar;
let hq: string;
let dgn: string;
let managerId: string;
let ownerId: string;

beforeAll(async () => {
  [manager, owner] = await Promise.all([signIn(MANAGER_EMAIL, MANAGER_PASSWORD), signIn(OWNER_EMAIL, OWNER_PASSWORD)]);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
  managerId = await userIdByEmail(MANAGER_EMAIL);
  ownerId = await userIdByEmail(OWNER_EMAIL);
});
afterAll(cleanupStockTestData);
beforeEach(resetLimiters);

const post = (jar: Jar, path: string, body: unknown) =>
  req("POST", `/api/inventory${path}`, { jar, body, origin: ADMIN_ORIGIN });
const errOf = async (res: Response) => (await json<{ error: { code: string; available?: number; conflicts?: string[] } }>(res)).error;
const stockIn = (jar: Jar, itemId: string, quantity: number, extra: object = {}, outletId = hq) =>
  post(jar, "/stock-in", { outletId, itemId, quantity, ...extra });
const xfer = (jar: Jar, itemId: string, quantity: number, extra: object = {}, from = hq, to = dgn) =>
  post(jar, "/transfer", { fromOutletId: from, toOutletId: to, itemId, quantity, ...extra });
let imeiSeq = 0;
const imei = () => `TR${Date.now()}${++imeiSeq}`.slice(0, 28);

describe("stock-in and transfer", () => {
  test("done criterion: stock in 5 at KT-HQ, transfer 3 to DGN writes 2 balanced TRANSFER rows", async () => {
    const item = await createTestItem(manager);
    const inRes = await stockIn(manager, item.id, 5);
    expect(inRes.status).toBe(201);
    expect((await json<StockInResult>(inRes)).movement.balanceAfter).toBe(5);
    const res = await xfer(manager, item.id, 3);
    expect(res.status).toBe(201);
    const t = await json<TransferResult>(res);
    expect(t.out.quantityDelta).toBe(-3);
    expect(t.in.quantityDelta).toBe(3);
    expect(t.out.balanceAfter).toBe(2);
    expect(t.in.balanceAfter).toBe(3);
    const rows = await db.select().from(stockMovements).where(eq(stockMovements.referenceId, t.transferId));
    expect(rows.length).toBe(2);
    expect(rows.every((r) => r.movementType === "TRANSFER" && r.referenceType === "TRANSFER")).toBe(true);
    expect(await stockQty(hq, item.id)).toBe(2);
    expect(await stockQty(dgn, item.id)).toBe(3);
  });

  test("insufficient stock is 409 and balances unchanged; from===to is 400", async () => {
    const item = await createTestItem(manager);
    await stockIn(manager, item.id, 2);
    const res = await xfer(manager, item.id, 3);
    expect(res.status).toBe(409);
    const e = await errOf(res);
    expect(e.code).toBe("INSUFFICIENT_STOCK");
    expect(e.available).toBe(2);
    expect(await stockQty(hq, item.id)).toBe(2);
    expect(await stockQty(dgn, item.id)).toBe(0);
    expect((await xfer(owner, item.id, 1, {}, hq, hq)).status).toBe(400);
  });

  test("concurrent overdraw: qty 1, two transfers => one 201, one 409", async () => {
    const item = await createTestItem(manager);
    await stockIn(manager, item.id, 1);
    const rs = await Promise.all([xfer(manager, item.id, 1), xfer(manager, item.id, 1)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockQty(hq, item.id)).toBe(0);
    expect(await stockQty(dgn, item.id)).toBe(1);
  });

  test("opposite-direction concurrent transfers do not deadlock and conserve stock", async () => {
    const item = await createTestItem(manager);
    await stockIn(owner, item.id, 20, {}, hq);
    await stockIn(owner, item.id, 20, {}, dgn);
    const calls = Array.from({ length: 10 }, () => [xfer(owner, item.id, 1, {}, hq, dgn), xfer(owner, item.id, 1, {}, dgn, hq)]).flat();
    const rs = await Promise.all(calls);
    expect(rs.every((r) => r.status === 201)).toBe(true);
    expect((await stockQty(hq, item.id)) + (await stockQty(dgn, item.id))).toBe(40);
  });
});

describe("serialized stock", () => {
  test("stock-in registers units; duplicate IMEI 409 with conflicts; count mismatch/required 400", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const a = imei();
    const res = await stockIn(manager, item.id, 1, { imeis: [a.toLowerCase()] });
    expect(res.status).toBe(201);
    const body = await json<StockInResult>(res);
    expect(body.serializedUnits[0]?.imeiOrSerial).toBe(a);
    const dup = await stockIn(manager, item.id, 1, { imeis: [a] });
    expect(dup.status).toBe(409);
    const e = await errOf(dup);
    expect(e.code).toBe("IMEI_TAKEN");
    expect(e.conflicts).toEqual([a]);
    expect((await stockIn(manager, item.id, 2, { imeis: [imei()] })).status).toBe(400);
    const missing = await stockIn(manager, item.id, 1);
    expect(missing.status).toBe(400);
    expect((await errOf(missing)).code).toBe("SERIALS_REQUIRED");
  });

  test("concurrent stock-in of the same IMEI: one 201, one 409", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const a = imei();
    const rs = await Promise.all([stockIn(manager, item.id, 1, { imeis: [a] }), stockIn(manager, item.id, 1, { imeis: [a] })]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockQty(hq, item.id)).toBe(1);
    expect(await liveUnitCount(hq, item.id)).toBe(1);
  });

  test("transfer moves the unit; re-transfer from the old outlet is 409 UNIT_NOT_AVAILABLE", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const reg = await json<StockInResult>(await stockIn(manager, item.id, 1, { imeis: [imei()] }));
    const unitId = reg.serializedUnits[0]?.id;
    if (!unitId) throw new Error("no unit");
    const res = await xfer(manager, item.id, 1, { serializedUnitIds: [unitId] });
    expect(res.status).toBe(201);
    expect((await json<TransferResult>(res)).serializedUnitIds).toEqual([unitId]);
    const [u] = await db.select().from(serializedUnits).where(eq(serializedUnits.id, unitId));
    expect(u?.outletId).toBe(dgn);
    expect(await liveUnitCount(dgn, item.id)).toBe(await stockQty(dgn, item.id));
    const again = await xfer(manager, item.id, 1, { serializedUnitIds: [unitId] });
    expect(again.status).toBe(409);
    expect((await errOf(again)).code).toBe("SERIALIZED_NEGATIVE_FORBIDDEN");
    const viaOwner = await xfer(owner, item.id, 1, { serializedUnitIds: [unitId] }, hq, dgn);
    expect(viaOwner.status).toBe(409);
  });
});

describe("adjust", () => {
  const adjust = (jar: Jar, itemId: string, quantityDelta: number, extra: object = {}) =>
    post(jar, "/adjust", { outletId: hq, itemId, quantityDelta, reason: "stock take", managerPin: "2222", ...extra });

  test("manager PIN adjusts -1 with approvedById; wrong PIN 403; short reason 400", async () => {
    const item = await createTestItem(manager);
    await stockIn(manager, item.id, 3);
    const ok = await adjust(manager, item.id, -1);
    expect(ok.status).toBe(201);
    const body = await json<AdjustResult>(ok);
    expect(body.movement.approvedById).toBe(managerId);
    expect(body.movement.balanceAfter).toBe(2);
    expect(body.movement.movementType).toBe("ADJUSTMENT");
    const bad = await adjust(manager, item.id, -1, { managerPin: "9999" });
    expect(bad.status).toBe(403);
    expect((await errOf(bad)).code).toBe("INVALID_MANAGER_PIN");
    expect((await adjust(manager, item.id, -1, { reason: "x" })).status).toBe(400);
    expect(await stockQty(hq, item.id)).toBe(2);
  });

  test("below zero is 409; allowNegative needs an owner PIN", async () => {
    const item = await createTestItem(manager);
    const low = await adjust(manager, item.id, -1);
    expect(low.status).toBe(409);
    expect((await errOf(low)).code).toBe("INSUFFICIENT_STOCK");
    const byManager = await adjust(manager, item.id, -1, { allowNegative: true });
    expect(byManager.status).toBe(403);
    expect((await errOf(byManager)).code).toBe("NEGATIVE_OVERRIDE_REQUIRES_OWNER");
    const byOwner = await adjust(manager, item.id, -1, { allowNegative: true, managerPin: "1111" });
    expect(byOwner.status).toBe(201);
    const m = (await json<AdjustResult>(byOwner)).movement;
    expect(m.balanceAfter).toBe(-1);
    expect(m.approvedById).toBe(ownerId);
  });

  test("PIN lockout returns 429 after repeated wrong PINs", async () => {
    const item = await createTestItem(manager);
    let last = 0;
    for (let i = 0; i < 6; i++) last = (await adjust(manager, item.id, 1, { managerPin: "9999" })).status;
    expect(last).toBe(429);
  });

  test("serialized write-off marks the unit DEFECTIVE; restock returns it", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const reg = await json<StockInResult>(await stockIn(manager, item.id, 1, { imeis: [imei()] }));
    const unitId = reg.serializedUnits[0]?.id;
    if (!unitId) throw new Error("no unit");
    const res = await adjust(manager, item.id, -1, { serializedUnitIds: [unitId] });
    expect(res.status).toBe(201);
    expect((await json<AdjustResult>(res)).serializedUnits[0]?.status).toBe("DEFECTIVE");
    expect(await stockQty(hq, item.id)).toBe(0);
    const back = await adjust(manager, item.id, 1, { serializedUnitIds: [unitId] });
    expect(back.status).toBe(201);
    expect((await json<AdjustResult>(back)).serializedUnits[0]?.status).toBe("IN_STOCK");
    expect(await liveUnitCount(hq, item.id)).toBe(await stockQty(hq, item.id));
  });
});
