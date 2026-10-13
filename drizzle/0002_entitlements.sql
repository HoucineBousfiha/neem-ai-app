CREATE TABLE "entitlements" (
	"user_id" text PRIMARY KEY NOT NULL,
	"is_pro" boolean DEFAULT false NOT NULL,
	"product_id" text,
	"period" text,
	"expires_at" timestamp with time zone,
	"store" text,
	"environment" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;