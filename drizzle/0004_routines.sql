CREATE TYPE "public"."routine_frequency" AS ENUM('label', 'daily', 'custom');--> statement-breakpoint
CREATE TYPE "public"."routine_reminder" AS ENUM('morning', 'evening', 'none');--> statement-breakpoint
CREATE TYPE "public"."routine_slot" AS ENUM('morning', 'evening');--> statement-breakpoint
CREATE TYPE "public"."routine_status" AS ENUM('active', 'paused');--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"normalized_key" text NOT NULL,
	"brand" text,
	"name" text NOT NULL,
	"category" text,
	"image_path" text,
	"usage_directions" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_normalized_key_unique" UNIQUE("normalized_key")
);
--> statement-breakpoint
CREATE TABLE "routine_completions" (
	"routine_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" "routine_slot" NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routine_completions_routine_id_date_slot_pk" PRIMARY KEY("routine_id","date","slot")
);
--> statement-breakpoint
CREATE TABLE "routines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"product_id" uuid,
	"product_key" text NOT NULL,
	"product_name" text NOT NULL,
	"product_brand" text,
	"product_category" text,
	"product_image_path" text,
	"simulation_id" uuid,
	"morning" boolean NOT NULL,
	"evening" boolean NOT NULL,
	"frequency" "routine_frequency" NOT NULL,
	"weekdays" smallint[] DEFAULT '{}'::smallint[] NOT NULL,
	"reminder" "routine_reminder" NOT NULL,
	"status" "routine_status" DEFAULT 'active' NOT NULL,
	"starts_on" date NOT NULL,
	"paused_on" date,
	"last_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routines_user_product_unique" UNIQUE("user_id","product_key")
);
--> statement-breakpoint
ALTER TABLE "routine_completions" ADD CONSTRAINT "routine_completions_routine_id_routines_id_fk" FOREIGN KEY ("routine_id") REFERENCES "public"."routines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_completions" ADD CONSTRAINT "routine_completions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routines" ADD CONSTRAINT "routines_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routines" ADD CONSTRAINT "routines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "routine_completions_user_date_idx" ON "routine_completions" USING btree ("user_id","date");