import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, outlets } from "@baiki/db/schema";
import type { InventoryItemDto } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  COUNTER_ORIGIN,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  req,
  signIn,
  unlock,
} from "../../test/helpers";

const run = Date.now();
const sku = (s: string) => `TEST-INV-${run}-${s}`;
let manager: Jar;
let counter: Jar;

beforeAll(async () => {
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
});
afterAll(async () => {
  const ids = (await db.select({ id: catalogItems.id }).from(catalogItems).where(like(catalogItems.sku, "TEST-INV-%"))).map(
    (r) => r.id,
  );
  if (ids.length > 0) {
    await db.delete(outletStock).where(inArray(outletStock.itemId, ids));
    await db.delete(catalogItems).where(inArray(catalogItems.id, ids));
  }
});

const admin = (jar: Jar | undefined, method: string, path: string, body?: unknown) =>
  req(method, `/api/inventory${path}`, { jar, body, origin: ADMIN_ORIGIN });
const asCounter = (path: string) => req("GET", `/api/inventory${path}`, { jar: counter, origin: COUNTER_ORIGIN });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("inventory items", () => {
  let item: InventoryItemDto;
  const barcode = `99${run}`;

  test("create initialises 0-qty stock for every active outlet", async () => {
    const res = await admin(manager, "POST", "/items", {
      sku: sku("A"),
      barcode,
      name: "Test Widget",
      itemType: "RETAIL",
      sellingPriceSen: 1999,
      costPriceSen: 1000,
    });
    expect(res.status).toBe(201);
    item = await json<InventoryItemDto>(res);
    expect(item.sellingPriceSen).toBe(1999);
    const active = await db.select({ id: outlets.id }).from(outlets).where(eq(outlets.isActive, true));
    expect(item.stock.length).toBe(active.length);
    expect(item.stock.every((s) => s.quantity === 0)).toBe(true);
  });

  test("service item creates no stock rows; invalid combos are 400", async () => {
    const res = await admin(manager, "POST", "/items", {
      sku: sku("S"),
      name: "Test Service",
      itemType: "SERVICE",
      trackStock: false,
      sellingPriceSen: 5000,
    });
    expect(res.status).toBe(201);
    expect((await json<InventoryItemDto>(res)).stock).toEqual([]);
    const bad = await admin(manager, "POST", "/items", { sku: sku("B"), name: "x", itemType: "SERVICE" });
    expect(bad.status).toBe(400);
    expect((await admin(manager, "POST", "/items", { sku: sku("F"), name: "x", itemType: "RETAIL", sellingPriceSen: 1.5 })).status).toBe(400);
  });

  test("duplicate sku and barcode return 409", async () => {
    const dupSku = await admin(manager, "POST", "/items", { sku: sku("A"), name: "d", itemType: "RETAIL" });
    expect(dupSku.status).toBe(409);
    expect(await errCode(dupSku)).toBe("SKU_TAKEN");
    const dupBar = await admin(manager, "POST", "/items", { sku: sku("D2"), barcode, name: "d", itemType: "RETAIL" });
    expect(await errCode(dupBar)).toBe("BARCODE_TAKEN");
  });

  test("exact barcode and exact sku lookup return item with stock by counter staff", async () => {
    for (const q of [`barcode=${barcode}`, `barcode=${encodeURIComponent(sku("A"))}`]) {
      const res = await asCounter(`/items?${q}`);
      expect(res.status).toBe(200);
      const list = await json<InventoryItemDto[]>(res);
      expect(list.map((i) => i.id)).toEqual([item.id]);
      expect(list[0]?.trackStock).toBe(true);
      expect(list[0]?.stock.length).toBeGreaterThan(0);
      expect(list[0]?.costPriceSen).toBeNull();
    }
  });

  test("cost price is visible to admin only", async () => {
    const [adminItem] = await json<InventoryItemDto[]>(await admin(manager, "GET", `/items?barcode=${barcode}`));
    expect(adminItem?.costPriceSen).toBe(1000);
  });

  test("search, itemType and outletId filters", async () => {
    const found = await json<InventoryItemDto[]>(await asCounter(`/items?search=${encodeURIComponent("Test Widget")}`));
    expect(found.some((i) => i.id === item.id)).toBe(true);
    const parts = await json<InventoryItemDto[]>(await asCounter(`/items?search=Test%20Widget&itemType=PART`));
    expect(parts.some((i) => i.id === item.id)).toBe(false);
    const [hq] = await db.select({ id: outlets.id }).from(outlets).where(eq(outlets.code, "KT-HQ"));
    const scoped = await json<InventoryItemDto[]>(await asCounter(`/items?barcode=${barcode}&outletId=${hq?.id}`));
    expect(scoped[0]?.stock.length).toBe(1);
    expect(scoped[0]?.stock[0]?.outletCode).toBe("KT-HQ");
    expect((await asCounter("/items?itemType=NOPE")).status).toBe(400);
  });

  test("patch updates fields, stock initialised when trackStock turns on, 404 unknown", async () => {
    const svc = (await json<InventoryItemDto[]>(await asCounter(`/items?barcode=${encodeURIComponent(sku("S"))}`)))[0];
    expect(svc).toBeDefined();
    const res = await admin(manager, "PATCH", `/items/${svc?.id}`, {
      itemType: "PART",
      trackStock: true,
      sellingPriceSen: 7000,
    });
    expect(res.status).toBe(200);
    const patched = await json<InventoryItemDto>(res);
    expect(patched.sellingPriceSen).toBe(7000);
    expect(patched.stock.length).toBeGreaterThan(0);

    const bad = await admin(manager, "PATCH", `/items/${patched.id}`, { itemType: "SERVICE" });
    expect(bad.status).toBe(400);
    expect((await admin(manager, "PATCH", `/items/${crypto.randomUUID()}`, { name: "n" })).status).toBe(404);
  });

  test("inactive items hidden from counter but visible to admin", async () => {
    await admin(manager, "PATCH", `/items/${item.id}`, { isActive: false });
    expect((await json<InventoryItemDto[]>(await asCounter(`/items?barcode=${barcode}`))).length).toBe(0);
    const adminList = await json<InventoryItemDto[]>(await admin(manager, "GET", `/items?barcode=${barcode}`));
    expect(adminList.length).toBe(1);
  });

  test("auth: unauthenticated 401; counter cannot write", async () => {
    expect((await req("GET", "/api/inventory/items", { origin: COUNTER_ORIGIN })).status).toBe(401);
    expect((await admin(undefined, "POST", "/items", { sku: sku("X"), name: "x", itemType: "RETAIL" })).status).toBe(401);
    const res = await req("POST", "/api/inventory/items", {
      jar: counter,
      origin: COUNTER_ORIGIN,
      body: { sku: sku("X"), name: "x", itemType: "RETAIL" },
    });
    expect([401, 403]).toContain(res.status);
  });
});
