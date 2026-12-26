// Server-only: a shop's list brought in at once (PLAN.md 7.6, bulk upload). Looks each row up in the
// catalog, then saves prices and stock for the sizes in the list; whatever the list leaves out
// (other products, other sizes, a pause, a note) stays as it is.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { BulkCandidate, BulkLine, BulkMatches, BulkSaved, ShopStatus } from "@/shared/marketplace";

import { memberShop } from "./my-products";

const MAX_CANDIDATES = 4;
/** Below this a product isn't worth proposing. */
const CLOSE_ENOUGH = 0.35;

type Found = { row: number; slug: string; name: string; brand: string; image_path: string | null; icon: string | null; variants: BulkCandidate["variants"] | null; offer: BulkCandidate["offer"] };

/** The catalog products closest to each row: published ones, and the shop's own in review. Null without a shop. */
export async function matchRows(userId: string, rows: { brand: string; name: string }[]): Promise<BulkMatches | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const asked = JSON.stringify(rows.map((row, index) => ({ row: index, brand: row.brand, name: row.name })));
  const found = await db.execute<Found>(sql`
    with asked as materialized (
      select a.row, catalog_search_normalize(a.name) as name, catalog_search_normalize(a.brand || ' ' || a.name) as full_name
      from jsonb_to_recordset(${asked}::jsonb) as a(row int, brand text, name text)
    ), catalog as materialized (
      select p.id, catalog_search_normalize(p.name) as name, catalog_search_normalize(b.name || ' ' || p.name) as full_name
      from catalog_products p join brands b on b.id = p.brand_id
      where p.status = 'published' or (p.status = 'pending_review' and p.created_by_shop_id = ${shop.id}::uuid)
    ), close as (
      select a.row, hit.id, hit.score from asked a cross join lateral (
        select c.id, greatest(similarity(c.full_name, a.full_name), similarity(c.name, a.name)) as score
        from catalog c order by score desc, c.name limit ${MAX_CANDIDATES}
      ) hit where hit.score >= ${CLOSE_ENOUGH}
    )
    select close.row, p.slug, p.name, b.name as brand, p.images->0->>'path' as image_path, c.icon,
      (select jsonb_agg(jsonb_build_object('id', v.id, 'label', v.label) order by v.sort_order, v.label) from product_variants v where v.product_id = p.id and v.active) as variants,
      (select jsonb_build_object('status', o.status, 'lines', coalesce((
          select jsonb_agg(jsonb_build_object('variantId', ov.variant_id, 'price', ov.price, 'compareAtPrice', ov.compare_at_price, 'stock', ov.stock, 'reserved', ov.reserved, 'active', ov.active))
          from offer_variants ov where ov.offer_id = o.id), '[]'::jsonb))
        from offers o where o.product_id = p.id and o.shop_id = ${shop.id}::uuid) as offer
    from close
    join catalog_products p on p.id = close.id join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
    order by close.row, close.score desc`);
  const matches: BulkCandidate[][] = rows.map(() => []);
  for (const { row, image_path, variants, ...product } of found.rows) matches[row]!.push({ ...product, imagePath: image_path, variants: variants ?? [] });
  return { matches };
}

/**
 * Saves the lines: a product the shop didn't sell goes on sale, one it sells gets the new prices and
 * stock (never below what open orders hold). A paused offer stays paused, one Neem hid stays hidden.
 * The same list sent twice changes nothing more. Lines are checked by the caller, each size once.
 */
export async function saveLines(userId: string, lines: BulkLine[]): Promise<BulkSaved | Extract<ShopStatus, "suspended"> | "no_shop"> {
  const shop = await memberShop(userId);
  if (!shop) return "no_shop";
  if (shop.status === "suspended") return "suspended";
  const sent = JSON.stringify(lines.map((line, index) => ({ index, slug: line.slug, variant_id: line.variantId, price: line.price, was: line.compareAtPrice, stock: line.stock })));
  return db.transaction(async (tx) => {
    const { rows: known } = await tx.execute<{ index: number; product_id: string; variant_id: string; hidden: boolean }>(sql`
      select l.index, p.id as product_id, v.id as variant_id,
        exists (select 1 from offers o where o.shop_id = ${shop.id}::uuid and o.product_id = p.id and o.status = 'hidden') as hidden
      from jsonb_to_recordset(${sent}::jsonb) as l(index int, slug text, variant_id uuid)
      join catalog_products p on p.slug = l.slug and (p.status = 'published' or (p.created_by_shop_id = ${shop.id}::uuid and p.status <> 'hidden'))
      join product_variants v on v.id = l.variant_id and v.product_id = p.id and v.active`);
    const results: BulkSaved["results"] = lines.map(() => "not_found");
    for (const line of known) results[line.index] = line.hidden ? "hidden" : "saved";
    const good = known.filter((line) => !line.hidden);
    if (good.length === 0) return { results };
    const saving = JSON.stringify(good.map(({ index, product_id, variant_id }) => ({ product_id, variant_id, price: lines[index]!.price, was: lines[index]!.compareAtPrice, stock: lines[index]!.stock })));
    // In one order, so two lists saved together never wait for each other.
    await tx.execute(sql`
      insert into offers (shop_id, product_id, status)
      select distinct ${shop.id}::uuid, l.product_id, 'live'::offer_status from jsonb_to_recordset(${saving}::jsonb) as l(product_id uuid) order by l.product_id
      on conflict (shop_id, product_id) do update set updated_at = now()`);
    await tx.execute(sql`
      insert into offer_variants (offer_id, variant_id, price, compare_at_price, stock, active)
      select o.id, l.variant_id, l.price, l.was, l.stock, true
      from jsonb_to_recordset(${saving}::jsonb) as l(product_id uuid, variant_id uuid, price int, was int, stock int)
      join offers o on o.shop_id = ${shop.id}::uuid and o.product_id = l.product_id
      order by o.id, l.variant_id
      on conflict (offer_id, variant_id) do update set price = excluded.price, compare_at_price = excluded.compare_at_price,
        stock = greatest(excluded.stock, offer_variants.reserved), active = true, updated_at = now()`);
    return { results };
  });
}
