import { numeric, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const currencyEnum = pgEnum("currency", ["MYR"]);
export const outletStatusEnum = pgEnum("outlet_status", ["ACTIVE", "INACTIVE"]);
export const outletTypeEnum = pgEnum("outlet_type", ["HQ", "OUTLET"]);

export const shopSettings = pgTable("shop_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopName: text("shop_name").notNull().default("AfixGadget"),
  registrationNo: text("registration_no"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  logoKey: text("logo_key"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer"),
  tncContent: text("tnc_content").notNull().default(""),
  currency: currencyEnum("currency").notNull().default("MYR"),
  taxRate: numeric("tax_rate", { precision: 5, scale: 2 }).notNull().default("0.00"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const outlets = pgTable("outlets", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer"),
  type: outletTypeEnum("type").notNull().default("OUTLET"),
  status: outletStatusEnum("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
