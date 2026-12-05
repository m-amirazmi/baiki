import {
  allowedTransitions,
  CLOSED_STATUSES,
  ITEM_EDITABLE_STATUSES,
  type TechTicket,
  type TicketIssue,
  type UserRole,
} from "@baiki/shared";
import type { repairAttachments, repairStatusLogs, repairTicketItems, repairTickets } from "@baiki/db/schema";
import { toAttachment, toItem } from "./mapper";

export interface TechParts {
  t: typeof repairTickets.$inferSelect;
  outletName: string;
  role: UserRole;
  items: (typeof repairTicketItems.$inferSelect)[];
  attachments: (typeof repairAttachments.$inferSelect)[];
  logs: (typeof repairStatusLogs.$inferSelect)[];
  urls: Map<string, string>;
  issues: TicketIssue[];
}

/** Explicit allow-list: never spread the ticket row (it carries tokens, signature, T&C, saleId). */
export function toTechTicket(p: TechParts): TechTicket {
  const { t } = p;
  const closed = CLOSED_STATUSES.includes(t.status) || t.saleId !== null;
  return {
    id: t.id,
    ticketNumber: t.ticketNumber,
    outletId: t.outletId,
    outletName: p.outletName,
    deviceLabel: t.deviceLabel,
    imeiOrSerial: t.imeiOrSerial,
    passcode: t.passcode,
    reportedIssue: t.reportedIssue,
    issues: p.issues,
    diagnosticNotes: t.diagnosticNotes,
    status: t.status,
    estimatedCostSen: t.estimatedCostSen,
    finalTotalSen: t.finalTotalSen,
    depositPaidSen: t.depositPaidSen,
    assignedTechId: t.assignedTechId,
    editable: !closed && ITEM_EDITABLE_STATUSES.includes(t.status),
    allowedTransitions: closed ? [] : allowedTransitions(t.status, "TECH", p.role),
    items: p.items.map(toItem),
    attachments: p.attachments.map((a) => toAttachment(a, p.urls)),
    statusLogs: p.logs.map((l) => ({
      fromStatus: l.fromStatus,
      toStatus: l.toStatus,
      note: l.note,
      createdAt: l.createdAt.toISOString(),
    })),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}
