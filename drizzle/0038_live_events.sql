CREATE TABLE "live_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"topic" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "live_events_created_idx" ON "live_events" USING btree ("created_at");--> statement-breakpoint
-- Live updates (PLAN.md 7.10): each table notes what changed and for whom, in the change's own
-- transaction, as "<room>|<what>" (src/shared/live.ts). Once per statement, never the data itself.
-- A note that can't be written never breaks the change.
CREATE OR REPLACE FUNCTION live_note(topics text[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO live_events (topic) SELECT DISTINCT topic FROM unnest(topics) AS topic WHERE topic IS NOT NULL;
  -- Nobody took these (no live server running): the list stays short on its own.
  IF random() < 0.02 THEN
    DELETE FROM live_events WHERE id IN (SELECT id FROM live_events WHERE created_at < now() - interval '10 minutes' ORDER BY created_at LIMIT 1000 FOR UPDATE SKIP LOCKED);
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_note: %', SQLERRM;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_own() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT DISTINCT 'user:' || user_id || '|' || TG_ARGV[0] FROM changed WHERE user_id IS NOT NULL));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_own: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM changed) THEN PERFORM live_note(ARRAY['admin|' || TG_ARGV[0]]); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_admin: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_cart_items_insert AFTER INSERT ON cart_items REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('cart');--> statement-breakpoint
CREATE TRIGGER live_cart_items_update AFTER UPDATE ON cart_items REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('cart');--> statement-breakpoint
CREATE TRIGGER live_cart_items_delete AFTER DELETE ON cart_items REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('cart');--> statement-breakpoint
CREATE TRIGGER live_favorites_insert AFTER INSERT ON favorites REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('favorites');--> statement-breakpoint
CREATE TRIGGER live_favorites_update AFTER UPDATE ON favorites REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('favorites');--> statement-breakpoint
CREATE TRIGGER live_favorites_delete AFTER DELETE ON favorites REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('favorites');--> statement-breakpoint
CREATE TRIGGER live_recently_viewed_insert AFTER INSERT ON recently_viewed REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_recently_viewed_update AFTER UPDATE ON recently_viewed REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_recently_viewed_delete AFTER DELETE ON recently_viewed REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_viewed_shops_insert AFTER INSERT ON viewed_shops REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_viewed_shops_update AFTER UPDATE ON viewed_shops REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_viewed_shops_delete AFTER DELETE ON viewed_shops REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('history');--> statement-breakpoint
CREATE TRIGGER live_notifications_insert AFTER INSERT ON notifications REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('inbox');--> statement-breakpoint
CREATE TRIGGER live_notifications_update AFTER UPDATE ON notifications REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('inbox');--> statement-breakpoint
CREATE TRIGGER live_notifications_delete AFTER DELETE ON notifications REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('inbox');--> statement-breakpoint
CREATE TRIGGER live_simulations_insert AFTER INSERT ON simulations REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('simulations');--> statement-breakpoint
CREATE TRIGGER live_simulations_update AFTER UPDATE ON simulations REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('simulations');--> statement-breakpoint
CREATE TRIGGER live_simulations_delete AFTER DELETE ON simulations REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('simulations');--> statement-breakpoint
CREATE TRIGGER live_routines_insert AFTER INSERT ON routines REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_routines_update AFTER UPDATE ON routines REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_routines_delete AFTER DELETE ON routines REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_routine_completions_insert AFTER INSERT ON routine_completions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_routine_completions_update AFTER UPDATE ON routine_completions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_routine_completions_delete AFTER DELETE ON routine_completions REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('routines');--> statement-breakpoint
CREATE TRIGGER live_entitlements_insert AFTER INSERT ON entitlements REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('account');--> statement-breakpoint
CREATE TRIGGER live_entitlements_update AFTER UPDATE ON entitlements REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('account');--> statement-breakpoint
CREATE TRIGGER live_entitlements_delete AFTER DELETE ON entitlements REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('account');--> statement-breakpoint
CREATE TRIGGER live_admins_insert AFTER INSERT ON admins REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('admin');--> statement-breakpoint
CREATE TRIGGER live_admins_update AFTER UPDATE ON admins REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('admin');--> statement-breakpoint
CREATE TRIGGER live_admins_delete AFTER DELETE ON admins REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('admin');--> statement-breakpoint
CREATE TRIGGER live_product_scan_reports_insert AFTER INSERT ON product_scan_reports REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
CREATE TRIGGER live_product_scan_reports_update AFTER UPDATE ON product_scan_reports REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
CREATE TRIGGER live_product_scan_reports_delete AFTER DELETE ON product_scan_reports REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
CREATE TRIGGER live_blocked_phones_insert AFTER INSERT ON blocked_phones REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('phones');--> statement-breakpoint
CREATE TRIGGER live_blocked_phones_update AFTER UPDATE ON blocked_phones REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('phones');--> statement-breakpoint
CREATE TRIGGER live_blocked_phones_delete AFTER DELETE ON blocked_phones REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('phones');--> statement-breakpoint
CREATE TRIGGER live_app_config_insert AFTER INSERT ON app_config REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('settings');--> statement-breakpoint
CREATE TRIGGER live_app_config_update AFTER UPDATE ON app_config REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('settings');--> statement-breakpoint
CREATE TRIGGER live_app_config_delete AFTER DELETE ON app_config REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('settings');--> statement-breakpoint
CREATE TRIGGER live_admin_actions_insert AFTER INSERT ON admin_actions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('activity');--> statement-breakpoint
CREATE TRIGGER live_users_insert AFTER INSERT ON users REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('users');--> statement-breakpoint
CREATE TRIGGER live_users_delete AFTER DELETE ON users REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('users');--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_users() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The app sends its profile on every launch: only a real change counts.
  PERFORM live_note(ARRAY(
    SELECT 'user:' || n.id || '|account' FROM changed n JOIN before o USING (id)
    WHERE to_jsonb(n) - 'updated_at' IS DISTINCT FROM to_jsonb(o) - 'updated_at'));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_users: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_users_update AFTER UPDATE ON users REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_users();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_frames() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT DISTINCT 'user:' || s.user_id || '|simulations' FROM changed c JOIN simulations s ON s.id = c.simulation_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_frames: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_simulation_frames_insert AFTER INSERT ON simulation_frames REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_frames();--> statement-breakpoint
CREATE TRIGGER live_simulation_frames_update AFTER UPDATE ON simulation_frames REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_frames();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_orders() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'user:' || o.user_id || '|orders', 'order:' || o.guest_token_hash || '|order', 'shop:' || o.shop_id || '|orders', 'admin|orders'
    ]) FROM changed o));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_orders: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_orders_insert AFTER INSERT ON orders REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_orders();--> statement-breakpoint
CREATE TRIGGER live_orders_update AFTER UPDATE ON orders REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_orders();--> statement-breakpoint
CREATE TRIGGER live_orders_delete AFTER DELETE ON orders REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_orders();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_returns() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'user:' || o.user_id || '|orders', 'order:' || o.guest_token_hash || '|order', 'shop:' || o.shop_id || '|orders', 'admin|orders'
    ]) FROM changed c JOIN orders o ON o.id = c.order_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_returns: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_return_requests_insert AFTER INSERT ON return_requests REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_returns();--> statement-breakpoint
CREATE TRIGGER live_return_requests_update AFTER UPDATE ON return_requests REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_returns();--> statement-breakpoint
CREATE TRIGGER live_return_requests_delete AFTER DELETE ON return_requests REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_returns();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_offers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'shop:' || f.shop_id || '|products', 'product:' || p.slug || '|offers', 'storefront:' || s.slug || '|products', 'admin|products'
    ]) FROM changed f JOIN catalog_products p ON p.id = f.product_id JOIN shops s ON s.id = f.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_offers: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_offers_insert AFTER INSERT ON offers REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offers();--> statement-breakpoint
CREATE TRIGGER live_offers_update AFTER UPDATE ON offers REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offers();--> statement-breakpoint
CREATE TRIGGER live_offers_delete AFTER DELETE ON offers REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offers();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_offer_variants() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'shop:' || f.shop_id || '|products', 'product:' || p.slug || '|offers', 'storefront:' || s.slug || '|products', 'admin|products'
    ]) FROM changed c JOIN offers f ON f.id = c.offer_id JOIN catalog_products p ON p.id = f.product_id JOIN shops s ON s.id = f.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_offer_variants: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_offer_variants_insert AFTER INSERT ON offer_variants REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offer_variants();--> statement-breakpoint
CREATE TRIGGER live_offer_variants_update AFTER UPDATE ON offer_variants REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offer_variants();--> statement-breakpoint
CREATE TRIGGER live_offer_variants_delete AFTER DELETE ON offer_variants REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_offer_variants();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_reviews() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'user:' || c.user_id || '|orders', 'shop:' || c.shop_id || '|orders', 'product:' || p.slug || '|reviews', 'storefront:' || s.slug || '|reviews', 'admin|reviews'
    ]) FROM changed c JOIN catalog_products p ON p.id = c.product_id JOIN shops s ON s.id = c.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_reviews: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_reviews_insert AFTER INSERT ON reviews REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_reviews();--> statement-breakpoint
CREATE TRIGGER live_reviews_update AFTER UPDATE ON reviews REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_reviews();--> statement-breakpoint
CREATE TRIGGER live_reviews_delete AFTER DELETE ON reviews REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_reviews();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_catalog() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['product:' || c.slug || '|product', 'shop:' || c.created_by_shop_id || '|products', 'admin|products']) FROM changed c
    UNION SELECT 'shop:' || f.shop_id || '|products' FROM changed c JOIN offers f ON f.product_id = c.id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_catalog: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_catalog_products_insert AFTER INSERT ON catalog_products REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_catalog();--> statement-breakpoint
CREATE TRIGGER live_catalog_products_update AFTER UPDATE ON catalog_products REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_catalog();--> statement-breakpoint
CREATE TRIGGER live_catalog_products_delete AFTER DELETE ON catalog_products REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_catalog();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_variants() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['product:' || p.slug || '|product', 'admin|products']) FROM changed c JOIN catalog_products p ON p.id = c.product_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_variants: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_product_variants_insert AFTER INSERT ON product_variants REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_variants();--> statement-breakpoint
CREATE TRIGGER live_product_variants_update AFTER UPDATE ON product_variants REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_variants();--> statement-breakpoint
CREATE TRIGGER live_product_variants_delete AFTER DELETE ON product_variants REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_variants();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_shops() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['shop:' || c.id || '|shop', 'storefront:' || c.slug || '|shop', 'admin|shops']) FROM changed c));
  -- Its products appear or leave with it.
  IF TG_OP = 'UPDATE' THEN
    PERFORM live_note(ARRAY(
      SELECT DISTINCT 'product:' || p.slug || '|offers' FROM changed n JOIN before o USING (id) JOIN offers f ON f.shop_id = n.id JOIN catalog_products p ON p.id = f.product_id
      WHERE n.status IS DISTINCT FROM o.status OR n.listings_hidden_at IS DISTINCT FROM o.listings_hidden_at));
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_shops: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shops_insert AFTER INSERT ON shops REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shops();--> statement-breakpoint
CREATE TRIGGER live_shops_update AFTER UPDATE ON shops REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shops();--> statement-breakpoint
CREATE TRIGGER live_shops_delete AFTER DELETE ON shops REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shops();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_zones() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['shop:' || s.id || '|shop', 'storefront:' || s.slug || '|shop']) FROM changed c JOIN shops s ON s.id = c.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_zones: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_delivery_zones_insert AFTER INSERT ON shop_delivery_zones REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_zones();--> statement-breakpoint
CREATE TRIGGER live_shop_delivery_zones_update AFTER UPDATE ON shop_delivery_zones REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_zones();--> statement-breakpoint
CREATE TRIGGER live_shop_delivery_zones_delete AFTER DELETE ON shop_delivery_zones REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_zones();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_members() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['user:' || c.user_id || '|shop', 'shop:' || c.shop_id || '|team']) FROM changed c));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_members: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_members_insert AFTER INSERT ON shop_members REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_members();--> statement-breakpoint
CREATE TRIGGER live_shop_members_update AFTER UPDATE ON shop_members REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_members();--> statement-breakpoint
CREATE TRIGGER live_shop_members_delete AFTER DELETE ON shop_members REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_members();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_invites() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT 'shop:' || c.shop_id || '|team' FROM changed c));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_invites: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_invites_insert AFTER INSERT ON shop_invites REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_invites();--> statement-breakpoint
CREATE TRIGGER live_shop_invites_update AFTER UPDATE ON shop_invites REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_invites();--> statement-breakpoint
CREATE TRIGGER live_shop_invites_delete AFTER DELETE ON shop_invites REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_invites();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_shop_office() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['shop:' || c.shop_id || '|shop', 'admin|shops']) FROM changed c));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_shop_office: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_shop_verifications_insert AFTER INSERT ON shop_verifications REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_office();--> statement-breakpoint
CREATE TRIGGER live_shop_verifications_update AFTER UPDATE ON shop_verifications REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_office();--> statement-breakpoint
CREATE TRIGGER live_shop_actions_insert AFTER INSERT ON shop_actions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_shop_office();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_corrections() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY['shop:' || c.shop_id || '|products', 'admin|products']) FROM changed c));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_corrections: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_product_corrections_insert AFTER INSERT ON product_corrections REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_corrections();--> statement-breakpoint
CREATE TRIGGER live_product_corrections_update AFTER UPDATE ON product_corrections REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_corrections();--> statement-breakpoint
CREATE TRIGGER live_product_corrections_delete AFTER DELETE ON product_corrections REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_corrections();
