CREATE TABLE "review_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"phone" text NOT NULL,
	"reason" text NOT NULL,
	"blocked_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unblocked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "review_blocks" ADD CONSTRAINT "review_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "review_blocks_phone_idx" ON "review_blocks" USING btree ("phone") WHERE unblocked_at is null;--> statement-breakpoint
CREATE INDEX "review_blocks_user_idx" ON "review_blocks" USING btree ("user_id") WHERE unblocked_at is null;--> statement-breakpoint
-- The dashboard follows them (PLAN.md 7.10).
CREATE TRIGGER live_review_blocks_insert AFTER INSERT ON review_blocks REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reviews');--> statement-breakpoint
CREATE TRIGGER live_review_blocks_update AFTER UPDATE ON review_blocks REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reviews');--> statement-breakpoint
CREATE TRIGGER live_review_blocks_delete AFTER DELETE ON review_blocks REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reviews');
