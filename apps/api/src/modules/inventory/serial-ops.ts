import { and, eq, inArray } from "drizzle-orm";
import type { DbTx } from "@baiki/db";
import { serializedUnits } from "@baiki/db/schema";
import type { SerializedStatus } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";

export type SerialOp =
  | { kind: "REGISTER"; imeis: string[] }
  | { kind: "CONSUME"; unitIds: string[]; saleItemId: string | null }
  | { kind: "TRANSFER_OUT"; unitIds: string[] }
  | { kind: "TRANSFER_IN"; unitIds: string[] }
  | { kind: "WRITE_OFF"; unitIds: string[] }
  | { kind: "RESTOCK"; unitIds: string[]; from: "SOLD" | "DEFECTIVE" };

export type UnitRow = typeof serializedUnits.$inferSelect;

export const serialCount = (s: SerialOp): number => (s.kind === "REGISTER" ? s.imeis.length : s.unitIds.length);

const IMEI_UNIQUE = "serialized_units_imei_or_serial_unique";

const imeiTaken = (conflicts: string[]) =>
  new HttpError(409, "IMEI_TAKEN", "IMEI/serial already registered", { conflicts });

async function register(tx: DbTx, ctx: { outletId: string; itemId: string }, imeis: string[]): Promise<UnitRow[]> {
  const existing = await tx
    .select({ v: serializedUnits.imeiOrSerial })
    .from(serializedUnits)
    .where(inArray(serializedUnits.imeiOrSerial, imeis));
  if (existing.length > 0) throw imeiTaken(existing.map((e) => e.v));
  try {
    return await tx
      .insert(serializedUnits)
      .values(
        imeis.map((imeiOrSerial) => ({
          id: Bun.randomUUIDv7(),
          itemId: ctx.itemId,
          outletId: ctx.outletId,
          imeiOrSerial,
          status: "IN_STOCK" as const,
        })),
      )
      .returning();
  } catch (e) {
    // Concurrent registration lost the race; which values collided is unknowable after the abort.
    if (isUniqueViolation(e, IMEI_UNIQUE) || isUniqueViolation(e)) throw imeiTaken(imeis);
    throw e;
  }
}

/** Applies a serial operation to units, locking them (ORDER BY id) first. */
export async function applySerialOp(
  tx: DbTx,
  ctx: { outletId: string; itemId: string },
  op: SerialOp,
): Promise<UnitRow[]> {
  if (op.kind === "REGISTER") return register(tx, ctx, op.imeis);
  const expected: SerializedStatus = op.kind === "RESTOCK" ? op.from : "IN_STOCK";
  const locked = await tx
    .select()
    .from(serializedUnits)
    .where(inArray(serializedUnits.id, op.unitIds))
    .orderBy(serializedUnits.id)
    .for("update");
  const byId = new Map(locked.map((u) => [u.id, u]));
  const bad = op.unitIds.filter((id) => {
    const u = byId.get(id);
    if (!u || u.itemId !== ctx.itemId || u.status !== expected) return true;
    return op.kind !== "TRANSFER_IN" && u.outletId !== ctx.outletId;
  });
  if (bad.length > 0) {
    throw new HttpError(409, "UNIT_NOT_AVAILABLE", "Serialized unit is not available for this operation", {
      conflicts: bad,
    });
  }
  if (op.kind === "TRANSFER_OUT") return locked;
  const set =
    op.kind === "CONSUME"
      ? { status: "SOLD" as const, saleItemId: op.saleItemId }
      : op.kind === "TRANSFER_IN"
        ? { outletId: ctx.outletId }
        : op.kind === "WRITE_OFF"
          ? { status: "DEFECTIVE" as const }
          : { status: "IN_STOCK" as const, saleItemId: null };
  return tx
    .update(serializedUnits)
    .set(set)
    .where(and(inArray(serializedUnits.id, op.unitIds), eq(serializedUnits.itemId, ctx.itemId)))
    .returning();
}
