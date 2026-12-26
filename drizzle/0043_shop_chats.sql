CREATE TABLE "shop_chats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"buyer_read_at" timestamp with time zone,
	"shop_read_at" timestamp with time zone,
	"buyer_blocked_at" timestamp with time zone,
	"shop_blocked_at" timestamp with time zone,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_chats_pair_unique" UNIQUE("user_id","shop_id")
);
--> statement-breakpoint
CREATE TABLE "shop_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"chat_id" uuid NOT NULL,
	"sent_from" text NOT NULL,
	"sender_id" text,
	"text" text NOT NULL,
	"product_id" uuid,
	"order_id" uuid,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shop_chats" ADD CONSTRAINT "shop_chats_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_chats" ADD CONSTRAINT "shop_chats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_messages" ADD CONSTRAINT "shop_messages_chat_id_shop_chats_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."shop_chats"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_messages" ADD CONSTRAINT "shop_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_messages" ADD CONSTRAINT "shop_messages_product_id_catalog_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_messages" ADD CONSTRAINT "shop_messages_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_chats_shop_idx" ON "shop_chats" USING btree ("shop_id","last_at");--> statement-breakpoint
CREATE INDEX "shop_messages_chat_idx" ON "shop_messages" USING btree ("chat_id","created_at");--> statement-breakpoint
CREATE INDEX "shop_messages_sender_idx" ON "shop_messages" USING btree ("sender_id","created_at");--> statement-breakpoint
-- Both sides hear about a message, a look at the chat and a block (PLAN.md 7.10 and 7.12).
CREATE OR REPLACE FUNCTION live_shop_messages() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['user:' || c.user_id || '|chats', 'shop:' || c.shop_id || '|chats']) FROM changed m JOIN shop_chats c ON c.id = m.chat_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_shop_messages: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_messages_insert AFTER INSERT ON shop_messages REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_messages();--> statement-breakpoint
CREATE TRIGGER live_shop_messages_update AFTER UPDATE ON shop_messages REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_messages();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_shop_chats() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['user:' || c.user_id || '|chats', 'shop:' || c.shop_id || '|chats']) FROM changed c));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_shop_chats: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_chats_update AFTER UPDATE ON shop_chats REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_chats();--> statement-breakpoint
CREATE TRIGGER live_shop_chats_delete AFTER DELETE ON shop_chats REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_chats();
