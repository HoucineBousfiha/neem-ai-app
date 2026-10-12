CREATE TYPE "public"."free_credit_status" AS ENUM('pending', 'granted', 'ineligible');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('female', 'male');--> statement-breakpoint
CREATE TABLE "face_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"gender" "gender" NOT NULL,
	"skin_tone" text,
	"base_image_path" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "face_models_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "free_credit_claims" (
	"email_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "free_credits" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "free_credit_status" "free_credit_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "free_credit_decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "face_model_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_face_model_id_face_models_id_fk" FOREIGN KEY ("face_model_id") REFERENCES "public"."face_models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Accounts created before email-based claims got their credit unchecked. Send them through the
-- same check (sync-clerk-user) on their next sign-in, which also records their email's claim.
UPDATE "users" SET "free_credits" = 0 WHERE "free_credit_status" = 'pending';
