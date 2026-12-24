import { error } from "@/lib/server/http";
import { announceMove } from "@/lib/server/marketplace/order-moved";
import { cancelOrder } from "@/lib/server/marketplace/orders";
import { isOrderToken, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

/** A guest cancels their order (by its token) before it ships. Idempotent. */
export async function POST(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.orderLookup, async () => {
    const token = params.token ?? "";
    if (!isOrderToken(token)) return error("not_found", 404);
    const result = await cancelOrder({ token }, null);
    if (result.status === "not_found") return error("not_found", 404);
    if (result.status === "too_late") return error("too_late", 409, { current: result.current });
    // The shop hears about it, so it doesn’t send the order.
    if (!result.repeat) await announceMove(result.number, "cancelled", "buyer");
    return new Response(null, { status: 204 });
  });
}
