import { and, count, eq, sql } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import {
  catalogItems,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
  stockMovements,
} from "@baiki/db/schema";
import {
  canTransition,
  CLOSED_STATUSES,
  COUNTER_CANCEL_ROLES,
  ITEM_EDITABLE_STATUSES,
  SEN_MAX,
  TECH_SETTABLE_STATUSES,
  type AddAttachmentInput,
  type AddRepairItemInput,
  type RepairChannel,
  type RepairStatusUpdateInput,
  type UserRole,
} from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { presignDownload } from "../../lib/storage";
import { applyStockMovement } from "../inventory/stock-engine";

export interface WorkbenchActor {
  staffId: string;
  role: UserRole;
  channel: RepairChannel;
  /** null = unrestricted (owner at counter). */
  outletScope: string | null;
}

type Ticket = typeof repairTickets.$inferSelect;

const MAX_ATTACHMENTS = 30;

export async function lockTicket(tx: DbTx, id: string, actor: WorkbenchActor): Promise<Ticket> {
  const [t] = await tx.select().from(repairTickets).where(eq(repairTickets.id, id)).for("update").limit(1);
  if (!t || (actor.outletScope !== null && t.outletId !== actor.outletScope)) {
    throw new HttpError(404, "REPAIR_NOT_FOUND", "Repair ticket not found");
  }
  return t;
}

export function assertOpen(t: Pick<Ticket, "status" | "saleId">): void {
  if (CLOSED_STATUSES.includes(t.status) || t.saleId !== null) {
    throw new HttpError(409, "TICKET_CLOSED", "Ticket is closed");
  }
}

function assertItemsEditable(t: Ticket): void {
  assertOpen(t);
  if (!ITEM_EDITABLE_STATUSES.includes(t.status)) {
    throw new HttpError(409, "TICKET_NOT_EDITABLE", `Items cannot be changed while ticket is ${t.status}`);
  }
}

/** Fields shared by every ticket write: updated_at and first-technician assignment. */
function touch(actor: WorkbenchActor) {
  return {
    updatedAt: new Date(),
    ...(actor.channel === "TECH" && actor.role === "TECHNICIAN"
      ? { assignedTechId: sql`COALESCE(${repairTickets.assignedTechId}, ${actor.staffId})` }
      : {}),
  };
}

async function recalcTotal(tx: DbTx, ticketId: string, actor: WorkbenchActor): Promise<void> {
  const [row] = await tx
    .select({ total: sql<string>`COALESCE(SUM(${repairTicketItems.lineTotalSen}), 0)::text` })
    .from(repairTicketItems)
    .where(eq(repairTicketItems.ticketId, ticketId));
  const total = Number(row?.total ?? "0");
  if (!Number.isSafeInteger(total) || total > SEN_MAX) {
    throw new HttpError(400, "AMOUNT_TOO_LARGE", "Ticket total is too large");
  }
  await tx
    .update(repairTickets)
    .set({ ...touch(actor), finalTotalSen: total })
    .where(eq(repairTickets.id, ticketId));
}

function assertStatusAllowed(to: Ticket["status"], actor: WorkbenchActor): void {
  const forbidden =
    to === "COMPLETED" ||
    (actor.channel === "TECH" && !TECH_SETTABLE_STATUSES.includes(to)) ||
    (actor.channel === "COUNTER" && to === "CANCELLED" && !COUNTER_CANCEL_ROLES.includes(actor.role));
  if (forbidden) throw new HttpError(403, "STATUS_FORBIDDEN", `Not allowed to set status ${to}`);
}

export async function updateStatus(id: string, actor: WorkbenchActor, input: RepairStatusUpdateInput): Promise<string> {
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, id, actor);
    assertOpen(t);
    const changing = input.status !== undefined && input.status !== t.status;
    if (changing && input.status !== undefined) {
      const to = input.status;
      assertStatusAllowed(to, actor);
      if (!canTransition(t.status, to)) {
        throw new HttpError(409, "INVALID_STATUS_TRANSITION", `${t.status} -> ${to} not allowed`);
      }
      if (to === "CANCELLED" && !input.note) {
        throw new HttpError(400, "NOTE_REQUIRED", "A note is required to cancel a ticket");
      }
    }
    await tx
      .update(repairTickets)
      .set({
        ...touch(actor),
        ...(changing && input.status !== undefined ? { status: input.status } : {}),
        ...(input.diagnosticNotes !== undefined ? { diagnosticNotes: input.diagnosticNotes } : {}),
      })
      .where(eq(repairTickets.id, id));
    if (changing && input.status !== undefined) {
      await tx.insert(repairStatusLogs).values({
        ticketId: id,
        fromStatus: t.status,
        toStatus: input.status,
        note: input.note ?? null,
        changedById: actor.staffId,
      });
    }
    return id;
  });
}

export async function addItem(id: string, actor: WorkbenchActor, input: AddRepairItemInput): Promise<string> {
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, id, actor);
    assertItemsEditable(t);
    const [item] = await tx.select().from(catalogItems).where(eq(catalogItems.id, input.itemId)).limit(1);
    if (!item) throw new HttpError(404, "ITEM_NOT_FOUND", "Catalog item not found");
    if (!item.isActive) throw new HttpError(409, "ITEM_INACTIVE", "Catalog item is inactive");
    if (item.itemType === "RETAIL") {
      throw new HttpError(400, "ITEM_TYPE_NOT_ALLOWED", "Only PART or SERVICE items can be added to a repair");
    }
    if (item.isSerialized) {
      throw new HttpError(400, "SERIALIZED_PART_UNSUPPORTED", "Serialized parts cannot be added to repairs");
    }
    const lineTotal = input.quantity * item.sellingPriceSen;
    if (!Number.isSafeInteger(lineTotal) || lineTotal > SEN_MAX) {
      throw new HttpError(400, "AMOUNT_TOO_LARGE", "Line total is too large");
    }
    const lineId = Bun.randomUUIDv7();
    if (item.itemType === "PART" && item.trackStock) {
      await applyStockMovement(tx, {
        outletId: t.outletId,
        itemId: item.id,
        movementType: "REPAIR_PART",
        quantityDelta: -input.quantity,
        performedById: actor.staffId,
        referenceType: "REPAIR_TICKET",
        referenceId: t.id,
        reason: `${t.ticketNumber} add line ${lineId}`,
      });
    }
    await tx.insert(repairTicketItems).values({
      id: lineId,
      ticketId: t.id,
      itemId: item.id,
      description: item.name,
      itemType: item.itemType,
      quantity: input.quantity,
      unitPriceSen: item.sellingPriceSen,
      lineTotalSen: lineTotal,
      addedById: actor.staffId,
    });
    await recalcTotal(tx, t.id, actor);
    return t.id;
  });
}

export async function removeItem(id: string, actor: WorkbenchActor, lineId: string): Promise<string> {
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, id, actor);
    assertItemsEditable(t);
    const [line] = await tx
      .select()
      .from(repairTicketItems)
      .where(and(eq(repairTicketItems.id, lineId), eq(repairTicketItems.ticketId, t.id)))
      .for("update")
      .limit(1);
    if (!line) throw new HttpError(404, "REPAIR_ITEM_NOT_FOUND", "Repair line not found");
    if (line.itemType === "PART") {
      const [row] = await tx
        .select({ consumed: sql<string>`COALESCE(-SUM(${stockMovements.quantityDelta}), 0)::text` })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.referenceType, "REPAIR_TICKET"),
            eq(stockMovements.referenceId, t.id),
            eq(stockMovements.itemId, line.itemId),
            eq(stockMovements.movementType, "REPAIR_PART"),
          ),
        );
      const restoreQty = Math.min(line.quantity, Math.max(0, Number(row?.consumed ?? "0")));
      const [item] = await tx
        .select({ trackStock: catalogItems.trackStock })
        .from(catalogItems)
        .where(eq(catalogItems.id, line.itemId))
        .limit(1);
      if (restoreQty > 0 && item?.trackStock) {
        await applyStockMovement(tx, {
          outletId: t.outletId,
          itemId: line.itemId,
          movementType: "REPAIR_PART",
          quantityDelta: restoreQty,
          performedById: actor.staffId,
          referenceType: "REPAIR_TICKET",
          referenceId: t.id,
          reason: `${t.ticketNumber} remove line ${line.id}`,
        });
      }
    }
    await tx.delete(repairTicketItems).where(eq(repairTicketItems.id, line.id));
    await recalcTotal(tx, t.id, actor);
    return t.id;
  });
}

export async function addAttachment(id: string, actor: WorkbenchActor, input: AddAttachmentInput): Promise<string> {
  return db.transaction(async (tx) => {
    const t = await lockTicket(tx, id, actor);
    assertOpen(t);
    if (actor.channel === "TECH" && input.stage === "INTAKE") {
      throw new HttpError(400, "STAGE_NOT_ALLOWED", "Technicians cannot add INTAKE photos");
    }
    const [dup] = await tx
      .select({ id: repairAttachments.id })
      .from(repairAttachments)
      .where(and(eq(repairAttachments.ticketId, t.id), eq(repairAttachments.objectKey, input.objectKey)))
      .limit(1);
    if (dup) return t.id;
    const [n] = await tx.select({ n: count() }).from(repairAttachments).where(eq(repairAttachments.ticketId, t.id));
    if ((n?.n ?? 0) >= MAX_ATTACHMENTS) {
      throw new HttpError(409, "ATTACHMENT_LIMIT", `A ticket can have at most ${MAX_ATTACHMENTS} photos`);
    }
    await tx.insert(repairAttachments).values({
      ticketId: t.id,
      stage: input.stage,
      objectKey: input.objectKey,
      caption: input.caption ?? null,
      uploadedById: actor.staffId,
    });
    await tx.update(repairTickets).set(touch(actor)).where(eq(repairTickets.id, t.id));
    return t.id;
  });
}

/** Presigned GET URLs keyed by object key. */
export async function attachmentUrls(attachments: { objectKey: string }[]): Promise<Map<string, string>> {
  const keys = [...new Set(attachments.map((a) => a.objectKey))];
  const urls = await Promise.all(keys.map((k) => presignDownload(k)));
  return new Map(keys.map((k, i) => [k, urls[i] ?? ""]));
}
