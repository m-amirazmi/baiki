import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  ITEM_TYPES,
  SERIALIZED_STATUSES,
  STOCK_MOVEMENT_TYPES,
  type StockReferenceType,
} from "@baiki/shared";
import { createdAt, id, sen, updatedAt } from "./_columns";
import { users } from "./auth";
import { outlets } from "./shop";
import { brands, categories, models } from "./taxonomy";

export const itemTypeEnum = pgEnum("item_type", ITEM_TYPES);
export const serializedStatusEnum = pgEnum("serialized_status", SERIALIZED_STATUSES);
export const stockMovementTypeEnum = pgEnum("stock_movement_type", STOCK_MOVEMENT_TYPES);

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: id(),
    sku: text("sku").notNull().unique(),
    barcode: text("barcode").unique(),
    name: text("name").notNull(),
    itemType: itemTypeEnum("item_type").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    costPriceSen: sen("cost_price_sen"),
    sellingPriceSen: sen("selling_price_sen"),
    isSerialized: boolean("is_serialized").notNull().default(false),
    trackStock: boolean("track_stock").notNull().default(true),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(3),
    imageKey: text("image_key"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("catalog_items_prices_nonneg", sql`${t.costPriceSen} >= 0 AND ${t.sellingPriceSen} >= 0`),
    check(
      "catalog_items_service_untracked",
      sql`NOT (${t.itemType} = 'SERVICE' AND (${t.trackStock} OR ${t.isSerialized}))`,
    ),
    check("catalog_items_serialized_tracked", sql`NOT ${t.isSerialized} OR ${t.trackStock}`),
    index("catalog_items_type_active_idx").on(t.itemType, t.isActive),
    index("catalog_items_model_idx").on(t.modelId),
  ],
);

export const outletStock = pgTable(
  "outlet_stock",
  {
    id: id(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id),
    itemId: uuid("item_id")
      .notNull()
      .references(() => catalogItems.id),
    quantity: integer("quantity").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("outlet_stock_outlet_item_uidx").on(t.outletId, t.itemId),
    index("outlet_stock_item_idx").on(t.itemId),
  ],
);

export const serializedUnits = pgTable(
  "serialized_units",
  {
    id: id(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => catalogItems.id),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id),
    imeiOrSerial: text("imei_or_serial").notNull().unique(),
    status: serializedStatusEnum("status").notNull().default("IN_STOCK"),
    // Plain uuid (no FK) to avoid catalog <-> sales import cycle; modelled in relations.ts.
    saleItemId: uuid("sale_item_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("serialized_units_item_outlet_status_idx").on(t.itemId, t.outletId, t.status),
    index("serialized_units_sale_item_idx").on(t.saleItemId),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id),
    itemId: uuid("item_id")
      .notNull()
      .references(() => catalogItems.id),
    movementType: stockMovementTypeEnum("movement_type").notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    referenceType: text("reference_type").$type<StockReferenceType>(),
    referenceId: uuid("reference_id"),
    reason: text("reason"),
    performedById: uuid("performed_by_id")
      .notNull()
      .references(() => users.id),
    approvedById: uuid("approved_by_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("stock_movements_delta_nonzero", sql`${t.quantityDelta} <> 0`),
    index("stock_movements_outlet_item_created_idx").on(t.outletId, t.itemId, t.createdAt),
    index("stock_movements_reference_idx").on(t.referenceType, t.referenceId),
    index("stock_movements_created_idx").on(t.createdAt),
  ],
);

