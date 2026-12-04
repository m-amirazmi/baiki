import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { PAYMENT_METHODS, SALE_LINE_TYPES, SALE_STATUSES } from "@baiki/shared";
import { createdAt, id, sen } from "./_columns";
import { users } from "./auth";
import { catalogItems, serializedUnits } from "./catalog";
import { customers, repairTickets } from "./repair";
import { outlets } from "./shop";

export const paymentMethodEnum = pgEnum("payment_method", PAYMENT_METHODS);
export const saleStatusEnum = pgEnum("sale_status", SALE_STATUSES);
export const saleLineTypeEnum = pgEnum("sale_line_type", SALE_LINE_TYPES);

export const sales = pgTable(
  "sales",
  {
    id: id(),
    receiptNumber: text("receipt_number").notNull().unique(),
    clientMutationId: text("client_mutation_id").unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id),
    customerId: uuid("customer_id").references(() => customers.id),
    subtotalSen: sen("subtotal_sen"),
    discountAmountSen: sen("discount_amount_sen"),
    discountApprovedById: uuid("discount_approved_by_id").references(() => users.id),
    totalAmountSen: sen("total_amount_sen"),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    amountTenderedSen: sen("amount_tendered_sen"),
    changeGivenSen: sen("change_given_sen"),
    status: saleStatusEnum("status").notNull().default("COMPLETED"),
    voidReason: text("void_reason"),
    voidApprovedById: uuid("void_approved_by_id").references(() => users.id),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    cashierId: uuid("cashier_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "sales_discount_range",
      sql`${t.discountAmountSen} >= 0 AND ${t.discountAmountSen} <= ${t.subtotalSen}`,
    ),
    check("sales_total_match", sql`${t.totalAmountSen} = ${t.subtotalSen} - ${t.discountAmountSen}`),
    check(
      "sales_change_match",
      sql`${t.changeGivenSen} = ${t.amountTenderedSen} - ${t.totalAmountSen} AND ${t.changeGivenSen} >= 0`,
    ),
    check("sales_void_consistent", sql`(${t.status} = 'VOIDED') = (${t.voidedAt} IS NOT NULL)`),
    index("sales_outlet_created_idx").on(t.outletId, t.createdAt),
    index("sales_status_created_idx").on(t.status, t.createdAt),
    index("sales_customer_idx").on(t.customerId),
    index("sales_cashier_idx").on(t.cashierId),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: id(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id),
    lineType: saleLineTypeEnum("line_type").notNull(),
    itemId: uuid("item_id").references(() => catalogItems.id),
    repairTicketId: uuid("repair_ticket_id").references(() => repairTickets.id),
    serializedUnitId: uuid("serialized_unit_id").references(() => serializedUnits.id),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceSen: integer("unit_price_sen").notNull(),
    lineTotalSen: integer("line_total_sen").notNull(),
  },
  (t) => [
    check("sale_items_qty_pos", sql`${t.quantity} > 0`),
    check("sale_items_total_match", sql`${t.lineTotalSen} = ${t.quantity} * ${t.unitPriceSen}`),
    check(
      "sale_items_ticket_line_match",
      sql`(${t.lineType} = 'REPAIR_TICKET') = (${t.repairTicketId} IS NOT NULL)`,
    ),
    check("sale_items_item_required", sql`${t.lineType} = 'REPAIR_TICKET' OR ${t.itemId} IS NOT NULL`),
    check("sale_items_serial_qty_one", sql`${t.serializedUnitId} IS NULL OR ${t.quantity} = 1`),
    index("sale_items_sale_idx").on(t.saleId),
    index("sale_items_repair_ticket_idx").on(t.repairTicketId),
    index("sale_items_serialized_unit_idx").on(t.serializedUnitId),
    index("sale_items_item_idx").on(t.itemId),
  ],
);
