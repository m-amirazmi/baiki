import { z } from "zod/v4";
import { ITEM_TYPES } from "../enums";
import { counterStaffSchema, pinUnlockSchema } from "./auth";
import { senSchema, uuidSchema } from "./common";
import { REPAIR_TOKEN_REGEX, repairDetailSchema, repairStatusSchema } from "./repair";
import { presignUploadSchema } from "./storage";

export const techTokenParamsSchema = z.object({ techToken: z.string().regex(REPAIR_TOKEN_REGEX) });
export const techLineParamsSchema = z.object({ techToken: z.string().regex(REPAIR_TOKEN_REGEX), lineId: uuidSchema });
export const techUnlockSchema = pinUnlockSchema;

/** Technician workbench view. Excludes customer name/phone, signature, T&C, tokens, saleId, cost price. */
export const techTicketSchema = z.object({
  id: uuidSchema,
  ticketNumber: z.string(),
  outletId: uuidSchema,
  outletName: z.string(),
  deviceLabel: z.string(),
  imeiOrSerial: z.string().nullable(),
  passcode: z.string().nullable(),
  reportedIssue: z.string(),
  issues: z.array(z.object({ slug: z.string(), name: z.string() })),
  diagnosticNotes: z.string().nullable(),
  status: repairStatusSchema,
  estimatedCostSen: senSchema,
  finalTotalSen: senSchema,
  depositPaidSen: senSchema,
  assignedTechId: uuidSchema.nullable(),
  editable: z.boolean(),
  allowedTransitions: z.array(repairStatusSchema),
  items: repairDetailSchema.shape.items,
  attachments: repairDetailSchema.shape.attachments,
  statusLogs: z.array(
    z.object({
      fromStatus: repairStatusSchema.nullable(),
      toStatus: repairStatusSchema,
      note: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type TechTicket = z.infer<typeof techTicketSchema>;

export const techUnlockResponseSchema = z.object({
  ticket: techTicketSchema,
  staff: counterStaffSchema,
  expiresAt: z.iso.datetime(),
});
export type TechUnlockResponse = z.infer<typeof techUnlockResponseSchema>;

export const techCatalogQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  itemType: z.enum(ITEM_TYPES).extract(["PART", "SERVICE"]).optional(),
});
export type TechCatalogQuery = z.infer<typeof techCatalogQuerySchema>;

export const techCatalogItemSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  name: z.string(),
  itemType: z.enum(ITEM_TYPES),
  sellingPriceSen: senSchema,
  trackStock: z.boolean(),
  quantityAtOutlet: z.number().int().nullable(),
});
export const techCatalogResultSchema = z.object({ items: z.array(techCatalogItemSchema) });
export type TechCatalogResult = z.infer<typeof techCatalogResultSchema>;

export const techPresignSchema = presignUploadSchema.omit({ folder: true });
