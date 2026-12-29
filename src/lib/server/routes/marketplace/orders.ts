import { error, jsonBody, noStore } from "@/lib/server/http";
import { guestOrders, type OrderSummary } from "@/lib/server/marketplace/orders";
import { isOrderToken, RATE_LIMITS, withRateLimitRead } from "@/lib/server/public-access";

export type GuestOrdersResponse = { orders: OrderSummary[] };

/** Most tokens one call reads: a device keeps its last 50 orders. */
const MAX_TOKENS = 50;

/**
 * A guest's orders, from the tokens their device kept: `{ tokens: [...] }` (POST, so the tokens stay
 * out of URLs and logs). Public and rate-limited; a token opens only its own order.
 */
export async function POST(request: Request) {
  return withRateLimitRead(request, RATE_LIMITS.orderLookup, async () => {
    const tokens = (await jsonBody(request))?.tokens;
    if (!Array.isArray(tokens) || tokens.length > MAX_TOKENS || !tokens.every(isOrderToken)) return error("invalid_tokens", 400);
    const body: GuestOrdersResponse = { orders: await guestOrders([...new Set(tokens)]) };
    return Response.json(body, { headers: noStore });
  });
}
