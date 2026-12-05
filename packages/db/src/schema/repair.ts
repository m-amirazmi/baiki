import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { ATTACHMENT_STAGES, REPAIR_LINE_TYPES, REPAIR_STATUSES } from "@baiki/shared";
import { createdAt, id, sen, updatedAt } from "./_columns";
import { users } from "./auth";
import { catalogItems } from "./catalog";
import { outlets } from "./shop";
import { brands, models } from "./taxonomy";

export const repairStatusEnum = pgEnum("repair_status", REPAIR_STATUSES);
export const repairLineTypeEnum = pgEnum("repair_line_type", REPAIR_LINE_TYPES);
export const attachmentStageEnum = pgEnum("attachment_stage", ATTACHMENT_STAGES);


export const customers = pgTable("customers", {
  id: id(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const repairTickets = pgTable(
  "repair_tickets",
  {
    id: id(),
    ticketNumber: text("ticket_number").notNull().unique(),
    clientMutationId: text("client_mutation_id").unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    deviceLabel: text("device_label").notNull(),
    imeiOrSerial: text("imei_or_serial"),
    passcode: text("passcode"),
    reportedIssue: text("reported_issue").notNull(),
    diagnosticNotes: text("diagnostic_notes"),
    status: repairStatusEnum("status").notNull().default("INTAKE"),
    estimatedCostSen: sen("estimated_cost_sen"),
    finalTotalSen: sen("final_total_sen"),
    depositPaidSen: sen("deposit_paid_sen"),
    trackingToken: text("tracking_token").notNull().unique(),
    techToken: text("tech_token").notNull().unique(),
    assignedTechId: uuid("assigned_tech_id").references(() => users.id),
    intakeById: uuid("intake_by_id")
      .notNull()
      .references(() => users.id),
    /** Optional PNG data URL; `signedAt` is when the customer accepted the T&C (with or without a signature). */
    customerSignature: text("customer_signature"),
    signedAt: timestamp("signed_at", { withTimezone: true }).notNull(),
    tncSnapshot: text("tnc_snapshot").notNull(),
    // Plain uuid (no FK) to avoid repair <-> sales import cycle; modelled in relations.ts.
    saleId: uuid("sale_id"),
    /** Warranty rework: the COMPLETED ticket (same customer, any outlet) this one redoes. */
    reworkOfTicketId: uuid("rework_of_ticket_id").references((): AnyPgColumn => repairTickets.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "repair_tickets_sen_nonneg",
      sql`${t.estimatedCostSen} >= 0 AND ${t.finalTotalSen} >= 0 AND ${t.depositPaidSen} >= 0`,
    ),
    index("repair_tickets_outlet_status_created_idx").on(t.outletId, t.status, t.createdAt),
    index("repair_tickets_customer_idx").on(t.customerId),
    index("repair_tickets_assigned_tech_idx").on(t.assignedTechId),
    index("repair_tickets_imei_idx").on(t.imeiOrSerial),
    index("repair_tickets_sale_idx").on(t.saleId),
    index("repair_tickets_rework_of_idx").on(t.reworkOfTicketId),
  ],
);

export const repairTicketItems = pgTable(
  "repair_ticket_items",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => repairTickets.id),
    itemId: uuid("item_id")
      .notNull()
      .references(() => catalogItems.id),
    description: text("description").notNull(),
    itemType: repairLineTypeEnum("item_type").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceSen: integer("unit_price_sen").notNull(),
    lineTotalSen: integer("line_total_sen").notNull(),
    addedById: uuid("added_by_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("repair_ticket_items_qty_pos", sql`${t.quantity} > 0`),
    check(
      "repair_ticket_items_total_match",
      sql`${t.lineTotalSen} = ${t.quantity} * ${t.unitPriceSen}`,
    ),
    index("repair_ticket_items_ticket_idx").on(t.ticketId),
  ],
);

export const repairAttachments = pgTable(
  "repair_attachments",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => repairTickets.id),
    stage: attachmentStageEnum("stage").notNull(),
    objectKey: text("object_key").notNull(),
    caption: text("caption"),
    uploadedById: uuid("uploaded_by_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("repair_attachments_ticket_idx").on(t.ticketId)],
);

export const repairStatusLogs = pgTable(
  "repair_status_logs",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => repairTickets.id),
    fromStatus: repairStatusEnum("from_status"),
    toStatus: repairStatusEnum("to_status").notNull(),
    note: text("note"),
    changedById: uuid("changed_by_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("repair_status_logs_ticket_created_idx").on(t.ticketId, t.createdAt)],
);
