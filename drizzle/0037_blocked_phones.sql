CREATE TABLE "blocked_phones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" text NOT NULL,
	"reason" text NOT NULL,
	"blocked_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unblocked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "blocked_phones_phone_idx" ON "blocked_phones" USING btree ("phone") WHERE unblocked_at is null;