import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { type ShopOrders, shopOrders } from "@/lib/server/marketplace/seller-orders";
import { isOrderTab } from "@/shared/marketplace";

export type ShopOrdersResponse = ShopOrders;

/** One tab of the shop's orders (`?tab=new|active|done`, new by default) with every tab's count; 404 without a shop. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const tab = new URL(request.url).searchParams.get("tab") ?? "new";
  if (!isOrderTab(tab)) return error("invalid_tab", 400);
  const orders = await shopOrders(userId, tab);
  if (!orders) return error("no_shop", 404);
  const body: ShopOrdersResponse = orders;
  return Response.json(body, { headers: noStore });
}
