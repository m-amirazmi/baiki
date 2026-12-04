import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets } from "@baiki/db/schema";
import type { InventoryItemDto, MovementsPage, StockMatrix, TransferResult } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  COUNTER_ORIGIN,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  outletIdByCode,
  req,
  signIn,
  unlock,
} from "../../test/helpers";
import { cleanupStockTestData, createTestItem } from "./stock-test-utils";

let manager: Jar;
let owner: Jar;
let counter: Jar;
let hq: string;
let dgn: string;
const tempCode = `TSTK${Date.now()}`;

beforeAll(async () => {
  [manager, owner] = await Promise.all([signIn(MANAGER_EMAIL, MANAGER_PASSWORD), signIn(OWNER_EMAIL, OWNER_PASSWORD)]);
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
});
afterAll(async () => {
  await cleanupStockTestData();
  await db.delete(outlets).where(eq(outlets.code, tempCode));
});

const admin = (jar: Jar | undefined, method: string, path: string, body?: unknown) =>
  req(method, `/api/inventory${path}`, { jar, body, origin: ADMIN_ORIGIN });
const asCounter = (path: string, method = "GET", body?: unknown) =>
  req(method, `/api/inventory${path}`, { jar: counter, origin: COUNTER_ORIGIN, body });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("auth and scope", () => {
  test("no session is 401; counter jar cannot write or read movements", async () => {
    const body = { outletId: hq, itemId: crypto.randomUUID(), quantity: 1 };
    expect((await admin(undefined, "POST", "/stock-in", body)).status).toBe(401);
    expect((await admin(undefined, "GET", "/movements")).status).toBe(401);
    expect([401, 403]).toContain((await asCounter("/stock-in", "POST", body)).status);
    expect([401, 403]).toContain((await asCounter("/movements")).status);
  });

  test("manager at DGN is 403 OUTLET_FORBIDDEN; owner may act anywhere", async () => {
    const item = await createTestItem(manager);
    const res = await admin(manager, "POST", "/stock-in", { outletId: dgn, itemId: item.id, quantity: 1 });
    expect(res.status).toBe(403);
    expect(await errCode(res)).toBe("OUTLET_FORBIDDEN");
    expect((await admin(owner, "POST", "/stock-in", { outletId: dgn, itemId: item.id, quantity: 1 })).status).toBe(201);
    const t = await admin(manager, "POST", "/transfer", { fromOutletId: dgn, toOutletId: hq, itemId: item.id, quantity: 1 });
    expect(t.status).toBe(403);
  });

  test("unknown item/outlet 404; inactive outlet 409 OUTLET_INACTIVE", async () => {
    const item = await createTestItem(manager);
    const noItem = await admin(owner, "POST", "/stock-in", { outletId: hq, itemId: crypto.randomUUID(), quantity: 1 });
    expect(noItem.status).toBe(404);
    expect(await errCode(noItem)).toBe("ITEM_NOT_FOUND");
    const noOutlet = await admin(owner, "POST", "/stock-in", { outletId: crypto.randomUUID(), itemId: item.id, quantity: 1 });
    expect(noOutlet.status).toBe(404);
    expect(await errCode(noOutlet)).toBe("OUTLET_NOT_FOUND");
    const [temp] = await db.insert(outlets).values({ id: Bun.randomUUIDv7(), code: tempCode, name: "Temp", isActive: false }).returning();
    const inactive = await admin(owner, "POST", "/stock-in", { outletId: temp?.id, itemId: item.id, quantity: 1 });
    expect(inactive.status).toBe(409);
    expect(await errCode(inactive)).toBe("OUTLET_INACTIVE");
  });

  test("updateItem flipping isSerialized or trackStock with stock is 409 ITEM_HAS_STOCK", async () => {
    const item = await createTestItem(manager);
    await admin(manager, "POST", "/stock-in", { outletId: hq, itemId: item.id, quantity: 2 });
    const flip = await admin(manager, "PATCH", `/items/${item.id}`, { isSerialized: true });
    expect(flip.status).toBe(409);
    expect(await errCode(flip)).toBe("ITEM_HAS_STOCK");
    const untrack = await admin(manager, "PATCH", `/items/${item.id}`, { trackStock: false });
    expect(await errCode(untrack)).toBe("ITEM_HAS_STOCK");
  });
});

describe("GET /stock", () => {
  test("matrix has a level per active outlet, totals sum, from admin and counter origins", async () => {
    const item = await createTestItem(manager, { lowStockThreshold: 2 });
    await admin(owner, "POST", "/stock-in", { outletId: hq, itemId: item.id, quantity: 5 });
    await admin(owner, "POST", "/stock-in", { outletId: dgn, itemId: item.id, quantity: 1 });
    for (const res of [await admin(manager, "GET", `/stock?itemId=${item.id}`), await asCounter(`/stock?itemId=${item.id}`)]) {
      expect(res.status).toBe(200);
      const m = await json<StockMatrix>(res);
      expect(m.total).toBe(1);
      const row = m.rows[0];
      expect(row?.levels.length).toBe(m.outlets.length);
      expect(row?.total).toBe(6);
      expect(row?.levels.find((l) => l.outletId === hq)?.quantity).toBe(5);
    }
  });

  test("itemType=SERVICE is 400; lowStockOnly keeps items with a low outlet", async () => {
    expect((await admin(manager, "GET", "/stock?itemType=SERVICE")).status).toBe(400);
    const item = await createTestItem(manager, { lowStockThreshold: 0 });
    // Zero stock everywhere, threshold 0 => low.
    const low = await json<StockMatrix>(await admin(manager, "GET", `/stock?itemId=${item.id}&lowStockOnly=true`));
    expect(low.total).toBe(1);
    for (const o of low.outlets) await admin(owner, "POST", "/stock-in", { outletId: o.id, itemId: item.id, quantity: 1 });
    const none = await json<StockMatrix>(await admin(manager, "GET", `/stock?itemId=${item.id}&lowStockOnly=true`));
    expect(none.total).toBe(0);
    expect(none.rows).toEqual([]);
  });
});

describe("GET /movements", () => {
  test("by referenceId returns both transfer legs newest first with joined names", async () => {
    const item = await createTestItem(manager);
    await admin(manager, "POST", "/stock-in", { outletId: hq, itemId: item.id, quantity: 4 });
    const t = await json<TransferResult>(
      await admin(manager, "POST", "/transfer", { fromOutletId: hq, toOutletId: dgn, itemId: item.id, quantity: 2 }),
    );
    const res = await admin(manager, "GET", `/movements?referenceId=${t.transferId}`);
    expect(res.status).toBe(200);
    const page = await json<MovementsPage>(res);
    expect(page.total).toBe(2);
    expect(page.items.length).toBe(2);
    const times = page.items.map((i) => i.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    for (const m of page.items) {
      expect(m.itemSku).toBe(item.sku);
      expect(m.outletCode.length).toBeGreaterThan(0);
      expect(m.performedByName.length).toBeGreaterThan(0);
    }
    expect(page.items.map((i) => i.outletCode).sort()).toEqual(["DGN", "KT-HQ"]);
    expect(page.items.every((i) => i.approvedByName === null)).toBe(true);
  });

  test("invalid movementType is 400", async () => {
    expect((await admin(manager, "GET", "/movements?movementType=NOPE")).status).toBe(400);
  });
});

test("sanity: created test item DTO is tracked", async () => {
  const item: InventoryItemDto = await createTestItem(manager);
  expect(item.trackStock).toBe(true);
});
