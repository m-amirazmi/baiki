import { boolean, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { id } from "./_columns";
import { repairTickets } from "./repair";
import { categories } from "./taxonomy";

/** Predefined repair issues (e.g. `screen-crack`), managed in admin. Not catalog: no price. */
export const repairIssues = pgTable("repair_issues", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

/** Which device categories an issue applies to (screen crack: phones, tablets, laptops; not watches). */
export const repairIssueCategories = pgTable(
  "repair_issue_categories",
  {
    id: id(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => repairIssues.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("repair_issue_categories_issue_category_uidx").on(t.issueId, t.categoryId),
    index("repair_issue_categories_category_idx").on(t.categoryId),
  ],
);

/** Issues picked at intake. `slug`/`name` are frozen so renaming an issue never rewrites old tickets. */
export const repairTicketIssues = pgTable(
  "repair_ticket_issues",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id").references(() => repairIssues.id, { onDelete: "set null" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
  },
  (t) => [
    uniqueIndex("repair_ticket_issues_ticket_issue_uidx").on(t.ticketId, t.issueId),
    index("repair_ticket_issues_issue_idx").on(t.issueId),
  ],
);
