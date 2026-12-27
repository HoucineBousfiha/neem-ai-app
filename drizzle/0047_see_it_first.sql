CREATE TABLE "products_to_try" (
	"user_id" text NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_to_try_user_id_product_id_pk" PRIMARY KEY("user_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "catalog_product_id" uuid;--> statement-breakpoint
ALTER TABLE "products_to_try" ADD CONSTRAINT "products_to_try_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products_to_try" ADD CONSTRAINT "products_to_try_product_id_catalog_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routines" ADD CONSTRAINT "routines_catalog_product_id_catalog_products_id_fk" FOREIGN KEY ("catalog_product_id") REFERENCES "public"."catalog_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- A product's 6-character code, typed in the app to open what was found on the website: from its id, never stored.
CREATE OR REPLACE FUNCTION product_try_code(id uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$ select upper(substr(md5(id::text), 1, 6)) $$;--> statement-breakpoint
CREATE INDEX "catalog_products_try_code_idx" ON "catalog_products" (product_try_code("id")) WHERE "simulation" = 'eligible';--> statement-breakpoint
-- Live updates (0038): what waits to be tried shows in the app as soon as it is kept on the website.
CREATE TRIGGER live_products_to_try_insert AFTER INSERT ON products_to_try REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('to_try');--> statement-breakpoint
CREATE TRIGGER live_products_to_try_delete AFTER DELETE ON products_to_try REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_own('to_try');--> statement-breakpoint
-- Dark circles, puffiness and fine lines, in the words search reads.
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
    when 'dark_circles' then 'dark circles cernes الهالات السوداء'
    when 'puffiness' then 'puffiness puffy eye bags poches sous les yeux الانتفاخ'
    when 'fine_lines' then 'fine lines wrinkles rides ridules الخطوط الدقيقة التجاعيد'
    when 'flaking' then 'flaking desquamation تقشر'
    when 'dullness' then 'dullness teint terne بشرة باهتة'
    else replace(concern, '_', ' ')
  end
$$;
