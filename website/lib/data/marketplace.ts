// Public marketplace reads for the website (the same data as the app's GET /api/marketplace/meta).
// Product, shop and search reads join here with the web marketplace (PLAN.md 7.6, P1).
import "server-only";

import { pickLocalized, type MarketLocale } from "@neem/marketplace";
import { asc, eq } from "drizzle-orm";

import { readDb, schema } from "./db";

export type City = { id: string; name: string; region: string | null };
export type Category = { id: string; parentId: string | null; name: string; icon: string | null };

/** Active cities in the reader's language, in the seeded order. */
export async function listCities(locale: MarketLocale): Promise<City[]> {
  const { cities } = schema;
  const rows = await readDb().select().from(cities).where(eq(cities.active, true)).orderBy(asc(cities.sortOrder));
  return rows.map((city) => ({ id: city.id, name: pickLocalized(city.names, locale), region: city.region }));
}

/** Active categories in the reader's language, in the seeded order. */
export async function listCategories(locale: MarketLocale): Promise<Category[]> {
  const { categories } = schema;
  const rows = await readDb().select().from(categories).where(eq(categories.active, true)).orderBy(asc(categories.sortOrder));
  return rows.map((category) => ({
    id: category.id,
    parentId: category.parentId,
    name: pickLocalized(category.names, locale),
    icon: category.icon,
  }));
}
