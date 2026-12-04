import { expect } from "bun:test";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, serializedUnits, stockMovements } from "@baiki/db/schema";
import type { InventoryItemDto, ItemType } from "@baiki/shared";
import { ADMIN_ORIGIN, type Jar, json, req } from "../../test/helpers";
import { HttpError } from "../../lib/errors";

export const RUN = Date.now();
export const SKU_PREFIX = `TEST-STK-${RUN}-`;
let seq = 0;

export async function createTestItem(
  jar: Jar,
  over: { itemType?: ItemType; isSerialized?: boolean; trackStock?: boolean; lowStockThreshold?: number } = {},
): Promise<InventoryItemDto> {
  const itemType = over.itemType ?? "RETAIL";
  const res = await req("POST", "/api/inventory/items", {
    jar,
    origin: ADMIN_ORIGIN,
    body: {
      sku: `${SKU_PREFIX}${++seq}`,
      name: `Stock Test ${seq}`,
      itemType,
      trackStock: over.trackStock ?? itemType !== "SERVICE",
      isSerialized: over.isSerialized ?? false,
      lowStockThreshold: over.lowStockThreshold,
      sellingPriceSen: 1000,
    },
  });
  if (res.status !== 201) throw new Error(`createTestItem failed: ${res.status}`);
  return json<InventoryItemDto>(res);
}

export async function stockQty(outletId: string, itemId: string): Promise<number> {
  const [row] = await db
    .select({ q: outletStock.quantity })
    .from(outletStock)
    .where(and(eq(outletStock.outletId, outletId), eq(outletStock.itemId, itemId)));
  return row?.q ?? 0;
}

/** Invariant: serialized outlet_stock.quantity == count of IN_STOCK/RESERVED units at the outlet. */
export async function liveUnitCount(outletId: string, itemId: string): Promise<number> {
  const rows = await db
    .select({ s: serializedUnits.status })
    .from(serializedUnits)
    .where(and(eq(serializedUnits.outletId, outletId), eq(serializedUnits.itemId, itemId)));
  return rows.filter((r) => r.s === "IN_STOCK" || r.s === "RESERVED").length;
}

export async function cleanupStockTestData(): Promise<void> {
  const ids = (await db.select({ id: catalogItems.id }).from(catalogItems).where(like(catalogItems.sku, `${SKU_PREFIX}%`))).map(
    (r) => r.id,
  );
  if (ids.length === 0) return;
  await db.delete(stockMovements).where(inArray(stockMovements.itemId, ids));
  await db.delete(serializedUnits).where(inArray(serializedUnits.itemId, ids));
  await db.delete(outletStock).where(inArray(outletStock.itemId, ids));
  await db.delete(catalogItems).where(inArray(catalogItems.id, ids));
}

export async function expectHttp(p: Promise<unknown>, status: number, code: string): Promise<HttpError> {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(HttpError);
  if (!(e instanceof HttpError)) throw new Error("expected HttpError");
  const actual: number = e.status;
  expect(actual).toBe(status);
  expect(e.code).toBe(code);
  return e;
}
