-- Catalog search (PLAN.md 7.2): full text + trigram over one normalized text per product.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
ALTER TABLE "catalog_products" ADD COLUMN "search_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_products" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', search_text)) STORED;--> statement-breakpoint
CREATE INDEX "catalog_products_search_idx" ON "catalog_products" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "catalog_products_search_trgm_idx" ON "catalog_products" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
-- Lower case, no accents, no Arabic diacritics or tatweel, one alef, single spaces. The app's
-- search query goes through the same function, so both sides compare alike.
CREATE OR REPLACE FUNCTION catalog_search_normalize(value text) RETURNS text LANGUAGE sql STABLE AS $$
  select trim(regexp_replace(regexp_replace(translate(lower(public.unaccent(coalesce(value, ''))), 'أإآ', 'ااا'), '[\u064B-\u0652\u0640]', '', 'g'), '\s+', ' ', 'g'))
$$;--> statement-breakpoint
-- A skin concern's words in English, French and Arabic (the app's skinConcerns labels).
CREATE OR REPLACE FUNCTION catalog_concern_words(concern text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  select case concern
    when 'acne' then 'acne acné حب الشباب'
    when 'blackheads' then 'blackheads points noirs الرؤوس السوداء'
    when 'excess_oil' then 'excess oil oily sebum excès de sébum gras الدهون الزائدة'
    when 'dark_spots' then 'dark spots taches pigmentaires البقع الداكنة'
    when 'uneven_tone' then 'uneven tone teint irrégulier لون غير موحد'
    when 'redness' then 'redness rougeurs الاحمرار'
    when 'dryness' then 'dryness dry sécheresse peau sèche الجفاف'
    when 'uneven_texture' then 'uneven texture texture irrégulière ملمس غير متجانس'
    when 'large_pores' then 'large pores pores dilatés المسام الواسعة'
    when 'flaking' then 'flaking desquamation تقشر'
    when 'dullness' then 'dullness teint terne بشرة باهتة'
    else replace(concern, '_', ' ')
  end
$$;--> statement-breakpoint
-- What search reads for a product: its name, brand, category (and parent) in every language,
-- concerns and INCI ingredients.
CREATE OR REPLACE FUNCTION catalog_search_text_for(product catalog_products) RETURNS text LANGUAGE sql STABLE AS $$
  select catalog_search_normalize(concat_ws(' ',
    product.name,
    (select b.name from brands b where b.id = product.brand_id),
    (select concat_ws(' ', c.names->>'en', c.names->>'fr', c.names->>'ar', pc.names->>'en', pc.names->>'fr', pc.names->>'ar')
       from categories c left join categories pc on pc.id = c.parent_id where c.id = product.category_id),
    (select string_agg(catalog_concern_words(concern), ' ') from unnest(product.concerns) as concern),
    (select string_agg(inci, ' ') from jsonb_array_elements_text(coalesce(product.ingredients->'inci', '[]'::jsonb)) as inci)
  ))
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION catalog_products_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.search_text := catalog_search_text_for(NEW);
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER catalog_products_search BEFORE INSERT OR UPDATE OF name, brand_id, category_id, concerns, ingredients ON catalog_products
  FOR EACH ROW EXECUTE FUNCTION catalog_products_search_trigger();--> statement-breakpoint
-- A renamed brand or category is found under its new name.
CREATE OR REPLACE FUNCTION catalog_search_refresh_related() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'brands' THEN
    UPDATE catalog_products p SET search_text = catalog_search_text_for(p) WHERE p.brand_id = NEW.id;
  ELSE
    UPDATE catalog_products p SET search_text = catalog_search_text_for(p)
      WHERE p.category_id = NEW.id OR p.category_id IN (SELECT id FROM categories WHERE parent_id = NEW.id);
  END IF;
  RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER brands_search AFTER UPDATE OF name ON brands FOR EACH ROW EXECUTE FUNCTION catalog_search_refresh_related();--> statement-breakpoint
CREATE TRIGGER categories_search AFTER UPDATE OF names ON categories FOR EACH ROW EXECUTE FUNCTION catalog_search_refresh_related();--> statement-breakpoint
UPDATE catalog_products p SET search_text = catalog_search_text_for(p);
