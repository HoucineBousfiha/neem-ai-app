CREATE TABLE "followed_shops" (
	"user_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "followed_shops_user_id_shop_id_pk" PRIMARY KEY("user_id","shop_id")
);
--> statement-breakpoint
ALTER TABLE "followed_shops" ADD CONSTRAINT "followed_shops_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "followed_shops" ADD CONSTRAINT "followed_shops_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "followed_shops_shop_idx" ON "followed_shops" USING btree ("shop_id");--> statement-breakpoint
CREATE TRIGGER live_followed_shops_insert AFTER INSERT ON followed_shops REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('follows');--> statement-breakpoint
CREATE TRIGGER live_followed_shops_delete AFTER DELETE ON followed_shops REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('follows');
