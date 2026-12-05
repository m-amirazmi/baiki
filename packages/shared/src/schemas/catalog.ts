import { z } from "zod/v4";
import { ITEM_TYPES, SERIALIZED_STATUSES, STOCK_MOVEMENT_TYPES } from "../enums";
import {
  nullableTrimmed,
  paginatedSchema,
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
/** `costPriceSen` is null for counter callers: cost price is backoffice-only. */
export const inventoryItemSchema = catalogItemSchema.extend({
  costPriceSen: senSchema.nullable(),
  stock: z.array(itemStockLevelSchema),
});
export type InventoryItemDto = z.infer<typeof inventoryItemSchema>;

const catalogItemBase = z.object({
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

export const imeiSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{5,32}$/, "IMEI/serial must be 5-32 chars of A-Z, 0-9 or -");

const isUnique = (list: readonly string[]) => new Set(list).size === list.length;

export const stockInSchema = z
  .object({
    outletId: uuidSchema,
    itemId: uuidSchema,
    quantity: qtySchema,
    imeis: z.array(imeiSchema).optional(),
    reason: nullableTrimmed.optional(),
  })
  .refine((v) => !v.imeis || isUnique(v.imeis), {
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
    reason: nullableTrimmed.optional(),
  })
  .refine((v) => v.fromOutletId !== v.toOutletId, {
    path: ["toOutletId"],
    message: "Source and destination outlets must differ",
  })
  .refine((v) => !v.serializedUnitIds || isUnique(v.serializedUnitIds), {
    path: ["serializedUnitIds"],
    message: "Duplicate serialized unit ids",
  })
  .refine((v) => !v.serializedUnitIds || v.serializedUnitIds.length === v.quantity, {
    path: ["serializedUnitIds"],
    message: "Serialized unit count must equal quantity",
  });
export type TransferInput = z.infer<typeof transferSchema>;

export const adjustSchema = z
  .object({
    outletId: uuidSchema,
    itemId: uuidSchema,
    quantityDelta: signedQtySchema,
    reason: z.string().trim().min(3).max(500),
    managerPin: pinSchema,
    allowNegative: z.boolean().optional(),
    imeis: z.array(imeiSchema).optional(),
    serializedUnitIds: z.array(uuidSchema).optional(),
  })
  .refine((v) => !(v.imeis && v.serializedUnitIds), {
    path: ["imeis"],
    message: "Provide either imeis or serializedUnitIds, not both",
  })
  .refine((v) => !v.imeis || v.quantityDelta > 0, {
    path: ["imeis"],
    message: "imeis are only allowed when quantityDelta is positive",
  })
  .refine((v) => !v.imeis || isUnique(v.imeis), { path: ["imeis"], message: "Duplicate IMEI/serial values" })
  .refine((v) => !v.serializedUnitIds || isUnique(v.serializedUnitIds), {
    path: ["serializedUnitIds"],
    message: "Duplicate serialized unit ids",
  })
  .refine((v) => !v.imeis || v.imeis.length === Math.abs(v.quantityDelta), {
    path: ["imeis"],
    message: "IMEI count must equal quantity",
  })
  .refine((v) => !v.serializedUnitIds || v.serializedUnitIds.length === Math.abs(v.quantityDelta), {
    path: ["serializedUnitIds"],
    message: "Serialized unit count must equal quantity",
  });
export type AdjustInput = z.infer<typeof adjustSchema>;

export const movementTypeSchema = z.enum(STOCK_MOVEMENT_TYPES);

export const movementsQuerySchema = paginationQuerySchema.extend({
  outletId: uuidSchema.optional(),
  itemId: uuidSchema.optional(),
  movementType: movementTypeSchema.optional(),
  referenceType: z.string().trim().min(1).optional(),
  referenceId: uuidSchema.optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;

export const stockMatrixQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
  itemType: z.enum(["RETAIL", "PART"]).optional(),
  itemId: uuidSchema.optional(),
  lowStockOnly: z.stringbool().optional(),
});
export type StockMatrixQuery = z.infer<typeof stockMatrixQuerySchema>;

export const serializedUnitSchema = z.object({
  id: uuidSchema,
  itemId: uuidSchema,
  outletId: uuidSchema,
  imeiOrSerial: z.string(),
  status: z.enum(SERIALIZED_STATUSES),
  saleItemId: uuidSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type SerializedUnitDto = z.infer<typeof serializedUnitSchema>;

export const stockMovementSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  itemId: uuidSchema,
  movementType: movementTypeSchema,
  quantityDelta: z.number().int(),
  balanceAfter: z.number().int(),
  referenceType: z.string().nullable(),
  referenceId: uuidSchema.nullable(),
  reason: z.string().nullable(),
  performedById: uuidSchema,
  approvedById: uuidSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type StockMovementDto = z.infer<typeof stockMovementSchema>;

export const stockMovementListItemSchema = stockMovementSchema.extend({
  outletCode: z.string(),
  itemSku: z.string(),
  itemName: z.string(),
  performedByName: z.string(),
  approvedByName: z.string().nullable(),
});
export type StockMovementListItem = z.infer<typeof stockMovementListItemSchema>;

export const movementsPageSchema = paginatedSchema(stockMovementListItemSchema);
export type MovementsPage = z.infer<typeof movementsPageSchema>;

export const stockInResultSchema = z.object({
  movement: stockMovementSchema,
  serializedUnits: z.array(serializedUnitSchema),
});
export type StockInResult = z.infer<typeof stockInResultSchema>;

export const transferResultSchema = z.object({
  transferId: uuidSchema,
  out: stockMovementSchema,
  in: stockMovementSchema,
  serializedUnitIds: z.array(uuidSchema),
});
export type TransferResult = z.infer<typeof transferResultSchema>;

export const adjustResultSchema = stockInResultSchema;
export type AdjustResult = StockInResult;

export const stockMatrixSchema = z.object({
  outlets: z.array(z.object({ id: uuidSchema, code: z.string(), name: z.string() })),
  rows: z.array(
    z.object({
      itemId: uuidSchema,
      sku: z.string(),
      name: z.string(),
      itemType: itemTypeSchema,
      isSerialized: z.boolean(),
      lowStockThreshold: z.number().int(),
      levels: z.array(z.object({ outletId: uuidSchema, quantity: z.number().int() })),
      total: z.number().int(),
    }),
  ),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type StockMatrix = z.infer<typeof stockMatrixSchema>;

/** Counter POS catalog row: no cost price; quantity is the terminal outlet's balance (null when stock is not tracked). */
export const counterCatalogItemSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  barcode: z.string().nullable(),
  name: z.string(),
  itemType: z.enum(["RETAIL", "SERVICE"]),
  categoryId: uuidSchema.nullable(),
  brandId: uuidSchema.nullable(),
  modelId: uuidSchema.nullable(),
  sellingPriceSen: senSchema,
  isSerialized: z.boolean(),
  trackStock: z.boolean(),
  lowStockThreshold: z.number().int().min(0),
  imageKey: z.string().nullable(),
  quantity: z.number().int().nullable(),
  updatedAt: z.iso.datetime(),
});
export type CounterCatalogItem = z.infer<typeof counterCatalogItemSchema>;

export const counterCatalogSchema = z.object({
  outletId: uuidSchema,
  syncedAt: z.iso.datetime(),
  items: z.array(counterCatalogItemSchema),
});
export type CounterCatalog = z.infer<typeof counterCatalogSchema>;

export const serializedUnitsQuerySchema = z
  .object({
    itemId: uuidSchema.optional(),
    imei: z.string().trim().min(4).max(32).optional(),
  })
  .refine((v) => v.itemId !== undefined || v.imei !== undefined, {
    path: ["itemId"],
    message: "Provide itemId or imei",
  });
export type SerializedUnitsQuery = z.infer<typeof serializedUnitsQuerySchema>;

/** Admin unit picker for transfers and adjustments: units at one outlet for one item. */
export const adminUnitsQuerySchema = z.object({
  outletId: uuidSchema,
  itemId: uuidSchema,
  status: z.enum(SERIALIZED_STATUSES).default("IN_STOCK"),
});
export type AdminUnitsQuery = z.infer<typeof adminUnitsQuerySchema>;
