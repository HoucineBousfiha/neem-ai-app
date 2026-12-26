// Server-only: Explore's search on the API (PLAN.md 7.2). The queries are in search-read.ts; here a
// natural-language search ("serum for dark spots under 200 MAD") is first read by its words, then, when
// those don't say it all, by a small AI call that pulls out filters. Both are kept by the normalized
// query for everyone.

import { sql } from "drizzle-orm";

import { db, withRequestDatabase } from "@/db";
import { structuredResponse } from "@/lib/server/openai";
import { overRateLimit, RATE_LIMITS } from "@/lib/server/public-access";
import { reportServerError } from "@/lib/server/sentry";
import { PROFILE_CONCERNS } from "@/lib/skin-concerns";

import { isEmpty, looksNatural, normalizeQuery, type Reading, runSearch, type SearchInput, type SearchResult, toUnderstood, type Understood, understandWords } from "./search-read";

export * from "./search-read";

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

type Read = {
  /** The whole search as filters, or null when it couldn't all be read (or names nothing to filter by). */
  understood: Understood | null;
  /** What its words say when the rest couldn't be read. */
  partly: Understood | null;
};

/**
 * The filters in a natural-language search: kept from an earlier one, read by its words when they say
 * it all, or read by the AI (then kept). The AI may be over budget, slow or have nothing to add.
 */
async function understandQuery(request: Request, normalized: string): Promise<Read> {
  const cached = await db.execute<{ filters: Reading }>(sql`
    update search_queries set hits = hits + 1 where normalized = ${normalized} returning filters`);
  if (cached.rows[0]) {
    const understood = await toUnderstood(cached.rows[0].filters);
    return { understood: isEmpty(understood) ? null : understood, partly: null };
  }
  const words = await understandWords(normalized);
  if (words?.complete) {
    await keepReading(normalized, words.understood);
    return { understood: words.understood, partly: null };
  }
  // Search runs over HTTP (see FEW_QUERIES in router.ts); a sentence for the AI takes many more
  // queries, so they share one connection.
  const understood = await withRequestDatabase(() => readQuery(request, normalized));
  return { understood, partly: words?.understood ?? null };
}

/** Keeps a reading for the next buyer (and counts the search among what buyers look for). */
async function keepReading(normalized: string, understood: Understood) {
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
}

/** Asks the AI for the filters in a sentence nobody has searched yet, and keeps them for the next buyer. */
async function readQuery(request: Request, normalized: string): Promise<Understood | null> {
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
  await keepReading(normalized, understood);
  return isEmpty(understood) ? null : understood;
}

export async function searchCatalog(request: Request, input: SearchInput): Promise<SearchResult> {
  const normalized = normalizeQuery(input.q);
  const natural = input.understand && looksNatural(normalized);
  let read = natural ? await understandQuery(request, normalized) : null;
  if (read?.understood) return runSearch(input, normalized, read.understood);
  const plain = await runSearch(input, normalized, null);
  // Words that found nothing ("سيروم", "crème pour les boutons") may still name what to filter by.
  if (plain.total + plain.elsewhere.length > 0 || !input.understand || normalized === "") return plain;
  read ??= await understandQuery(request, normalized);
  const understood = read.understood ?? read.partly;
  return understood ? runSearch(input, normalized, understood) : plain;
}
