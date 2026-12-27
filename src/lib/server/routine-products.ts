// Server-only: what can go in a routine (PLAN.md 7.15): products the person bought on Neem and that
// were delivered to them. Nothing else starts a routine; routines from before stay theirs to edit.
import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { RoutineProduct } from "@/inngest/client";
import type { ProductCategory } from "@/lib/product-analysis";
import { isUuid } from "@/lib/routine-schedule";
import { signedImageUrl } from "@/lib/server/imagekit";
import { CATEGORY_OF } from "@/lib/simulation-focus";
import type { LocalizedText } from "@/shared/marketplace";

/** A delivered product, ready for the routine. */
export type ReadyProduct = {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  category: ProductCategory;
  imagePath: string | null;
  /** How to use it, as the product's page says. */
  usage: LocalizedText | null;
  deliveredAt: string;
  orderNumber: string;
  /** What they saw before buying it: their latest finished simulation of it. */
  seen: { simulationId: string; day0: string; day90: string } | null;
};

type Row = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category_id: string;
  images: { path: string }[];
  usage: { text: LocalizedText } | null;
  delivered_at: Date | string;
  number: string;
  simulation_id: string | null;
  day0: string | null;
  day90: string | null;
};

// Wide enough for the pair of faces on any phone.
const FACE_WIDTH = 480;

/** One of an order's products, or every delivered one: newest delivery first, each product once. */
async function delivered(userId: string, productId: string | null, withoutRoutine: boolean): Promise<Row[]> {
  const { rows } = await db.execute<Row>(sql`
    select * from (
      select distinct on (p.id) p.id, p.slug, p.name, b.name as brand, p.category_id, p.images, p.usage, coalesce(o.delivered_at, o.updated_at) as delivered_at, o.number,
        s.id as simulation_id, s.day_zero_image_path as day0, s.day90
      from orders o
      join order_items i on i.order_id = o.id
      join catalog_products p on p.id = i.product_id
      join brands b on b.id = p.brand_id
      left join lateral (
        select sim.id, sim.day_zero_image_path, f.image_path as day90
        from simulations sim join simulation_frames f on f.simulation_id = sim.id and f.day = 90 and f.status = 'completed'
        where sim.user_id = ${userId} and sim.catalog_product_id = p.id and sim.day_zero_image_path is not null
        order by sim.created_at desc limit 1
      ) s on true
      where o.user_id = ${userId} and o.status = 'delivered'
        ${productId ? sql`and p.id = ${productId}::uuid` : sql``}
        ${withoutRoutine ? sql`and not exists (select 1 from routines r where r.user_id = ${userId} and r.catalog_product_id = p.id)` : sql``}
      order by p.id, delivered_at desc
    ) ready
    order by delivered_at desc
    limit 30`);
  return rows;
}

const categoryOf = (row: Row): ProductCategory => CATEGORY_OF[row.category_id] ?? "other";

/** Delivered, and not in the routine yet. */
export async function readyForRoutine(userId: string): Promise<ReadyProduct[]> {
  return (await delivered(userId, null, true)).map((row) => ({
    productId: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    category: categoryOf(row),
    imagePath: row.images[0]?.path ?? null,
    usage: row.usage?.text ?? null,
    deliveredAt: new Date(row.delivered_at).toISOString(),
    orderNumber: row.number,
    seen: row.simulation_id && row.day0 && row.day90 ? { simulationId: row.simulation_id, day0: signedImageUrl(row.day0, FACE_WIDTH), day90: signedImageUrl(row.day90, FACE_WIDTH) } : null,
  }));
}

/** The product a new routine is for: only one delivered to them. `simulationId`: what they saw of it before. */
export async function deliveredProduct(userId: string, input: unknown): Promise<{ product: RoutineProduct; simulationId: string | null } | null> {
  const id = typeof input === "object" && input !== null ? (input as Record<string, unknown>).catalogProductId : null;
  if (!isUuid(id)) return null;
  const [row] = await delivered(userId, id, false);
  if (!row) return null;
  return {
    product: { productId: null, catalogProductId: row.id, key: `market:${row.id}`, name: row.name, brand: row.brand, category: categoryOf(row), imagePath: row.images[0]?.path ?? null },
    simulationId: row.simulation_id,
  };
}
