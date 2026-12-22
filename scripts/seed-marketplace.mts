// Seeds the marketplace's reference data: Moroccan cities, skincare categories and a starter list of
// brands. Safe to run again: rows are upserted (names, order) and nothing is ever deleted, so cities
// and categories orders and shops already point at keep working. To retire one, set active = false.
//   npm run db:seed:marketplace
// Uses DATABASE_URL from .env: point it at the database you mean to change.
import { neon } from "@neondatabase/serverless";

import { slugify } from "../src/shared/marketplace/slug.ts";

process.loadEnvFile();
const sql = neon(process.env.DATABASE_URL!);

type Names = { en: string; fr: string; ar: string };

// The largest cities first (the Home picker's order), then alphabetical by region.
const CITIES: { id: string; names: Names; region: string }[] = [
  { id: "casablanca", names: { en: "Casablanca", fr: "Casablanca", ar: "الدار البيضاء" }, region: "Casablanca-Settat" },
  { id: "rabat", names: { en: "Rabat", fr: "Rabat", ar: "الرباط" }, region: "Rabat-Salé-Kénitra" },
  { id: "marrakech", names: { en: "Marrakesh", fr: "Marrakech", ar: "مراكش" }, region: "Marrakech-Safi" },
  { id: "fes", names: { en: "Fez", fr: "Fès", ar: "فاس" }, region: "Fès-Meknès" },
  { id: "tangier", names: { en: "Tangier", fr: "Tanger", ar: "طنجة" }, region: "Tanger-Tétouan-Al Hoceïma" },
  { id: "agadir", names: { en: "Agadir", fr: "Agadir", ar: "أكادير" }, region: "Souss-Massa" },
  { id: "meknes", names: { en: "Meknes", fr: "Meknès", ar: "مكناس" }, region: "Fès-Meknès" },
  { id: "oujda", names: { en: "Oujda", fr: "Oujda", ar: "وجدة" }, region: "Oriental" },
  { id: "kenitra", names: { en: "Kenitra", fr: "Kénitra", ar: "القنيطرة" }, region: "Rabat-Salé-Kénitra" },
  { id: "tetouan", names: { en: "Tetouan", fr: "Tétouan", ar: "تطوان" }, region: "Tanger-Tétouan-Al Hoceïma" },
  { id: "sale", names: { en: "Salé", fr: "Salé", ar: "سلا" }, region: "Rabat-Salé-Kénitra" },
  { id: "temara", names: { en: "Temara", fr: "Témara", ar: "تمارة" }, region: "Rabat-Salé-Kénitra" },
  { id: "mohammedia", names: { en: "Mohammedia", fr: "Mohammédia", ar: "المحمدية" }, region: "Casablanca-Settat" },
  { id: "el-jadida", names: { en: "El Jadida", fr: "El Jadida", ar: "الجديدة" }, region: "Casablanca-Settat" },
  { id: "safi", names: { en: "Safi", fr: "Safi", ar: "آسفي" }, region: "Marrakech-Safi" },
  { id: "beni-mellal", names: { en: "Beni Mellal", fr: "Béni Mellal", ar: "بني ملال" }, region: "Béni Mellal-Khénifra" },
  { id: "nador", names: { en: "Nador", fr: "Nador", ar: "الناظور" }, region: "Oriental" },
  { id: "khouribga", names: { en: "Khouribga", fr: "Khouribga", ar: "خريبكة" }, region: "Béni Mellal-Khénifra" },
  { id: "settat", names: { en: "Settat", fr: "Settat", ar: "سطات" }, region: "Casablanca-Settat" },
  { id: "berrechid", names: { en: "Berrechid", fr: "Berrechid", ar: "برشيد" }, region: "Casablanca-Settat" },
  { id: "khemisset", names: { en: "Khemisset", fr: "Khémisset", ar: "الخميسات" }, region: "Rabat-Salé-Kénitra" },
  { id: "taza", names: { en: "Taza", fr: "Taza", ar: "تازة" }, region: "Fès-Meknès" },
  { id: "essaouira", names: { en: "Essaouira", fr: "Essaouira", ar: "الصويرة" }, region: "Marrakech-Safi" },
  { id: "ouarzazate", names: { en: "Ouarzazate", fr: "Ouarzazate", ar: "ورزازات" }, region: "Drâa-Tafilalet" },
  { id: "errachidia", names: { en: "Errachidia", fr: "Errachidia", ar: "الرشيدية" }, region: "Drâa-Tafilalet" },
  { id: "al-hoceima", names: { en: "Al Hoceima", fr: "Al Hoceïma", ar: "الحسيمة" }, region: "Tanger-Tétouan-Al Hoceïma" },
  { id: "larache", names: { en: "Larache", fr: "Larache", ar: "العرائش" }, region: "Tanger-Tétouan-Al Hoceïma" },
  { id: "ksar-el-kebir", names: { en: "Ksar El Kebir", fr: "Ksar El Kébir", ar: "القصر الكبير" }, region: "Tanger-Tétouan-Al Hoceïma" },
  { id: "guelmim", names: { en: "Guelmim", fr: "Guelmim", ar: "كلميم" }, region: "Guelmim-Oued Noun" },
  { id: "laayoune", names: { en: "Laayoune", fr: "Laâyoune", ar: "العيون" }, region: "Laâyoune-Sakia El Hamra" },
  { id: "dakhla", names: { en: "Dakhla", fr: "Dakhla", ar: "الداخلة" }, region: "Dakhla-Oued Ed-Dahab" },
];

// `skincare`: products in it can be proposed for simulation. `icon`: a name the app and the web map to an icon.
const CATEGORIES: { id: string; names: Names; icon: string; skincare: boolean }[] = [
  { id: "cleansers", names: { en: "Cleansers", fr: "Nettoyants", ar: "منظفات" }, icon: "cleanser", skincare: true },
  { id: "serums", names: { en: "Serums", fr: "Sérums", ar: "أمصال" }, icon: "serum", skincare: true },
  { id: "moisturisers", names: { en: "Moisturisers", fr: "Hydratants", ar: "مرطبات" }, icon: "moisturiser", skincare: true },
  { id: "sunscreen", names: { en: "Sunscreen", fr: "Protection solaire", ar: "واقي الشمس" }, icon: "sunscreen", skincare: true },
  { id: "toners", names: { en: "Toners", fr: "Lotions toniques", ar: "تونر" }, icon: "toner", skincare: true },
  { id: "exfoliants", names: { en: "Exfoliants", fr: "Exfoliants", ar: "مقشرات" }, icon: "exfoliant", skincare: true },
  { id: "masks", names: { en: "Masks", fr: "Masques", ar: "أقنعة" }, icon: "mask", skincare: true },
  { id: "eye-care", names: { en: "Eye care", fr: "Contour des yeux", ar: "العناية بالعينين" }, icon: "eye", skincare: true },
  { id: "treatments", names: { en: "Treatments", fr: "Soins ciblés", ar: "علاجات موضعية" }, icon: "treatment", skincare: true },
  { id: "lip-care", names: { en: "Lip care", fr: "Soins des lèvres", ar: "العناية بالشفاه" }, icon: "lip", skincare: true },
  { id: "body-care", names: { en: "Body care", fr: "Soins du corps", ar: "العناية بالجسم" }, icon: "body", skincare: false },
  { id: "tools", names: { en: "Tools & accessories", fr: "Outils et accessoires", ar: "أدوات وإكسسوارات" }, icon: "tool", skincare: false },
];

// Brands commonly sold in Moroccan pharmacies and parapharmacies. Admins add more as shops list them.
const BRANDS = [
  "The Ordinary",
  "La Roche-Posay",
  "CeraVe",
  "Avène",
  "Bioderma",
  "Vichy",
  "Uriage",
  "SVR",
  "Nuxe",
  "Caudalie",
  "Eucerin",
  "Filorga",
  "Ducray",
  "A-Derma",
  "Isdin",
  "Noreva",
  "Topicrem",
  "Garnier",
  "Neutrogena",
  "Cosrx",
  "Beauty of Joseon",
  "Some By Mi",
  "Paula's Choice",
  "Mustela",
];

for (const [index, city] of CITIES.entries()) {
  await sql`
    insert into cities (id, names, region, sort_order, active)
    values (${city.id}, ${JSON.stringify(city.names)}::jsonb, ${city.region}, ${index}, true)
    on conflict (id) do update set names = excluded.names, region = excluded.region, sort_order = excluded.sort_order`;
}
console.log(`Cities: ${CITIES.length}`);

for (const [index, category] of CATEGORIES.entries()) {
  await sql`
    insert into categories (id, names, icon, sort_order, skincare, active)
    values (${category.id}, ${JSON.stringify(category.names)}::jsonb, ${category.icon}, ${index}, ${category.skincare}, true)
    on conflict (id) do update set names = excluded.names, icon = excluded.icon, sort_order = excluded.sort_order, skincare = excluded.skincare`;
}
console.log(`Categories: ${CATEGORIES.length}`);

for (const name of BRANDS) {
  await sql`
    insert into brands (slug, name) values (${slugify(name)}, ${name})
    on conflict (slug) do update set name = excluded.name`;
}
console.log(`Brands: ${BRANDS.length}`);
