import { error, noStore } from "@/lib/server/http";
import { type OrderDetail, orderDetail } from "@/lib/server/marketplace/orders";
import { isOrderToken, RATE_LIMITS, withRateLimitRead } from "@/lib/server/public-access";

export type GuestOrderResponse = OrderDetail;

/** A guest's order, opened by its private token (the order link). Public and rate-limited. */
export async function GET(request: Request, params: Record<string, string>) {
  return withRateLimitRead(request, RATE_LIMITS.orderLookup, async () => {
    const token = params.token ?? "";
    if (!isOrderToken(token)) return error("not_found", 404);
    const order = await orderDetail({ token });
    if (!order) return error("not_found", 404);
    const body: GuestOrderResponse = order;
    return Response.json(body, { headers: { ...noStore, "Referrer-Policy": "no-referrer" } });
  });
}
