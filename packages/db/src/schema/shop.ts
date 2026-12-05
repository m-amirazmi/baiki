import { sql } from "drizzle-orm";
import { boolean, check, integer, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { CURRENCIES } from "@baiki/shared";
import { createdAt, id } from "./_columns";

export const currencyEnum = pgEnum("currency", CURRENCIES);

export const shopSettings = pgTable(
  "shop_settings",
  {
    id: id(),
    shopName: text("shop_name").notNull().default("AfixGadget"),
    ssmNumber: text("ssm_number"),
    phone: text("phone"),
    email: text("email"),
    receiptHeader: text("receipt_header"),
    receiptFooter: text("receipt_footer"),
    tncContent: text("tnc_content").notNull().default(""),
    currency: currencyEnum("currency").notNull().default("MYR"),
    /** Days after a ticket is COMPLETED during which a warranty rework can link to it; 0 disables rework. */
    repairWarrantyDays: integer("repair_warranty_days").notNull().default(30),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("shop_settings_singleton_uidx").on(sql`(true)`),
    check("shop_settings_warranty_days_range", sql`${t.repairWarrantyDays} BETWEEN 0 AND 365`),
  ],
);

export const outlets = pgTable("outlets", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});
