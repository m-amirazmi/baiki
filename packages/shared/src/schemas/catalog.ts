import { z } from "zod/v4";
import { ITEM_TYPES } from "../enums";
import {
  nullableTrimmed,
  paginationQuerySchema,
  pinSchema,
  qtySchema,
  senSchema,
  signedQtySchema,
  uuidSchema,
} from "./common";

export const itemTypeSchema = z.enum(ITEM_TYPES);

export const catalogItemSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  barcode: z.string().nullable(),
  name: z.string(),
  itemType: itemTypeSchema,
  categoryId: uuidSchema.nullable(),
  brandId: uuidSchema.nullable(),
  modelId: uuidSchema.nullable(),
  costPriceSen: senSchema,
  sellingPriceSen: senSchema,
  isSerialized: z.boolean(),
  trackStock: z.boolean(),
  lowStockThreshold: z.number().int().min(0),
  imageKey: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CatalogItemDto = z.infer<typeof catalogItemSchema>;

export const itemStockLevelSchema = z.object({
  outletId: uuidSchema,
  outletCode: z.string(),
  outletName: z.string(),
  quantity: z.number().int(),
});
export type ItemStockLevel = z.infer<typeof itemStockLevelSchema>;

/** Catalog item plus live per-outlet stock (empty when the item does not track stock). */
export const inventoryItemSchema = catalogItemSchema.extend({ stock: z.array(itemStockLevelSchema) });
export type InventoryItemDto = z.infer<typeof inventoryItemSchema>;

const catalogItemBase =z.object({
  sku: z.string().trim().min(1),
  barcode: nullableTrimmed.optional(),
  name: z.string().trim().min(1),
  itemType: itemTypeSchema,
  categoryId: uuidSchema.nullable().optional(),
  brandId: uuidSchema.nullable().optional(),
  modelId: uuidSchema.nullable().optional(),
  costPriceSen: senSchema.default(0),
  sellingPriceSen: senSchema.default(0),
  isSerialized: z.boolean().default(false),
  trackStock: z.boolean().default(true),
  lowStockThreshold: z.number().int().min(0).default(3),
  imageKey: nullableTrimmed.optional(),
  isActive: z.boolean().default(true),
});

export const createCatalogItemSchema = catalogItemBase
  .refine((v) => v.itemType !== "SERVICE" || (!v.trackStock && !v.isSerialized), {
    path: ["itemType"],
    message: "SERVICE items cannot track stock or be serialized",
  })
  .refine((v) => !v.isSerialized || v.trackStock, {
    path: ["isSerialized"],
    message: "Serialized items must track stock",
  });
export type CreateCatalogItemInput = z.infer<typeof createCatalogItemSchema>;

export const updateCatalogItemSchema = z.object({
  sku: z.string().trim().min(1).optional(),
  barcode: nullableTrimmed.optional(),
  name: z.string().trim().min(1).optional(),
  itemType: itemTypeSchema.optional(),
  categoryId: uuidSchema.nullable().optional(),
  brandId: uuidSchema.nullable().optional(),
  modelId: uuidSchema.nullable().optional(),
  costPriceSen: senSchema.optional(),
  sellingPriceSen: senSchema.optional(),
  isSerialized: z.boolean().optional(),
  trackStock: z.boolean().optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  imageKey: nullableTrimmed.optional(),
  isActive: z.boolean().optional(),
});
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;

export const inventoryItemsQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  barcode: z.string().trim().min(1).optional(),
  itemType: itemTypeSchema.optional(),
  outletId: uuidSchema.optional(),
});
export type InventoryItemsQuery = z.infer<typeof inventoryItemsQuerySchema>;

const imeiSchema = z.string().trim().min(5).max(32);

export const stockInSchema = z
  .object({
    outletId: uuidSchema,
    itemId: uuidSchema,
    quantity: qtySchema,
    imeis: z.array(imeiSchema).optional(),
    reason: nullableTrimmed.optional(),
  })
  .refine((v) => !v.imeis || new Set(v.imeis).size === v.imeis.length, {
    path: ["imeis"],
    message: "Duplicate IMEI/serial values",
  })
  .refine((v) => !v.imeis || v.imeis.length === v.quantity, {
    path: ["imeis"],
    message: "IMEI count must equal quantity",
  });
export type StockInInput = z.infer<typeof stockInSchema>;

export const transferSchema = z
  .object({
    fromOutletId: uuidSchema,
    toOutletId: uuidSchema,
    itemId: uuidSchema,
    quantity: qtySchema,
    serializedUnitIds: z.array(uuidSchema).optional(),
  })
  .refine((v) => v.fromOutletId !== v.toOutletId, {
    path: ["toOutletId"],
    message: "Source and destination outlets must differ",
  });
export type TransferInput = z.infer<typeof transferSchema>;

export const adjustSchema = z.object({
  outletId: uuidSchema,
  itemId: uuidSchema,
  quantityDelta: signedQtySchema,
  reason: z.string().trim().min(3),
  managerPin: pinSchema,
  allowNegative: z.boolean().optional(),
});
export type AdjustInput = z.infer<typeof adjustSchema>;

export const movementsQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  itemId: uuidSchema.optional(),
});
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;
