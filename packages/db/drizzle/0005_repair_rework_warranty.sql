ALTER TABLE "shop_settings" ADD COLUMN "repair_warranty_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD COLUMN "rework_of_ticket_id" uuid;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_rework_of_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("rework_of_ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repair_tickets_rework_of_idx" ON "repair_tickets" USING btree ("rework_of_ticket_id");--> statement-breakpoint
ALTER TABLE "shop_settings" ADD CONSTRAINT "shop_settings_warranty_days_range" CHECK ("shop_settings"."repair_warranty_days" BETWEEN 0 AND 365);