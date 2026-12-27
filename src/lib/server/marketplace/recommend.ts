// Server-only: what to suggest under the cart (PLAN.md 7.9). Starts from what is in it: products of
// the same categories first, then those that share its skin concerns, its brands or its shops (one
// more item from a shop already in the cart adds no second delivery), better rated ones ahead. No
// AI and no personal history: the cart alone decides, so guests get the same suggestions.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { shareByCategory } from "@/shared/marketplace";
import { onlyCity } from "@/shared/marketplace/area";

import { type ListingCard, listingCards } from "./catalog";

const LIMIT = 20;

export async function cartRecommendations(offerVariantIds: readonly string[], cityId: string): Promise<ListingCard[]> {
  if (offerVariantIds.length === 0) return [];
  const { rows: inCart } = await db.execute<{ id: string; product_id: string; category_id: string; parent_id: string | null; brand_id: string; concerns: string[]; shop_slug: string }>(sql`
    select ov.id, p.id as product_id, p.category_id, c.parent_id, p.brand_id, p.concerns, s.slug as shop_slug
    from offer_variants ov
    join offers o on o.id = ov.offer_id
    join catalog_products p on p.id = o.product_id
    join categories c on c.id = p.category_id
    join shops s on s.id = o.shop_id
    where ov.id in (${sql.join(offerVariantIds.map((id) => sql`${id}::uuid`), sql`, `)})`);
  if (inCart.length === 0) return [];

  const list = (values: readonly string[]) => sql`array[${sql.join([...new Set(values)].map((value) => sql`${value}`), sql`, `)}]::text[]`;
  const parents = inCart.flatMap((row) => (row.parent_id ? [row.parent_id] : []));
  const concerns = inCart.flatMap((row) => row.concerns);
  const score = sql`(
    case when p.category_id = any(${list(inCart.map((row) => row.category_id))}) then 10
         ${parents.length > 0 ? sql`when c.parent_id = any(${list(parents)}) then 5` : sql``} else 0 end
    + ${concerns.length > 0 ? sql`2 * least((select count(*) from unnest(p.concerns) concern where concern = any(${list(concerns)})), 3)` : sql`0`}
    + case when p.brand_id::text = any(${list(inCart.map((row) => row.brand_id))}) then 2 else 0 end
    + case when best.shop_slug = any(${list(inCart.map((row) => row.shop_slug))}) then 3 else 0 end
    + coalesce((select avg(r.product_rating) - 3 from reviews r where r.product_id = p.id and r.status = 'visible'), 0))`;
  const ranked = await listingCards({
    area: onlyCity(cityId),
    where: sql`p.id::text <> all(${list(inCart.map((row) => row.product_id))})`,
    order: sql`${score} desc, counts.shop_count desc, p.created_at desc`,
    limit: LIMIT * 3,
  });
  // The last added counts first: it is what the buyer is thinking about.
  const categories = [...offerVariantIds].reverse().flatMap((id) => inCart.filter((row) => row.id === id).map((row) => row.category_id));
  return shareByCategory(ranked, categories, LIMIT);
}
