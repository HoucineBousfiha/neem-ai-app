CREATE TABLE "product_scan_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"scan_id" uuid,
	"product_id" uuid,
	"catalog_product_id" uuid,
	"issue" text NOT NULL,
	"note" text,
	"reading" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "product_scan_reports_user_scan_unique" UNIQUE("user_id","scan_id")
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "sharing" text DEFAULT 'on' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_scan_reports" ADD CONSTRAINT "product_scan_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scan_reports" ADD CONSTRAINT "product_scan_reports_scan_id_product_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."product_scans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scan_reports" ADD CONSTRAINT "product_scan_reports_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scan_reports" ADD CONSTRAINT "product_scan_reports_catalog_product_id_catalog_products_id_fk" FOREIGN KEY ("catalog_product_id") REFERENCES "public"."catalog_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_scan_reports_status_idx" ON "product_scan_reports" USING btree ("status","created_at");