ALTER TABLE "users" ADD COLUMN "city_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- What buyers can find changed (PLAN.md 7.13): a product came, was approved, left, is back in stock or
-- sold out, on sale, or a shop now delivers elsewhere. One note, "catalog:all|products", for every open
-- list on the phone and the website; a price or stock count alone is told to its product's page (0038).
CREATE OR REPLACE FUNCTION catalog_products_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (SELECT 1 FROM changed n JOIN before o USING (id) WHERE 'published' IN (n.status::text, o.status::text)
      AND to_jsonb(n) - ARRAY['updated_at', 'search_vector', 'search_text'] IS DISTINCT FROM to_jsonb(o) - ARRAY['updated_at', 'search_vector', 'search_text']) THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  ELSIF EXISTS (SELECT 1 FROM changed WHERE status = 'published') THEN
    PERFORM live_note(ARRAY['catalog:all|products']);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_products_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_catalog_products_insert AFTER INSERT ON catalog_products REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_products_moved();--> statement-breakpoint
CREATE TRIGGER catalog_catalog_products_update AFTER UPDATE ON catalog_products REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_products_moved();--> statement-breakpoint
CREATE TRIGGER catalog_catalog_products_delete AFTER DELETE ON catalog_products REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_products_moved();--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_offers_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (SELECT 1 FROM changed n JOIN before o USING (id) JOIN catalog_products p ON p.id = n.product_id WHERE n.status IS DISTINCT FROM o.status AND p.status = 'published') THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  ELSIF EXISTS (SELECT 1 FROM changed c JOIN catalog_products p ON p.id = c.product_id WHERE c.status = 'live' AND p.status = 'published') THEN
    PERFORM live_note(ARRAY['catalog:all|products']);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_offers_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_offers_insert AFTER INSERT ON offers REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_offers_moved();--> statement-breakpoint
CREATE TRIGGER catalog_offers_update AFTER UPDATE ON offers REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_offers_moved();--> statement-breakpoint
CREATE TRIGGER catalog_offers_delete AFTER DELETE ON offers REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_offers_moved();--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_stock_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (SELECT 1 FROM changed n JOIN before o USING (id) JOIN offers f ON f.id = n.offer_id JOIN catalog_products p ON p.id = f.product_id
      WHERE (n.active AND n.stock > n.reserved) IS DISTINCT FROM (o.active AND o.stock > o.reserved) AND f.status = 'live' AND p.status = 'published') THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  ELSIF EXISTS (SELECT 1 FROM changed c JOIN offers f ON f.id = c.offer_id JOIN catalog_products p ON p.id = f.product_id WHERE c.active AND c.stock > c.reserved AND f.status = 'live' AND p.status = 'published') THEN
    PERFORM live_note(ARRAY['catalog:all|products']);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_stock_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_offer_variants_insert AFTER INSERT ON offer_variants REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_stock_moved();--> statement-breakpoint
CREATE TRIGGER catalog_offer_variants_update AFTER UPDATE ON offer_variants REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_stock_moved();--> statement-breakpoint
CREATE TRIGGER catalog_offer_variants_delete AFTER DELETE ON offer_variants REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_stock_moved();--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_shops_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (SELECT 1 FROM changed n JOIN before o USING (id) WHERE (n.status, n.listings_hidden_at IS NULL, n.name) IS DISTINCT FROM (o.status, o.listings_hidden_at IS NULL, o.name)) THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_shops_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_shops_update AFTER UPDATE ON shops REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_shops_moved();--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_zones_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM changed c JOIN shops s ON s.id = c.shop_id WHERE s.status = 'approved') THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_zones_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_shop_delivery_zones_insert AFTER INSERT ON shop_delivery_zones REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_zones_moved();--> statement-breakpoint
CREATE TRIGGER catalog_shop_delivery_zones_delete AFTER DELETE ON shop_delivery_zones REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_zones_moved();--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_deals_moved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM changed) THEN PERFORM live_note(ARRAY['catalog:all|products']); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'catalog_deals_moved: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER catalog_promotion_offers_insert AFTER INSERT ON promotion_offers REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_deals_moved();--> statement-breakpoint
CREATE TRIGGER catalog_promotion_offers_delete AFTER DELETE ON promotion_offers REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_deals_moved();--> statement-breakpoint
CREATE TRIGGER catalog_promotions_update AFTER UPDATE ON promotions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION catalog_deals_moved();
