CREATE TYPE "public"."currency" AS ENUM('MYR');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('owner', 'outlet_manager', 'frontdesk', 'technician');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."taxonomy_scope" AS ENUM('REPAIR', 'POS');--> statement-breakpoint
CREATE TYPE "public"."item_type" AS ENUM('RETAIL', 'PART', 'SERVICE');--> statement-breakpoint
CREATE TYPE "public"."serialized_status" AS ENUM('IN_STOCK', 'RESERVED', 'SOLD', 'DEFECTIVE');--> statement-breakpoint
CREATE TYPE "public"."stock_movement_type" AS ENUM('STOCK_IN', 'SALE', 'REPAIR_PART', 'TRANSFER', 'ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."attachment_stage" AS ENUM('INTAKE', 'DIAGNOSTIC', 'AFTER_REPAIR');--> statement-breakpoint
CREATE TYPE "public"."repair_line_type" AS ENUM('PART', 'SERVICE');--> statement-breakpoint
CREATE TYPE "public"."repair_status" AS ENUM('INTAKE', 'DIAGNOSING', 'WAITING_PARTS', 'IN_REPAIR', 'READY', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('CASH', 'CARD', 'QR_DUITNOW', 'TRANSFER', 'SPLIT');--> statement-breakpoint
CREATE TYPE "public"."sale_line_type" AS ENUM('RETAIL', 'SERVICE', 'REPAIR_TICKET');--> statement-breakpoint
CREATE TYPE "public"."sale_status" AS ENUM('COMPLETED', 'VOIDED');--> statement-breakpoint
CREATE TABLE "outlets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"phone" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outlets_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "shop_settings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"shop_name" text DEFAULT 'AfixGadget' NOT NULL,
	"ssm_number" text,
	"phone" text,
	"email" text,
	"receipt_header" text,
	"receipt_footer" text,
	"tnc_content" text DEFAULT '' NOT NULL,
	"currency" "currency" DEFAULT 'MYR' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'frontdesk' NOT NULL,
	"pin_hash" text,
	"phone" text,
	"outlet_id" uuid,
	"status" "user_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" uuid PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"logo_key" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"image_key" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "category_scopes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"scope" "taxonomy_scope" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" uuid PRIMARY KEY NOT NULL,
	"brand_id" uuid NOT NULL,
	"name" text NOT NULL,
	"image_key" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sku" text NOT NULL,
	"barcode" text,
	"name" text NOT NULL,
	"item_type" "item_type" NOT NULL,
	"category_id" uuid,
	"brand_id" uuid,
	"model_id" uuid,
	"cost_price_sen" integer DEFAULT 0 NOT NULL,
	"selling_price_sen" integer DEFAULT 0 NOT NULL,
	"is_serialized" boolean DEFAULT false NOT NULL,
	"track_stock" boolean DEFAULT true NOT NULL,
	"low_stock_threshold" integer DEFAULT 3 NOT NULL,
	"image_key" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_items_sku_unique" UNIQUE("sku"),
	CONSTRAINT "catalog_items_barcode_unique" UNIQUE("barcode"),
	CONSTRAINT "catalog_items_prices_nonneg" CHECK ("catalog_items"."cost_price_sen" >= 0 AND "catalog_items"."selling_price_sen" >= 0),
	CONSTRAINT "catalog_items_service_untracked" CHECK (NOT ("catalog_items"."item_type" = 'SERVICE' AND ("catalog_items"."track_stock" OR "catalog_items"."is_serialized"))),
	CONSTRAINT "catalog_items_serialized_tracked" CHECK (NOT "catalog_items"."is_serialized" OR "catalog_items"."track_stock")
);
--> statement-breakpoint
CREATE TABLE "outlet_stock" (
	"id" uuid PRIMARY KEY NOT NULL,
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "serialized_units" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"outlet_id" uuid NOT NULL,
	"imei_or_serial" text NOT NULL,
	"status" serialized_status DEFAULT 'IN_STOCK' NOT NULL,
	"sale_item_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "serialized_units_imei_or_serial_unique" UNIQUE("imei_or_serial")
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"movement_type" "stock_movement_type" NOT NULL,
	"quantity_delta" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"reference_type" text,
	"reference_id" uuid,
	"reason" text,
	"performed_by_id" uuid NOT NULL,
	"approved_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_delta_nonzero" CHECK ("stock_movements"."quantity_delta" <> 0)
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "repair_attachments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ticket_id" uuid NOT NULL,
	"stage" "attachment_stage" NOT NULL,
	"object_key" text NOT NULL,
	"caption" text,
	"uploaded_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_status_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ticket_id" uuid NOT NULL,
	"from_status" "repair_status",
	"to_status" "repair_status" NOT NULL,
	"note" text,
	"changed_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_ticket_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ticket_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"description" text NOT NULL,
	"item_type" "repair_line_type" NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_sen" integer NOT NULL,
	"line_total_sen" integer NOT NULL,
	"added_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_ticket_items_qty_pos" CHECK ("repair_ticket_items"."quantity" > 0),
	CONSTRAINT "repair_ticket_items_total_match" CHECK ("repair_ticket_items"."line_total_sen" = "repair_ticket_items"."quantity" * "repair_ticket_items"."unit_price_sen")
);
--> statement-breakpoint
CREATE TABLE "repair_tickets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ticket_number" text NOT NULL,
	"client_mutation_id" text,
	"outlet_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"brand_id" uuid,
	"model_id" uuid,
	"device_label" text NOT NULL,
	"imei_or_serial" text,
	"passcode" text,
	"reported_issue" text NOT NULL,
	"diagnostic_notes" text,
	"status" "repair_status" DEFAULT 'INTAKE' NOT NULL,
	"estimated_cost_sen" integer DEFAULT 0 NOT NULL,
	"final_total_sen" integer DEFAULT 0 NOT NULL,
	"deposit_paid_sen" integer DEFAULT 0 NOT NULL,
	"tracking_token" text NOT NULL,
	"tech_token" text NOT NULL,
	"assigned_tech_id" uuid,
	"intake_by_id" uuid NOT NULL,
	"customer_signature" text NOT NULL,
	"signed_at" timestamp with time zone NOT NULL,
	"tnc_snapshot" text NOT NULL,
	"sale_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_tickets_ticket_number_unique" UNIQUE("ticket_number"),
	CONSTRAINT "repair_tickets_client_mutation_id_unique" UNIQUE("client_mutation_id"),
	CONSTRAINT "repair_tickets_tracking_token_unique" UNIQUE("tracking_token"),
	CONSTRAINT "repair_tickets_tech_token_unique" UNIQUE("tech_token"),
	CONSTRAINT "repair_tickets_sen_nonneg" CHECK ("repair_tickets"."estimated_cost_sen" >= 0 AND "repair_tickets"."final_total_sen" >= 0 AND "repair_tickets"."deposit_paid_sen" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sale_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sale_id" uuid NOT NULL,
	"line_type" "sale_line_type" NOT NULL,
	"item_id" uuid,
	"repair_ticket_id" uuid,
	"serialized_unit_id" uuid,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_sen" integer NOT NULL,
	"line_total_sen" integer NOT NULL,
	CONSTRAINT "sale_items_qty_pos" CHECK ("sale_items"."quantity" > 0),
	CONSTRAINT "sale_items_total_match" CHECK ("sale_items"."line_total_sen" = "sale_items"."quantity" * "sale_items"."unit_price_sen"),
	CONSTRAINT "sale_items_ticket_line_match" CHECK (("sale_items"."line_type" = 'REPAIR_TICKET') = ("sale_items"."repair_ticket_id" IS NOT NULL)),
	CONSTRAINT "sale_items_item_required" CHECK ("sale_items"."line_type" = 'REPAIR_TICKET' OR "sale_items"."item_id" IS NOT NULL),
	CONSTRAINT "sale_items_serial_qty_one" CHECK ("sale_items"."serialized_unit_id" IS NULL OR "sale_items"."quantity" = 1)
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY NOT NULL,
	"receipt_number" text NOT NULL,
	"client_mutation_id" text,
	"outlet_id" uuid NOT NULL,
	"customer_id" uuid,
	"subtotal_sen" integer DEFAULT 0 NOT NULL,
	"discount_amount_sen" integer DEFAULT 0 NOT NULL,
	"discount_approved_by_id" uuid,
	"total_amount_sen" integer DEFAULT 0 NOT NULL,
	"payment_method" "payment_method" NOT NULL,
	"amount_tendered_sen" integer DEFAULT 0 NOT NULL,
	"change_given_sen" integer DEFAULT 0 NOT NULL,
	"status" "sale_status" DEFAULT 'COMPLETED' NOT NULL,
	"void_reason" text,
	"void_approved_by_id" uuid,
	"voided_at" timestamp with time zone,
	"cashier_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_receipt_number_unique" UNIQUE("receipt_number"),
	CONSTRAINT "sales_client_mutation_id_unique" UNIQUE("client_mutation_id"),
	CONSTRAINT "sales_discount_range" CHECK ("sales"."discount_amount_sen" >= 0 AND "sales"."discount_amount_sen" <= "sales"."subtotal_sen"),
	CONSTRAINT "sales_total_match" CHECK ("sales"."total_amount_sen" = "sales"."subtotal_sen" - "sales"."discount_amount_sen"),
	CONSTRAINT "sales_change_match" CHECK ("sales"."change_given_sen" = "sales"."amount_tendered_sen" - "sales"."total_amount_sen" AND "sales"."change_given_sen" >= 0),
	CONSTRAINT "sales_void_consistent" CHECK (("sales"."status" = 'VOIDED') = ("sales"."voided_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_scopes" ADD CONSTRAINT "category_scopes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_stock" ADD CONSTRAINT "outlet_stock_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_stock" ADD CONSTRAINT "outlet_stock_item_id_catalog_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serialized_units" ADD CONSTRAINT "serialized_units_item_id_catalog_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serialized_units" ADD CONSTRAINT "serialized_units_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_catalog_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_performed_by_id_users_id_fk" FOREIGN KEY ("performed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_attachments" ADD CONSTRAINT "repair_attachments_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_attachments" ADD CONSTRAINT "repair_attachments_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_status_logs" ADD CONSTRAINT "repair_status_logs_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_status_logs" ADD CONSTRAINT "repair_status_logs_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_items" ADD CONSTRAINT "repair_ticket_items_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_items" ADD CONSTRAINT "repair_ticket_items_item_id_catalog_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_items" ADD CONSTRAINT "repair_ticket_items_added_by_id_users_id_fk" FOREIGN KEY ("added_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_assigned_tech_id_users_id_fk" FOREIGN KEY ("assigned_tech_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_tickets" ADD CONSTRAINT "repair_tickets_intake_by_id_users_id_fk" FOREIGN KEY ("intake_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_item_id_catalog_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_repair_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("repair_ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_serialized_unit_id_serialized_units_id_fk" FOREIGN KEY ("serialized_unit_id") REFERENCES "public"."serialized_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_discount_approved_by_id_users_id_fk" FOREIGN KEY ("discount_approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_void_approved_by_id_users_id_fk" FOREIGN KEY ("void_approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shop_settings_singleton_uidx" ON "shop_settings" USING btree ((true));--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_provider_account_uidx" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "users_outlet_status_idx" ON "users" USING btree ("outlet_id","status");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE UNIQUE INDEX "brands_category_name_uidx" ON "brands" USING btree ("category_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "category_scopes_category_scope_uidx" ON "category_scopes" USING btree ("category_id","scope");--> statement-breakpoint
CREATE UNIQUE INDEX "models_brand_name_uidx" ON "models" USING btree ("brand_id","name");--> statement-breakpoint
CREATE INDEX "catalog_items_type_active_idx" ON "catalog_items" USING btree ("item_type","is_active");--> statement-breakpoint
CREATE INDEX "catalog_items_model_idx" ON "catalog_items" USING btree ("model_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_stock_outlet_item_uidx" ON "outlet_stock" USING btree ("outlet_id","item_id");--> statement-breakpoint
CREATE INDEX "outlet_stock_item_idx" ON "outlet_stock" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "serialized_units_item_outlet_status_idx" ON "serialized_units" USING btree ("item_id","outlet_id","status");--> statement-breakpoint
CREATE INDEX "serialized_units_sale_item_idx" ON "serialized_units" USING btree ("sale_item_id");--> statement-breakpoint
CREATE INDEX "stock_movements_outlet_item_created_idx" ON "stock_movements" USING btree ("outlet_id","item_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movements_reference_idx" ON "stock_movements" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "stock_movements_created_idx" ON "stock_movements" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "repair_attachments_ticket_idx" ON "repair_attachments" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "repair_status_logs_ticket_created_idx" ON "repair_status_logs" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "repair_ticket_items_ticket_idx" ON "repair_ticket_items" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "repair_tickets_outlet_status_created_idx" ON "repair_tickets" USING btree ("outlet_id","status","created_at");--> statement-breakpoint
CREATE INDEX "repair_tickets_customer_idx" ON "repair_tickets" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "repair_tickets_assigned_tech_idx" ON "repair_tickets" USING btree ("assigned_tech_id");--> statement-breakpoint
CREATE INDEX "repair_tickets_imei_idx" ON "repair_tickets" USING btree ("imei_or_serial");--> statement-breakpoint
CREATE INDEX "repair_tickets_sale_idx" ON "repair_tickets" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "sale_items_sale_idx" ON "sale_items" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "sale_items_repair_ticket_idx" ON "sale_items" USING btree ("repair_ticket_id");--> statement-breakpoint
CREATE INDEX "sale_items_serialized_unit_idx" ON "sale_items" USING btree ("serialized_unit_id");--> statement-breakpoint
CREATE INDEX "sale_items_item_idx" ON "sale_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "sales_outlet_created_idx" ON "sales" USING btree ("outlet_id","created_at");--> statement-breakpoint
CREATE INDEX "sales_status_created_idx" ON "sales" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "sales_customer_idx" ON "sales" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "sales_cashier_idx" ON "sales" USING btree ("cashier_id");