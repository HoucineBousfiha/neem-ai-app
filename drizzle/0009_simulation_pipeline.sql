CREATE TYPE "public"."frame_status" AS ENUM('pending', 'generating', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."product_scan_status" AS ENUM('identified', 'partial', 'unreadable', 'not_skincare');--> statement-breakpoint
CREATE TYPE "public"."simulation_status" AS ENUM('queued', 'planning', 'generating', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "product_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"request_id" uuid NOT NULL,
	"front_image_path" text NOT NULL,
	"label_image_path" text,
	"status" "product_scan_status" NOT NULL,
	"extraction" jsonb NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"product_id" uuid,
	"relevance" jsonb,
	"relevance_profile_id" uuid,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_scans_user_request_unique" UNIQUE("user_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "simulation_frames" (
	"simulation_id" uuid NOT NULL,
	"day" smallint NOT NULL,
	"status" "frame_status" DEFAULT 'pending' NOT NULL,
	"image_path" text,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"error_code" text,
	"check" jsonb,
	"usage" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "simulation_frames_simulation_id_day_pk" PRIMARY KEY("simulation_id","day")
);
--> statement-breakpoint
CREATE TABLE "simulations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"request_id" uuid NOT NULL,
	"face_model_id" uuid NOT NULL,
	"reference_image_path" text NOT NULL,
	"skin_profile_id" uuid NOT NULL,
	"product_scan_id" uuid NOT NULL,
	"status" "simulation_status" DEFAULT 'queued' NOT NULL,
	"plan" jsonb,
	"summaries" jsonb,
	"locale" text NOT NULL,
	"used_free_credit" boolean DEFAULT false NOT NULL,
	"image_model" text NOT NULL,
	"image_quality" text NOT NULL,
	"image_size" text NOT NULL,
	"text_model" text NOT NULL,
	"error_code" text,
	"saved_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "simulations_user_request_unique" UNIQUE("user_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "skin_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"face_model_id" uuid,
	"raw_description" text DEFAULT '' NOT NULL,
	"selected_concerns" text[] DEFAULT '{}'::text[] NOT NULL,
	"locale" text NOT NULL,
	"concerns" jsonb NOT NULL,
	"source" text NOT NULL,
	"model" text,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "face_models" ADD COLUMN "framing" jsonb;--> statement-breakpoint
ALTER TABLE "product_scans" ADD CONSTRAINT "product_scans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scans" ADD CONSTRAINT "product_scans_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scans" ADD CONSTRAINT "product_scans_relevance_profile_id_skin_profiles_id_fk" FOREIGN KEY ("relevance_profile_id") REFERENCES "public"."skin_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulation_frames" ADD CONSTRAINT "simulation_frames_simulation_id_simulations_id_fk" FOREIGN KEY ("simulation_id") REFERENCES "public"."simulations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_face_model_id_face_models_id_fk" FOREIGN KEY ("face_model_id") REFERENCES "public"."face_models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_skin_profile_id_skin_profiles_id_fk" FOREIGN KEY ("skin_profile_id") REFERENCES "public"."skin_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_product_scan_id_product_scans_id_fk" FOREIGN KEY ("product_scan_id") REFERENCES "public"."product_scans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skin_profiles" ADD CONSTRAINT "skin_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skin_profiles" ADD CONSTRAINT "skin_profiles_face_model_id_face_models_id_fk" FOREIGN KEY ("face_model_id") REFERENCES "public"."face_models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "simulations_user_idx" ON "simulations" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "skin_profiles_user_idx" ON "skin_profiles" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "routines" ADD CONSTRAINT "routines_simulation_id_simulations_id_fk" FOREIGN KEY ("simulation_id") REFERENCES "public"."simulations"("id") ON DELETE no action ON UPDATE no action;