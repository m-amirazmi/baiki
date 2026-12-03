import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { catalogItems, catalogItemTypeEnum } from "./catalog";
import { outlets } from "./shop";
import { brands, categories, models } from "./taxonomy";

export const repairStatusEnum = pgEnum("repair_status", [
  "INTAKE",
  "DIAGNOSING",
  "WAITING_PARTS",
  "IN_PROGRESS",
  "READY",
  "COMPLETED",
  "CANCELLED",
]);

export const attachmentStageEnum = pgEnum("attachment_stage", [
  "INTAKE",
  "DIAGNOSTIC",
  "AFTER_REPAIR",
]);

export const repairIssueStatusEnum = pgEnum("repair_issue_status", ["ACTIVE", "INACTIVE"]);

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const repairIssues = pgTable(
  "repair_issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    imageKey: text("image_key"),
    defaultEstimatedPrice: numeric("default_estimated_price", {
      precision: 10,
      scale: 2,
    }),
    sortOrder: integer("sort_order").notNull().default(0),
    status: repairIssueStatusEnum("status").notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("repair_issues_category_name_uidx").on(table.categoryId, table.name).nullsNotDistinct(),
    index("repair_issues_category_id_idx").on(table.categoryId),
    index("repair_issues_status_idx").on(table.status),
  ],
);

export const repairTickets = pgTable(
  "repair_tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketNumber: text("ticket_number").notNull().unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    brandId: uuid("brand_id").references(() => brands.id, {
      onDelete: "set null",
    }),
    modelId: uuid("model_id").references(() => models.id, {
      onDelete: "set null",
    }),
    deviceCustomName: text("device_custom_name"),
    deviceImeiOrSerial: text("device_imei_or_serial"),
    devicePasscode: text("device_passcode"),
    deviceColor: text("device_color"),
    issueDescription: text("issue_description"),
    diagnosticNotes: text("diagnostic_notes"),
    status: repairStatusEnum("status").notNull().default("INTAKE"),
    estimatedCost: numeric("estimated_cost", { precision: 10, scale: 2 }).notNull().default("0.00"),
    finalAmount: numeric("final_amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
    depositPaid: numeric("deposit_paid", { precision: 10, scale: 2 }).notNull().default("0.00"),
    trackingToken: text("tracking_token").notNull().unique(),
    techToken: text("tech_token").notNull().unique(),
    assignedTechId: uuid("assigned_tech_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdByStaffId: uuid("created_by_staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    tncSnapshot: text("tnc_snapshot").notNull(),
    customerSignature: text("customer_signature"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    saleId: uuid("sale_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("repair_tickets_outlet_status_idx").on(table.outletId, table.status),
    index("repair_tickets_customer_id_idx").on(table.customerId),
    index("repair_tickets_created_at_idx").on(table.createdAt),
  ],
);

export const repairTicketIssues = pgTable(
  "repair_ticket_issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    repairIssueId: uuid("repair_issue_id").references(() => repairIssues.id, {
      onDelete: "set null",
    }),
    issueNameSnapshot: text("issue_name_snapshot").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("repair_ticket_issues_ticket_issue_uidx").on(
      table.repairTicketId,
      table.repairIssueId,
    ),
    index("repair_ticket_issues_ticket_id_idx").on(table.repairTicketId),
  ],
);

export const repairTicketItems = pgTable(
  "repair_ticket_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id").references(() => catalogItems.id, {
      onDelete: "set null",
    }),
    itemType: catalogItemTypeEnum("item_type").notNull(),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 10, scale: 2 }).notNull(),
    addedByStaffId: uuid("added_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("repair_ticket_items_ticket_id_idx").on(table.repairTicketId)],
);

export const repairAttachments = pgTable(
  "repair_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    stage: attachmentStageEnum("stage").notNull(),
    objectKey: text("object_key").notNull(),
    caption: text("caption"),
    uploadedByStaffId: uuid("uploaded_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("repair_attachments_ticket_id_idx").on(table.repairTicketId)],
);

export const repairStatusLogs = pgTable(
  "repair_status_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    fromStatus: repairStatusEnum("from_status"),
    toStatus: repairStatusEnum("to_status").notNull(),
    note: text("note"),
    changedByStaffId: uuid("changed_by_staff_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("repair_status_logs_ticket_id_idx").on(table.repairTicketId)],
);
