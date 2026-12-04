import { relations } from "drizzle-orm";
import { accounts, sessions, users } from "./auth";
import { catalogItems, outletStock, serializedUnits, stockMovements } from "./catalog";
import {
  customers,
  repairAttachments,
  repairIssues,
  repairStatusLogs,
  repairTicketIssues,
  repairTicketItems,
  repairTickets,
} from "./repair";
import { saleItems, sales } from "./sales";
import { outlets } from "./shop";
import { brands, categories, categoryScopes, models } from "./taxonomy";

export const outletsRelations = relations(outlets, ({ many }) => ({
  staff: many(users),
  stock: many(outletStock),
  serializedUnits: many(serializedUnits),
  stockMovements: many(stockMovements, {
    relationName: "outletStockMovements",
  }),
  transferPeerMovements: many(stockMovements, {
    relationName: "transferPeerStockMovements",
  }),
  repairTickets: many(repairTickets),
  sales: many(sales),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [users.outletId],
    references: [outlets.id],
  }),
  sessions: many(sessions),
  accounts: many(accounts),
  assignedRepairs: many(repairTickets, { relationName: "assignedTech" }),
  createdRepairs: many(repairTickets, { relationName: "createdByStaff" }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  scopes: many(categoryScopes),
  brands: many(brands),
  repairIssues: many(repairIssues),
  catalogItems: many(catalogItems),
  repairTickets: many(repairTickets),
}));

export const categoryScopesRelations = relations(categoryScopes, ({ one }) => ({
  category: one(categories, {
    fields: [categoryScopes.categoryId],
    references: [categories.id],
  }),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  category: one(categories, {
    fields: [brands.categoryId],
    references: [categories.id],
  }),
  models: many(models),
  catalogItems: many(catalogItems),
  repairTickets: many(repairTickets),
}));

export const modelsRelations = relations(models, ({ one, many }) => ({
  brand: one(brands, {
    fields: [models.brandId],
    references: [brands.id],
  }),
  catalogItems: many(catalogItems),
  repairTickets: many(repairTickets),
}));

export const catalogItemsRelations = relations(catalogItems, ({ one, many }) => ({
  category: one(categories, {
    fields: [catalogItems.categoryId],
    references: [categories.id],
  }),
  brand: one(brands, {
    fields: [catalogItems.brandId],
    references: [brands.id],
  }),
  model: one(models, {
    fields: [catalogItems.modelId],
    references: [models.id],
  }),
  outletStocks: many(outletStock),
  serializedUnits: many(serializedUnits),
  stockMovements: many(stockMovements),
  repairTicketItems: many(repairTicketItems),
  saleItems: many(saleItems),
}));

export const outletStockRelations = relations(outletStock, ({ one }) => ({
  outlet: one(outlets, {
    fields: [outletStock.outletId],
    references: [outlets.id],
  }),
  catalogItem: one(catalogItems, {
    fields: [outletStock.catalogItemId],
    references: [catalogItems.id],
  }),
}));

export const serializedUnitsRelations = relations(serializedUnits, ({ one }) => ({
  catalogItem: one(catalogItems, {
    fields: [serializedUnits.catalogItemId],
    references: [catalogItems.id],
  }),
  outlet: one(outlets, {
    fields: [serializedUnits.outletId],
    references: [outlets.id],
  }),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  outlet: one(outlets, {
    fields: [stockMovements.outletId],
    references: [outlets.id],
    relationName: "outletStockMovements",
  }),
  transferPeerOutlet: one(outlets, {
    fields: [stockMovements.transferPeerOutletId],
    references: [outlets.id],
    relationName: "transferPeerStockMovements",
  }),
  catalogItem: one(catalogItems, {
    fields: [stockMovements.catalogItemId],
    references: [catalogItems.id],
  }),
  staff: one(users, {
    fields: [stockMovements.staffId],
    references: [users.id],
    relationName: "movementStaff",
  }),
  approvedByStaff: one(users, {
    fields: [stockMovements.approvedByStaffId],
    references: [users.id],
    relationName: "movementApprover",
  }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  repairTickets: many(repairTickets),
  sales: many(sales),
}));

export const repairIssuesRelations = relations(repairIssues, ({ one, many }) => ({
  category: one(categories, {
    fields: [repairIssues.categoryId],
    references: [categories.id],
  }),
  ticketIssues: many(repairTicketIssues),
}));

export const repairTicketsRelations = relations(repairTickets, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [repairTickets.outletId],
    references: [outlets.id],
  }),
  customer: one(customers, {
    fields: [repairTickets.customerId],
    references: [customers.id],
  }),
  category: one(categories, {
    fields: [repairTickets.categoryId],
    references: [categories.id],
  }),
  brand: one(brands, {
    fields: [repairTickets.brandId],
    references: [brands.id],
  }),
  model: one(models, {
    fields: [repairTickets.modelId],
    references: [models.id],
  }),
  assignedTech: one(users, {
    fields: [repairTickets.assignedTechId],
    references: [users.id],
    relationName: "assignedTech",
  }),
  createdByStaff: one(users, {
    fields: [repairTickets.createdByStaffId],
    references: [users.id],
    relationName: "createdByStaff",
  }),
  issues: many(repairTicketIssues),
  items: many(repairTicketItems),
  attachments: many(repairAttachments),
  statusLogs: many(repairStatusLogs),
}));

export const repairTicketIssuesRelations = relations(repairTicketIssues, ({ one }) => ({
  repairTicket: one(repairTickets, {
    fields: [repairTicketIssues.repairTicketId],
    references: [repairTickets.id],
  }),
  repairIssue: one(repairIssues, {
    fields: [repairTicketIssues.repairIssueId],
    references: [repairIssues.id],
  }),
}));

export const repairTicketItemsRelations = relations(repairTicketItems, ({ one }) => ({
  repairTicket: one(repairTickets, {
    fields: [repairTicketItems.repairTicketId],
    references: [repairTickets.id],
  }),
  catalogItem: one(catalogItems, {
    fields: [repairTicketItems.catalogItemId],
    references: [catalogItems.id],
  }),
  addedByStaff: one(users, {
    fields: [repairTicketItems.addedByStaffId],
    references: [users.id],
  }),
}));

export const repairAttachmentsRelations = relations(repairAttachments, ({ one }) => ({
  repairTicket: one(repairTickets, {
    fields: [repairAttachments.repairTicketId],
    references: [repairTickets.id],
  }),
  uploadedByStaff: one(users, {
    fields: [repairAttachments.uploadedByStaffId],
    references: [users.id],
  }),
}));

export const repairStatusLogsRelations = relations(repairStatusLogs, ({ one }) => ({
  repairTicket: one(repairTickets, {
    fields: [repairStatusLogs.repairTicketId],
    references: [repairTickets.id],
  }),
  changedByStaff: one(users, {
    fields: [repairStatusLogs.changedByStaffId],
    references: [users.id],
  }),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [sales.outletId],
    references: [outlets.id],
  }),
  customer: one(customers, {
    fields: [sales.customerId],
    references: [customers.id],
  }),
  staff: one(users, {
    fields: [sales.staffId],
    references: [users.id],
    relationName: "saleStaff",
  }),
  discountApprovedByStaff: one(users, {
    fields: [sales.discountApprovedByStaffId],
    references: [users.id],
    relationName: "saleDiscountApprover",
  }),
  voidedByStaff: one(users, {
    fields: [sales.voidedByStaffId],
    references: [users.id],
    relationName: "saleVoider",
  }),
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, {
    fields: [saleItems.saleId],
    references: [sales.id],
  }),
  catalogItem: one(catalogItems, {
    fields: [saleItems.catalogItemId],
    references: [catalogItems.id],
  }),
  serializedUnit: one(serializedUnits, {
    fields: [saleItems.serializedUnitId],
    references: [serializedUnits.id],
  }),
  repairTicket: one(repairTickets, {
    fields: [saleItems.repairTicketId],
    references: [repairTickets.id],
  }),
}));
