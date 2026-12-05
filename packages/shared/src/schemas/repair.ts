import { z } from "zod/v4";
import { ATTACHMENT_STAGES, KNOWN_DEVICE_SOURCES, REPAIR_LINE_TYPES, REPAIR_STATUSES, USER_ROLES } from "../enums";
import {
  clientMutationIdSchema,
  isoDateTimeSchema,
  myPhoneSchema,
  nullableTrimmed,
  paginatedSchema,
  paginationQuerySchema,
  qtySchema,
  senSchema,
  uuidSchema,
} from "./common";
import { clientTrackingTokenSchema, REPAIR_TOKEN_REGEX } from "../tokens";

export const repairStatusSchema = z.enum(REPAIR_STATUSES);
export const attachmentStageSchema = z.enum(ATTACHMENT_STAGES);

/** 409 code when `reworkOfTicketId` is not the same customer's COMPLETED ticket inside the warranty window. */
export const REWORK_NOT_ELIGIBLE = "REWORK_NOT_ELIGIBLE";

/** ~200KB of base64 data URL. */
const SIGNATURE_MAX_CHARS = 270_000;

export const createRepairSchema = z.object({
  clientMutationId: clientMutationIdSchema.optional(),
  /** Client-generated tracking token so an offline receipt QR is already final. */
  trackingToken: clientTrackingTokenSchema.optional(),
  customer: z.object({
    name: z.string().trim().min(1),
    phone: myPhoneSchema,
  }),
  brandId: uuidSchema.nullable().optional(),
  modelId: uuidSchema.nullable().optional(),
  /** Optional technician (same outlet) pre-assigned at intake. */
  assignedTechId: uuidSchema.nullable().optional(),
  /** Warranty rework: a COMPLETED ticket of the same customer still inside `repairWarrantyDays` at `signedAt`. */
  reworkOfTicketId: uuidSchema.nullable().optional(),
  deviceLabel: z.string().trim().min(1),
  imeiOrSerial: nullableTrimmed.optional(),
  passcode: nullableTrimmed.optional(),
  /** Free-text detail; may be empty when at least one predefined issue is picked. */
  reportedIssue: z.string().trim().max(2000).default(""),
  /** Predefined repair issues (`repair_issues`) of the device's category. */
  issueIds: z.array(uuidSchema).max(10).default([]),
  estimatedCostSen: senSchema.default(0),
  depositPaidSen: senSchema.default(0),
  customerSignature: z
    .string()
    .regex(/^data:image\/png;base64,/, "Signature must be a PNG data URL")
    .max(SIGNATURE_MAX_CHARS)
    .nullable()
    .default(null),
  /** When the customer accepted the T&C (a signature is optional). */
  signedAt: isoDateTimeSchema,
  intakePhotoKeys: z
    .array(z.string().regex(/^repairs\/[^\s]+$/, "Photo key must be under repairs/"))
    .max(10)
    .optional(),
}).refine((v) => v.issueIds.length > 0 || v.reportedIssue !== "", {
  message: "Pick at least one issue or describe the problem",
  path: ["reportedIssue"],
});
export type CreateRepairInput = z.infer<typeof createRepairSchema>;
export type CreateRepairPayload = z.input<typeof createRepairSchema>;

/** A predefined issue as frozen on a ticket. */
export const ticketIssueSchema = z.object({ slug: z.string(), name: z.string() });
export type TicketIssue = z.infer<typeof ticketIssueSchema>;

/** One line for displays: picked issue names, then the free-text detail. */
export function formatIssueSummary(names: readonly string[], detail: string): string {
  return [names.join(", "), detail.trim()].filter((part) => part !== "").join(" — ");
}

export const repairListQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  status: repairStatusSchema.optional(),
  /** Only tickets still being worked on (`OPEN_REPAIR_STATUSES`). */
  open: z.stringbool().optional(),
  search: z.string().trim().min(1).optional(),
});
export type RepairListQuery = z.infer<typeof repairListQuerySchema>;

export { REPAIR_TOKEN_REGEX };
export const trackingTokenParamsSchema = z.object({ trackingToken: z.string().regex(REPAIR_TOKEN_REGEX) });
export const repairLineParamsSchema = z.object({ id: uuidSchema, lineId: uuidSchema });

/** `undefined` = unchanged, `null` = clear. */
export const repairStatusUpdateSchema = z
  .object({
    status: repairStatusSchema.optional(),
    note: nullableTrimmed.pipe(z.string().max(500).nullable()).optional(),
    diagnosticNotes: nullableTrimmed.pipe(z.string().max(5000).nullable()).optional(),
  })
  .refine((v) => v.status !== undefined || v.diagnosticNotes !== undefined, {
    message: "status or diagnosticNotes is required",
  });
export type RepairStatusUpdateInput = z.infer<typeof repairStatusUpdateSchema>;

export const addRepairItemSchema = z.object({ itemId: uuidSchema, quantity: qtySchema.max(99) });
export type AddRepairItemInput = z.infer<typeof addRepairItemSchema>;

export const addAttachmentSchema = z.object({
  stage: attachmentStageSchema,
  objectKey: z.string().regex(/^repairs\/[A-Za-z0-9._-]+$/, "Invalid repairs/ object key"),
  caption: nullableTrimmed.pipe(z.string().max(200).nullable()).optional(),
});
export type AddAttachmentInput = z.infer<typeof addAttachmentSchema>;

export const addTechAttachmentSchema = addAttachmentSchema.extend({
  stage: z.enum(["DIAGNOSTIC", "AFTER_REPAIR"]),
});
export type AddTechAttachmentInput = z.infer<typeof addTechAttachmentSchema>;

/** Allow-listed public output. Never includes techToken, passcode, costPriceSen. */
export const publicRepairSchema = z.object({
  ticketNumber: z.string(),
  outletName: z.string(),
  outletPhone: z.string().nullable(),
  createdAt: z.iso.datetime(),
  deviceLabel: z.string(),
  status: repairStatusSchema,
  /** Ticket number of the repair this one reworks under warranty (the customer's own earlier receipt). */
  reworkOfTicketNumber: z.string().nullable(),
  diagnosticNotes: z.string().nullable(),
  estimatedCostSen: senSchema,
  finalTotalSen: senSchema,
  items: z.array(
    z.object({
      description: z.string(),
      itemType: z.enum(REPAIR_LINE_TYPES),
      quantity: qtySchema,
      unitPriceSen: senSchema,
      lineTotalSen: senSchema,
    }),
  ),
  attachments: z.array(
    z.object({
      stage: attachmentStageSchema,
      objectKey: z.string(),
      url: z.string(),
      caption: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  statusLogs: z.array(
    z.object({
      fromStatus: repairStatusSchema.nullable(),
      toStatus: repairStatusSchema,
      note: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  shopInfo: z.object({
    shopName: z.string(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
});
export type PublicRepair = z.infer<typeof publicRepairSchema>;

export const customerLookupQuerySchema = z.object({ phone: myPhoneSchema });
export type CustomerLookupQuery = z.infer<typeof customerLookupQuerySchema>;

export const customerSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  notes: z.string().nullable(),
});
export type CustomerDto = z.infer<typeof customerSchema>;

/** A ticket as shown in a customer's history; across all outlets, so no money or tokens. */
export const customerTicketSummarySchema = z.object({
  id: uuidSchema,
  ticketNumber: z.string(),
  outletId: uuidSchema,
  outletName: z.string(),
  deviceLabel: z.string(),
  status: repairStatusSchema,
  createdAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.nullable(),
});
export type CustomerTicketSummary = z.infer<typeof customerTicketSummarySchema>;

export const reworkEligibilitySchema = z.object({
  ticketId: uuidSchema,
  ticketNumber: z.string(),
  completedAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
});
export type ReworkEligibility = z.infer<typeof reworkEligibilitySchema>;

/** A device derived from the customer's tickets and serialized purchases. */
export const knownDeviceSchema = z.object({
  /** IMEI when present, else `model:<modelId>`, else `label:<deviceLabel>`. */
  key: z.string(),
  /** PURCHASE wins when a ticket and a sale share the IMEI. */
  source: z.enum(KNOWN_DEVICE_SOURCES),
  categoryId: uuidSchema.nullable(),
  brandId: uuidSchema.nullable(),
  modelId: uuidSchema.nullable(),
  deviceLabel: z.string(),
  imeiOrSerial: z.string().nullable(),
  /** Latest ticket createdAt or sale date. */
  lastSeenAt: isoDateTimeSchema,
  purchasedAt: isoDateTimeSchema.nullable(),
  lastTicket: customerTicketSummarySchema.nullable(),
  /** Set when the latest COMPLETED ticket for this device is inside the warranty window right now. */
  rework: reworkEligibilitySchema.nullable(),
});
export type KnownDevice = z.infer<typeof knownDeviceSchema>;

export const customerStatsSchema = z.object({
  /** Tickets plus completed sales that did not settle a ticket. */
  visits: z.number().int(),
  /** Completed sales plus deposits taken on tickets those sales settled. */
  totalSpentSen: senSchema,
});
export type CustomerStats = z.infer<typeof customerStatsSchema>;

export const customerLookupResultSchema = z.object({
  customer: customerSchema.nullable(),
  /** Newest first, at most 8. */
  devices: z.array(knownDeviceSchema),
  /** Status in OPEN_REPAIR_STATUSES or READY, newest first. */
  openTickets: z.array(customerTicketSummarySchema),
  /** Latest 5 tickets not in openTickets. */
  history: z.array(customerTicketSummarySchema),
  stats: customerStatsSchema,
});
export type CustomerLookupResult = z.infer<typeof customerLookupResultSchema>;

export const ticketRefSchema = z.object({ id: uuidSchema, ticketNumber: z.string() });
export type TicketRef = z.infer<typeof ticketRefSchema>;

export const repairListItemSchema = z.object({
  id: uuidSchema,
  ticketNumber: z.string(),
  outletId: uuidSchema,
  outletName: z.string(),
  customerId: uuidSchema,
  customerName: z.string(),
  customerPhone: z.string(),
  deviceLabel: z.string(),
  imeiOrSerial: z.string().nullable(),
  status: repairStatusSchema,
  estimatedCostSen: senSchema,
  finalTotalSen: senSchema,
  depositPaidSen: senSchema,
  trackingToken: z.string(),
  techToken: z.string(),
  reworkOf: ticketRefSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RepairListItem = z.infer<typeof repairListItemSchema>;
export const repairsPageSchema = paginatedSchema(repairListItemSchema);
export type RepairsPage = z.infer<typeof repairsPageSchema>;

/** Staff-facing detail (counter). Includes passcode/tokens/signature; never exposed publicly. */
export const repairDetailSchema = repairListItemSchema.extend({
  brandId: uuidSchema.nullable(),
  modelId: uuidSchema.nullable(),
  passcode: z.string().nullable(),
  reportedIssue: z.string(),
  issues: z.array(ticketIssueSchema),
  diagnosticNotes: z.string().nullable(),
  assignedTechId: uuidSchema.nullable(),
  intakeById: uuidSchema,
  customerSignature: z.string().nullable(),
  signedAt: z.iso.datetime(),
  tncSnapshot: z.string(),
  saleId: uuidSchema.nullable(),
  clientMutationId: z.string().nullable(),
  items: z.array(
    z.object({
      id: uuidSchema,
      itemId: uuidSchema,
      description: z.string(),
      itemType: z.enum(REPAIR_LINE_TYPES),
      quantity: qtySchema,
      unitPriceSen: senSchema,
      lineTotalSen: senSchema,
    }),
  ),
  attachments: z.array(
    z.object({
      id: uuidSchema,
      stage: attachmentStageSchema,
      objectKey: z.string(),
      url: z.string(),
      caption: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  statusLogs: z.array(
    z.object({
      id: uuidSchema,
      fromStatus: repairStatusSchema.nullable(),
      toStatus: repairStatusSchema,
      note: z.string().nullable(),
      changedById: uuidSchema.nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type RepairDetail = z.infer<typeof repairDetailSchema>;

/** Counter-facing technician picker entry (intake Tech step, WhatsApp handoff). */
export const counterTechnicianSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  role: z.enum(USER_ROLES),
  phone: z.string().nullable(),
});
export type CounterTechnicianDto = z.infer<typeof counterTechnicianSchema>;
