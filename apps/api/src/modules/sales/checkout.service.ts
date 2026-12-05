import { eq, sql } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import { customers, repairStatusLogs, repairTickets, saleItems, sales } from "@baiki/db/schema";
import { PRICE_CHANGED, type CheckoutInput, type SaleDetail } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { monthPrefix, nextSequenceNumber } from "../../lib/sequence";
import { verifyManagerPin } from "../../middleware/manager-pin";
import { applyStockMovement } from "../inventory/stock-engine";
import { lockAndPrice, type PricedLine } from "./checkout-lines";
import { loadSaleDetail, type SalesActor } from "./query.service";

export interface CheckoutResult {
  sale: SaleDetail;
  created: boolean;
}

/** Existing sale for a clientMutationId; a different outlet reusing the id is a conflict. */
async function findByMutationId(tx: Pick<typeof db, "select">, cmid: string, actor: SalesActor): Promise<string | null> {
  const [row] = await tx.select({ id: sales.id, outletId: sales.outletId }).from(sales).where(eq(sales.clientMutationId, cmid)).limit(1);
  if (!row) return null;
  if (row.outletId !== actor.outletId) {
    throw new HttpError(409, "CLIENT_MUTATION_CONFLICT", "clientMutationId already used for another outlet");
  }
  return row.id;
}

interface Totals {
  totalSen: number;
  changeSen: number;
}

function computeTotals(subtotalSen: number, input: CheckoutInput): Totals {
  const discount = input.discountAmountSen;
  // Checked first: a price rise would otherwise surface as TENDER_INSUFFICIENT instead of PRICE_CHANGED.
  if (input.expectedTotalSen !== undefined && input.expectedTotalSen !== subtotalSen - discount) {
    throw new HttpError(409, PRICE_CHANGED, "Prices changed since this sale was rung up", { totalSen: subtotalSen - discount });
  }
  if (discount > subtotalSen) throw new HttpError(400, "DISCOUNT_EXCEEDS_SUBTOTAL", "Discount exceeds subtotal");
  const totalSen = subtotalSen - discount;
  if (input.paymentMethod === "CASH") {
    if (input.amountTenderedSen < totalSen) throw new HttpError(400, "TENDER_INSUFFICIENT", "Amount tendered is less than the total");
    return { totalSen, changeSen: input.amountTenderedSen - totalSen };
  }
  if (input.amountTenderedSen !== totalSen) throw new HttpError(400, "TENDER_MISMATCH", "Amount tendered must equal the total");
  return { totalSen, changeSen: 0 };
}

async function runStock(tx: DbTx, actor: SalesActor, saleId: string, receipt: string, lines: PricedLine[]): Promise<void> {
  for (const l of lines) {
    if (l.lineType !== "RETAIL" || !l.trackStock || !l.itemId) continue;
    await applyStockMovement(tx, {
      outletId: actor.outletId,
      itemId: l.itemId,
      movementType: "SALE",
      quantityDelta: -l.quantity,
      performedById: actor.staffId,
      referenceType: "SALE",
      referenceId: saleId,
      reason: `${receipt} line ${l.id}`,
      ...(l.serializedUnitId ? { serial: { kind: "CONSUME" as const, unitIds: [l.serializedUnitId], saleItemId: l.id } } : {}),
    });
  }
}

async function settleTickets(tx: DbTx, actor: SalesActor, saleId: string, receipt: string, lines: PricedLine[]): Promise<void> {
  for (const l of lines) {
    if (!l.repairTicketId) continue;
    await tx
      .update(repairTickets)
      .set({ status: "COMPLETED", saleId, updatedAt: new Date() })
      .where(eq(repairTickets.id, l.repairTicketId));
    await tx.insert(repairStatusLogs).values({
      id: Bun.randomUUIDv7(),
      ticketId: l.repairTicketId,
      fromStatus: "READY",
      toStatus: "COMPLETED",
      note: `Paid via ${receipt}`,
      changedById: actor.staffId,
    });
  }
}

async function runCheckout(tx: DbTx, actor: SalesActor, input: CheckoutInput, approvedById: string | null): Promise<{ id: string; created: boolean }> {
  const cmid = input.clientMutationId;
  if (cmid) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"sale-cmid:" + cmid}))`);
    const prior = await findByMutationId(tx, cmid, actor);
    if (prior) return { id: prior, created: false };
  }
  const cart = await lockAndPrice(tx, actor.outletId, input.lines);
  const { totalSen, changeSen } = computeTotals(cart.subtotalSen, input);
  const receiptNumber = await nextSequenceNumber(tx, sales.receiptNumber, sales, monthPrefix("S"));
  const saleId = Bun.randomUUIDv7();
  await tx.insert(sales).values({
    id: saleId,
    receiptNumber,
    clientMutationId: cmid ?? null,
    outletId: actor.outletId,
    customerId: input.customerId ?? cart.ticketCustomerId,
    subtotalSen: cart.subtotalSen,
    discountAmountSen: input.discountAmountSen,
    discountApprovedById: approvedById,
    totalAmountSen: totalSen,
    paymentMethod: input.paymentMethod,
    amountTenderedSen: input.amountTenderedSen,
    changeGivenSen: changeSen,
    status: "COMPLETED",
    cashierId: actor.staffId,
  });
  await tx.insert(saleItems).values(
    cart.lines.map((l) => ({
      id: l.id,
      saleId,
      lineType: l.lineType,
      itemId: l.itemId,
      repairTicketId: l.repairTicketId,
      serializedUnitId: l.serializedUnitId,
      description: l.description,
      quantity: l.quantity,
      unitPriceSen: l.unitPriceSen,
      lineTotalSen: l.lineTotalSen,
    })),
  );
  await runStock(tx, actor, saleId, receiptNumber, cart.lines);
  await settleTickets(tx, actor, saleId, receiptNumber, cart.lines);
  return { id: saleId, created: true };
}

async function replay(cmid: string, actor: SalesActor): Promise<CheckoutResult | null> {
  const id = await findByMutationId(db, cmid, actor);
  return id ? { sale: await loadSaleDetail(id), created: false } : null;
}

export async function checkout(actor: SalesActor, input: CheckoutInput): Promise<CheckoutResult> {
  const cmid = input.clientMutationId;
  if (cmid) {
    const prior = await replay(cmid, actor);
    if (prior) return prior;
  }
  let approvedById: string | null = null;
  if (input.discountAmountSen > 0) {
    if (!input.managerPin) throw new HttpError(400, "VALIDATION", "Manager PIN is required when a discount is applied");
    approvedById = (await verifyManagerPin(actor.outletId, input.managerPin)).managerId;
  }
  if (input.customerId) {
    const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.id, input.customerId)).limit(1);
    if (!c) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
  }
  try {
    const r = await db.transaction((tx) => runCheckout(tx, actor, input, approvedById));
    return { sale: await loadSaleDetail(r.id), created: r.created };
  } catch (err) {
    if (cmid && isUniqueViolation(err, "sales_client_mutation_id_unique")) {
      const prior = await replay(cmid, actor);
      if (prior) return prior;
    }
    throw err;
  }
}
