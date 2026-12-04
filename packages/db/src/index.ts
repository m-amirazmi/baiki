/// <reference types="bun" />
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import type {
  accounts,
  brands,
  catalogItems,
  categories,
  categoryScopes,
  customers,
  models,
  outletStock,
  outlets,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
  saleItems,
  sales,
  serializedUnits,
  sessions,
  shopSettings,
  stockMovements,
  users,
  verifications,
} from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const client = postgres(connectionString, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
});

export const db = drizzle(client, { schema });

export type Db = typeof db;
export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];


export type Account = typeof accounts.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type CatalogItem = typeof catalogItems.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type CategoryScope = typeof categoryScopes.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Model = typeof models.$inferSelect;
export type OutletStock = typeof outletStock.$inferSelect;
export type Outlet = typeof outlets.$inferSelect;
export type RepairAttachment = typeof repairAttachments.$inferSelect;
export type RepairStatusLog = typeof repairStatusLogs.$inferSelect;
export type RepairTicketItem = typeof repairTicketItems.$inferSelect;
export type RepairTicket = typeof repairTickets.$inferSelect;
export type SaleItem = typeof saleItems.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type SerializedUnit = typeof serializedUnits.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type ShopSettings = typeof shopSettings.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type User = typeof users.$inferSelect;
export type Verification = typeof verifications.$inferSelect;

export type DbExecutor = Db | DbTx;

export * as schema from "./schema";

export async function closeDb(): Promise<void> {
  await client.end();
}
