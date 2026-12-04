import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { catalogItems, serializedUnits } from "./catalog";
import { customers, repairTickets } from "./repair";
import { outlets } from "./shop";

export const paymentMethodEnum = pgEnum("payment_method", [
  "CASH",
  "QR_DUITNOW",
  "CARD",
  "ONLINE_TRANSFER",
  "SPLIT",
]);

export const saleStatusEnum = pgEnum("sale_status", ["COMPLETED", "VOIDED"]);

export const saleLineTypeEnum = pgEnum("sale_line_type", ["CATALOG_ITEM", "REPAIR_TICKET"]);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    receiptNumber: text("receipt_number").notNull().unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    discountApprovedByStaffId: uuid("discount_approved_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    taxAmount: numeric("tax_amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
    totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    amountTendered: numeric("amount_tendered", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    changeGiven: numeric("change_given", { precision: 10, scale: 2 }).notNull().default("0.00"),
    status: saleStatusEnum("status").notNull().default("COMPLETED"),
    voidReason: text("void_reason"),
    voidedByStaffId: uuid("voided_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sales_outlet_created_at_idx").on(table.outletId, table.createdAt),
    index("sales_customer_id_idx").on(table.customerId),
    index("sales_status_idx").on(table.status),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    lineType: saleLineTypeEnum("line_type").notNull().default("CATALOG_ITEM"),
    catalogItemId: uuid("catalog_item_id").references(() => catalogItems.id, {
      onDelete: "set null",
    }),
    serializedUnitId: uuid("serialized_unit_id").references(() => serializedUnits.id, {
      onDelete: "set null",
    }),
    repairTicketId: uuid("repair_ticket_id").references(() => repairTickets.id, {
      onDelete: "set null",
    }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sale_items_sale_id_idx").on(table.saleId),
    index("sale_items_repair_ticket_id_idx").on(table.repairTicketId),
  ],
);
