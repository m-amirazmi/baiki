import { and, asc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, outlets, serializedUnits } from "@baiki/db/schema";
import type {
  CreateCatalogItemInput,
  InventoryItemDto,
  InventoryItemsQuery,
  ItemStockLevel,
  UpdateCatalogItemInput,
} from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";

export { applyStockMovement, lockStockRows, ownerOverride } from "./stock-engine";

type ItemRow = typeof catalogItems.$inferSelect;

const notFound = () => new HttpError(404, "ITEM_NOT_FOUND", "catalog item not found");

function toDto(row: ItemRow, stock: ItemStockLevel[]): InventoryItemDto {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), stock };
}

function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function guardUnique<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e, "catalog_items_sku_unique")) throw new HttpError(409, "SKU_TAKEN", "SKU already in use");
    if (isUniqueViolation(e, "catalog_items_barcode_unique")) {
      throw new HttpError(409, "BARCODE_TAKEN", "Barcode already in use");
    }
    if (isUniqueViolation(e)) throw new HttpError(409, "ITEM_CONFLICT", "SKU or barcode already in use");
    throw e;
  }
}

function assertConsistent(v: { itemType: string; trackStock: boolean; isSerialized: boolean }): void {
  if (v.itemType === "SERVICE" && (v.trackStock || v.isSerialized)) {
    throw new HttpError(400, "VALIDATION", "SERVICE items cannot track stock or be serialized");
  }
  if (v.isSerialized && !v.trackStock) {
    throw new HttpError(400, "VALIDATION", "Serialized items must track stock");
  }
}

/** Inserts 0-quantity stock rows for every active outlet; existing rows are untouched. */
async function initStockRows(tx: Pick<typeof db, "insert" | "select">, itemId: string): Promise<void> {
  const active = await tx.select({ id: outlets.id }).from(outlets).where(eq(outlets.isActive, true));
  if (active.length === 0) return;
  await tx
    .insert(outletStock)
    .values(active.map((o) => ({ id: Bun.randomUUIDv7(), outletId: o.id, itemId, quantity: 0 })))
    .onConflictDoNothing({ target: [outletStock.outletId, outletStock.itemId] });
}

async function stockFor(itemIds: string[], outletId?: string): Promise<Map<string, ItemStockLevel[]>> {
  const map = new Map<string, ItemStockLevel[]>();
  if (itemIds.length === 0) return map;
  const rows = await db
    .select({
      itemId: outletStock.itemId,
      outletId: outlets.id,
      outletCode: outlets.code,
      outletName: outlets.name,
      quantity: outletStock.quantity,
    })
    .from(outletStock)
    .innerJoin(outlets, eq(outlets.id, outletStock.outletId))
    .where(
      and(inArray(outletStock.itemId, itemIds), outletId ? eq(outlets.id, outletId) : eq(outlets.isActive, true)),
    )
    .orderBy(asc(outlets.code));
  for (const { itemId, ...level } of rows) {
    map.set(itemId, [...(map.get(itemId) ?? []), level]);
  }
  return map;
}

export async function listItems(
  q: InventoryItemsQuery,
  opts: { includeInactive: boolean; includeCost: boolean },
): Promise<InventoryItemDto[]> {
  const conds = [];
  if (!opts.includeInactive) conds.push(eq(catalogItems.isActive, true));
  if (q.itemType) conds.push(eq(catalogItems.itemType, q.itemType));
  if (q.barcode) {
    // Scanner lookup: exact barcode, falling back to exact SKU.
    conds.push(or(eq(catalogItems.barcode, q.barcode), eq(catalogItems.sku, q.barcode)));
  }
  if (q.search) {
    const pat = `%${escapeLike(q.search)}%`;
    conds.push(
      or(ilike(catalogItems.name, pat), ilike(catalogItems.sku, pat), ilike(catalogItems.barcode, pat)),
    );
  }
  const rows = await db
    .select()
    .from(catalogItems)
    .where(and(...conds))
    .orderBy(asc(catalogItems.name), asc(catalogItems.sku))
    .limit(500);
  const stock = await stockFor(
    rows.map((r) => r.id),
    q.outletId,
  );
  return rows.map((r) => {
    const dto = toDto(r, r.trackStock ? (stock.get(r.id) ?? []) : []);
    return opts.includeCost ? dto : { ...dto, costPriceSen: null };
  });
}

export async function getItem(id: string): Promise<InventoryItemDto> {
  const [row] = await db.select().from(catalogItems).where(eq(catalogItems.id, id)).limit(1);
  if (!row) throw notFound();
  const stock = await stockFor([id]);
  return toDto(row, row.trackStock ? (stock.get(id) ?? []) : []);
}

export async function createItem(input: CreateCatalogItemInput): Promise<InventoryItemDto> {
  assertConsistent(input);
  const id = await guardUnique(() =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .insert(catalogItems)
        .values({ ...input, id: Bun.randomUUIDv7() })
        .returning({ id: catalogItems.id });
      if (!row) throw new Error("catalog item insert returned no row");
      if (input.trackStock) await initStockRows(tx, row.id);
      return row.id;
    }),
  );
  return getItem(id);
}

async function assertNoStock(tx: Pick<typeof db, "select">, itemId: string): Promise<void> {
  const [nonZero] = await tx
    .select({ id: outletStock.id })
    .from(outletStock)
    .where(and(eq(outletStock.itemId, itemId), ne(outletStock.quantity, 0)))
    .limit(1);
  const [unit] = await tx
    .select({ id: serializedUnits.id })
    .from(serializedUnits)
    .where(eq(serializedUnits.itemId, itemId))
    .limit(1);
  if (nonZero || unit) {
    throw new HttpError(409, "ITEM_HAS_STOCK", "Cannot change tracking/serialization while the item has stock or units");
  }
}

export async function updateItem(id: string, input: UpdateCatalogItemInput): Promise<InventoryItemDto> {
  const values = defined(input);
  await guardUnique(() =>
    db.transaction(async (tx) => {
      // Lock the row so merged-state validation sees a stable view.
      const [cur] = await tx.select().from(catalogItems).where(eq(catalogItems.id, id)).for("update").limit(1);
      if (!cur) throw notFound();
      assertConsistent({ ...cur, ...values });
      const flipsTracking = cur.trackStock && values.trackStock === false;
      const flipsSerialized = values.isSerialized !== undefined && values.isSerialized !== cur.isSerialized;
      if (flipsTracking || flipsSerialized) await assertNoStock(tx, id);
      if (Object.keys(values).length > 0) {
        await tx
          .update(catalogItems)
          .set({ ...values, updatedAt: sql`now()` })
          .where(eq(catalogItems.id, id));
      }
      if (values.trackStock === true && !cur.trackStock) await initStockRows(tx, id);
    }),
  );
  return getItem(id);
}
