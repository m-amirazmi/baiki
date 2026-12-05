import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { AdminMeDto, SerializedUnitDto, StockInResult } from "@baiki/shared";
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
import { cleanupStockTestData, createTestItem } from "../inventory/stock-test-utils";

let owner: Jar;
let manager: Jar;
let counter: Jar;
let hq: string;
let dgn: string;

beforeAll(async () => {
  [owner, manager] = await Promise.all([signIn(OWNER_EMAIL, OWNER_PASSWORD), signIn(MANAGER_EMAIL, MANAGER_PASSWORD)]);
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
});
afterAll(cleanupStockTestData);

const admin = (jar: Jar | undefined, path: string, method = "GET", body?: unknown) =>
  req(method, path, { jar, body, origin: ADMIN_ORIGIN });

describe("GET /api/admin/me", () => {
  test("anonymous is 401", async () => {
    expect((await admin(undefined, "/api/admin/me")).status).toBe(401);
  });

  test("owner has no outlet scope", async () => {
    const res = await admin(owner, "/api/admin/me");
    expect(res.status).toBe(200);
    const me = await json<AdminMeDto>(res);
    expect(me.role).toBe("OWNER");
    expect(me.email).toBe(OWNER_EMAIL);
    expect(me.outlet).toBeNull();
  });

  test("manager is scoped to their outlet", async () => {
    const me = await json<AdminMeDto>(await admin(manager, "/api/admin/me"));
    expect(me.role).toBe("OUTLET_MANAGER");
    expect(me.outletId).toBe(hq);
    expect(me.outlet?.code).toBe("KT-HQ");
  });

  test("counter origin with a staff cookie is rejected", async () => {
    const res = await req("GET", "/api/admin/me", { jar: counter, origin: COUNTER_ORIGIN });
    expect([401, 403]).toContain(res.status);
  });
});

describe("GET /api/inventory/admin/units", () => {
  test("lists IN_STOCK units at one outlet and enforces outlet scope", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const imei = `ADM${Date.now()}`.slice(0, 15);
    const stocked = await admin(manager, "/api/inventory/stock-in", "POST", {
      outletId: hq,
      itemId: item.id,
      quantity: 1,
      imeis: [imei],
    });
    expect(stocked.status).toBe(201);
    expect((await json<StockInResult>(stocked)).serializedUnits).toHaveLength(1);

    const ok = await admin(manager, `/api/inventory/admin/units?outletId=${hq}&itemId=${item.id}`);
    expect(ok.status).toBe(200);
    const units = await json<SerializedUnitDto[]>(ok);
    expect(units.map((u) => u.imeiOrSerial)).toEqual([imei.toUpperCase()]);

    const other = await admin(owner, `/api/inventory/admin/units?outletId=${dgn}&itemId=${item.id}`);
    expect(await json<SerializedUnitDto[]>(other)).toEqual([]);

    expect((await admin(manager, `/api/inventory/admin/units?outletId=${dgn}&itemId=${item.id}`)).status).toBe(403);
    expect((await admin(undefined, `/api/inventory/admin/units?outletId=${hq}&itemId=${item.id}`)).status).toBe(401);
    expect((await admin(manager, `/api/inventory/admin/units?outletId=${hq}`)).status).toBe(400);
  });
});
