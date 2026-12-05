import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, serializedUnits } from "@baiki/db/schema";
import type { AdminUnitsQuery, CounterCatalog, SerializedUnitDto, SerializedUnitsQuery } from "@baiki/shared";

const CATALOG_CAP = 10_000;
const UNITS_CAP = 200;

/** Sellable catalog (active RETAIL + SERVICE) for the terminal outlet. No cost price is ever selected. */
export async function getCounterCatalog(outletId: string): Promise<CounterCatalog> {
  const rows = await db
    .select({
      id: catalogItems.id,
      sku: catalogItems.sku,
      barcode: catalogItems.barcode,
      name: catalogItems.name,
      itemType: catalogItems.itemType,
      categoryId: catalogItems.categoryId,
      brandId: catalogItems.brandId,
      modelId: catalogItems.modelId,
      sellingPriceSen: catalogItems.sellingPriceSen,
      isSerialized: catalogItems.isSerialized,
      trackStock: catalogItems.trackStock,
      lowStockThreshold: catalogItems.lowStockThreshold,
      imageKey: catalogItems.imageKey,
      updatedAt: catalogItems.updatedAt,
      quantity: outletStock.quantity,
    })
    .from(catalogItems)
    .leftJoin(outletStock, and(eq(outletStock.itemId, catalogItems.id), eq(outletStock.outletId, outletId)))
    .where(and(eq(catalogItems.isActive, true), inArray(catalogItems.itemType, ["RETAIL", "SERVICE"])))
    .orderBy(asc(catalogItems.name), asc(catalogItems.sku))
    .limit(CATALOG_CAP);
  const items = rows.flatMap(({ itemType, quantity, updatedAt, ...r }) =>
    itemType === "PART"
      ? []
      : [{ ...r, itemType, quantity: r.trackStock ? (quantity ?? 0) : null, updatedAt: updatedAt.toISOString() }],
  );
  return { outletId, syncedAt: new Date().toISOString(), items };
}

/** IN_STOCK serialized units at the terminal outlet, by item and/or exact IMEI. */
export async function listAvailableUnits(outletId: string, q: SerializedUnitsQuery): Promise<SerializedUnitDto[]> {
  const conds = [eq(serializedUnits.outletId, outletId), eq(serializedUnits.status, "IN_STOCK")];
  if (q.itemId) conds.push(eq(serializedUnits.itemId, q.itemId));
  if (q.imei) conds.push(eq(serializedUnits.imeiOrSerial, q.imei));
  const rows = await db
    .select()
    .from(serializedUnits)
    .where(and(...conds))
    .orderBy(asc(serializedUnits.imeiOrSerial))
    .limit(UNITS_CAP);
  return rows.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }));
}

/** Admin read of serialized units at one outlet for one item (transfer and adjustment pickers). */
export async function listOutletUnits(q: AdminUnitsQuery): Promise<SerializedUnitDto[]> {
  const rows = await db
    .select()
    .from(serializedUnits)
    .where(
      and(
        eq(serializedUnits.outletId, q.outletId),
        eq(serializedUnits.itemId, q.itemId),
        eq(serializedUnits.status, q.status),
      ),
    )
    .orderBy(asc(serializedUnits.imeiOrSerial))
    .limit(UNITS_CAP);
  return rows.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }));
}
