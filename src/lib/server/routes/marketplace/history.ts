import { authenticate } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { cityParam, type ListingCard, type ShopSummary, shopsForSlugs } from "@/lib/server/marketplace/catalog";
import { cardsForSlugs } from "@/lib/server/marketplace/favorites";
import { clearVisits, recordVisits } from "@/lib/server/marketplace/history";
import { parseVisits, type Visit } from "@/lib/server/marketplace/visits";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type HistoryResponse = {
  /** Visits, newest first: the device's, or the account's when signed in. */
  products: Visit[];
  shops: Visit[];
  /** The products that can be bought (in the city, `?city=`), newest first. */
  cards: ListingCard[];
  /** The shops still open. */
  shopCards: ShopSummary[];
};

/**
 * Browsing history: `{ products, shops }` from the device. Public: a guest gets cards for them;
 * signed in, they are noted on the account, whose history (all its devices) comes back.
 */
export async function POST(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const sent = await jsonBody(request);
    const now = Date.now();
    const device = { products: parseVisits(sent?.products, now), shops: parseVisits(sent?.shops, now) };
    if (!device.products || !device.shops) return error("invalid_visits", 400);
    const userId = await authenticate(request);
    const [products, shops] = userId
      ? await Promise.all([recordVisits(userId, "products", device.products), recordVisits(userId, "shops", device.shops)])
      : [device.products, device.shops];
    const [cards, shopCards] = await Promise.all([
      cardsForSlugs(
        products.map((visit) => visit.slug),
        cityParam(request),
      ),
      shopsForSlugs(shops.map((visit) => visit.slug)),
    ]);
    const body: HistoryResponse = { products, shops, cards, shopCards };
    return Response.json(body, { headers: noStore });
  });
}

/** Clears one kind of the account's history: `{ kind: "products" | "shops" }`. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return error("unauthorized", 401);
  const kind = (await jsonBody(request))?.kind;
  if (kind !== "products" && kind !== "shops") return error("invalid_kind", 400);
  await clearVisits(userId, kind);
  return Response.json({ ok: true }, { headers: noStore });
}
