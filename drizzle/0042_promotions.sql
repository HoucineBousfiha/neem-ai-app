CREATE TABLE "offer_price_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"offer_variant_id" uuid NOT NULL,
	"price" integer NOT NULL,
	"since" timestamp with time zone NOT NULL,
	"until" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promotion_offers" (
	"promotion_id" uuid NOT NULL,
	"offer_id" uuid NOT NULL,
	CONSTRAINT "promotion_offers_promotion_id_offer_id_pk" PRIMARY KEY("promotion_id","offer_id")
);
--> statement-breakpoint
CREATE TABLE "promotions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"shop_id" uuid NOT NULL,
	"percent" smallint NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"stopped_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promotions_percent_check" CHECK ("promotions"."percent" between 5 and 70),
	CONSTRAINT "promotions_days_check" CHECK ("promotions"."ends_at" > "promotions"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "offer_price_history" ADD CONSTRAINT "offer_price_history_offer_variant_id_offer_variants_id_fk" FOREIGN KEY ("offer_variant_id") REFERENCES "public"."offer_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_offers" ADD CONSTRAINT "promotion_offers_promotion_id_promotions_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."promotions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_offers" ADD CONSTRAINT "promotion_offers_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "offer_price_history_variant_idx" ON "offer_price_history" USING btree ("offer_variant_id","until");--> statement-breakpoint
CREATE INDEX "promotion_offers_offer_idx" ON "promotion_offers" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "promotions_shop_idx" ON "promotions" USING btree ("shop_id","ends_at");--> statement-breakpoint
-- What a price was, and from when until when. Never breaks a save.
CREATE OR REPLACE FUNCTION note_offer_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO offer_price_history (offer_variant_id, price, since)
  VALUES (OLD.id, OLD.price, coalesce(
    (SELECT max(until) FROM offer_price_history WHERE offer_variant_id = OLD.id),
    (SELECT created_at FROM offers WHERE id = OLD.offer_id)));
  -- The latest one stays however old: the next price starts where it ended.
  DELETE FROM offer_price_history WHERE offer_variant_id = OLD.id AND until < now() - interval '60 days'
    AND until < (SELECT max(until) FROM offer_price_history WHERE offer_variant_id = OLD.id);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'note_offer_price: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER note_offer_price AFTER UPDATE OF price ON offer_variants FOR EACH ROW WHEN (OLD.price IS DISTINCT FROM NEW.price) EXECUTE FUNCTION note_offer_price();--> statement-breakpoint
-- offer_variants as buyers see it now (src/db/schema.ts, offerVariantsNow): the promotion's price while
-- one runs (promoPrice in src/shared/marketplace/promotions.ts), over the shop's lowest usual price of
-- the last 30 days. A price that stood less than a day (a slip, put right) isn't counted.
CREATE VIEW offer_variants_now AS
SELECT ov.id, ov.offer_id, ov.variant_id,
  coalesce(promo.price, ov.price) AS price,
  CASE WHEN promo.price IS NULL THEN ov.compare_at_price
       WHEN least(ov.price, was.lowest) > promo.price THEN least(ov.price, was.lowest) END AS compare_at_price,
  ov.stock, ov.reserved, ov.active, promo.until AS promo_until
FROM offer_variants ov
LEFT JOIN LATERAL (
  SELECT greatest(1, round(ov.price * (100 - pr.percent) / 1000.0)::int * 10) AS price,
    ((pr.ends_at - interval '1 second') AT TIME ZONE 'Africa/Casablanca')::date AS until
  FROM promotion_offers po JOIN promotions pr ON pr.id = po.promotion_id
  WHERE po.offer_id = ov.offer_id AND pr.stopped_at IS NULL AND pr.starts_at <= now() AND pr.ends_at > now()
  ORDER BY pr.percent DESC LIMIT 1
) promo ON true
LEFT JOIN LATERAL (
  SELECT min(h.price) AS lowest FROM offer_price_history h
  WHERE promo.price IS NOT NULL AND h.offer_variant_id = ov.id
    AND h.until > now() - interval '30 days' AND h.until - h.since >= interval '1 day'
) was ON true;--> statement-breakpoint
-- Live updates (0038): the shop's own screens, the products' pages, the shop's page and the admin.
CREATE OR REPLACE FUNCTION live_promotion_offers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'shop:' || f.shop_id || '|products', 'product:' || p.slug || '|offers', 'storefront:' || s.slug || '|products', 'admin|products'
    ]) FROM changed c JOIN offers f ON f.id = c.offer_id JOIN catalog_products p ON p.id = f.product_id JOIN shops s ON s.id = f.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_promotion_offers: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_promotion_offers_insert AFTER INSERT ON promotion_offers REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_promotion_offers();--> statement-breakpoint
CREATE TRIGGER live_promotion_offers_delete AFTER DELETE ON promotion_offers REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_promotion_offers();--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_promotions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM live_note(ARRAY(SELECT unnest(ARRAY[
      'shop:' || f.shop_id || '|products', 'product:' || p.slug || '|offers', 'storefront:' || s.slug || '|products', 'admin|products'
    ]) FROM changed c JOIN promotion_offers po ON po.promotion_id = c.id JOIN offers f ON f.id = po.offer_id JOIN catalog_products p ON p.id = f.product_id JOIN shops s ON s.id = f.shop_id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'live_promotions: %', SQLERRM;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER live_promotions_update AFTER UPDATE ON promotions REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_promotions();
