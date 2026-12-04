import type { RepairDetail, RepairListItem } from "@baiki/shared";
import type {
  customers,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
} from "@baiki/db/schema";

type Ticket = typeof repairTickets.$inferSelect;
type Customer = typeof customers.$inferSelect;

export function toListItem(t: Ticket, c: Customer, outletName: string): RepairListItem {
  return {
    id: t.id,
    ticketNumber: t.ticketNumber,
    outletId: t.outletId,
    outletName,
    customerId: t.customerId,
    customerName: c.name,
    customerPhone: c.phone,
    deviceLabel: t.deviceLabel,
    imeiOrSerial: t.imeiOrSerial,
    status: t.status,
    estimatedCostSen: t.estimatedCostSen,
    finalTotalSen: t.finalTotalSen,
    depositPaidSen: t.depositPaidSen,
    trackingToken: t.trackingToken,
    techToken: t.techToken,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function toDetail(
  t: Ticket,
  c: Customer,
  outletName: string,
  items: (typeof repairTicketItems.$inferSelect)[],
  attachments: (typeof repairAttachments.$inferSelect)[],
  logs: (typeof repairStatusLogs.$inferSelect)[],
): RepairDetail {
  return {
    ...toListItem(t, c, outletName),
    brandId: t.brandId,
    modelId: t.modelId,
    passcode: t.passcode,
    reportedIssue: t.reportedIssue,
    diagnosticNotes: t.diagnosticNotes,
    assignedTechId: t.assignedTechId,
    intakeById: t.intakeById,
    customerSignature: t.customerSignature,
    signedAt: t.signedAt.toISOString(),
    tncSnapshot: t.tncSnapshot,
    saleId: t.saleId,
    clientMutationId: t.clientMutationId,
    items: items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      description: i.description,
      itemType: i.itemType,
      quantity: i.quantity,
      unitPriceSen: i.unitPriceSen,
      lineTotalSen: i.lineTotalSen,
    })),
    attachments: attachments.map((a) => ({
      id: a.id,
      stage: a.stage,
      objectKey: a.objectKey,
      caption: a.caption,
      createdAt: a.createdAt.toISOString(),
    })),
    statusLogs: logs.map((l) => ({
      id: l.id,
      fromStatus: l.fromStatus,
      toStatus: l.toStatus,
      note: l.note,
      changedById: l.changedById,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}
