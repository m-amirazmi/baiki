import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, serializedUnits } from "@baiki/db/schema";
import type { CounterCatalog, SerializedUnitDto } from "@baiki/shared";
import { bindTerminal, cleanup as cleanupStaff, Jar, json, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, req, COUNTER_ORIGIN, signIn } from "../../test/helpers";
import { adminStockIn, counterJar } from "../repair/repair-test-utils";
import { serializedItem, stockedItem } from "../sales/sales-test-utils";
import { cleanupStockTestData, createTestItem } from "./stock-test-utils";

let counter: Jar;
let owner: Jar;
let hq: string;

beforeAll(async () => {
  counter = await counterJar();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
});
afterAll(async () => {
  await cleanupStockTestData();
  await cleanupStaff();
});

const get = (jar: Jar, path: string) => req("GET", `/api${path}`, { jar, origin: COUNTER_ORIGIN });

describe("GET /api/counter/catalog", () => {
  test("401 without a staff session", async () => {
    expect((await get(await bindTerminal("KT-HQ"), "/counter/catalog")).status).toBe(401);
    expect((await get(new Jar(), "/counter/catalog")).status).toBe(401);
  });

  test("only active RETAIL/SERVICE, no cost price, terminal-outlet quantity, null for SERVICE", async () => {
    const retail = await stockedItem(owner, 4);
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const part = await createTestItem(owner, { itemType: "PART" });
    const inactive = await stockedItem(owner, 1);
    await db.update(catalogItems).set({ isActive: false }).where(eq(catalogItems.id, inactive.id));
    const dgnOnly = await createTestItem(owner);
    await adminStockIn(owner, await outletIdByCode("DGN"), dgnOnly.id, 7);

    const res = await get(counter, "/counter/catalog");
    expect(res.status).toBe(200);
    const cat = await json<CounterCatalog>(res);
    expect(cat.outletId).toBe(hq);
    expect(Number.isNaN(Date.parse(cat.syncedAt))).toBe(false);
    const byId = new Map(cat.items.map((i) => [i.id, i]));
    expect(byId.get(retail.id)?.quantity).toBe(4);
    expect(byId.get(svc.id)?.quantity).toBeNull();
    expect(byId.get(svc.id)?.itemType).toBe("SERVICE");
    expect(byId.has(part.id)).toBe(false);
    expect(byId.has(inactive.id)).toBe(false);
    expect(byId.get(dgnOnly.id)?.quantity).toBe(0);
    for (const item of cat.items) {
      expect(item).not.toHaveProperty("costPriceSen");
      expect(["RETAIL", "SERVICE"]).toContain(item.itemType);
    }
  });
});

describe("GET /api/inventory/units", () => {
  test("lists IN_STOCK units at the terminal outlet; excludes SOLD and other outlets", async () => {
    const { item, units } = await serializedItem(owner, 3);
    const other = await serializedItem(owner, 1, "DGN");
    const sold = units[0];
    if (!sold) throw new Error("no unit");
    await db.update(serializedUnits).set({ status: "SOLD" }).where(eq(serializedUnits.id, sold.id));

    const res = await get(counter, `/inventory/units?itemId=${item.id}`);
    expect(res.status).toBe(200);
    const list = await json<SerializedUnitDto[]>(res);
    expect(list.map((u) => u.id).sort()).toEqual(units.slice(1).map((u) => u.id).sort());
    expect(list.every((u) => u.status === "IN_STOCK" && u.outletId === hq)).toBe(true);

    const otherRes = await json<SerializedUnitDto[]>(await get(counter, `/inventory/units?itemId=${other.item.id}`));
    expect(otherRes).toHaveLength(0);
  });

  test("exact IMEI lookup", async () => {
    const { units } = await serializedItem(owner, 2);
    const target = units[1];
    if (!target) throw new Error("no unit");
    const hit = await json<SerializedUnitDto[]>(await get(counter, `/inventory/units?imei=${target.imeiOrSerial}`));
    expect(hit.map((u) => u.id)).toEqual([target.id]);
    const partial = await json<SerializedUnitDto[]>(await get(counter, `/inventory/units?imei=${target.imeiOrSerial.slice(0, -1)}`));
    expect(partial).toHaveLength(0);
  });

  test("400 with neither itemId nor imei; 401 when locked", async () => {
    expect((await get(counter, "/inventory/units")).status).toBe(400);
    expect((await get(await bindTerminal("KT-HQ"), "/inventory/units?imei=1234")).status).toBe(401);
  });
});
