import { relations } from "drizzle-orm";
import { accounts, sessions, users } from "./auth";
import { catalogItems, outletStock, serializedUnits, stockMovements } from "./catalog";
import {
  customers,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
} from "./repair";
import { saleItems, sales } from "./sales";
import { outlets } from "./shop";
import { brands, categories, categoryScopes, models } from "./taxonomy";

export const outletsRelations = relations(outlets, ({ many }) => ({
  staff: many(users, { relationName: "userOutlet" }),
  stock: many(outletStock, { relationName: "stockOutlet" }),
  serializedUnits: many(serializedUnits, { relationName: "unitOutlet" }),
  movements: many(stockMovements, { relationName: "movementOutlet" }),
  tickets: many(repairTickets, { relationName: "ticketOutlet" }),
  sales: many(sales, { relationName: "saleOutlet" }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [users.outletId],
    references: [outlets.id],
    relationName: "userOutlet",
  }),
  sessions: many(sessions, { relationName: "sessionUser" }),
  accounts: many(accounts, { relationName: "accountUser" }),
  performedMovements: many(stockMovements, { relationName: "stockMovementPerformer" }),
  approvedMovements: many(stockMovements, { relationName: "stockMovementApprover" }),
  assignedTickets: many(repairTickets, { relationName: "ticketAssignedTech" }),
  intakeTickets: many(repairTickets, { relationName: "ticketIntakeBy" }),
  cashierSales: many(sales, { relationName: "saleCashier" }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
    relationName: "sessionUser",
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
    relationName: "accountUser",
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  scopes: many(categoryScopes, { relationName: "scopeCategory" }),
  brands: many(brands, { relationName: "brandCategory" }),
  items: many(catalogItems, { relationName: "itemCategory" }),
}));

export const categoryScopesRelations = relations(categoryScopes, ({ one }) => ({
  category: one(categories, {
    fields: [categoryScopes.categoryId],
    references: [categories.id],
    relationName: "scopeCategory",
  }),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  category: one(categories, {
    fields: [brands.categoryId],
    references: [categories.id],
    relationName: "brandCategory",
  }),
  models: many(models, { relationName: "modelBrand" }),
  items: many(catalogItems, { relationName: "itemBrand" }),
  tickets: many(repairTickets, { relationName: "ticketBrand" }),
}));

export const modelsRelations = relations(models, ({ one, many }) => ({
  brand: one(brands, {
    fields: [models.brandId],
    references: [brands.id],
    relationName: "modelBrand",
  }),
  items: many(catalogItems, { relationName: "itemModel" }),
  tickets: many(repairTickets, { relationName: "ticketModel" }),
}));

export const catalogItemsRelations = relations(catalogItems, ({ one, many }) => ({
  category: one(categories, {
    fields: [catalogItems.categoryId],
    references: [categories.id],
    relationName: "itemCategory",
  }),
  brand: one(brands, {
    fields: [catalogItems.brandId],
    references: [brands.id],
    relationName: "itemBrand",
  }),
  model: one(models, {
    fields: [catalogItems.modelId],
    references: [models.id],
    relationName: "itemModel",
  }),
  stock: many(outletStock, { relationName: "stockItem" }),
  serializedUnits: many(serializedUnits, { relationName: "unitItem" }),
  movements: many(stockMovements, { relationName: "movementItem" }),
  ticketItems: many(repairTicketItems, { relationName: "ticketItemCatalog" }),
  saleItems: many(saleItems, { relationName: "saleItemCatalog" }),
}));

export const outletStockRelations = relations(outletStock, ({ one }) => ({
  outlet: one(outlets, {
    fields: [outletStock.outletId],
    references: [outlets.id],
    relationName: "stockOutlet",
  }),
  item: one(catalogItems, {
    fields: [outletStock.itemId],
    references: [catalogItems.id],
    relationName: "stockItem",
  }),
}));

export const serializedUnitsRelations = relations(serializedUnits, ({ one, many }) => ({
  item: one(catalogItems, {
    fields: [serializedUnits.itemId],
    references: [catalogItems.id],
    relationName: "unitItem",
  }),
  outlet: one(outlets, {
    fields: [serializedUnits.outletId],
    references: [outlets.id],
    relationName: "unitOutlet",
  }),
  lastSaleItem: one(saleItems, {
    fields: [serializedUnits.saleItemId],
    references: [saleItems.id],
    relationName: "serializedUnitLastSaleItem",
  }),
  saleItems: many(saleItems, { relationName: "saleItemSerializedUnit" }),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  outlet: one(outlets, {
    fields: [stockMovements.outletId],
    references: [outlets.id],
    relationName: "movementOutlet",
  }),
  item: one(catalogItems, {
    fields: [stockMovements.itemId],
    references: [catalogItems.id],
    relationName: "movementItem",
  }),
  performedBy: one(users, {
    fields: [stockMovements.performedById],
    references: [users.id],
    relationName: "stockMovementPerformer",
  }),
  approvedBy: one(users, {
    fields: [stockMovements.approvedById],
    references: [users.id],
    relationName: "stockMovementApprover",
  }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  tickets: many(repairTickets, { relationName: "ticketCustomer" }),
  sales: many(sales, { relationName: "saleCustomer" }),
}));

export const repairTicketsRelations = relations(repairTickets, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [repairTickets.outletId],
    references: [outlets.id],
    relationName: "ticketOutlet",
  }),
  customer: one(customers, {
    fields: [repairTickets.customerId],
    references: [customers.id],
    relationName: "ticketCustomer",
  }),
  brand: one(brands, {
    fields: [repairTickets.brandId],
    references: [brands.id],
    relationName: "ticketBrand",
  }),
  model: one(models, {
    fields: [repairTickets.modelId],
    references: [models.id],
    relationName: "ticketModel",
  }),
  assignedTech: one(users, {
    fields: [repairTickets.assignedTechId],
    references: [users.id],
    relationName: "ticketAssignedTech",
  }),
  intakeBy: one(users, {
    fields: [repairTickets.intakeById],
    references: [users.id],
    relationName: "ticketIntakeBy",
  }),
  sale: one(sales, {
    fields: [repairTickets.saleId],
    references: [sales.id],
    relationName: "ticketSale",
  }),
  items: many(repairTicketItems, { relationName: "ticketItemTicket" }),
  attachments: many(repairAttachments, { relationName: "attachmentTicket" }),
  statusLogs: many(repairStatusLogs, { relationName: "statusLogTicket" }),
  saleItems: many(saleItems, { relationName: "saleItemRepairTicket" }),
}));

export const repairTicketItemsRelations = relations(repairTicketItems, ({ one }) => ({
  ticket: one(repairTickets, {
    fields: [repairTicketItems.ticketId],
    references: [repairTickets.id],
    relationName: "ticketItemTicket",
  }),
  item: one(catalogItems, {
    fields: [repairTicketItems.itemId],
    references: [catalogItems.id],
    relationName: "ticketItemCatalog",
  }),
}));

export const repairAttachmentsRelations = relations(repairAttachments, ({ one }) => ({
  ticket: one(repairTickets, {
    fields: [repairAttachments.ticketId],
    references: [repairTickets.id],
    relationName: "attachmentTicket",
  }),
}));

export const repairStatusLogsRelations = relations(repairStatusLogs, ({ one }) => ({
  ticket: one(repairTickets, {
    fields: [repairStatusLogs.ticketId],
    references: [repairTickets.id],
    relationName: "statusLogTicket",
  }),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [sales.outletId],
    references: [outlets.id],
    relationName: "saleOutlet",
  }),
  customer: one(customers, {
    fields: [sales.customerId],
    references: [customers.id],
    relationName: "saleCustomer",
  }),
  cashier: one(users, {
    fields: [sales.cashierId],
    references: [users.id],
    relationName: "saleCashier",
  }),
  discountApprover: one(users, {
    fields: [sales.discountApprovedById],
    references: [users.id],
    relationName: "saleDiscountApprover",
  }),
  voidApprover: one(users, {
    fields: [sales.voidApprovedById],
    references: [users.id],
    relationName: "saleVoidApprover",
  }),
  items: many(saleItems, { relationName: "saleItemSale" }),
  settledTickets: many(repairTickets, { relationName: "ticketSale" }),
}));

export const saleItemsRelations = relations(saleItems, ({ one, many }) => ({
  sale: one(sales, {
    fields: [saleItems.saleId],
    references: [sales.id],
    relationName: "saleItemSale",
  }),
  item: one(catalogItems, {
    fields: [saleItems.itemId],
    references: [catalogItems.id],
    relationName: "saleItemCatalog",
  }),
  repairTicket: one(repairTickets, {
    fields: [saleItems.repairTicketId],
    references: [repairTickets.id],
    relationName: "saleItemRepairTicket",
  }),
  serializedUnit: one(serializedUnits, {
    fields: [saleItems.serializedUnitId],
    references: [serializedUnits.id],
    relationName: "saleItemSerializedUnit",
  }),
  lastSoldUnits: many(serializedUnits, { relationName: "serializedUnitLastSaleItem" }),
}));
