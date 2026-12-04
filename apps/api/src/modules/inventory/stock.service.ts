import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@baiki/db";
import { catalogItems, outletStock, outlets, stockMovements, users } from "@baiki/db/schema";
import type {
  AdjustInput,
  AdjustResult,
  MovementsPage,
  MovementsQuery,
  StockInInput,
  StockInResult,
  StockMatrix,
  StockMatrixQuery,
  TransferInput,
  TransferResult,
} from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { verifyManagerPin } from "../../middleware/manager-pin";
import { searchCondition } from "./search";
import { toMovementDto, toUnitDto } from "./stock.dto";
import { applyStockMovement, lockStockRows, ownerOverride, type SerialOp } from "./stock-engine";

export interface StockActor {
  userId: string;
  role: "OWNER" | "OUTLET_MANAGER";
  outletId: string | null;
}

export function assertOutletScope(actor: StockActor, outletId: string): void {
  if (actor.role === "OWNER") return;
  if (actor.outletId !== outletId) throw new HttpError(403, "OUTLET_FORBIDDEN", "Outlet is outside your scope");
}

export async function stockIn(actor: StockActor, input: StockInInput): Promise<StockInResult> {
  assertOutletScope(actor, input.outletId);
  const serial: SerialOp | undefined = input.imeis ? { kind: "REGISTER", imeis: input.imeis } : undefined;
  const r = await db.transaction((tx) =>
    applyStockMovement(tx, {
      outletId: input.outletId,
      itemId: input.itemId,
      movementType: "STOCK_IN",
      quantityDelta: input.quantity,
      performedById: actor.userId,
      referenceType: "STOCK_IN",
      reason: input.reason ?? null,
      serial,
    }),
  );
  return { movement: toMovementDto(r.movement), serializedUnits: r.units.map(toUnitDto) };
}

export async function transfer(actor: StockActor, input: TransferInput): Promise<TransferResult> {
  assertOutletScope(actor, input.fromOutletId);
  if (input.fromOutletId === input.toOutletId) {
    throw new HttpError(400, "INVALID_MOVEMENT", "Source and destination outlets must differ");
  }
  const transferId = Bun.randomUUIDv7();
  const ids = input.serializedUnitIds;
  const common = {
    itemId: input.itemId,
    movementType: "TRANSFER",
    performedById: actor.userId,
    referenceType: "TRANSFER",
    referenceId: transferId,
    reason: input.reason ?? null,
  } as const;
  const legs = await db.transaction(async (tx) => {
    await lockStockRows(tx, [
      { outletId: input.fromOutletId, itemId: input.itemId },
      { outletId: input.toOutletId, itemId: input.itemId },
    ]);
    const outLeg = await applyStockMovement(tx, {
      ...common,
      outletId: input.fromOutletId,
      quantityDelta: -input.quantity,
      serial: ids ? { kind: "TRANSFER_OUT", unitIds: ids } : undefined,
    });
    const inLeg = await applyStockMovement(tx, {
      ...common,
      outletId: input.toOutletId,
      quantityDelta: input.quantity,
      serial: ids ? { kind: "TRANSFER_IN", unitIds: ids } : undefined,
    });
    return { outLeg, inLeg };
  });
  return {
    transferId,
    out: toMovementDto(legs.outLeg.movement),
    in: toMovementDto(legs.inLeg.movement),
    serializedUnitIds: legs.inLeg.units.map((u) => u.id),
  };
}

function adjustSerial(input: AdjustInput): SerialOp | undefined {
  if (input.quantityDelta < 0) {
    return input.serializedUnitIds ? { kind: "WRITE_OFF", unitIds: input.serializedUnitIds } : undefined;
  }
  if (input.imeis) return { kind: "REGISTER", imeis: input.imeis };
  if (input.serializedUnitIds) return { kind: "RESTOCK", unitIds: input.serializedUnitIds, from: "DEFECTIVE" };
  return undefined;
}

export async function adjust(actor: StockActor, input: AdjustInput): Promise<AdjustResult> {
  assertOutletScope(actor, input.outletId);
  // Argon2 verification must happen before the transaction opens.
  const approval = await verifyManagerPin(input.outletId, input.managerPin);
  const negativeOverride = input.allowNegative ? ownerOverride(approval) : undefined;
  const r = await db.transaction((tx) =>
    applyStockMovement(tx, {
      outletId: input.outletId,
      itemId: input.itemId,
      movementType: "ADJUSTMENT",
      quantityDelta: input.quantityDelta,
      performedById: actor.userId,
      approvedById: approval.managerId,
      referenceType: "ADJUSTMENT",
      reason: input.reason,
      serial: adjustSerial(input),
      negativeOverride,
    }),
  );
  return { movement: toMovementDto(r.movement), serializedUnits: r.units.map(toUnitDto) };
}

export async function getStockMatrix(q: StockMatrixQuery): Promise<StockMatrix> {
  const conds = [eq(catalogItems.trackStock, true), eq(catalogItems.isActive, true)];
  if (q.itemType) conds.push(eq(catalogItems.itemType, q.itemType));
  if (q.itemId) conds.push(eq(catalogItems.id, q.itemId));
  if (q.search) conds.push(searchCondition(q.search));
  if (q.lowStockOnly) {
    // A missing outlet_stock row counts as 0, which is always <= threshold.
    conds.push(sql`exists (
      select 1 from ${outlets}
      left join ${outletStock} on ${outletStock.outletId} = ${outlets.id} and ${outletStock.itemId} = ${catalogItems.id}
      where ${outlets.isActive} and coalesce(${outletStock.quantity}, 0) <= ${catalogItems.lowStockThreshold})`);
  }
  const where = and(...conds);
  const activeOutlets = await db
    .select({ id: outlets.id, code: outlets.code, name: outlets.name })
    .from(outlets)
    .where(eq(outlets.isActive, true))
    .orderBy(outlets.code);
  const [totalRow] = await db.select({ n: count() }).from(catalogItems).where(where);
  const items = await db
    .select()
    .from(catalogItems)
    .where(where)
    .orderBy(catalogItems.name, catalogItems.sku)
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  const levels = new Map<string, number>();
  if (items.length > 0) {
    const stock = await db
      .select({ itemId: outletStock.itemId, outletId: outletStock.outletId, quantity: outletStock.quantity })
      .from(outletStock)
      .where(
        and(
          inArray(
            outletStock.itemId,
            items.map((i) => i.id),
          ),
          inArray(
            outletStock.outletId,
            activeOutlets.map((o) => o.id),
          ),
        ),
      );
    for (const s of stock) levels.set(`${s.itemId}:${s.outletId}`, s.quantity);
  }
  const rows = items.map((i) => {
    const lv = activeOutlets.map((o) => ({ outletId: o.id, quantity: levels.get(`${i.id}:${o.id}`) ?? 0 }));
    return {
      itemId: i.id,
      sku: i.sku,
      name: i.name,
      itemType: i.itemType,
      isSerialized: i.isSerialized,
      lowStockThreshold: i.lowStockThreshold,
      levels: lv,
      total: lv.reduce((a, l) => a + l.quantity, 0),
    };
  });
  return { outlets: activeOutlets, rows, page: q.page, pageSize: q.pageSize, total: totalRow?.n ?? 0 };
}

export async function listMovements(q: MovementsQuery): Promise<MovementsPage> {
  const performedBy = alias(users, "performed_by");
  const approvedBy = alias(users, "approved_by");
  const conds = [];
  if (q.outletId) conds.push(eq(stockMovements.outletId, q.outletId));
  if (q.itemId) conds.push(eq(stockMovements.itemId, q.itemId));
  if (q.movementType) conds.push(eq(stockMovements.movementType, q.movementType));
  if (q.referenceType) conds.push(sql`${stockMovements.referenceType} = ${q.referenceType}`);
  if (q.referenceId) conds.push(eq(stockMovements.referenceId, q.referenceId));
  if (q.from) conds.push(gte(stockMovements.createdAt, new Date(q.from)));
  if (q.to) conds.push(lt(stockMovements.createdAt, new Date(q.to)));
  const where = and(...conds);
  const [totalRow] = await db.select({ n: count() }).from(stockMovements).where(where);
  const rows = await db
    .select({
      m: stockMovements,
      outletCode: outlets.code,
      itemSku: catalogItems.sku,
      itemName: catalogItems.name,
      performedByName: performedBy.name,
      approvedByName: approvedBy.name,
    })
    .from(stockMovements)
    .innerJoin(outlets, eq(outlets.id, stockMovements.outletId))
    .innerJoin(catalogItems, eq(catalogItems.id, stockMovements.itemId))
    .innerJoin(performedBy, eq(performedBy.id, stockMovements.performedById))
    .leftJoin(approvedBy, eq(approvedBy.id, stockMovements.approvedById))
    .where(where)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return {
    items: rows.map(({ m, ...rest }) => ({ ...toMovementDto(m), ...rest })),
    page: q.page,
    pageSize: q.pageSize,
    total: totalRow?.n ?? 0,
  };
}
