import type { RepairDetail } from "@baiki/shared";
import type { RepairIntakeReceiptData } from "@baiki/ui";
import { trackerUrl } from "./format";

/** Receipt data for a server repair ticket (reprint at the customer's request). Uses the frozen T&C and signature. */
export function repairDetailToReceipt(detail: RepairDetail): RepairIntakeReceiptData {
  return {
    kind: "REPAIR_INTAKE",
    ticketNumber: detail.ticketNumber,
    customerName: detail.customerName,
    customerPhone: detail.customerPhone,
    deviceLabel: detail.deviceLabel,
    imeiOrSerial: detail.imeiOrSerial,
    reportedIssue: detail.reportedIssue,
    issueNames: detail.issues.map((issue) => issue.name),
    estimatedCostSen: detail.estimatedCostSen,
    depositPaidSen: detail.depositPaidSen,
    trackingUrl: trackerUrl("r", detail.trackingToken),
    tncSnapshot: detail.tncSnapshot,
    signatureDataUrl: detail.customerSignature,
    reworkOfTicketNumber: detail.reworkOf?.ticketNumber ?? null,
  };
}
