// DEMO DATA: a few shops, products and offers so Home and the product page show real API data
// before shops list their own (PLAN.md 7.6, P1). Every row is marked: shops by a "demo-" slug,
// products by attributes.demo = true. No ingredients, benefits, concerns or usage are invented for
// real brands (PLAN.md 7.2): those sections show their "not confirmed yet" state.
//   npm run db:seed:demo-catalog             (adds or refreshes the demo rows)
//   npm run db:seed:demo-catalog -- remove   (deletes every demo row)
// Uses DATABASE_URL from .env: point it at the database you mean to change.
import { neon } from "@neondatabase/serverless";

import { slugify } from "../src/shared/marketplace/slug.ts";

process.loadEnvFile();
const sql = neon(process.env.DATABASE_URL!);

async function remove() {
  // Offers go with their shops (cascade); then the demo products and their variants.
  await sql`delete from shops where slug like 'demo-%'`;
  await sql`delete from offer_variants where variant_id in (select v.id from product_variants v join catalog_products p on p.id = v.product_id where p.attributes->>'demo' = 'true')`;
  await sql`delete from offers where product_id in (select id from catalog_products where attributes->>'demo' = 'true')`;
  await sql`delete from catalog_products where attributes->>'demo' = 'true'`;
  console.log("Removed the demo catalog.");
}

type Names = { en: string; fr: string; ar: string };

const SHOPS: { slug: string; name: string; city: string; rating: number; reviews: number; verified: boolean; bio: Names; zones: [string, number, number | null, number][] }[] = [
  {
    slug: "demo-skinlab",
    name: "SkinLab Beauty",
    city: "casablanca",
    rating: 480,
    reviews: 1240,
    verified: true,
    bio: { en: "Demo shop.", fr: "Boutique de démonstration.", ar: "متجر تجريبي." },
    // [city, fee, free over, days], money in centimes.
    zones: [["casablanca", 2000, 30000, 1], ["rabat", 3000, 40000, 2], ["mohammedia", 2500, 30000, 1], ["marrakech", 3500, null, 3]],
  },
  {
    slug: "demo-dermacare",
    name: "DermaCare",
    city: "rabat",
    rating: 470,
    reviews: 860,
    verified: true,
    bio: { en: "Demo shop.", fr: "Boutique de démonstration.", ar: "متجر تجريبي." },
    zones: [["rabat", 1500, 25000, 1], ["casablanca", 3000, 40000, 2], ["sale", 1500, 25000, 1], ["kenitra", 2500, null, 2]],
  },
  {
    slug: "demo-argan-house",
    name: "Argan House",
    city: "marrakech",
    rating: 460,
    reviews: 410,
    verified: true,
    bio: { en: "Demo shop.", fr: "Boutique de démonstration.", ar: "متجر تجريبي." },
    zones: [["marrakech", 1500, 25000, 1], ["casablanca", 3500, null, 3], ["agadir", 3000, null, 3]],
  },
  {
    slug: "demo-pharma-nour",
    name: "Pharma Nour",
    city: "tangier",
    rating: 450,
    reviews: 290,
    verified: false,
    bio: { en: "Demo shop.", fr: "Boutique de démonstration.", ar: "متجر تجريبي." },
    zones: [["tangier", 1500, 30000, 1], ["tetouan", 2500, null, 2], ["casablanca", 4000, null, 3], ["rabat", 3500, null, 3]],
  },
];

// [shop, price, former price] per offer; prices in centimes for the first variant (the second costs 60% more).
type Offer = [shop: string, price: number, compareAt: number | null];
const PRODUCTS: { name: string; brand: string; category: string; simulatable: boolean; variants: string[]; offers: Offer[] }[] = [
  { name: "Niacinamide 10% + Zinc 1%", brand: "The Ordinary", category: "serums", simulatable: true, variants: ["30 ml", "60 ml"], offers: [["demo-skinlab", 14900, null], ["demo-dermacare", 15500, null], ["demo-pharma-nour", 15900, null]] },
  { name: "Anthelios UVMune 400 SPF50+ Fluid", brand: "La Roche-Posay", category: "sunscreen", simulatable: true, variants: ["50 ml"], offers: [["demo-dermacare", 18900, null], ["demo-skinlab", 19500, null]] },
  { name: "Moisturising Cream", brand: "CeraVe", category: "moisturisers", simulatable: true, variants: ["177 ml", "454 g"], offers: [["demo-pharma-nour", 16500, null], ["demo-skinlab", 16900, null], ["demo-dermacare", 17200, null]] },
  { name: "Effaclar Purifying Foaming Gel", brand: "La Roche-Posay", category: "cleansers", simulatable: false, variants: ["200 ml", "400 ml"], offers: [["demo-skinlab", 13900, null], ["demo-pharma-nour", 14500, null]] },
  { name: "Hyaluronic Acid 2% + B5", brand: "The Ordinary", category: "serums", simulatable: true, variants: ["30 ml"], offers: [["demo-argan-house", 11900, 14900], ["demo-skinlab", 13900, null]] },
  { name: "Sensibio H2O", brand: "Bioderma", category: "cleansers", simulatable: false, variants: ["250 ml", "500 ml"], offers: [["demo-dermacare", 12900, 16900]] },
  { name: "Cicaplast Lèvres B5", brand: "La Roche-Posay", category: "lip-care", simulatable: false, variants: ["7.5 ml"], offers: [["demo-pharma-nour", 5900, 7900]] },
  { name: "Eye Repair Cream", brand: "CeraVe", category: "eye-care", simulatable: true, variants: ["14 ml"], offers: [["demo-skinlab", 21900, null]] },
  { name: "Glycolic Acid 7% Exfoliating Toner", brand: "The Ordinary", category: "toners", simulatable: true, variants: ["240 ml"], offers: [["demo-dermacare", 12500, null], ["demo-argan-house", 12900, null]] },
  { name: "Hydro Boost Water Gel", brand: "Neutrogena", category: "moisturisers", simulatable: true, variants: ["50 ml"], offers: [["demo-pharma-nour", 17900, null]] },
  { name: "Thermal Spring Water", brand: "Avène", category: "toners", simulatable: false, variants: ["150 ml", "300 ml"], offers: [["demo-argan-house", 9900, 12900], ["demo-dermacare", 11500, null]] },
  { name: "Advanced Snail 96 Mucin Power Essence", brand: "Cosrx", category: "serums", simulatable: true, variants: ["100 ml"], offers: [["demo-argan-house", 22900, null], ["demo-skinlab", 23900, null]] },
];

const DESCRIPTION: Names = {
  en: "Demo listing: the shop's own description and the label's details will appear here.",
  fr: "Fiche de démonstration : la description de la boutique et les informations de l’étiquette apparaîtront ici.",
  ar: "منتج تجريبي: سيظهر هنا وصف المتجر ومعلومات الملصق.",
};

async function seed() {
  const shopIds = new Map<string, string>();
  for (const shop of SHOPS) {
    const [row] = await sql`
      insert into shops (slug, name, city_id, status, bio, rating_avg, rating_count, verified_at, phone, whatsapp, return_policy_accepted_at, submitted_at, reviewed_at, reviewed_by)
      values (${shop.slug}, ${shop.name}, ${shop.city}, 'approved', ${JSON.stringify(shop.bio)}::jsonb, ${shop.rating}, ${shop.reviews}, ${shop.verified ? new Date() : null}, '+212600000000', '+212600000000', now(), now(), now(), 'demo')
      on conflict (slug) do update set name = excluded.name, city_id = excluded.city_id, status = 'approved', rating_avg = excluded.rating_avg, rating_count = excluded.rating_count, verified_at = excluded.verified_at, updated_at = now()
      returning id`;
    shopIds.set(shop.slug, row.id as string);
    await sql`delete from shop_delivery_zones where shop_id = ${row.id}`;
    for (const [city, fee, freeOver, days] of shop.zones)
      await sql`insert into shop_delivery_zones (shop_id, city_id, fee, free_over, eta_days) values (${row.id}, ${city}, ${fee}, ${freeOver}, ${days})`;
  }

  let at = Date.now();
  for (const product of PRODUCTS) {
    const [brand] = await sql`
      insert into brands (slug, name) values (${slugify(product.brand)}, ${product.brand})
      on conflict (slug) do update set name = excluded.name returning id`;
    const slug = slugify(`${product.brand} ${product.name}`);
    // Spread creation times, so "New arrivals" has an order.
    at -= 3_600_000;
    const [row] = await sql`
      insert into catalog_products (slug, brand_id, name, category_id, description, status, simulation, attributes, created_at)
      values (${slug}, ${brand.id}, ${product.name}, ${product.category}, ${JSON.stringify(DESCRIPTION)}::jsonb, 'published', ${product.simulatable ? "eligible" : "ineligible"}, '{"demo": true}'::jsonb, ${new Date(at)})
      on conflict (slug) do update set name = excluded.name, category_id = excluded.category_id, description = excluded.description, status = 'published', simulation = excluded.simulation, attributes = excluded.attributes, updated_at = now()
      returning id`;
    const variantIds: string[] = [];
    for (const [index, label] of product.variants.entries()) {
      const [variant] = await sql`
        insert into product_variants (product_id, label, sort_order) values (${row.id}, ${label}, ${index})
        on conflict (product_id, label) do update set sort_order = excluded.sort_order returning id`;
      variantIds.push(variant.id as string);
    }
    for (const [shopSlug, price, compareAt] of product.offers) {
      const [offer] = await sql`
        insert into offers (shop_id, product_id, status) values (${shopIds.get(shopSlug)}, ${row.id}, 'live')
        on conflict (shop_id, product_id) do update set status = 'live', updated_at = now() returning id`;
      for (const [index, variantId] of variantIds.entries()) {
        const factor = index === 0 ? 1 : 1.6;
        const variantPrice = Math.round((price * factor) / 100) * 100;
        const variantCompare = compareAt ? Math.round((compareAt * factor) / 100) * 100 : null;
        await sql`
          insert into offer_variants (offer_id, variant_id, price, compare_at_price, stock)
          values (${offer.id}, ${variantId}, ${variantPrice}, ${variantCompare}, ${index === 0 ? 24 : 8})
          on conflict (offer_id, variant_id) do update set price = excluded.price, compare_at_price = excluded.compare_at_price, stock = excluded.stock, active = true, updated_at = now()`;
      }
    }
  }
  console.log(`Seeded ${SHOPS.length} demo shops and ${PRODUCTS.length} demo products.`);
}

if (process.argv[2] === "remove") await remove();
else await seed();
