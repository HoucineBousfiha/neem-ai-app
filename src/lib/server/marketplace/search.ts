// Server-only: catalog search for Explore (PLAN.md 7.2). Hybrid: Postgres full text (prefix
// matches) plus trigram similarity (typos) over each product's normalized search text (name, brand,
// category in every language, concerns, ingredients; migration 0031) and the names of the shops
// selling it. A natural-language search ("serum for dark spots under 200 MAD") is first read by a
// small AI call that pulls out filters, cached by the normalized query for everyone.

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { structuredResponse } from "@/lib/server/openai";
import { overRateLimit, RATE_LIMITS } from "@/lib/server/public-access";
import { reportServerError } from "@/lib/server/sentry";
import { PROFILE_CONCERNS } from "@/lib/skin-concerns";

import { type CardRow, type ListingCard, cardColumns, sellingShop, toListingCard } from "./catalog";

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
  /** Only shops delivering to this city (the buyer's), or every city when null. */
  cityId: string | null;
  /** Let the AI read a natural-language search (the app sends 0 while the buyer types). */
  understand: boolean;
};

/** What the AI read in a search: shown as chips the buyer can take off. */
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

export type SearchFacets = {
  categories: { id: string; count: number }[];
  brands: { slug: string; name: string; count: number }[];
  shops: { slug: string; name: string; count: number }[];
  concerns: { id: string; count: number }[];
  ingredients: { name: string; count: number }[];
  /** Centimes. */
  price: { min: number; max: number } | null;
  /** How many products fall in each of HISTOGRAM_BARS equal steps from price.min to price.max (the price slider's bars). */
  histogram: number[];
};

export const HISTOGRAM_BARS = 16;

export type SearchResult = { cards: ListingCard[]; total: number; understood: Understood | null; facets: SearchFacets };

const PAGE = 60;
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
 * `min`, `max` (centimes), `deal=1`, `sim=1`, `sort`, `ai=0`.
 */
export function parseSearch(url: URL, cityId: string | null): SearchInput {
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
    cityId,
    understand: params.get("ai") !== "0",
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

const UNDERSTAND_TIMEOUT_MS = 5000;

const UNDERSTAND_INSTRUCTIONS = `You turn a skincare shopper's search into filters for a Moroccan marketplace catalog.
The search may be in English, French, Arabic or Moroccan Darija. Only extract what the words state: never guess or add.
- category: the id of the product type it names (from the list), or null.
- concerns: the skin concerns it names, as ids from the list (e.g. "taches", "بقع" -> dark_spots; "boutons" -> acne).
- ingredients: ingredients it names, as lower-case INCI or common English names (e.g. "niacinamide", "hyaluronic acid", "retinol").
- brand: a brand from the list when it is named, exactly as written in the list, or null.
- minPrice, maxPrice: price bounds it states, in MAD (dirhams) as numbers ("under 200" -> maxPrice 200), or null.
- keywords: the words left that name a product or product line, lower case, without filler words, prices or what the other fields took; "" when nothing is left.`;

const understandSchema = (categoryIds: string[]) => ({
  type: "object",
  additionalProperties: false,
  required: ["category", "concerns", "ingredients", "brand", "minPrice", "maxPrice", "keywords"],
  properties: {
    category: { type: ["string", "null"], enum: [...categoryIds, null] },
    concerns: { type: "array", items: { type: "string", enum: [...PROFILE_CONCERNS] } },
    ingredients: { type: "array", items: { type: "string" } },
    brand: { type: ["string", "null"] },
    minPrice: { type: ["number", "null"] },
    maxPrice: { type: ["number", "null"] },
    keywords: { type: "string" },
  },
});

type Reading = { category: string | null; concerns: string[]; ingredients: string[]; brand: string | null; minPrice: number | null; maxPrice: number | null; keywords: string };

/** Checks a reading (from the AI or the cache) against the catalog: anything unknown is dropped. */
async function toUnderstood(reading: Reading): Promise<Understood> {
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

const isEmpty = (understood: Understood) =>
  !understood.category && understood.concerns.length === 0 && understood.ingredients.length === 0 && !understood.brand && !understood.minPrice && !understood.maxPrice;

/**
 * The filters in a natural-language search: from the cache, or read by the AI (then cached). Null
 * when there is nothing to read, the AI is over budget or slow, or it found no filters.
 */
async function understandQuery(request: Request, normalized: string): Promise<Understood | null> {
  const cached = await db.execute<{ filters: Reading }>(sql`
    update search_queries set hits = hits + 1 where normalized = ${normalized} returning filters`);
  if (cached.rows[0]) {
    const understood = await toUnderstood(cached.rows[0].filters);
    return isEmpty(understood) ? null : understood;
  }
  if ((await overRateLimit(request, RATE_LIMITS.searchAi)).over) return null;

  const categories = await db.execute<{ id: string; name: string }>(sql`select id, names->>'en' as name from categories order by sort_order`);
  const brands = await db.execute<{ name: string }>(sql`select name from brands order by name`);
  let reading: Reading;
  try {
    const call = structuredResponse({
      name: "search_filters",
      instructions: UNDERSTAND_INSTRUCTIONS,
      content: [
        {
          type: "input_text",
          text: [
            `Categories (id: name): ${categories.rows.map((row) => `${row.id}: ${row.name}`).join(", ")}`,
            `Concerns: ${PROFILE_CONCERNS.join(", ")}`,
            `Brands: ${brands.rows.map((row) => row.name).join(", ")}`,
            `Search: ${normalized}`,
          ].join("\n"),
        },
      ],
      schema: understandSchema(categories.rows.map((row) => row.id)),
      effort: "low",
    });
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("search_filters timed out")), UNDERSTAND_TIMEOUT_MS));
    reading = (await Promise.race([call, timeout])).json as Reading;
  } catch (err) {
    // Search still answers, with the words alone; the next search for it tries again.
    await reportServerError(err, { area: "search-understand" });
    return null;
  }
  const understood = await toUnderstood(reading);
  const stored: Reading = {
    category: understood.category,
    concerns: understood.concerns,
    ingredients: understood.ingredients,
    brand: understood.brand?.name ?? null,
    minPrice: understood.minPrice !== null ? understood.minPrice / 100 : null,
    maxPrice: understood.maxPrice !== null ? understood.maxPrice / 100 : null,
    keywords: understood.keywords,
  };
  await db.execute(sql`insert into search_queries (normalized, filters) values (${normalized}, ${JSON.stringify(stored)}::jsonb) on conflict (normalized) do nothing`);
  return isEmpty(understood) ? null : understood;
}

const list = (values: string[]) =>
  sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );

/** The filters the buyer set, with what the AI read filling the ones left empty. */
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

/** The cheapest in-stock offer per product (from the given shops, when some are picked) and the shop count. */
const offerCtes = (cityId: string | null, shops: string[]) => {
  const shopOnly = shops.length > 0 ? sql`and s.slug in (${list(shops)})` : sql``;
  return sql`
  best as (
    select distinct on (o.product_id) o.product_id, ov.id as offer_variant_id, ov.price, ov.compare_at_price, s.slug as shop_slug, s.name as shop_name, s.verified_at is not null as verified
    from offers o
    join shops s on s.id = o.shop_id and ${sellingShop(cityId)} ${shopOnly}
    join offer_variants ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
    where o.status = 'live'
    order by o.product_id, ov.price asc
  ), counts as (
    select o.product_id, count(distinct o.shop_id)::int as shop_count
    from offers o
    join shops s on s.id = o.shop_id and ${sellingShop(cityId)} ${shopOnly}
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
    join shops s on s.id = o.shop_id and ${sellingShop(cityId)}
    join shop_delivery_zones z on z.shop_id = s.id and z.city_id = ${cityId}
    where o.status = 'live'
    group by o.product_id
  )`
    : sql`near as (select null::uuid as product_id, false as local, null::int as eta, null::int as fee where false)`;

const SORTS: Record<SearchSort, SQL> = {
  relevance: sql`m.score desc, counts.shop_count desc, m.created_at desc`,
  nearby: sql`near.local desc nulls last, near.eta asc nulls last, near.fee asc nulls last, m.score desc`,
  price_asc: sql`best.price asc, m.score desc`,
  price_desc: sql`best.price desc, m.score desc`,
  newest: sql`m.created_at desc`,
};

export async function searchCatalog(request: Request, input: SearchInput): Promise<SearchResult> {
  const normalized = normalizeQuery(input.q);
  if (input.understand && looksNatural(normalized)) return run(input, normalized, await understandQuery(request, normalized));
  const plain = await run(input, normalized, null);
  // Words that found nothing ("سيروم", "crème pour les boutons") may still name what to filter by.
  if (plain.total > 0 || !input.understand || normalized === "") return plain;
  const understood = await understandQuery(request, normalized);
  return understood ? run(input, normalized, understood) : plain;
}

async function run(input: SearchInput, normalized: string, understood: Understood | null): Promise<SearchResult> {
  const filters = effective(input.filters, understood);
  // With filters read from it, the search's own text is only what they didn't take.
  const text = understood ? understood.keywords : normalized;

  const conditions = sql.join(
    [
      categoryMatch(filters.category),
      filters.brands.length > 0 ? sql`and p.brand_id in (select id from brands where slug in (${list(filters.brands)}))` : sql``,
      filters.concerns.length > 0 ? sql`and p.concerns && array[${list(filters.concerns)}]::text[]` : sql``,
      filters.simulatable ? sql`and p.simulation = 'eligible'` : sql``,
      ...filters.ingredients.map(
        (ingredient) =>
          // In the INCI list, or in the name ("Hyaluronic Acid 2% + B5" lists "Sodium Hyaluronate").
          sql`and (catalog_search_normalize(p.name) like '%' || catalog_search_normalize(${ingredient}) || '%'
            or exists (select 1 from jsonb_array_elements_text(coalesce(p.ingredients->'inci', '[]'::jsonb)) as inci
              where catalog_search_normalize(inci) like '%' || catalog_search_normalize(${ingredient}) || '%'))`,
      ),
    ],
    sql` `,
  );
  const prices = sql.join(
    [filters.minPrice !== null ? sql`and best.price >= ${filters.minPrice}` : sql``, filters.maxPrice !== null ? sql`and best.price <= ${filters.maxPrice}` : sql``,
      filters.deals ? sql`and best.compare_at_price > best.price` : sql``,
    ],
    sql` `,
  );

  const [results, facets] = await Promise.all([
    db.execute<CardRow & { total: number }>(sql`
      with ${textCtes(text)}, ${offerCtes(input.cityId, filters.shops)}, ${nearCte(input.cityId)},
      matched as (
        select p.id, p.slug, p.name, p.brand_id, p.category_id, p.images, p.simulation, p.created_at,
          case when qry.t = '' then 0 else coalesce(ts_rank(p.search_vector, tsq.q), 0) * 2 + word_similarity(qry.t, p.search_text) end as score
        from catalog_products p, qry, tsq
        where p.status = 'published' and ${textMatch} ${conditions}
      )
      select best.offer_variant_id, c.id as category_id, m.slug, m.name, b.name as brand, c.icon, m.images, m.simulation = 'eligible' as simulatable,
        best.price, best.compare_at_price, best.shop_slug, best.shop_name, best.verified, counts.shop_count, count(*) over ()::int as total,
        ${cardColumns(sql`m.id`)}
      from matched m
      join brands b on b.id = m.brand_id
      join categories c on c.id = m.category_id
      join best on best.product_id = m.id
      join counts on counts.product_id = m.id
      left join near on near.product_id = m.id
      where true ${prices}
      order by ${SORTS[input.sort]}
      limit ${PAGE}`),
    // What the filters can offer: buyable products matching the text (and the category, except for
    // the category counts themselves). The other filters don't narrow their own choices.
    db.execute<{ facets: SearchFacets }>(sql`
      with ${textCtes(text)}, ${offerCtes(input.cityId, [])},
      texted as (
        select p.id, p.brand_id, p.category_id, p.concerns, p.ingredients
        from catalog_products p, qry, tsq
        where p.status = 'published' and ${textMatch} and exists (select 1 from best where best.product_id = p.id)
      ),
      inside as (select p.* from texted p where true ${categoryMatch(filters.category)})
      select json_build_object(
        'categories', (select coalesce(json_agg(x order by x.count desc), '[]') from (
          select category_id as id, count(*)::int as count from texted group by category_id) x),
        'brands', (select coalesce(json_agg(x order by x.count desc, x.name), '[]') from (
          select b.slug, b.name, count(*)::int as count from inside p join brands b on b.id = p.brand_id group by b.slug, b.name) x),
        'shops', (select coalesce(json_agg(x order by x.count desc, x.name), '[]') from (
          select s.slug, s.name, count(distinct p.id)::int as count from inside p
          join offers o on o.product_id = p.id and o.status = 'live'
          join shops s on s.id = o.shop_id and ${sellingShop(input.cityId)}
          group by s.slug, s.name) x),
        'concerns', (select coalesce(json_agg(x order by x.count desc), '[]') from (
          select concern as id, count(*)::int as count from inside p, unnest(p.concerns) as concern group by concern) x),
        'ingredients', (select coalesce(json_agg(x order by x.count desc, x.name), '[]') from (
          select lower(inci) as name, count(*)::int as count from inside p, jsonb_array_elements_text(coalesce(p.ingredients->'inci', '[]'::jsonb)) as inci
          group by lower(inci) order by count(*) desc, lower(inci) limit 15) x),
        'price', (select case when count(*) = 0 then null else json_build_object('min', min(best.price), 'max', max(best.price)) end
          from inside p join best on best.product_id = p.id),
        'histogram', (select coalesce(json_agg(coalesce(h.n, 0) order by g.i), '[]') from generate_series(1, ${HISTOGRAM_BARS}) as g(i)
          left join (
            select least(width_bucket(best.price, r.lo, r.hi + 1, ${HISTOGRAM_BARS}), ${HISTOGRAM_BARS}) as i, count(*)::int as n
            from inside p join best on best.product_id = p.id,
              (select min(b2.price) as lo, max(b2.price) as hi from inside p2 join best b2 on b2.product_id = p2.id) as r
            group by 1
          ) as h on h.i = g.i)
      ) as facets`),
  ]);

  return {
    cards: results.rows.map(toListingCard),
    total: results.rows[0]?.total ?? 0,
    understood,
    facets: facets.rows[0]?.facets ?? { categories: [], brands: [], shops: [], concerns: [], ingredients: [], price: null, histogram: [] },
  };
}

export type SearchSuggestions = {
  /** Products whose name matches what is typed (buyable in the city). */
  products: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null }[];
  /** Brands whose name matches, with how many products they have for sale. */
  brands: { slug: string; name: string; count: number }[];
  /** With nothing typed: what buyers search most. */
  trending: string[];
};

const MAX_SUGGESTED_PRODUCTS = 5;
const MAX_SUGGESTED_BRANDS = 3;

/**
 * Suggestions while the buyer types in Explore's search: matching products and brands that can be
 * bought in the city. With nothing typed, the searches buyers make most, and the brands with the most
 * products for sale.
 */
export async function suggestSearch(q: string, cityId: string | null): Promise<SearchSuggestions> {
  const normalized = normalizeQuery(q);
  const buyable = sql`exists (
    select 1 from offers o join shops s on s.id = o.shop_id and ${sellingShop(cityId)}
    join offer_variants ov on ov.offer_id = o.id and ov.active and ov.stock > ov.reserved
    where o.product_id = p.id and o.status = 'live')`;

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
    db.execute<{ slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null }>(sql`
      with qry as (select catalog_search_normalize(${normalized}) as t)
      select p.slug, p.name, b.name as brand, p.images, c.icon
      from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id, qry
      where p.status = 'published' and ${buyable}
        and (catalog_search_normalize(p.name) like '%' || qry.t || '%' or qry.t <% p.search_text)
      order by (catalog_search_normalize(p.name) like qry.t || '%') desc, word_similarity(qry.t, p.search_text) desc, p.name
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
    products: products.rows.map((row) => ({ slug: row.slug, name: row.name, brand: row.brand, imagePath: row.images[0]?.path ?? null, icon: row.icon })),
    brands: brands.rows,
    trending: [],
  };
}
