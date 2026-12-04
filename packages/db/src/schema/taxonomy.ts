import { boolean, integer, pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { TAXONOMY_SCOPES } from "@baiki/shared";
import { id } from "./_columns";

export const taxonomyScopeEnum = pgEnum("taxonomy_scope", TAXONOMY_SCOPES);

export const categories = pgTable("categories", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  imageKey: text("image_key"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export const categoryScopes = pgTable(
  "category_scopes",
  {
    id: id(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    scope: taxonomyScopeEnum("scope").notNull(),
  },
  (t) => [uniqueIndex("category_scopes_category_scope_uidx").on(t.categoryId, t.scope)],
);

export const brands = pgTable(
  "brands",
  {
    id: id(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    logoKey: text("logo_key"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [uniqueIndex("brands_category_name_uidx").on(t.categoryId, t.name)],
);

export const models = pgTable(
  "models",
  {
    id: id(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    imageKey: text("image_key"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [uniqueIndex("models_brand_name_uidx").on(t.brandId, t.name)],
);
