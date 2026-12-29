import { error, jsonBody, noStore } from "@/lib/server/http";
import { parseCartLines } from "@/lib/server/marketplace/cart";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import { cartRecommendations } from "@/lib/server/marketplace/recommend";
import { RATE_LIMITS, withRateLimitRead } from "@/lib/server/public-access";

export type CartSuggestionsResponse = { products: ListingCard[] };

const CITY = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** What goes with this cart: `{ lines, city }`, as for pricing it. Public (guests have carts too). */
export async function POST(request: Request) {
  return withRateLimitRead(request, RATE_LIMITS.catalog, async () => {
    const body = await jsonBody(request);
    const lines = parseCartLines(body?.lines);
    const city = body?.city;
    if (!lines || typeof city !== "string" || !CITY.test(city)) return error("invalid_cart", 400);
    return Response.json({ products: await cartRecommendations(lines.map((line) => line.offerVariantId), city) } satisfies CartSuggestionsResponse, { headers: noStore });
  });
}
