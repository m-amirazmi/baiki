import type { PublicRepair } from "@baiki/shared";
import type { repairAttachments, repairStatusLogs, repairTicketItems, repairTickets } from "@baiki/db/schema";

export interface PublicParts {
  t: typeof repairTickets.$inferSelect;
  outletName: string;
  outletPhone: string | null;
  reworkOfTicketNumber: string | null;
  shop: { shopName: string; phone: string | null; email: string | null } | null;
  items: (typeof repairTicketItems.$inferSelect)[];
  attachments: (typeof repairAttachments.$inferSelect)[];
  logs: (typeof repairStatusLogs.$inferSelect)[];
  urls: Map<string, string>;
}

/** Explicit allow-list: never spread the ticket row. */
export function toPublic(p: PublicParts): PublicRepair {
  return {
    ticketNumber: p.t.ticketNumber,
    outletName: p.outletName,
    outletPhone: p.outletPhone,
    createdAt: p.t.createdAt.toISOString(),
    deviceLabel: p.t.deviceLabel,
    status: p.t.status,
    reworkOfTicketNumber: p.reworkOfTicketNumber,
    diagnosticNotes: p.t.diagnosticNotes,
    estimatedCostSen: p.t.estimatedCostSen,
    finalTotalSen: p.t.finalTotalSen,
    items: p.items.map((i) => ({
      description: i.description,
      itemType: i.itemType,
      quantity: i.quantity,
      unitPriceSen: i.unitPriceSen,
      lineTotalSen: i.lineTotalSen,
    })),
    attachments: p.attachments.map((a) => ({
      stage: a.stage,
      objectKey: a.objectKey,
      url: p.urls.get(a.objectKey) ?? "",
      caption: a.caption,
      createdAt: a.createdAt.toISOString(),
    })),
    statusLogs: p.logs.map((l) => ({
      fromStatus: l.fromStatus,
      toStatus: l.toStatus,
      note: l.note,
      createdAt: l.createdAt.toISOString(),
    })),
    shopInfo: {
      shopName: p.shop?.shopName ?? "",
      phone: p.shop?.phone ?? null,
      email: p.shop?.email ?? null,
    },
  };
}
