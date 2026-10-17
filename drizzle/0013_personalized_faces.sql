CREATE TABLE "personalized_faces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"reference_image_path" text NOT NULL,
	"concerns" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"image_path" text,
	"check" jsonb,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personalized_faces_user_key_unique" UNIQUE("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "personalized_faces" ADD CONSTRAINT "personalized_faces_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;