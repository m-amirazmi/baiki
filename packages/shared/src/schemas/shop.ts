import { z } from "zod/v4";
import { CURRENCIES } from "../enums";
import { nullableTrimmed, uuidSchema } from "./common";

export const repairWarrantyDaysSchema = z.number().int().min(0).max(365);

export const shopSettingsSchema = z.object({
  id: uuidSchema,
  shopName: z.string(),
  ssmNumber: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  receiptHeader: z.string().nullable(),
  receiptFooter: z.string().nullable(),
  tncContent: z.string(),
  currency: z.enum(CURRENCIES),
  /** 0 disables warranty rework. */
  repairWarrantyDays: repairWarrantyDaysSchema,
  updatedAt: z.iso.datetime(),
});
export type ShopSettings = z.infer<typeof shopSettingsSchema>;

export const updateShopSettingsSchema = z
  .object({
    shopName: z.string().min(1),
    ssmNumber: nullableTrimmed,
    phone: nullableTrimmed,
    email: nullableTrimmed,
    receiptHeader: nullableTrimmed,
    receiptFooter: nullableTrimmed,
    tncContent: z.string().min(1),
    repairWarrantyDays: repairWarrantyDaysSchema,
  })
  .partial();
export type UpdateShopSettingsInput = z.infer<typeof updateShopSettingsSchema>;

export const outletSchema = z.object({
  id: uuidSchema,
  code: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type OutletDto = z.infer<typeof outletSchema>;

export const createOutletSchema = z.object({
  code: z.string().regex(/^[A-Z]{2,5}(-[A-Z]{2,5})?$/, "Invalid outlet code"),
  name: z.string().trim().min(1),
  address: nullableTrimmed.optional(),
  phone: nullableTrimmed.optional(),
});
export type CreateOutletInput = z.infer<typeof createOutletSchema>;

export const updateOutletSchema = createOutletSchema.partial().extend({ isActive: z.boolean().optional() });
export type UpdateOutletInput = z.infer<typeof updateOutletSchema>;
