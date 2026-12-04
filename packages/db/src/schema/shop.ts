import { sql } from "drizzle-orm";
import { boolean, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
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
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  () => [uniqueIndex("shop_settings_singleton_uidx").on(sql`(true)`)],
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
