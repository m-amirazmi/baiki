import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { outlets } from "./shop";
import { brands, categories, models } from "./taxonomy";

export const catalogItemTypeEnum = pgEnum("catalog_item_type", ["RETAIL", "PART", "SERVICE"]);

export const catalogStatusEnum = pgEnum("catalog_status", ["ACTIVE", "INACTIVE"]);

export const serializedStatusEnum = pgEnum("serialized_status", [
  "IN_STOCK",
  "RESERVED",
  "SOLD",
  "DEFECTIVE",
]);

export const stockMovementTypeEnum = pgEnum("stock_movement_type", [
  "STOCK_IN",
  "SALE",
  "REPAIR_PART",
  "TRANSFER",
  "ADJUSTMENT",
]);

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: text("sku").notNull().unique(),
    barcode: text("barcode").unique(),
    name: text("name").notNull(),
    description: text("description"),
    type: catalogItemTypeEnum("type").notNull().default("RETAIL"),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    brandId: uuid("brand_id").references(() => brands.id, {
      onDelete: "set null",
    }),
    modelId: uuid("model_id").references(() => models.id, {
      onDelete: "set null",
    }),
    costPrice: numeric("cost_price", { precision: 10, scale: 2 }).notNull().default("0.00"),
    sellingPrice: numeric("selling_price", { precision: 10, scale: 2 }).notNull().default("0.00"),
    trackStock: boolean("track_stock").notNull().default(true),
    isSerialized: boolean("is_serialized").notNull().default(false),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    imageKey: text("image_key"),
    status: catalogStatusEnum("status").notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("catalog_items_type_idx").on(table.type),
    index("catalog_items_model_id_idx").on(table.modelId),
    index("catalog_items_status_idx").on(table.status),
  ],
);

export const outletStock = pgTable(
  "outlet_stock",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("outlet_stock_outlet_item_uidx").on(table.outletId, table.catalogItemId),
    index("outlet_stock_catalog_item_id_idx").on(table.catalogItemId),
  ],
);

export const serializedUnits = pgTable(
  "serialized_units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "restrict" }),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    imeiOrSerial: text("imei_or_serial").notNull().unique(),
    status: serializedStatusEnum("status").notNull().default("IN_STOCK"),
    costPrice: numeric("cost_price", { precision: 10, scale: 2 }),
    saleItemId: uuid("sale_item_id"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("serialized_units_outlet_status_idx").on(table.outletId, table.status),
    index("serialized_units_catalog_item_id_idx").on(table.catalogItemId),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "restrict" }),
    type: stockMovementTypeEnum("type").notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    referenceType: text("reference_type"),
    referenceId: uuid("reference_id"),
    transferPeerOutletId: uuid("transfer_peer_outlet_id").references(() => outlets.id, {
      onDelete: "set null",
    }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    approvedByStaffId: uuid("approved_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("stock_movements_outlet_item_idx").on(table.outletId, table.catalogItemId),
    index("stock_movements_created_at_idx").on(table.createdAt),
  ],
);
