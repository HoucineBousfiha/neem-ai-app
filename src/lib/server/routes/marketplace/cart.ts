import { type CartView, parseCartLines, priceCart } from "@/lib/server/marketplace/cart";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { RATE_LIMITS, withRateLimitRead } from "@/lib/server/public-access";

export type MarketplaceCartResponse = CartView;

const CITY = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * Prices a cart for the buyer's city: `{ lines: [{ offerVariantId, quantity }], city }`. Prices,
 * stock and delivery are read from the database every time; the app only says what and how many.
 * Public (guests have carts too), rate-limited, never cached.
 */
export async function POST(request: Request) {
  return withRateLimitRead(request, RATE_LIMITS.cartPricing, async () => {
    const body = await jsonBody(request);
    const lines = parseCartLines(body?.lines);
    const city = body?.city;
    if (!lines || typeof city !== "string" || !CITY.test(city)) return error("invalid_cart", 400);
    const view: MarketplaceCartResponse = await priceCart(lines, city);
    return Response.json(view, { headers: noStore });
  });
}
