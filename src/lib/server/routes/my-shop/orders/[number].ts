import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { type ShopOrderDetail, shopOrderDetail } from "@/lib/server/marketplace/seller-orders";

import { ORDER_NUMBER } from "../../orders/[number]";

export type ShopOrderResponse = ShopOrderDetail;

/** One of the shop's orders, by number, with the buyer's contact and its history. */
export async function GET(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const order = await shopOrderDetail(userId, number);
  if (!order) return error("not_found", 404);
  const body: ShopOrderResponse = order;
  return Response.json(body, { headers: noStore });
}
