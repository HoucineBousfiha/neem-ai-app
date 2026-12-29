// Copied from src/lib/server/marketplace/catalog.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Server-only: public catalog reads for the marketplace (Home, product pages; PLAN.md 7.2). Only
// published products with a live offer from an approved shop show, and only offers from shops that
// deliver to one of the cities the buyer looks at (their area, PLAN.md 7.17). Of a product's offers,
// one delivered to where their orders go always comes before a cheaper one that isn't.

import { and, asc, eq, sql, type SQL } from "drizzle-orm";

import { db } from "@neem/db";
import { brands, catalogProducts, categories, cities, offers, offerVariantsNow, productVariants, shopDeliveryZones, shops, type ProductImage } from "@neem/db/schema";
import { type Area, EVERYWHERE, isCityId, isOneCity, parseArea, shownFirst } from "@neem/shared/marketplace/area";
import { quoteDelivery, type DeliveryQuote, type LocalizedText } from "@neem/shared/marketplace";

/** A listing as a card shows it: the product and its best (cheapest in-stock) offer. */
export type ListingCard = {
  slug: string;
  name: string;
  brand: string;
  /** The category's icon name, drawn while the product has no photo. */
  icon: string | null;
  categoryId: string;
  imagePath: string | null;
  /** How many photos its page has. */
  photoCount: number;
  simulatable: boolean;
  price: number;
  compareAtPrice: number | null;
  /** The best offer's variant: what Add puts in the cart. */
  offerVariantId: string;
  shop: { slug: string; name: string; verified: boolean };
  /** How many shops sell it (to the cities shown). */
  shopCount: number;
  /** Its buyers' ratings, ×100 (4.8 ★ = 480); null until the first review. */
  ratingAvg: number | null;
  ratingCount: number;
  /** Its sizes: Add asks which one when there are several. */
  sizeCount: number;
  /** Where its shop delivers (city ids), when that leaves out the buyer's delivery city; null when it can be ordered. */
  cities: string[] | null;
};

/** A city id sent by the app, when it looks like one; anything else means no city. */
export const cityOf = (value: unknown) => (isCityId(value) ? value : null);
/** A category id, by the same rule. */
const slugOf = cityOf;
/** The `city` query parameter: the cities shown and where orders go ("casablanca.rabat"), or every city. */
export const areaParam = (request: Request) => parseArea(new URL(request.url).searchParams.get("city"));

const cityList = (cities: readonly string[]) =>
  sql.join(
    cities.map((city) => sql`${city}`),
    sql`, `,
  );
/** Whether the shop `s` delivers to one of these cities. */
export const deliversTo = (cities: readonly string[]) => sql`exists (select 1 from shop_delivery_zones z where z.shop_id = s.id and z.city_id in (${cityList(cities)}))`;

/** Shops whose offers can show: approved, listings not hidden by an admin, delivering to one of the cities (any, when null). */
export const sellingShop = (cities: readonly string[] | null) => sql`
  s.status = 'approved' and s.listings_hidden_at is null ${cities ? sql`and ${deliversTo(cities)}` : sql``}`;

/** How many shops with something on sale deliver to a city (a column over `cities`, for the city picker). */
export const shopsDeliveringTo = sql<number>`(
  select count(*)::int from shop_delivery_zones z
  join shops s on s.id = z.shop_id and ${sellingShop(null)}
  where z.city_id = cities.id and exists (
    select 1 from offers o
    join catalog_products p on p.id = o.product_id and p.status = 'published'
    join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
    where o.shop_id = s.id and o.status = 'live'))`;

/** Whether the shop `s` delivers to where the buyer's orders go. Known without asking when only that city is shown. */
export const deliversHere = (area: Area) => (area.city === null || isOneCity(area) ? sql`true` : deliversTo([area.city]));

/** Where a shop delivers, in the cities' order, for what it doesn't deliver here (`here` and `shopId` are columns); null otherwise. */
export const citiesUnless = (here: SQL, shopId: SQL) => sql`
  case when ${here} then null else (
    select coalesce(array_agg(z.city_id order by ci.sort_order), '{}') from shop_delivery_zones z join cities ci on ci.id = z.city_id and ci.active where z.shop_id = ${shopId}
  ) end as cities`;

export type CardRow = {
  offer_variant_id: string;
  category_id: string;
  slug: string;
  name: string;
  brand: string;
  icon: string | null;
  images: ProductImage[];
  simulatable: boolean;
  price: number;
  compare_at_price: number | null;
  shop_slug: string;
  shop_name: string;
  verified: boolean;
  shop_count: number;
  rating_avg: number | null;
  rating_count: number;
  size_count: number;
  cities: string[] | null;
};

/** A product's rating and sizes for a card's query (`CardRow`), from its visible reviews. `id` is the product's id column. */
export const cardColumns = (id: SQL) => sql`
  (select round(avg(r.product_rating) * 100)::int from reviews r where r.product_id = ${id} and r.status = 'visible') as rating_avg,
  (select count(*)::int from reviews r where r.product_id = ${id} and r.status = 'visible') as rating_count,
  (select count(*)::int from product_variants pv where pv.product_id = ${id} and pv.active) as size_count`;

/**
 * Cards for published products with a buyable offer. `where` and `order` are SQL over `p` (the
 * product), `best` (its cheapest offer, one delivered `here` first) and `counts` (its shop count). `from` keeps the offers of some
 * shops only (SQL over `o`, the offer): the card then shows one of theirs.
 */
export async function listingCards({ area, from, where, order, limit }: { area: Area; from?: SQL; where?: SQL; order: SQL; limit: number }): Promise<ListingCard[]> {
  const { rows } = await db.execute<CardRow>(sql`
    with best as (
      select distinct on (o.product_id) o.product_id, ov.id as offer_variant_id, ov.price, ov.compare_at_price, s.slug as shop_slug, s.name as shop_name, s.verified_at is not null as verified, o.created_at as offered_at, s.id as shop_id, ${deliversHere(area)} as here
      from offers o
      join shops s on s.id = o.shop_id and ${sellingShop(area.shown)}
      join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
      where o.status = 'live' ${from ? sql`and ${from}` : sql``}
      order by o.product_id, here desc, ov.price asc
    ), counts as (
      select o.product_id, count(distinct o.shop_id)::int as shop_count
      from offers o
      join shops s on s.id = o.shop_id and ${sellingShop(area.shown)}
      where o.status = 'live'
      group by o.product_id
    )
    select best.offer_variant_id, c.id as category_id, p.slug, p.name, b.name as brand, c.icon, p.images, p.simulation = 'eligible' as simulatable,
      best.price, best.compare_at_price, best.shop_slug, best.shop_name, best.verified, counts.shop_count,
      ${cardColumns(sql`p.id`)}, ${citiesUnless(sql`best.here`, sql`best.shop_id`)}
    from catalog_products p
    join brands b on b.id = p.brand_id
    join categories c on c.id = p.category_id
    join best on best.product_id = p.id
    join counts on counts.product_id = p.id
    where p.status = 'published' ${where ? sql`and ${where}` : sql``}
    order by ${order}
    limit ${limit}`);
  return rows.map((row) => toListingCard(row, area));
}

/** A card from a row of the listing query (`listingCards`, search). */
export function toListingCard(row: CardRow, area: Area): ListingCard {
  return {
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    icon: row.icon,
    categoryId: row.category_id,
    imagePath: row.images[0]?.path ?? null,
    photoCount: row.images.length,
    simulatable: row.simulatable,
    price: row.price,
    compareAtPrice: row.compare_at_price !== null && row.compare_at_price > row.price ? row.compare_at_price : null,
    offerVariantId: row.offer_variant_id,
    shop: { slug: row.shop_slug, name: row.shop_name, verified: row.verified },
    shopCount: row.shop_count,
    ratingAvg: row.rating_avg,
    ratingCount: row.rating_count,
    sizeCount: row.size_count,
    cities: row.cities && shownFirst(row.cities, area),
  };
}

export type ShopSummary = {
  slug: string;
  name: string;
  logoPath: string | null;
  verified: boolean;
  /** ×100 (4.8 ★ = 480); null until the first review. */
  ratingAvg: number | null;
  ratingCount: number;
  city: LocalizedText | null;
  /** Products it sells live. */
  productCount: number;
  /** Where it delivers, when that leaves out the buyer's delivery city; null when it delivers there. */
  cities: string[] | null;
};

/** Approved shops for Home, of the cities shown: those delivering to the buyer, then verified and best rated, first. */
export function shopSummaries(area: Area, limit: number): Promise<ShopSummary[]> {
  return summaries(sql`here desc, verified desc, s.rating_avg desc nulls last, s.rating_count desc`, area, limit);
}

/** The approved shops among these, in any city. */
export function shopsForSlugs(slugs: string[]): Promise<ShopSummary[]> {
  if (slugs.length === 0) return Promise.resolve([]);
  const list = sql.join(
    slugs.map((slug) => sql`${slug}`),
    sql`, `,
  );
  return summaries(sql`s.name`, EVERYWHERE, slugs.length, sql`s.slug in (${list})`);
}

async function summaries(order: SQL, area: Area, limit: number, where?: SQL): Promise<ShopSummary[]> {
  const { rows } = await db.execute<{
    slug: string;
    name: string;
    logo_path: string | null;
    verified: boolean;
    rating_avg: number | null;
    rating_count: number;
    city: LocalizedText | null;
    product_count: number;
    cities: string[] | null;
  }>(sql`
    select s.slug, s.name, s.logo_path, s.verified_at is not null as verified, s.rating_avg, s.rating_count, ci.names as city, ${deliversHere(area)} as here,
      (select count(*)::int from offers o where o.shop_id = s.id and o.status = 'live') as product_count, ${citiesUnless(deliversHere(area), sql`s.id`)}
    from shops s
    left join cities ci on ci.id = s.city_id
    where ${sellingShop(area.shown)} ${where ? sql`and ${where}` : sql``}
    order by ${order}
    limit ${limit}`);
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    logoPath: row.logo_path,
    verified: row.verified,
    ratingAvg: row.rating_avg,
    ratingCount: row.rating_count,
    city: row.city,
    productCount: row.product_count,
    cities: row.cities && shownFirst(row.cities, area),
  }));
}

/** A shop in Explore's Shops list: also a few of its products, and whether some are on sale. */
export type ShopListing = ShopSummary & {
  deals: boolean;
  products: { slug: string; imagePath: string | null; icon: string | null }[];
};
export type ShopList = {
  shops: ShopListing[];
  total: number;
  /** How many each filter would leave, with the other one as it is. */
  facets: { deals: number; verified: number };
};
export type ShopListFilters = { area: Area; category: string | null; deals: boolean; verified: boolean };

const MAX_SHOPS = 100;
/** Photos on a shop's card. */
const SHOP_PHOTOS = 4;

/** The shops list's filters in an address: `category`, `deal=1`, `verified=1`. */
export const parseShopList = (params: URLSearchParams, area: Area): ShopListFilters => ({
  area,
  category: slugOf(params.get("category")),
  deals: params.get("deal") === "1",
  verified: params.get("verified") === "1",
});

/**
 * Explore's Shops (PLAN.md 7.16): the approved shops delivering to the cities shown: those
 * delivering to the buyer first, then verified and best rated, those with nothing on sale last. With a category, the shops selling in it: their count and
 * photos are then of that category.
 */
export async function shopList({ area, category, deals, verified }: ShopListFilters): Promise<ShopList> {
  const { rows } = await db.execute<{
    shops: number;
    with_deals: number;
    with_verified: number;
    slug: string | null;
    name: string;
    logo_path: string | null;
    verified: boolean;
    rating_avg: number | null;
    rating_count: number;
    city: LocalizedText | null;
    product_count: number;
    deals: boolean;
    cities: string[] | null;
    products: ShopListing["products"] | null;
  }>(sql`
    with sold as (
      select o.id as offer_id, o.shop_id, p.id as product_id, p.slug, p.images -> 0 ->> 'path' as image_path, p.created_at, c.icon
      from offers o
      join catalog_products p on p.id = o.product_id and p.status = 'published'
      join categories c on c.id = p.category_id
      where o.status = 'live' ${category ? sql`and (p.category_id = ${category} or c.parent_id = ${category})` : sql``}
    ), listed as (
      select s.id, s.slug, s.name, s.logo_path, s.verified_at is not null as verified, s.rating_avg, s.rating_count, ci.names as city, ${deliversHere(area)} as here, ${citiesUnless(deliversHere(area), sql`s.id`)},
        (select count(*)::int from sold where sold.shop_id = s.id) as product_count,
        exists (
          select 1 from sold
          join offer_variants_now ov on ov.offer_id = sold.offer_id and ov.active and ov.stock > ov.reserved
          where sold.shop_id = s.id and ov.compare_at_price > ov.price
        ) as deals
      from shops s
      left join cities ci on ci.id = s.city_id
      where ${sellingShop(area.shown)} ${category ? sql`and exists (select 1 from sold where sold.shop_id = s.id)` : sql``}
    ), counts as (
      select
        (count(*) filter (where (not ${deals}::boolean or deals) and (not ${verified}::boolean or verified)))::int as shops,
        (count(*) filter (where deals and (not ${verified}::boolean or verified)))::int as with_deals,
        (count(*) filter (where verified and (not ${deals}::boolean or deals)))::int as with_verified
      from listed
    ), page as (
      select * from listed
      where (not ${deals}::boolean or deals) and (not ${verified}::boolean or verified)
      order by product_count > 0 desc, here desc, verified desc, rating_avg desc nulls last, rating_count desc, name
      limit ${MAX_SHOPS}
    )
    select counts.*, page.*, (
      select json_agg(json_build_object('slug', few.slug, 'imagePath', few.image_path, 'icon', few.icon) order by few.image_path is null, few.created_at desc)
      from (
        select sold.slug, sold.image_path, sold.icon, sold.created_at from sold
        where sold.shop_id = page.id
        order by sold.image_path is null, sold.created_at desc
        limit ${SHOP_PHOTOS}
      ) few
    ) as products
    from counts
    left join page on true
    order by page.product_count > 0 desc, page.here desc, page.verified desc, page.rating_avg desc nulls last, page.rating_count desc, page.name`);
  const [counts] = rows;
  return {
    shops: rows.flatMap((row) =>
      row.slug === null
        ? []
        : [
            {
              slug: row.slug,
              name: row.name,
              logoPath: row.logo_path,
              verified: row.verified,
              ratingAvg: row.rating_avg,
              ratingCount: row.rating_count,
              city: row.city,
              productCount: row.product_count,
              cities: row.cities && shownFirst(row.cities, area),
              deals: row.deals,
              products: row.products ?? [],
            },
          ],
    ),
    total: counts?.shops ?? 0,
    facets: { deals: counts?.with_deals ?? 0, verified: counts?.with_verified ?? 0 },
  };
}

export type BrandSummary = { slug: string; name: string; logoPath: string | null };

/** Brands with at least one product on sale, the ones with the most products first. */
export async function brandSummaries(limit: number): Promise<BrandSummary[]> {
  const { rows } = await db.execute<{ slug: string; name: string; logo_path: string | null }>(sql`
    select b.slug, b.name, b.logo_path
    from brands b
    join catalog_products p on p.brand_id = b.id and p.status = 'published'
    where b.status = 'active' and exists (select 1 from offers o where o.product_id = p.id and o.status = 'live')
    group by b.id
    order by count(p.id) desc, b.name
    limit ${limit}`);
  return rows.map((row) => ({ slug: row.slug, name: row.name, logoPath: row.logo_path }));
}

export type HomeSections = {
  popular: ListingCard[];
  deals: ListingCard[];
  newest: ListingCard[];
  shops: ShopSummary[];
  brands: BrandSummary[];
};

/**
 * Home's sections for the cities shown: popular products (sold by the most shops until orders can rank
 * them), deals, new arrivals, shops and brands. What can be ordered to the buyer's city comes first,
 * except among the new arrivals, which stay by date.
 */
export async function homeSections(area: Area): Promise<HomeSections> {
  const [popular, deals, newest, shops, brands] = await Promise.all([
    listingCards({ area, order: sql`best.here desc, counts.shop_count desc, p.created_at desc`, limit: 10 }),
    listingCards({
      area,
      where: sql`best.compare_at_price > best.price`,
      order: sql`best.here desc, (best.compare_at_price - best.price)::float / best.compare_at_price desc`,
      limit: 10,
    }),
    listingCards({ area, order: sql`p.created_at desc`, limit: 8 }),
    shopSummaries(area, 8),
    brandSummaries(12),
  ]);
  return { popular, deals, newest, shops, brands };
}

export type ProductOffer = {
  shop: {
    slug: string;
    name: string;
    logoPath: string | null;
    verified: boolean;
    ratingAvg: number | null;
    ratingCount: number;
    city: LocalizedText | null;
    phone: string | null;
    whatsapp: string | null;
  };
  note: LocalizedText;
  /** Price and stock per variant of the product (only the variants this shop sells). */
  variants: { variantId: string; /** What a cart line points at. */ offerVariantId: string; price: number; compareAtPrice: number | null; /** The last day of its promotion ("2027-01-03"). */ promoUntil: string | null; inStock: boolean }[];
  /** Delivery to the buyer's city, for one unit of the cheapest variant; null without a city. */
  delivery: DeliveryQuote | null;
  /** Every city it delivers to (ids), the ones the buyer looks at first. */
  cities: string[];
};

export type ProductDetail = {
  slug: string;
  name: string;
  brand: { slug: string; name: string };
  category: { id: string; names: LocalizedText; icon: string | null };
  images: ProductImage[];
  description: LocalizedText;
  benefits: LocalizedText[];
  ingredients: { inci: string[]; source: string } | null;
  concerns: string[];
  /** Only when a label, the brand, the seller or an admin confirmed it (PLAN.md 7.2). */
  usage: { text: LocalizedText; source: string } | null;
  simulatable: boolean;
  /** Typed in the app to open this product (PLAN.md 7.15); null when it can't be simulated. */
  tryCode: string | null;
  variants: { id: string; label: string }[];
  /** Shops selling it: those delivering to the city first, then by price. */
  offers: ProductOffer[];
  related: ListingCard[];
};

/** A published product with its offers, or null when there is none at this slug. */
export async function productDetail(slug: string, area: Area): Promise<ProductDetail | null> {
  const cityId = area.city;
  // Read by its slug in all four, so they leave together: one trip to the database, not one after another.
  const id = sql`(select id from catalog_products where slug = ${slug} and status = 'published')`;
  const [[product], variants, offerRows, related] = await Promise.all([
    db
      .select({ product: catalogProducts, brand: { slug: brands.slug, name: brands.name }, category: { id: categories.id, names: categories.names, icon: categories.icon }, tryCode: sql<string>`product_try_code(${catalogProducts.id})` })
      .from(catalogProducts)
      .innerJoin(brands, eq(brands.id, catalogProducts.brandId))
      .innerJoin(categories, eq(categories.id, catalogProducts.categoryId))
      .where(and(eq(catalogProducts.slug, slug), eq(catalogProducts.status, "published")))
      .limit(1),
    db
      .select({ id: productVariants.id, label: productVariants.label })
      .from(productVariants)
      .where(and(eq(productVariants.productId, id), eq(productVariants.active, true)))
      .orderBy(asc(productVariants.sortOrder)),
    db
      .select({
        offerId: offers.id,
        note: offers.note,
        shop: {
          slug: shops.slug,
          name: shops.name,
          logoPath: shops.logoPath,
          verifiedAt: shops.verifiedAt,
          ratingAvg: shops.ratingAvg,
          ratingCount: shops.ratingCount,
          phone: shops.phone,
          whatsapp: shops.whatsapp,
          city: sql<LocalizedText | null>`(select names from cities where cities.id = ${shops.cityId})`,
          cities: sql<string[]>`(select coalesce(array_agg(z.city_id order by ci.sort_order), '{}') from shop_delivery_zones z join cities ci on ci.id = z.city_id and ci.active where z.shop_id = ${shops.id})`,
        },
        zone: { cityId: shopDeliveryZones.cityId, fee: shopDeliveryZones.fee, freeOver: shopDeliveryZones.freeOver, etaDays: shopDeliveryZones.etaDays },
        variant: { offerVariantId: offerVariantsNow.id, variantId: offerVariantsNow.variantId, price: offerVariantsNow.price, compareAtPrice: offerVariantsNow.compareAtPrice, stock: offerVariantsNow.stock, reserved: offerVariantsNow.reserved, promoUntil: offerVariantsNow.promoUntil },
      })
      .from(offers)
      .innerJoin(shops, and(eq(shops.id, offers.shopId), eq(shops.status, "approved"), sql`${shops.listingsHiddenAt} is null`))
      .innerJoin(offerVariantsNow, and(eq(offerVariantsNow.offerId, offers.id), eq(offerVariantsNow.active, true)))
      .leftJoin(shopDeliveryZones, and(eq(shopDeliveryZones.shopId, shops.id), eq(shopDeliveryZones.cityId, cityId ?? "")))
      .where(and(eq(offers.productId, id), eq(offers.status, "live"))),
    listingCards({ area, where: sql`p.category_id = (select category_id from catalog_products where id = ${id}) and p.id <> ${id}`, order: sql`best.here desc, counts.shop_count desc, p.created_at desc`, limit: 8 }),
  ]);
  if (!product) return null;

  // One row per offer variant: group them by offer.
  const byOffer = new Map<string, ProductOffer>();
  for (const row of offerRows) {
    let offer = byOffer.get(row.offerId);
    if (!offer) {
      const { verifiedAt, cities: places, ...shop } = row.shop;
      offer = { shop: { ...shop, verified: verifiedAt !== null }, note: row.note, variants: [], delivery: null, cities: shownFirst(places, area) };
      byOffer.set(row.offerId, offer);
    }
    const { offerVariantId, variantId, price, compareAtPrice, promoUntil, stock, reserved } = row.variant;
    offer.variants.push({ variantId, offerVariantId, price, compareAtPrice: compareAtPrice !== null && compareAtPrice > price ? compareAtPrice : null, promoUntil, inStock: stock > reserved });
  }
  const lowest = (offer: ProductOffer) => Math.min(...offer.variants.map((variant) => variant.price));
  const list = [...byOffer.values()];
  // The delivery fee for one unit of the cheapest variant (free when that alone reaches free_over).
  for (const offer of list) {
    if (!cityId) continue;
    const zone = offerRows.find((row) => row.shop.slug === offer.shop.slug)?.zone;
    offer.delivery = zone ? quoteDelivery([zone], cityId, lowest(offer)) : { delivers: false };
  }
  list.sort((a, b) => Number(b.delivery?.delivers ?? true) - Number(a.delivery?.delivers ?? true) || lowest(a) - lowest(b));

  const { product: p } = product;
  return {
    slug: p.slug,
    name: p.name,
    brand: product.brand,
    category: product.category,
    images: p.images,
    description: p.description,
    benefits: p.benefits,
    ingredients: p.ingredients,
    concerns: p.concerns,
    usage: p.usage,
    simulatable: p.simulation === "eligible",
    tryCode: p.simulation === "eligible" ? product.tryCode : null,
    variants,
    offers: list,
    related,
  };
}

export type ShopDetail = {
  slug: string;
  name: string;
  logoPath: string | null;
  coverPath: string | null;
  bio: LocalizedText;
  verified: boolean;
  /** ×100 (4.8 ★ = 480); null until the first review. */
  ratingAvg: number | null;
  ratingCount: number;
  city: LocalizedText | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  /** Where it delivers, with the fee for each city, in the cities' display order. */
  zones: { cityId: string; names: LocalizedText; fee: number; freeOver: number | null; etaDays: number | null }[];
  /** What it sells live, at its own (cheapest in-stock) price; empty while an admin hides its listings. */
  products: ListingCard[];
};

/** An approved shop's public page, or null when there is none at this slug. */
export async function shopDetail(slug: string): Promise<ShopDetail | null> {
  // Its zones and products by its slug too: one trip to the database, not two.
  const id = sql`(select id from shops where slug = ${slug} and status = 'approved')`;
  const [{ rows: found }, zones, products] = await Promise.all([
    db.execute<{
      id: string;
      slug: string;
      name: string;
      logo_path: string | null;
      cover_path: string | null;
      bio: LocalizedText;
      verified: boolean;
      rating_avg: number | null;
      rating_count: number;
      city: LocalizedText | null;
      phone: string | null;
      whatsapp: string | null;
      instagram: string | null;
      hidden: boolean;
    }>(sql`
      select s.id, s.slug, s.name, s.logo_path, s.cover_path, s.bio, s.verified_at is not null as verified, s.rating_avg, s.rating_count,
        ci.names as city, s.phone, s.whatsapp, s.instagram, s.listings_hidden_at is not null as hidden
      from shops s
      left join cities ci on ci.id = s.city_id
      where s.slug = ${slug} and s.status = 'approved'`),
    db
      .select({ cityId: shopDeliveryZones.cityId, names: cities.names, fee: shopDeliveryZones.fee, freeOver: shopDeliveryZones.freeOver, etaDays: shopDeliveryZones.etaDays })
      .from(shopDeliveryZones)
      .innerJoin(cities, eq(cities.id, shopDeliveryZones.cityId))
      .where(eq(shopDeliveryZones.shopId, id))
      .orderBy(asc(cities.sortOrder)),
    db.execute<CardRow>(sql`
      with mine as (
        select distinct on (o.product_id) o.product_id, ov.id as offer_variant_id, ov.price, ov.compare_at_price
        from offers o
        join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
        where o.shop_id = ${id} and o.status = 'live'
        order by o.product_id, ov.price asc
      )
      select mine.offer_variant_id, c.id as category_id, p.slug, p.name, b.name as brand, c.icon, p.images, p.simulation = 'eligible' as simulatable, mine.price, mine.compare_at_price,
        (select count(distinct o2.shop_id)::int from offers o2 join shops s2 on s2.id = o2.shop_id and s2.status = 'approved' and s2.listings_hidden_at is null
          where o2.product_id = p.id and o2.status = 'live') as shop_count,
        ${cardColumns(sql`p.id`)}
      from catalog_products p
      join brands b on b.id = p.brand_id
      join categories c on c.id = p.category_id
      join mine on mine.product_id = p.id
      where p.status = 'published'
      order by p.created_at desc
      limit 60`),
  ]);
  const shop = found[0];
  if (!shop) return null;

  return {
    slug: shop.slug,
    name: shop.name,
    logoPath: shop.logo_path,
    coverPath: shop.cover_path,
    bio: shop.bio,
    verified: shop.verified,
    ratingAvg: shop.rating_avg,
    ratingCount: shop.rating_count,
    city: shop.city,
    phone: shop.phone,
    whatsapp: shop.whatsapp,
    instagram: shop.instagram,
    zones,
    products: (shop.hidden ? [] : products.rows).map((row) => ({
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      icon: row.icon,
      categoryId: row.category_id,
      imagePath: row.images[0]?.path ?? null,
      photoCount: row.images.length,
      simulatable: row.simulatable,
      price: row.price,
      compareAtPrice: row.compare_at_price !== null && row.compare_at_price > row.price ? row.compare_at_price : null,
      offerVariantId: row.offer_variant_id,
      shop: { slug: shop.slug, name: shop.name, verified: shop.verified },
      shopCount: row.shop_count,
      ratingAvg: row.rating_avg,
      ratingCount: row.rating_count,
      sizeCount: row.size_count,
      // The page itself says where the shop delivers.
      cities: null,
    })),
  };
}
