import { and, eq, inArray } from "drizzle-orm";
import type { DbTx } from "@baiki/db";
import { catalogItems, outletStock, outlets, stockMovements, users } from "@baiki/db/schema";
import type { StockMovementType, StockReferenceType } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { applySerialOp, serialCount, type SerialOp, type UnitRow } from "./serial-ops";

export type { SerialOp, UnitRow } from "./serial-ops";

declare const overrideBrand: unique symbol;
/** Proof that an active OWNER approved a negative balance. Only `ownerOverride()` creates one. */
export interface OwnerOverride {
  readonly [overrideBrand]: true;
  readonly ownerId: string;
}

export function ownerOverride(approval: { managerId: string; role: string }): OwnerOverride {
  if (approval.role !== "OWNER") {
    throw new HttpError(403, "NEGATIVE_OVERRIDE_REQUIRES_OWNER", "Only an owner can approve negative stock");
  }
  return { ownerId: approval.managerId } as OwnerOverride;
}

export interface ApplyStockMovementParams {
  outletId: string;
  itemId: string;
  movementType: StockMovementType;
  quantityDelta: number;
  performedById: string;
  approvedById?: string | null;
  referenceType?: StockReferenceType | null;
  referenceId?: string | null;
  reason?: string | null;
  serial?: SerialOp;
  negativeOverride?: OwnerOverride;
}

export interface ApplyStockMovementResult {
  movement: typeof stockMovements.$inferSelect;
  balanceBefore: number;
  balanceAfter: number;
  units: UnitRow[];
}

const invalid = (msg: string) => new HttpError(400, "INVALID_MOVEMENT", msg);

function validateMatrix(p: ApplyStockMovementParams): void {
  const d = p.quantityDelta;
  if (!Number.isSafeInteger(d) || d === 0) throw invalid("quantityDelta must be a non-zero integer");
  const kind = p.serial?.kind;
  const neg = d < 0;
  const ok = (() => {
    switch (p.movementType) {
      case "STOCK_IN":
        return !neg && (!kind || kind === "REGISTER");
      case "SALE":
        return neg && (!kind || kind === "CONSUME");
      case "REPAIR_PART":
        return neg ? !kind || kind === "CONSUME" : !kind || (p.serial?.kind === "RESTOCK" && p.serial.from === "SOLD");
      case "TRANSFER":
        return neg ? !kind || kind === "TRANSFER_OUT" : !kind || kind === "TRANSFER_IN";
      case "ADJUSTMENT":
        return neg ? !kind || kind === "WRITE_OFF" : !kind || kind === "REGISTER" || kind === "RESTOCK";
    }
  })();
  if (!ok) throw invalid(`${p.movementType} with delta ${d} does not allow serial op ${kind ?? "none"}`);
}

/** Validates outlet + item rows (item FOR SHARE in id order, outlet FOR KEY SHARE) for a pair list. */
async function lockParents(tx: DbTx, itemIds: string[], outletIds: string[]) {
  const items = await tx
    .select()
    .from(catalogItems)
    .where(inArray(catalogItems.id, itemIds))
    .orderBy(catalogItems.id)
    .for("share");
  if (items.length !== itemIds.length) throw new HttpError(404, "ITEM_NOT_FOUND", "catalog item not found");
  const outs = await tx
    .select({ id: outlets.id, isActive: outlets.isActive })
    .from(outlets)
    .where(inArray(outlets.id, outletIds))
    .orderBy(outlets.id)
    .for("key share");
  if (outs.length !== outletIds.length) throw new HttpError(404, "OUTLET_NOT_FOUND", "outlet not found");
  return { items, outlets: outs };
}

async function lockOne(tx: DbTx, outletId: string, itemId: string): Promise<number> {
  await tx
    .insert(outletStock)
    .values({ id: Bun.randomUUIDv7(), outletId, itemId, quantity: 0 })
    .onConflictDoNothing({ target: [outletStock.outletId, outletStock.itemId] });
  const [row] = await tx
    .select({ quantity: outletStock.quantity })
    .from(outletStock)
    .where(and(eq(outletStock.outletId, outletId), eq(outletStock.itemId, itemId)))
    .for("update")
    .limit(1);
  if (!row) throw new Error("outlet_stock row missing after upsert");
  return row.quantity;
}

/**
 * Global lock order helper: items FOR SHARE (by id), then outlet_stock rows FOR UPDATE sorted by
 * (itemId, outletId). Returns current balances keyed `${outletId}:${itemId}`.
 */
export async function lockStockRows(
  tx: DbTx,
  pairs: { outletId: string; itemId: string }[],
): Promise<Map<string, number>> {
  const itemIds = [...new Set(pairs.map((p) => p.itemId))];
  const outletIds = [...new Set(pairs.map((p) => p.outletId))];
  if (pairs.length > 0) await lockParents(tx, itemIds, outletIds);
  const sorted = [...pairs].sort((a, b) =>
    a.itemId === b.itemId ? a.outletId.localeCompare(b.outletId) : a.itemId.localeCompare(b.itemId),
  );
  const balances = new Map<string, number>();
  for (const p of sorted) balances.set(`${p.outletId}:${p.itemId}`, await lockOne(tx, p.outletId, p.itemId));
  return balances;
}

async function assertActiveOwner(tx: DbTx, ownerId: string): Promise<void> {
  const [u] = await tx
    .select({ role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);
  if (!u || u.role !== "OWNER" || u.status !== "ACTIVE") {
    throw new HttpError(403, "NEGATIVE_OVERRIDE_REQUIRES_OWNER", "Only an active owner can approve negative stock");
  }
}

/** The single write path for outlet_stock / serialized_units / stock_movements. Call inside db.transaction(). */
export async function applyStockMovement(tx: DbTx, p: ApplyStockMovementParams): Promise<ApplyStockMovementResult> {
  validateMatrix(p);
  const parents = await lockParentsFor(tx, p);
  const item = parents.item;
  const outlet = parents.outlet;
  if (!outlet.isActive) throw new HttpError(409, "OUTLET_INACTIVE", "outlet is inactive");
  if (!item.trackStock) throw new HttpError(400, "ITEM_NOT_STOCK_TRACKED", "item does not track stock");
  const abs = Math.abs(p.quantityDelta);
  if (item.isSerialized && !p.serial) throw new HttpError(400, "SERIALS_REQUIRED", "serialized item needs serials");
  if (!item.isSerialized && p.serial) {
    throw new HttpError(400, "SERIALS_NOT_ALLOWED", "item is not serialized");
  }
  if (p.serial && serialCount(p.serial) !== abs) {
    throw new HttpError(400, "SERIAL_COUNT_MISMATCH", "serial count must equal |quantityDelta|");
  }

  const balanceBefore = await lockOne(tx, p.outletId, p.itemId);
  const balanceAfter = balanceBefore + p.quantityDelta;
  let approvedById = p.approvedById ?? null;
  if (p.quantityDelta < 0 && balanceAfter < 0) {
    if (item.isSerialized) {
      throw new HttpError(409, "SERIALIZED_NEGATIVE_FORBIDDEN", "serialized stock cannot go negative", {
        available: balanceBefore,
      });
    }
    const o = p.negativeOverride;
    if (!o) {
      throw new HttpError(409, "INSUFFICIENT_STOCK", "insufficient stock", { available: balanceBefore });
    }
    if (approvedById !== null && approvedById !== o.ownerId) throw invalid("approvedById conflicts with override");
    await assertActiveOwner(tx, o.ownerId);
    approvedById = o.ownerId;
  }

  const units = p.serial ? await applySerialOp(tx, p, p.serial) : [];

  await tx
    .update(outletStock)
    .set({ quantity: balanceAfter, updatedAt: new Date() })
    .where(and(eq(outletStock.outletId, p.outletId), eq(outletStock.itemId, p.itemId)));
  const [movement] = await tx
    .insert(stockMovements)
    .values({
      id: Bun.randomUUIDv7(),
      outletId: p.outletId,
      itemId: p.itemId,
      movementType: p.movementType,
      quantityDelta: p.quantityDelta,
      balanceAfter,
      referenceType: p.referenceType ?? null,
      referenceId: p.referenceId ?? null,
      reason: p.reason ?? null,
      performedById: p.performedById,
      approvedById,
    })
    .returning();
  if (!movement) throw new Error("stock movement insert returned no row");
  return { movement, balanceBefore, balanceAfter, units };
}

async function lockParentsFor(tx: DbTx, p: ApplyStockMovementParams) {
  const { items, outlets: outs } = await lockParents(tx, [p.itemId], [p.outletId]);
  const item = items[0];
  const outlet = outs[0];
  if (!item || !outlet) throw new Error("parent rows missing");
  return { item, outlet };
}
