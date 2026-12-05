CREATE TABLE "repair_issue_categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"issue_id" uuid NOT NULL,
	"category_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_issues" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "repair_issues_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "repair_ticket_issues" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ticket_id" uuid NOT NULL,
	"issue_id" uuid,
	"slug" text NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "repair_issue_categories" ADD CONSTRAINT "repair_issue_categories_issue_id_repair_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."repair_issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_issue_categories" ADD CONSTRAINT "repair_issue_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_issues" ADD CONSTRAINT "repair_ticket_issues_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_issues" ADD CONSTRAINT "repair_ticket_issues_issue_id_repair_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."repair_issues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "repair_issue_categories_issue_category_uidx" ON "repair_issue_categories" USING btree ("issue_id","category_id");--> statement-breakpoint
CREATE INDEX "repair_issue_categories_category_idx" ON "repair_issue_categories" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repair_ticket_issues_ticket_issue_uidx" ON "repair_ticket_issues" USING btree ("ticket_id","issue_id");--> statement-breakpoint
CREATE INDEX "repair_ticket_issues_issue_idx" ON "repair_ticket_issues" USING btree ("issue_id");