import { z } from "zod/v4";
import { CURRENCIES, PAYMENT_METHODS, SALE_LINE_TYPES, SALE_STATUSES } from "../enums";
import {
  clientMutationIdSchema,
  isoDateTimeSchema,
  paginatedSchema,
  paginationQuerySchema,
  pinSchema,
  qtySchema,
  senSchema,
  uuidSchema,
} from "./common";

export const checkoutLineSchema = z.discriminatedUnion("lineType", [
  z.object({
    lineType: z.literal("RETAIL"),
    itemId: uuidSchema,
    quantity: qtySchema.max(999),
    serializedUnitId: uuidSchema.optional(),
  }),
  z.object({ lineType: z.literal("SERVICE"), itemId: uuidSchema, quantity: qtySchema.max(999) }),
  z.object({ lineType: z.literal("REPAIR_TICKET"), repairTicketId: uuidSchema }),
]);
export type CheckoutLine = z.infer<typeof checkoutLineSchema>;

/** 409 code when `expectedTotalSen` no longer matches the server-computed total (price changed while offline). */
export const PRICE_CHANGED = "PRICE_CHANGED";

export const checkoutSchema = z
  .object({
    clientMutationId: clientMutationIdSchema.optional(),
    customerId: uuidSchema.optional(),
    lines: z.array(checkoutLineSchema).min(1).max(50),
    discountAmountSen: senSchema.default(0),
    managerPin: pinSchema.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    amountTenderedSen: senSchema,
    /** Total the cashier saw. A mismatch with the server total is rejected with 409 PRICE_CHANGED. */
    expectedTotalSen: senSchema.optional(),
  })
  .refine((v) => v.discountAmountSen === 0 || v.managerPin !== undefined, {
    path: ["managerPin"],
    message: "Manager PIN is required when a discount is applied",
  })
  .superRefine((v, ctx) => {
    const tickets = new Set<string>();
    const units = new Set<string>();
    v.lines.forEach((line, i) => {
      if (line.lineType === "REPAIR_TICKET") {
        if (tickets.has(line.repairTicketId)) {
          ctx.addIssue({ code: "custom", path: ["lines", i, "repairTicketId"], message: "Duplicate repair ticket" });
        }
        tickets.add(line.repairTicketId);
      } else if (line.lineType === "RETAIL" && line.serializedUnitId !== undefined) {
        if (line.quantity !== 1) {
          ctx.addIssue({ code: "custom", path: ["lines", i, "quantity"], message: "Serialized lines must have quantity 1" });
        }
        if (units.has(line.serializedUnitId)) {
          ctx.addIssue({ code: "custom", path: ["lines", i, "serializedUnitId"], message: "Duplicate serialized unit" });
        }
        units.add(line.serializedUnitId);
      }
    });
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  managerPin: pinSchema,
});
export type VoidSaleInput = z.infer<typeof voidSaleSchema>;

export const salesListQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  status: z.enum(SALE_STATUSES).optional(),
  search: z.string().trim().min(1).optional(),
  /** Half-open range on createdAt: [from, to). */
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});
export type SalesListQuery = z.infer<typeof salesListQuerySchema>;

export const saleLineSchema = z.object({
  id: uuidSchema,
  lineType: z.enum(SALE_LINE_TYPES),
  itemId: uuidSchema.nullable(),
  repairTicketId: uuidSchema.nullable(),
  ticketNumber: z.string().nullable(),
  serializedUnitId: uuidSchema.nullable(),
  imeiOrSerial: z.string().nullable(),
  description: z.string(),
  quantity: z.number().int(),
  unitPriceSen: z.number().int(),
  lineTotalSen: z.number().int(),
});
export type SaleLine = z.infer<typeof saleLineSchema>;

export const saleListItemSchema = z.object({
  id: uuidSchema,
  receiptNumber: z.string(),
  outletId: uuidSchema,
  outletCode: z.string(),
  outletName: z.string(),
  customer: z.object({ id: uuidSchema, name: z.string(), phone: z.string() }).nullable(),
  subtotalSen: z.number().int(),
  discountAmountSen: z.number().int(),
  totalAmountSen: z.number().int(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  status: z.enum(SALE_STATUSES),
  cashierId: uuidSchema,
  cashierName: z.string(),
  lineCount: z.number().int(),
  createdAt: z.iso.datetime(),
  voidedAt: z.iso.datetime().nullable(),
});
export type SaleListItem = z.infer<typeof saleListItemSchema>;

export const salesPageSchema = paginatedSchema(saleListItemSchema);
export type SalesPage = z.infer<typeof salesPageSchema>;

export const saleDetailSchema = saleListItemSchema.extend({
  clientMutationId: z.string().nullable(),
  amountTenderedSen: z.number().int(),
  changeGivenSen: z.number().int(),
  discountApprovedById: uuidSchema.nullable(),
  discountApprovedByName: z.string().nullable(),
  voidReason: z.string().nullable(),
  voidApprovedById: uuidSchema.nullable(),
  voidApprovedByName: z.string().nullable(),
  lines: z.array(saleLineSchema),
  outlet: z.object({
    code: z.string(),
    name: z.string(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  shop: z.object({
    shopName: z.string(),
    ssmNumber: z.string().nullable(),
    phone: z.string().nullable(),
    receiptHeader: z.string().nullable(),
    receiptFooter: z.string().nullable(),
    currency: z.enum(CURRENCIES),
  }),
});
export type SaleDetail = z.infer<typeof saleDetailSchema>;
