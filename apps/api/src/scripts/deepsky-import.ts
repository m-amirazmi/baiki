import { and, eq, ilike } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import { catalogItems, categories, outletStock, outlets, users } from "@baiki/db/schema";
import { applyStockMovement } from "../modules/inventory/stock-engine";
import { parseCsv } from "./csv";
import { mapHeaders, toDeepskyRow, type DeepskyRow } from "./deepsky-columns";

export const IMPORT_REASON = "Deepsky import";

export interface ImportSummary {
  created: number;
  updated: number;
  unchanged: number;
  stockMovements: number;
  skipped: { line: number; sku: string | null; reason: string }[];
  notes: { line: number; sku: string; note: string }[];
}

class DryRunRollback extends Error {}

type ItemRow = typeof catalogItems.$inferSelect;
interface Ctx {
  outletId: string;
  ownerId: string;
  activeOutletIds: string[];
}

async function findItem(tx: DbTx, r: DeepskyRow): Promise<ItemRow | undefined> {
  const [bySku] = await tx.select().from(catalogItems).where(eq(catalogItems.sku, r.sku)).limit(1);
  if (bySku || !r.barcode) return bySku;
  const [byBarcode] = await tx.select().from(catalogItems).where(eq(catalogItems.barcode, r.barcode)).limit(1);
  return byBarcode;
}

async function resolveCategory(tx: DbTx, name: string | null): Promise<string | null> {
  if (!name) return null;
  const [row] = await tx.select({ id: categories.id }).from(categories).where(ilike(categories.name, name)).limit(1);
  return row?.id ?? null;
}

async function upsertItem(
  tx: DbTx,
  r: DeepskyRow,
  s: ImportSummary,
): Promise<{ item: ItemRow; changed: boolean } | null> {
  const existing = await findItem(tx, r);
  const categoryId = await resolveCategory(tx, r.category);
  if (r.category && !categoryId) s.notes.push({ line: r.line, sku: r.sku, note: `category "${r.category}" not found, left unset` });

  if (r.barcode) {
    const [clash] = await tx
      .select({ id: catalogItems.id })
      .from(catalogItems)
      .where(eq(catalogItems.barcode, r.barcode))
      .limit(1);
    if (clash && clash.id !== existing?.id) {
      s.skipped.push({ line: r.line, sku: r.sku, reason: `barcode ${r.barcode} belongs to another item` });
      return null;
    }
  }

  if (!existing) {
    const isService = r.itemType === "SERVICE";
    const [row] = await tx
      .insert(catalogItems)
      .values({
        id: Bun.randomUUIDv7(),
        sku: r.sku,
        barcode: r.barcode,
        name: r.name,
        itemType: r.itemType,
        categoryId,
        costPriceSen: r.costPriceSen ?? 0,
        sellingPriceSen: r.sellingPriceSen ?? 0,
        isSerialized: false,
        trackStock: !isService,
        isActive: true,
      })
      .returning();
    if (!row) throw new Error("catalog item insert returned no row");
    s.created++;
    return { item: row, changed: true };
  }

  const patch: Partial<typeof catalogItems.$inferInsert> = {};
  if (existing.name !== r.name) patch.name = r.name;
  if (r.barcode && existing.barcode !== r.barcode) patch.barcode = r.barcode;
  if (r.costPriceSen !== null && existing.costPriceSen !== r.costPriceSen) patch.costPriceSen = r.costPriceSen;
  if (r.sellingPriceSen !== null && existing.sellingPriceSen !== r.sellingPriceSen) patch.sellingPriceSen = r.sellingPriceSen;
  if (categoryId && existing.categoryId !== categoryId) patch.categoryId = categoryId;
  if (existing.itemType !== r.itemType) {
    s.notes.push({ line: r.line, sku: r.sku, note: `item type kept as ${existing.itemType} (CSV says ${r.itemType})` });
  }
  if (Object.keys(patch).length === 0) return { item: existing, changed: false };
  const [row] = await tx
    .update(catalogItems)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(catalogItems.id, existing.id))
    .returning();
  if (!row) throw new Error("catalog item update returned no row");
  s.updated++;
  return { item: row, changed: true };
}

async function syncStock(tx: DbTx, ctx: Ctx, item: ItemRow, r: DeepskyRow, s: ImportSummary): Promise<void> {
  if (!item.trackStock) return;
  await tx
    .insert(outletStock)
    .values(ctx.activeOutletIds.map((outletId) => ({ id: Bun.randomUUIDv7(), outletId, itemId: item.id, quantity: 0 })))
    .onConflictDoNothing({ target: [outletStock.outletId, outletStock.itemId] });
  if (r.quantity === null) return;
  if (item.isSerialized) {
    s.notes.push({ line: r.line, sku: r.sku, note: "serialized item: stock not changed (register IMEIs via stock-in)" });
    return;
  }
  const [row] = await tx
    .select({ q: outletStock.quantity })
    .from(outletStock)
    .where(and(eq(outletStock.outletId, ctx.outletId), eq(outletStock.itemId, item.id)))
    .limit(1);
  const current = row?.q ?? 0;
  const delta = r.quantity - current;
  if (delta === 0) return;
  await applyStockMovement(tx, {
    outletId: ctx.outletId,
    itemId: item.id,
    movementType: delta > 0 && current === 0 ? "STOCK_IN" : "ADJUSTMENT",
    quantityDelta: delta,
    performedById: ctx.ownerId,
    reason: IMPORT_REASON,
  });
  s.stockMovements++;
}

export async function importDeepsky(opts: { csv: string; outletCode: string; dryRun: boolean }): Promise<ImportSummary> {
  const s: ImportSummary = { created: 0, updated: 0, unchanged: 0, stockMovements: 0, skipped: [], notes: [] };
  const table = parseCsv(opts.csv);
  const [header, ...records] = table;
  if (!header) throw new Error("CSV is empty");
  const map = mapHeaders(header);

  const [outlet] = await db.select().from(outlets).where(eq(outlets.code, opts.outletCode)).limit(1);
  if (!outlet) throw new Error(`Outlet "${opts.outletCode}" not found`);
  if (!outlet.isActive) throw new Error(`Outlet "${opts.outletCode}" is inactive`);
  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "OWNER"), eq(users.status, "ACTIVE")))
    .limit(1);
  if (!owner) throw new Error("No active OWNER user found (run db:seed first)");
  const active = await db.select({ id: outlets.id }).from(outlets).where(eq(outlets.isActive, true));
  const ctx: Ctx = { outletId: outlet.id, ownerId: owner.id, activeOutletIds: active.map((o) => o.id) };

  const seen = new Set<string>();
  for (const [i, cells] of records.entries()) {
    const line = i + 2;
    let row: DeepskyRow;
    try {
      row = toDeepskyRow(cells, map, line);
    } catch (e) {
      s.skipped.push({ line, sku: null, reason: e instanceof Error ? e.message : String(e) });
      continue;
    }
    if (seen.has(row.sku)) {
      s.skipped.push({ line, sku: row.sku, reason: "duplicate SKU in file" });
      continue;
    }
    seen.add(row.sku);

    // Per-row transaction so one bad row never aborts the run; dry-run rolls each one back.
    const before = { c: s.created, u: s.updated, m: s.stockMovements, k: s.skipped.length, n: s.notes.length };
    try {
      await db.transaction(async (tx) => {
        const res = await upsertItem(tx, row, s);
        if (res) {
          const movementsBefore = s.stockMovements;
          await syncStock(tx, ctx, res.item, row, s);
          if (!res.changed && s.stockMovements === movementsBefore) s.unchanged++;
        }
        if (opts.dryRun) throw new DryRunRollback();
      });
    } catch (e) {
      if (!(e instanceof DryRunRollback)) {
        s.created = before.c;
        s.updated = before.u;
        s.stockMovements = before.m;
        s.skipped.length = before.k;
        s.notes.length = before.n;
        s.skipped.push({ line, sku: row.sku, reason: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  return s;
}
