// Copied from src/lib/server/marketplace/search-read.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Server-only: catalog search for Explore (PLAN.md 7.2), the reads: shared with the website, which
// runs the same queries on its read-only connection (npm run web:sync). Hybrid: Postgres full text
// (prefix matches) plus trigram similarity (typos) over each product's normalized search text (name,
// brand, category in every language, concerns, ingredients; migration 0031) and the names of the
// shops selling it. Reading a sentence with the AI (search.ts) stays on the API.

import { sql, type SQL } from "drizzle-orm";

import { db } from "@neem/db";
import { PROFILE_CONCERNS } from "@neem/lib/skin-concerns";
import { type Area, EVERYWHERE } from "@neem/shared/marketplace/area";
import { INCI_ROOTS, readSearchWords } from "@neem/shared/marketplace/search-words";

import { type CardRow, type ListingCard, cardColumns, citiesUnless, deliversHere, sellingShop, toListingCard } from "./catalog";

/** `nearby`: shops in the buyer's city first, then the fastest and cheapest delivery to it. */
export const SEARCH_SORTS = ["relevance", "nearby", "price_asc", "price_desc", "newest"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export type SearchFilters = {
  category: string | null;
  brands: string[];
  shops: string[];
  concerns: string[];
  ingredients: string[];
  /** Centimes. */
  minPrice: number | null;
  maxPrice: number | null;
  /** Only products on sale (a price below the shop's usual one). */
  deals: boolean;
  /** Only products Neem can simulate on the buyer's skin. */
  simulatable: boolean;
};

export type SearchInput = {
  q: string;
  filters: SearchFilters;
  sort: SearchSort;
  /** Only shops delivering to one of its cities, those delivering to the buyer first. */
  area: Area;
  /** Let the AI read a natural-language search (the app sends 0 while the buyer types). */
  understand: boolean;
  /** Which run of PAGE products, from 0 ("Load more"). Later ones come without facets. */
  page: number;
};

/** What was read in a search (by its words, or by the AI): shown as chips the buyer can take off. */
export type Understood = {
  category: string | null;
  concerns: string[];
  ingredients: string[];
  brand: { slug: string; name: string } | null;
  /** Centimes. */
  minPrice: number | null;
  maxPrice: number | null;
  /** The words left to match as text. */
  keywords: string;
};

/** Each choice's `count` is what it would leave with the other filters on; 0 when it would leave nothing. */
export type SearchFacets = {
  categories: { id: string; count: number }[];
  brands: { slug: string; name: string; count: number }[];
  shops: { slug: string; name: string; count: number }[];
  concerns: { id: string; count: number }[];
  ingredients: { name: string; count: number }[];
  /** How many are on sale, and how many Neem can simulate. */
  deals: number;
  simulatable: number;
  /** Centimes. */
  price: { min: number; max: number } | null;
  /** How many products fall in each of HISTOGRAM_BARS equal steps from price.min to price.max (the price slider's bars). */
  histogram: number[];
};

export const HISTOGRAM_BARS = 16;

/** A product that matches but isn't delivered to any city shown, with the cities (ids) it goes to. */
export type ElsewhereCard = ListingCard & { cities: string[] };

export type SearchResult = {
  cards: ListingCard[];
  total: number;
  /** Matches no shop delivers to the cities shown, so a search never says a product doesn't exist when it does. First page only. */
  elsewhere: ElsewhereCard[];
  understood: Understood | null;
  facets: SearchFacets;
};

const PAGE = 60;
const MAX_ELSEWHERE = 12;
const MAX_QUERY = 120;
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const MAX_PRICE = 10_000_000;

const priceParam = (value: string | null) => {
  if (value === null || !/^\d{1,8}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 && n <= MAX_PRICE ? n : null;
};
const slugs = (values: string[]) => [...new Set(values.filter((value) => SLUG.test(value)))].slice(0, 10);

/**
 * A search from Explore's query string: `q`, `category`, `brand`*, `shop`*, `concern`*, `ingredient`*,
 * `min`, `max` (centimes), `deal=1`, `sim=1`, `sort`, `ai=0`, `page` (from 0).
 */
export function parseSearch(url: URL, area: Area): SearchInput {
  const params = url.searchParams;
  const sort = params.get("sort");
  const category = params.get("category");
  return {
    q: (params.get("q") ?? "").slice(0, MAX_QUERY),
    filters: {
      category: category && SLUG.test(category) ? category : null,
      brands: slugs(params.getAll("brand")),
      shops: slugs(params.getAll("shop")),
      concerns: [...new Set(params.getAll("concern").filter((value) => (PROFILE_CONCERNS as readonly string[]).includes(value)))],
      ingredients: [...new Set(params.getAll("ingredient").map((value) => value.trim().slice(0, 60)).filter(Boolean))].slice(0, 5),
      minPrice: priceParam(params.get("min")),
      maxPrice: priceParam(params.get("max")),
      deals: params.get("deal") === "1",
      simulatable: params.get("sim") === "1",
    },
    sort: (SEARCH_SORTS as readonly string[]).includes(sort ?? "") ? (sort as SearchSort) : "relevance",
    area,
    understand: params.get("ai") !== "0",
    page: /^\d{1,2}$/.test(params.get("page") ?? "") ? Number(params.get("page")) : 0,
  };
}

/** Lower case, no accents or Arabic diacritics, one alef, single spaces: the cache key. */
export function normalizeQuery(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY);
}

// Words that turn a search into a sentence worth reading: "for", "under", "pour", "moins", "ضد"…
const SENTENCE_WORDS = new Set([
  ...["for", "under", "below", "less", "than", "cheap", "with", "without", "against", "best", "good"],
  ...["pour", "sous", "moins", "de", "avec", "sans", "contre", "anti", "pas", "cher", "meilleur"],
  ...["ل", "للبشرة", "ضد", "اقل", "تحت", "مع", "بدون", "رخيص", "ديال", "باش"],
]);

/** A search that reads like a sentence (several words, a price, "for", "pour"…), not a name. */
export function looksNatural(normalized: string) {
  const words = normalized.split(" ").filter(Boolean);
  if (words.length === 0) return false;
  return words.length >= 3 || /\d/.test(normalized) || words.some((word) => SENTENCE_WORDS.has(word));
}

/** What the AI read in a sentence, as it is cached in `search_queries`. */
export type Reading = { category: string | null; concerns: string[]; ingredients: string[]; brand: string | null; minPrice: number | null; maxPrice: number | null; keywords: string };

/** Checks a reading (from the AI or the cache) against the catalog: anything unknown is dropped. */
export async function toUnderstood(reading: Reading): Promise<Understood> {
  const [categories, brands] = await Promise.all([
    db.execute<{ id: string }>(sql`select id from categories`),
    reading.brand ? db.execute<{ slug: string; name: string }>(sql`select slug, name from brands where lower(name) = lower(${reading.brand}) limit 1`) : null,
  ]);
  const mad = (value: number | null) => (typeof value === "number" && value > 0 && value * 100 <= MAX_PRICE ? Math.round(value * 100) : null);
  return {
    category: categories.rows.some((row) => row.id === reading.category) ? reading.category : null,
    concerns: reading.concerns.filter((concern) => (PROFILE_CONCERNS as readonly string[]).includes(concern)),
    ingredients: reading.ingredients
      .map((value) => value.trim().toLowerCase().slice(0, 60))
      .filter(Boolean)
      .slice(0, 5),
    brand: brands?.rows[0] ?? null,
    minPrice: mad(reading.minPrice),
    maxPrice: mad(reading.maxPrice),
    keywords: normalizeQuery(reading.keywords ?? ""),
  };
}

/**
 * What a search says by its words alone (src/shared/marketplace/search-words.ts): at once and free.
 * `complete` when it knew every word, so there is nothing left to ask the AI.
 */
export async function understandWords(normalized: string): Promise<{ understood: Understood; complete: boolean } | null> {
  const brands = await db.execute<{ name: string }>(sql`select name from brands`);
  const reading = readSearchWords(normalized, brands.rows.map((row) => row.name));
  if (!reading) return null;
  const understood = await toUnderstood(reading);
  return isEmpty(understood) ? null : { understood, complete: understood.keywords === "" };
}

export const isEmpty = (understood: Understood) =>
  !understood.category && understood.concerns.length === 0 && understood.ingredients.length === 0 && !understood.brand && !understood.minPrice && !understood.maxPrice;

const list = (values: readonly string[]) =>
  sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );

/** The filters the buyer set, with what was read filling the ones left empty. */
function effective(filters: SearchFilters, understood: Understood | null): SearchFilters {
  if (!understood) return filters;
  return {
    category: filters.category ?? understood.category,
    brands: filters.brands.length > 0 ? filters.brands : understood.brand ? [understood.brand.slug] : [],
    shops: filters.shops,
    concerns: filters.concerns.length > 0 ? filters.concerns : understood.concerns,
    ingredients: filters.ingredients.length > 0 ? filters.ingredients : understood.ingredients,
    minPrice: filters.minPrice ?? understood.minPrice,
    maxPrice: filters.maxPrice ?? understood.maxPrice,
    deals: filters.deals,
    simulatable: filters.simulatable,
  };
}

/** The search's text against the products: CTEs `qry` (the normalized text) and `tsq` (its prefix query). */
const textCtes = (text: string) => sql`
  qry as (select catalog_search_normalize(${text}) as t),
  tsq as (
    select (select to_tsquery('simple', string_agg(quote_literal(word) || ':*', ' & '))
      from regexp_split_to_table(qry.t, '[\\s\\-+.,;:!?''"()/&|<>*%\\\\]+') as word where word <> '') as q
    from qry
  )`;

/** Products whose text, or a selling shop's name, matches (every product when there is no text). */
const textMatch = sql`(
  qry.t = ''
  or (tsq.q is not null and p.search_vector @@ tsq.q)
  or qry.t <% p.search_text
  or exists (
    select 1 from offers o join shops s on s.id = o.shop_id
    where o.product_id = p.id and o.status = 'live' and catalog_search_normalize(s.name) like '%' || qry.t || '%'
  ))`;

const categoryMatch = (category: string | null) =>
  category ? sql`and (p.category_id = ${category} or p.category_id in (select id from categories where parent_id = ${category}))` : sql``;

/** The cheapest in-stock offer per product, one delivered `here` first (from the given shops, when some are picked), and the shop count. */
const offerCtes = (area: Area, shops: string[]) => {
  const shopOnly = shops.length > 0 ? sql`and s.slug in (${list(shops)})` : sql``;
  return sql`
  best as (
    select distinct on (o.product_id) o.product_id, ov.id as offer_variant_id, ov.price, ov.compare_at_price, s.slug as shop_slug, s.name as shop_name, s.verified_at is not null as verified, s.id as shop_id, ${deliversHere(area)} as here
    from offers o
    join shops s on s.id = o.shop_id and ${sellingShop(area.shown)} ${shopOnly}
    join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
    where o.status = 'live'
    order by o.product_id, here desc, ov.price asc
  ), counts as (
    select o.product_id, count(distinct o.shop_id)::int as shop_count
    from offers o
    join shops s on s.id = o.shop_id and ${sellingShop(area.shown)} ${shopOnly}
    where o.status = 'live'
    group by o.product_id
  )`;
};

/**
 * Per product, how close its nearest offer is to the buyer's city: a shop based there, then the
 * fewest days and the lowest fee to deliver there (empty without a city).
 */
const nearCte = (cityId: string | null) =>
  cityId
    ? sql`near as (
    select o.product_id, bool_or(s.city_id = ${cityId}) as local, min(z.eta_days) as eta, min(z.fee) as fee
    from offers o
    join shops s on s.id = o.shop_id and ${sellingShop(null)}
    join shop_delivery_zones z on z.shop_id = s.id and z.city_id = ${cityId}
    where o.status = 'live'
    group by o.product_id
  )`
    : sql`near as (select null::uuid as product_id, false as local, null::int as eta, null::int as fee where false)`;

const SORTS: Record<SearchSort, SQL> = {
  relevance: sql`m.score desc, best.here desc, counts.shop_count desc, m.created_at desc`,
  nearby: sql`near.local desc nulls last, near.eta asc nulls last, near.fee asc nulls last, m.score desc`,
  price_asc: sql`best.price asc, m.score desc`,
  price_desc: sql`best.price desc, m.score desc`,
  newest: sql`m.created_at desc`,
};

/** The search itself, with the filters the AI read from it when there are some. */
export async function runSearch(input: SearchInput, normalized: string, understood: Understood | null): Promise<SearchResult> {
  const filters = effective(input.filters, understood);
  // With filters read from it, the search's own text is only what they didn't take.
  const text = understood ? understood.keywords : normalized;

  const brandMatch = filters.brands.length > 0 ? sql`and p.brand_id in (select id from brands where slug in (${list(filters.brands)}))` : sql``;
  const concernMatch = filters.concerns.length > 0 ? sql`and p.concerns && array[${list(filters.concerns)}]::text[]` : sql``;
  const ingredientMatch = sql.join(
    filters.ingredients.map((ingredient) => {
      // In the INCI list, as the list writes it ("vitamin c" is "Ascorbic Acid"), or in the name
      // ("Hyaluronic Acid 2% + B5" lists "Sodium Hyaluronate").
      const inList = INCI_ROOTS[ingredient] ?? ingredient;
      return sql`and (catalog_search_normalize(p.name) like '%' || catalog_search_normalize(${ingredient}) || '%'
          or exists (select 1 from jsonb_array_elements_text(coalesce(p.ingredients->'inci', '[]'::jsonb)) as inci
            where catalog_search_normalize(inci) like '%' || catalog_search_normalize(${ingredient}) || '%'
              or catalog_search_normalize(inci) like '%' || catalog_search_normalize(${inList}) || '%'))`;
    }),
    sql` `,
  );
  const priceMatch = sql`${filters.minPrice !== null ? sql`and best.price >= ${filters.minPrice}` : sql``} ${filters.maxPrice !== null ? sql`and best.price <= ${filters.maxPrice}` : sql``}`;
  const dealMatch = filters.deals ? sql`and best.compare_at_price > best.price` : sql``;
  const conditions = sql`${categoryMatch(filters.category)} ${brandMatch} ${concernMatch} ${filters.simulatable ? sql`and p.simulation = 'eligible'` : sql``} ${ingredientMatch}`;

  // Only when the buyer looks for something: browsing everything stays about the cities they chose.
  const looking = text !== "" || filters.category !== null || filters.brands.length + filters.shops.length + filters.concerns.length + filters.ingredients.length > 0;
  const { shown } = input.area;
  const [results, elsewhere, facets] = await Promise.all([
    db.execute<CardRow & { total: number }>(sql`
      with ${textCtes(text)}, ${offerCtes(input.area, filters.shops)}, ${nearCte(input.area.city)},
      matched as (
        select p.id, p.slug, p.name, p.brand_id, p.category_id, p.images, p.simulation, p.created_at,
          case when qry.t = '' then 0 else coalesce(ts_rank(p.search_vector, tsq.q), 0) * 2 + word_similarity(qry.t, p.search_text) end as score
        from catalog_products p, qry, tsq
        where p.status = 'published' and ${textMatch} ${conditions}
      )
      select best.offer_variant_id, c.id as category_id, m.slug, m.name, b.name as brand, c.icon, m.images, m.simulation = 'eligible' as simulatable,
        best.price, best.compare_at_price, best.shop_slug, best.shop_name, best.verified, counts.shop_count, count(*) over ()::int as total,
        ${cardColumns(sql`m.id`)}, ${citiesUnless(sql`best.here`, sql`best.shop_id`)}
      from matched m
      join brands b on b.id = m.brand_id
      join categories c on c.id = m.category_id
      join best on best.product_id = m.id
      join counts on counts.product_id = m.id
      left join near on near.product_id = m.id
      where true ${priceMatch} ${dealMatch}
      order by ${SORTS[input.sort]}, m.id
      limit ${PAGE} offset ${input.page * PAGE}`),
    !shown || !looking || input.page > 0 ? null : db.execute<CardRow & { cities: string[] }>(sql`
      with ${textCtes(text)}, ${offerCtes(EVERYWHERE, filters.shops)}, places as (
        select o.product_id, array_agg(distinct z.city_id) as cities
        from offers o
        join shops s on s.id = o.shop_id and ${sellingShop(null)}
        join shop_delivery_zones z on z.shop_id = s.id
        where o.status = 'live' and exists (select 1 from offer_variants ov where ov.offer_id = o.id and ov.active and ov.stock > ov.reserved)
        group by o.product_id
      )
      select best.offer_variant_id, c.id as category_id, p.slug, p.name, b.name as brand, c.icon, p.images, p.simulation = 'eligible' as simulatable,
        best.price, best.compare_at_price, best.shop_slug, best.shop_name, best.verified, counts.shop_count, places.cities,
        ${cardColumns(sql`p.id`)}
      from catalog_products p
      join brands b on b.id = p.brand_id
      join categories c on c.id = p.category_id
      join best on best.product_id = p.id
      join counts on counts.product_id = p.id
      join places on places.product_id = p.id and not places.cities && array[${list(shown)}]::text[], qry, tsq
      where p.status = 'published' and ${textMatch} ${conditions} ${priceMatch} ${dealMatch}
      order by case when qry.t = '' then 0 else coalesce(ts_rank(p.search_vector, tsq.q), 0) * 2 + word_similarity(qry.t, p.search_text) end desc, p.created_at desc, p.id
      limit ${MAX_ELSEWHERE}`),
    // What the filters can offer: everything buyable that matches the text (in the category, except for
    // the categories themselves), each with how many products it would leave. A group's counts follow
    // every other filter but not its own, and its order never changes, so a choice doesn't move while
    // choosing. Ingredients add up (a product must have them all), so they follow their own too.
    input.page > 0 ? null : db.execute<{ facets: SearchFacets }>(sql`
      with ${textCtes(text)},
      stock as (
        select distinct on (o.product_id, s.id) o.product_id, s.slug, s.name, ov.price, ov.compare_at_price, ${deliversHere(input.area)} as here
        from offers o
        join shops s on s.id = o.shop_id and ${sellingShop(shown)}
        join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
        where o.status = 'live'
        order by o.product_id, s.id, ov.price asc
      ), best as (
        select distinct on (product_id) product_id, price, compare_at_price from stock
        ${filters.shops.length > 0 ? sql`where slug in (${list(filters.shops)})` : sql``}
        order by product_id, here desc, price asc
      ), texted as (
        select p.id, p.brand_id, p.category_id, p.concerns, p.ingredients, best.price,
          (true ${categoryMatch(filters.category)}) as in_category,
          (true ${brandMatch}) as in_brand,
          (true ${concernMatch}) as in_concern,
          (true ${ingredientMatch}) as in_ingredient,
          p.simulation = 'eligible' as can_simulate,
          (true ${filters.simulatable ? sql`and p.simulation = 'eligible'` : sql``}) as in_simulation,
          coalesce(best.price is not null ${priceMatch}, false) as in_price,
          coalesce(best.compare_at_price > best.price, false) as is_deal,
          coalesce(best.price is not null ${dealMatch}, false) as in_deal
        from catalog_products p left join best on best.product_id = p.id, qry, tsq
        where p.status = 'published' and ${textMatch} and exists (select 1 from stock where stock.product_id = p.id)
      ),
      inside as (select * from texted where in_category),
      priced as (select price from inside where price is not null and in_brand and in_concern and in_ingredient and in_simulation and in_deal)
      select json_build_object(
        'categories', (select coalesce(json_agg(json_build_object('id', x.id, 'count', x.count) order by x.every desc, x.id), '[]') from (
          select category_id as id, count(*) as every,
            (count(*) filter (where in_brand and in_concern and in_ingredient and in_simulation and in_price and in_deal))::int as count
          from texted group by category_id) x),
        'brands', (select coalesce(json_agg(json_build_object('slug', x.slug, 'name', x.name, 'count', x.count) order by x.every desc, x.name), '[]') from (
          select b.slug, b.name, count(*) as every,
            (count(*) filter (where in_concern and in_ingredient and in_simulation and in_price and in_deal))::int as count
          from inside p join brands b on b.id = p.brand_id group by b.slug, b.name) x),
        'shops', (select coalesce(json_agg(json_build_object('slug', x.slug, 'name', x.name, 'count', x.count) order by x.every desc, x.name), '[]') from (
          -- By the shop's own price: that is the one shown once it is chosen.
          select best.slug, best.name, count(*) as every,
            (count(*) filter (where in_brand and in_concern and in_ingredient and in_simulation ${priceMatch} ${dealMatch}))::int as count
          from inside p join stock as best on best.product_id = p.id group by best.slug, best.name) x),
        'concerns', (select coalesce(json_agg(json_build_object('id', x.id, 'count', x.count) order by x.every desc, x.id), '[]') from (
          select concern as id, count(*) as every,
            (count(*) filter (where in_brand and in_ingredient and in_simulation and in_price and in_deal))::int as count
          from inside p, unnest(p.concerns) as concern group by concern) x),
        'ingredients', (select coalesce(json_agg(json_build_object('name', x.name, 'count', x.count) order by x.every desc, x.name), '[]') from (
          select lower(inci) as name, count(*) as every,
            (count(*) filter (where in_brand and in_concern and in_ingredient and in_simulation and in_price and in_deal))::int as count
          from inside p, jsonb_array_elements_text(coalesce(p.ingredients->'inci', '[]'::jsonb)) as inci
          group by lower(inci) order by count(*) desc, lower(inci) limit 15) x),
        'deals', (select count(*)::int from inside where is_deal and in_brand and in_concern and in_ingredient and in_simulation and in_price),
        'simulatable', (select count(*)::int from inside where can_simulate and in_brand and in_concern and in_ingredient and in_price and in_deal),
        'price', (select case when count(*) = 0 then null else json_build_object('min', min(price), 'max', max(price)) end from priced),
        'histogram', (select coalesce(json_agg(coalesce(h.n, 0) order by g.i), '[]') from generate_series(1, ${HISTOGRAM_BARS}) as g(i)
          left join (
            select least(width_bucket(p.price, r.lo, r.hi + 1, ${HISTOGRAM_BARS}), ${HISTOGRAM_BARS}) as i, count(*)::int as n
            from priced p, (select min(price) as lo, max(price) as hi from priced) as r
            group by 1
          ) as h on h.i = g.i)
      ) as facets`),
  ]);

  return {
    cards: results.rows.map((row) => toListingCard(row, input.area)),
    total: results.rows[0]?.total ?? 0,
    elsewhere: elsewhere?.rows.map((row) => ({ ...toListingCard(row, input.area), cities: row.cities })) ?? [],
    understood,
    facets: facets?.rows[0]?.facets ?? { categories: [], brands: [], shops: [], concerns: [], ingredients: [], deals: 0, simulatable: 0, price: null, histogram: [] },
  };
}

/** A sentence someone already searched, as the AI read it then; undefined when it is new. */
export async function cachedReading(normalized: string): Promise<Understood | null | undefined> {
  const { rows } = await db.execute<{ filters: Reading }>(sql`select filters from search_queries where normalized = ${normalized}`);
  if (!rows[0]) return undefined;
  const understood = await toUnderstood(rows[0].filters);
  return isEmpty(understood) ? null : understood;
}

export type SearchSuggestions = {
  /** Products whose name matches what is typed, the ones delivered to the buyer first. */
  products: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; /** No shop delivers it to the buyer's city. */ elsewhere: boolean }[];
  /** Brands whose name matches, with how many products they have for sale. */
  brands: { slug: string; name: string; count: number }[];
  /** With nothing typed: what buyers search most. */
  trending: string[];
};

const MAX_SUGGESTED_PRODUCTS = 5;
const MAX_SUGGESTED_BRANDS = 3;

/**
 * Suggestions while the buyer types in Explore's search: matching products, and brands that can be
 * bought in the cities shown. With nothing typed, the searches buyers make most, and the brands with the most
 * products for sale.
 */
export async function suggestSearch(q: string, area: Area): Promise<SearchSuggestions> {
  const normalized = normalizeQuery(q);
  const buyableIn = (cities: readonly string[] | null) => sql`exists (
    select 1 from offers o join shops s on s.id = o.shop_id and ${sellingShop(cities)}
    join offer_variants_now ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
    where o.product_id = p.id and o.status = 'live')`;
  const buyable = buyableIn(area.shown);

  if (normalized === "") {
    const [trending, brands] = await Promise.all([
      db.execute<{ normalized: string }>(sql`select normalized from search_queries where hits >= 2 order by hits desc, created_at desc limit 6`),
      db.execute<{ slug: string; name: string; count: number }>(sql`
        select b.slug, b.name, count(*)::int as count
        from catalog_products p join brands b on b.id = p.brand_id
        where p.status = 'published' and ${buyable}
        group by b.slug, b.name order by count(*) desc, b.name limit 6`),
    ]);
    return { products: [], brands: brands.rows, trending: trending.rows.map((row) => row.normalized) };
  }

  const [products, brands] = await Promise.all([
    db.execute<{ slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null; here: boolean }>(sql`
      with qry as (select catalog_search_normalize(${normalized}) as t)
      select p.slug, p.name, b.name as brand, p.images, c.icon, ${buyableIn(area.city ? [area.city] : null)} as here
      from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id, qry
      where p.status = 'published' and ${buyableIn(null)}
        and (catalog_search_normalize(p.name) like '%' || qry.t || '%' or qry.t <% p.search_text)
      order by here desc, (catalog_search_normalize(p.name) like qry.t || '%') desc, word_similarity(qry.t, p.search_text) desc, p.name
      limit ${MAX_SUGGESTED_PRODUCTS}`),
    db.execute<{ slug: string; name: string; count: number }>(sql`
      with qry as (select catalog_search_normalize(${normalized}) as t)
      select b.slug, b.name, count(p.id)::int as count
      from brands b join catalog_products p on p.brand_id = b.id and p.status = 'published' and ${buyable}, qry
      where b.status = 'active' and catalog_search_normalize(b.name) like '%' || qry.t || '%'
      group by b.slug, b.name, qry.t
      order by (catalog_search_normalize(b.name) like qry.t || '%') desc, count(p.id) desc
      limit ${MAX_SUGGESTED_BRANDS}`),
  ]);
  return {
    products: products.rows.map((row) => ({ slug: row.slug, name: row.name, brand: row.brand, imagePath: row.images[0]?.path ?? null, icon: row.icon, elsewhere: !row.here })),
    brands: brands.rows,
    trending: [],
  };
}
