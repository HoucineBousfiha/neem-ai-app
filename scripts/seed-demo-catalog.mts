// DEMO DATA: a few shops, products and offers so Home and the product page show real API data
// before shops list their own (PLAN.md 7.6, P1). Every row is marked: shops by a "demo-" slug,
// products by attributes.demo = true. No ingredients, benefits, concerns or usage are invented for
// real brands (PLAN.md 7.2): those sections show their "not confirmed yet" state.
//   npm run db:seed:demo-catalog             (adds or refreshes the demo rows)
//   npm run db:seed:demo-catalog -- photos   (only the demo product with photos; the shops must exist)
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
type DemoProduct = {
  name: string;
  brand: string;
  category: string;
  simulatable: boolean;
  variants: string[];
  offers: Offer[];
  /** Only for the made-up product: a real brand's facts are never invented. */
  sample?: { images: string[]; description: Names; benefits: Names[]; inci: string[]; concerns: string[]; usage: Names };
};

// A made-up product with several photos and every section filled in, to see the whole product page.
// Its texts say it is a sample. Photos from Unsplash, copied to ImageKit:
//   1, 2 Eveling Salazar  https://unsplash.com/photos/01YhA5XDDLk  https://unsplash.com/photos/bM-aV4Jt5qM
//   3    Mohamed Nohassi  https://unsplash.com/photos/0tBtPriPMX8
//   4    Tony Litvyak     https://unsplash.com/photos/s1Blm0ICtQU
//   5    Birgith Roosipuu https://unsplash.com/photos/W71jxsXrwyQ
const SAMPLE_PRODUCT: DemoProduct = {
  name: "Daily Face Cream (sample)",
  brand: "Neem Demo",
  category: "moisturisers",
  simulatable: true,
  variants: ["50 ml", "100 ml"],
  offers: [["demo-skinlab", 12900, 15900], ["demo-dermacare", 13500, null], ["demo-argan-house", 13900, null], ["demo-pharma-nour", 14500, null]],
  sample: {
    images: [1, 2, 3, 4, 5].map((n) => `neem/products/demo-face-cream-${n}-v1.jpg`),
    description: {
      en: "This is a sample product, not a real cream. It is here to show how a product page looks when a shop adds several photos and fills in every section. A real page has the shop’s own words here: what the product is, who it suits and what it feels like on the skin.",
      fr: "Ceci est un produit d’exemple, pas une vraie crème. Il montre à quoi ressemble une fiche lorsque la boutique ajoute plusieurs photos et remplit chaque section. Une vraie fiche présente ici le texte de la boutique : ce qu’est le produit, à qui il convient et sa texture sur la peau.",
      ar: "هذا منتج تجريبي وليس كريمًا حقيقيًا. يوضّح كيف تبدو صفحة المنتج عندما يضيف المتجر عدة صور ويملأ كل الأقسام. في الصفحة الحقيقية يظهر هنا وصف المتجر: ما هو المنتج، ولمن يناسب، وملمسه على البشرة.",
    },
    benefits: [
      { en: "Sample text: a first benefit", fr: "Texte d’exemple : un premier bienfait", ar: "نص تجريبي: فائدة أولى" },
      { en: "Sample text: a second benefit", fr: "Texte d’exemple : un deuxième bienfait", ar: "نص تجريبي: فائدة ثانية" },
      { en: "Sample text: a third benefit", fr: "Texte d’exemple : un troisième bienfait", ar: "نص تجريبي: فائدة ثالثة" },
    ],
    inci: ["Sample ingredient 1", "Sample ingredient 2", "Sample ingredient 3", "Sample ingredient 4", "Sample ingredient 5", "Sample ingredient 6", "Sample ingredient 7", "Sample ingredient 8", "Sample ingredient 9", "Sample ingredient 10"],
    concerns: ["dryness", "dullness"],
    usage: { en: "Sample text: how to use the product, as written on its label.", fr: "Texte d’exemple : le mode d’emploi, tel qu’indiqué sur l’étiquette.", ar: "نص تجريبي: طريقة استعمال المنتج كما هي مكتوبة على الملصق." },
  },
};

const PRODUCTS: DemoProduct[] = [
  SAMPLE_PRODUCT,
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

async function seed(photosOnly: boolean) {
  const shopIds = new Map<string, string>();
  // `photos` leaves the shops as they are: it only looks them up.
  if (photosOnly) for (const row of await sql`select id, slug from shops where slug like 'demo-%'`) shopIds.set(row.slug as string, row.id as string);
  for (const shop of photosOnly ? [] : SHOPS) {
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

  const products = photosOnly ? [SAMPLE_PRODUCT] : PRODUCTS;
  let at = Date.now();
  for (const product of products) {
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
    if (product.sample) {
      const { images, description, benefits, inci, concerns, usage } = product.sample;
      await sql`
        update catalog_products set
          images = ${JSON.stringify(images.map((path) => ({ path, width: 1400, height: 1400 })))}::jsonb,
          description = ${JSON.stringify(description)}::jsonb,
          benefits = ${JSON.stringify(benefits)}::jsonb,
          ingredients = ${JSON.stringify({ inci, source: "label" })}::jsonb,
          concerns = ${concerns},
          usage = ${JSON.stringify({ text: usage, source: "label" })}::jsonb
        where id = ${row.id}`;
    }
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
  console.log(photosOnly ? "Seeded the demo product with photos." : `Seeded ${SHOPS.length} demo shops and ${products.length} demo products.`);
}

if (process.argv[2] === "remove") await remove();
else await seed(process.argv[2] === "photos");
