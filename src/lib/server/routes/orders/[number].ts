import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { type OrderDetail, orderDetail } from "@/lib/server/marketplace/orders";

export type OrderResponse = OrderDetail;

export const ORDER_NUMBER = /^NM-[2-9A-HJ-NP-Z]{6}$/;

/** One of the signed-in buyer's orders, by its number. */
export async function GET(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const order = await orderDetail({ userId, number });
  if (!order) return error("not_found", 404);
  const body: OrderResponse = order;
  return Response.json(body, { headers: noStore });
}
