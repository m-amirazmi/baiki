import { and, eq, inArray, sql } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import { repairStatusLogs, repairTickets, saleItems, sales, serializedUnits, stockMovements } from "@baiki/db/schema";
import type { SaleDetail, VoidSaleInput } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { verifyManagerPin } from "../../middleware/manager-pin";
import { applyStockMovement, lockStockRows } from "../inventory/stock-engine";
import { inScope, loadSaleDetail, type SalesActor } from "./query.service";

type SaleRow = typeof sales.$inferSelect;
type LineRow = typeof saleItems.$inferSelect;

const alreadyVoided = () => new HttpError(409, "SALE_ALREADY_VOIDED", "Sale is already voided");

interface Restore {
  line: LineRow;
  qty: number;
}

/** V3: tickets settled by this sale must still be COMPLETED and linked to it. */
async function lockTickets(tx: DbTx, sale: SaleRow, lines: LineRow[]): Promise<string[]> {
  const wanted = [...new Set(lines.map((l) => l.repairTicketId).filter((x): x is string => x !== null))].sort();
  if (wanted.length === 0) return [];
  const rows = await tx
    .select({ id: repairTickets.id, status: repairTickets.status, saleId: repairTickets.saleId })
    .from(repairTickets)
    .where(inArray(repairTickets.id, wanted))
    .orderBy(repairTickets.id)
    .for("update");
  const ok = rows.length === wanted.length && rows.every((t) => t.status === "COMPLETED" && t.saleId === sale.id);
  if (!ok) throw new HttpError(409, "TICKET_STATE_CONFLICT", "A settled repair ticket changed after this sale");
  return wanted;
}

/** V4: only restock what this sale actually consumed (per item, in line id order). */
async function planRestore(tx: DbTx, sale: SaleRow, lines: LineRow[]): Promise<Restore[]> {
  const sold = await tx
    .select({ itemId: stockMovements.itemId, qty: sql<number>`-sum(${stockMovements.quantityDelta})::int` })
    .from(stockMovements)
    .where(
      and(eq(stockMovements.movementType, "SALE"), eq(stockMovements.referenceType, "SALE"), eq(stockMovements.referenceId, sale.id)),
    )
    .groupBy(stockMovements.itemId);
  const remaining = new Map(sold.map((s) => [s.itemId, s.qty]));
  const plan: Restore[] = [];
  for (const line of lines) {
    if (line.lineType !== "RETAIL" || !line.itemId) continue;
    const left = remaining.get(line.itemId) ?? 0;
    const qty = Math.min(line.quantity, left);
    if (qty <= 0) continue;
    remaining.set(line.itemId, left - qty);
    plan.push({ line, qty });
  }
  return plan;
}

async function runVoid(tx: DbTx, actor: SalesActor, saleId: string, input: VoidSaleInput, managerId: string): Promise<void> {
  const [sale] = await tx.select().from(sales).where(eq(sales.id, saleId)).for("update").limit(1);
  if (!sale) throw new HttpError(404, "SALE_NOT_FOUND", "Sale not found");
  if (sale.status === "VOIDED") throw alreadyVoided();
  const lines = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId)).orderBy(saleItems.id);
  const ticketIds = await lockTickets(tx, sale, lines);
  const plan = await planRestore(tx, sale, lines);
  await lockStockRows(tx, [...new Set(plan.map((p) => p.line.itemId as string))].map((itemId) => ({ outletId: sale.outletId, itemId })));
  const unitIds = plan.map((p) => p.line.serializedUnitId).filter((x): x is string => x !== null).sort();
  if (unitIds.length > 0) await tx.select({ id: serializedUnits.id }).from(serializedUnits).where(inArray(serializedUnits.id, unitIds)).orderBy(serializedUnits.id).for("update");
  for (const { line, qty } of plan) {
    await applyStockMovement(tx, {
      outletId: sale.outletId,
      itemId: line.itemId as string,
      movementType: "ADJUSTMENT",
      quantityDelta: qty,
      performedById: actor.staffId,
      approvedById: managerId,
      referenceType: "SALE_VOID",
      referenceId: sale.id,
      reason: `${sale.receiptNumber} void: ${input.reason}`,
      ...(line.serializedUnitId ? { serial: { kind: "RESTOCK" as const, unitIds: [line.serializedUnitId], from: "SOLD" as const } } : {}),
    });
  }
  const now = new Date();
  await tx
    .update(sales)
    .set({ status: "VOIDED", voidReason: input.reason, voidApprovedById: managerId, voidedAt: now })
    .where(eq(sales.id, sale.id));
  for (const ticketId of ticketIds) {
    await tx.update(repairTickets).set({ status: "READY", saleId: null, updatedAt: now }).where(eq(repairTickets.id, ticketId));
    await tx.insert(repairStatusLogs).values({
      id: Bun.randomUUIDv7(),
      ticketId,
      fromStatus: "COMPLETED",
      toStatus: "READY",
      note: `Sale ${sale.receiptNumber} voided: ${input.reason}`,
      changedById: actor.staffId,
    });
  }
}

export async function voidSale(saleId: string, actor: SalesActor, input: VoidSaleInput): Promise<SaleDetail> {
  const [sale] = await db.select({ outletId: sales.outletId, status: sales.status }).from(sales).where(eq(sales.id, saleId)).limit(1);
  if (!sale || !inScope(actor, sale.outletId)) throw new HttpError(404, "SALE_NOT_FOUND", "Sale not found");
  if (sale.status === "VOIDED") throw alreadyVoided();
  const approval = await verifyManagerPin(sale.outletId, input.managerPin);
  await db.transaction((tx) => runVoid(tx, actor, saleId, input, approval.managerId));
  return loadSaleDetail(saleId);
}
