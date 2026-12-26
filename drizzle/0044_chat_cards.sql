ALTER TABLE "shop_messages" ADD COLUMN "kind" text DEFAULT 'text' NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_messages" ADD COLUMN "extra" jsonb;