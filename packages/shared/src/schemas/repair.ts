import { z } from "zod/v4";
import { ATTACHMENT_STAGES, REPAIR_LINE_TYPES, REPAIR_STATUSES } from "../enums";
import {
  clientMutationIdSchema,
  isoDateTimeSchema,
  myPhoneSchema,
  nullableTrimmed,
  paginationQuerySchema,
  qtySchema,
  senSchema,
  uuidSchema,
} from "./common";

export const repairStatusSchema = z.enum(REPAIR_STATUSES);
export const attachmentStageSchema = z.enum(ATTACHMENT_STAGES);

/** ~200KB of base64 data URL. */
const SIGNATURE_MAX_CHARS = 270_000;

export const createRepairSchema = z.object({
  clientMutationId: clientMutationIdSchema.optional(),
  customer: z.object({
    name: z.string().trim().min(1),
    phone: myPhoneSchema,
  }),
  brandId: uuidSchema.nullable().optional(),
  modelId: uuidSchema.nullable().optional(),
  deviceLabel: z.string().trim().min(1),
  imeiOrSerial: nullableTrimmed.optional(),
  passcode: nullableTrimmed.optional(),
  reportedIssue: z.string().trim().min(1),
  estimatedCostSen: senSchema.default(0),
  depositPaidSen: senSchema.default(0),
  customerSignature: z
    .string()
    .regex(/^data:image\/png;base64,/, "Signature must be a PNG data URL")
    .max(SIGNATURE_MAX_CHARS),
  signedAt: isoDateTimeSchema,
  intakePhotoKeys: z.array(z.string().min(1)).optional(),
});
export type CreateRepairInput = z.infer<typeof createRepairSchema>;

export const repairListQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  status: repairStatusSchema.optional(),
  search: z.string().trim().min(1).optional(),
});
export type RepairListQuery = z.infer<typeof repairListQuerySchema>;

export const repairStatusUpdateSchema = z.object({
  status: repairStatusSchema,
  note: nullableTrimmed.optional(),
  diagnosticNotes: nullableTrimmed.optional(),
});
export type RepairStatusUpdateInput = z.infer<typeof repairStatusUpdateSchema>;

export const addRepairItemSchema = z.object({ itemId: uuidSchema, quantity: qtySchema });
export type AddRepairItemInput = z.infer<typeof addRepairItemSchema>;

export const addAttachmentSchema = z.object({
  stage: attachmentStageSchema,
  objectKey: z.string().min(1),
  caption: nullableTrimmed.optional(),
});
export type AddAttachmentInput = z.infer<typeof addAttachmentSchema>;

/** Allow-listed public output. Never includes techToken, passcode, costPriceSen. */
export const publicRepairSchema = z.object({
  ticketNumber: z.string(),
  outletName: z.string(),
  deviceLabel: z.string(),
  status: repairStatusSchema,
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
