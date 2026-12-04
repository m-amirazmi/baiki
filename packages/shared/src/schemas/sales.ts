import { z } from "zod/v4";
import { PAYMENT_METHODS, SALE_STATUSES } from "../enums";
import {
  clientMutationIdSchema,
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
    quantity: qtySchema,
    serializedUnitId: uuidSchema.optional(),
  }),
  z.object({ lineType: z.literal("SERVICE"), itemId: uuidSchema, quantity: qtySchema }),
  z.object({ lineType: z.literal("REPAIR_TICKET"), repairTicketId: uuidSchema }),
]);
export type CheckoutLine = z.infer<typeof checkoutLineSchema>;

export const checkoutSchema = z
  .object({
    clientMutationId: clientMutationIdSchema.optional(),
    customerId: uuidSchema.optional(),
    lines: z.array(checkoutLineSchema).min(1),
    discountAmountSen: senSchema.default(0),
    managerPin: pinSchema.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    amountTenderedSen: senSchema,
  })
  .refine((v) => v.discountAmountSen === 0 || v.managerPin !== undefined, {
    path: ["managerPin"],
    message: "Manager PIN is required when a discount is applied",
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(3),
  managerPin: pinSchema,
});
export type VoidSaleInput = z.infer<typeof voidSaleSchema>;

export const salesListQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  status: z.enum(SALE_STATUSES).optional(),
  search: z.string().trim().min(1).optional(),
});
export type SalesListQuery = z.infer<typeof salesListQuerySchema>;
