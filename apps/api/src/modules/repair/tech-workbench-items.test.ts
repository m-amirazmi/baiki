import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { repairAttachments } from "@baiki/db/schema";
import type { InventoryItemDto, TechTicket } from "@baiki/shared";
import { cleanupStockTestData, createTestItem, stockQty } from "../inventory/stock-test-utils";
import {
  ADMIN_ORIGIN,
  cleanup as cleanupStaff,
  type Jar,
  json,
  outletIdByCode,
  req,
  techReq,
} from "../../test/helpers";
import {
  adminStockIn,
  cleanupRepairs,
  counterJar,
  forceStatus,
  makeTicket,
  managerJar,
  RUN,
  techPath,
  techUnlock,
  ticketMovements,
} from "./repair-test-utils";

let counter: Jar;
let admin: Jar;
let hq: string;
let part: InventoryItemDto;
let service: InventoryItemDto;
const PRICE = 1000;

beforeAll(async () => {
  counter = await counterJar();
  admin = await managerJar();
  hq = await outletIdByCode("KT-HQ");
  part = await createTestItem(admin, { itemType: "PART" });
  service = await createTestItem(admin, { itemType: "SERVICE" });
  await adminStockIn(admin, hq, part.id, 20);
});
afterAll(async () => {
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

async function session() {
  const t = await makeTicket(counter);
  const { jar } = await techUnlock(t.techToken);
  const call = (method: string, rest: string, body?: unknown) => techReq(jar, method, techPath(t.techToken, rest), body);
  return { t, jar, call };
}
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("tech items", () => {
  test("PART consumes stock with a REPAIR_PART movement; removal restores; SERVICE moves no stock", async () => {
    const { t, call } = await session();
    const before = await stockQty(hq, part.id);
    const add = await call("POST", "/items", { itemId: part.id, quantity: 2 });
    expect(add.status).toBe(201);
    const ticket = await json<TechTicket>(add);
    expect(ticket.finalTotalSen).toBe(2 * PRICE);
    expect(await stockQty(hq, part.id)).toBe(before - 2);
    const [mv] = await ticketMovements(t.id);
    expect(mv?.movementType).toBe("REPAIR_PART");
    expect(mv?.quantityDelta).toBe(-2);
    expect(mv?.referenceType).toBe("REPAIR_TICKET");
    expect(mv?.performedById).toBe(ticket.assignedTechId ?? "");

    const svc = await call("POST", "/items", { itemId: service.id, quantity: 1 });
    expect(svc.status).toBe(201);
    expect((await json<TechTicket>(svc)).finalTotalSen).toBe(3 * PRICE);
    expect(await ticketMovements(t.id)).toHaveLength(1);

    const partLine = ticket.items.find((i) => i.itemId === part.id);
    const del = await call("DELETE", `/items/${partLine?.id}`);
    expect(del.status).toBe(200);
    expect((await json<TechTicket>(del)).finalTotalSen).toBe(PRICE);
    expect(await stockQty(hq, part.id)).toBe(before);
    const moves = await ticketMovements(t.id);
    expect(moves.map((m) => m.quantityDelta).sort()).toEqual([-2, 2]);
  });

  test("rejections leave stock and totals untouched", async () => {
    const { t, call } = await session();
    const scarce = await createTestItem(admin, { itemType: "PART" });
    const serial = await createTestItem(admin, { itemType: "RETAIL", isSerialized: true });
    const retail = await createTestItem(admin, { itemType: "RETAIL" });
    const inactive = await createTestItem(admin, { itemType: "PART" });
    await req("PATCH", `/api/inventory/items/${inactive.id}`, { jar: admin, origin: ADMIN_ORIGIN, body: { isActive: false } });
    const serialPart = await createTestItem(admin, { itemType: "PART", isSerialized: true });

    const low = await call("POST", "/items", { itemId: scarce.id, quantity: 1 });
    expect(low.status).toBe(409);
    expect(await errCode(low)).toBe("INSUFFICIENT_STOCK");
    expect(await stockQty(hq, scarce.id)).toBe(0);
    expect(await errCode(await call("POST", "/items", { itemId: serialPart.id, quantity: 1 }))).toBe("SERIALIZED_PART_UNSUPPORTED");
    expect(await errCode(await call("POST", "/items", { itemId: serial.id, quantity: 1 }))).toBe("ITEM_TYPE_NOT_ALLOWED");
    expect(await errCode(await call("POST", "/items", { itemId: retail.id, quantity: 1 }))).toBe("ITEM_TYPE_NOT_ALLOWED");
    expect(await errCode(await call("POST", "/items", { itemId: inactive.id, quantity: 1 }))).toBe("ITEM_INACTIVE");
    expect((await call("POST", "/items", { itemId: part.id, quantity: 100 })).status).toBe(400);
    expect(await ticketMovements(t.id)).toHaveLength(0);
  });

  test("READY ticket is not editable; foreign line id is 404", async () => {
    const { t, call } = await session();
    const other = await session();
    const added = await json<TechTicket>(await other.call("POST", "/items", { itemId: service.id, quantity: 1 }));
    const foreign = await call("DELETE", `/items/${added.items[0]?.id}`);
    expect(foreign.status).toBe(404);
    expect(await errCode(foreign)).toBe("REPAIR_ITEM_NOT_FOUND");
    expect((await call("PATCH", "/status", { status: "IN_REPAIR" })).status).toBe(200);
    expect((await call("PATCH", "/status", { status: "READY" })).status).toBe(200);
    const res = await call("POST", "/items", { itemId: service.id, quantity: 1 });
    expect(res.status).toBe(409);
    expect(await errCode(res)).toBe("TICKET_NOT_EDITABLE");
    await forceStatus(t.id, "CANCELLED");
    expect(await errCode(await call("POST", "/items", { itemId: service.id, quantity: 1 }))).toBe("TICKET_CLOSED");
  });

  test("two parallel adds with stock 1: one wins, one 409, no overdraw", async () => {
    const { t, call } = await session();
    const one = await createTestItem(admin, { itemType: "PART" });
    await adminStockIn(admin, hq, one.id, 1);
    const rs = await Promise.all([
      call("POST", "/items", { itemId: one.id, quantity: 1 }),
      call("POST", "/items", { itemId: one.id, quantity: 1 }),
    ]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockQty(hq, one.id)).toBe(0);
    const final = await json<TechTicket>(await call("GET", ""));
    expect(final.items).toHaveLength(1);
    expect(await ticketMovements(t.id)).toHaveLength(1);
  });
});

describe("tech attachments and done criterion", () => {
  test("presign gives a repairs/ key; attach is idempotent; bad stage/key rejected", async () => {
    const { t, call } = await session();
    const p = await call("POST", "/attachments/presign", { contentType: "image/png", fileName: "x.png" });
    expect(p.status).toBe(200);
    const { objectKey } = await json<{ objectKey: string }>(p);
    expect(objectKey.startsWith("repairs/")).toBe(true);
    const body = { stage: "AFTER_REPAIR", objectKey };
    expect((await call("POST", "/attachments", body)).status).toBe(201);
    expect((await call("POST", "/attachments", body)).status).toBe(201);
    expect(await db.select().from(repairAttachments).where(eq(repairAttachments.ticketId, t.id))).toHaveLength(1);
    expect((await call("POST", "/attachments", { stage: "INTAKE", objectKey })).status).toBe(400);
    expect((await call("POST", "/attachments", { stage: "DIAGNOSTIC", objectKey: "catalog/x.png" })).status).toBe(400);
  });

  test("done criterion: unlock, photo, part, READY, visible on public tracker", async () => {
    const t = await makeTicket(counter);
    const { jar } = await techUnlock(t.techToken);
    const call = (method: string, rest: string, body?: unknown) => techReq(jar, method, techPath(t.techToken, rest), body);
    const key = `repairs/${RUN}-done.png`;
    expect((await call("POST", "/attachments", { stage: "AFTER_REPAIR", objectKey: key })).status).toBe(201);
    expect((await call("POST", "/items", { itemId: part.id, quantity: 1 })).status).toBe(201);
    expect((await call("PATCH", "/status", { status: "IN_REPAIR" })).status).toBe(200);
    expect((await call("PATCH", "/status", { status: "READY" })).status).toBe(200);
    const pub = await json<{ status: string; items: unknown[]; attachments: { objectKey: string }[] }>(
      await req("GET", `/api/public/repairs/${t.trackingToken}`),
    );
    expect(pub.status).toBe("READY");
    expect(pub.items).toHaveLength(1);
    expect(pub.attachments[0]?.objectKey).toBe(key);
    const cat = await call("GET", `/catalog?search=${encodeURIComponent("Stock Test")}`);
    expect(cat.status).toBe(200);
    expect(JSON.stringify(await cat.json())).not.toContain("costPriceSen");
  });
});
