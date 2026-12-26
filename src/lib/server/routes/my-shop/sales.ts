import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { shopSales } from "@/lib/server/marketplace/sales";
import { isSalesPeriod, type ShopSales } from "@/shared/marketplace";

export type ShopSalesResponse = ShopSales;

/** How the shop sells (`?period=week|month|quarter`, month by default) against the period before; 404 without a shop. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const period = new URL(request.url).searchParams.get("period") ?? "month";
  if (!isSalesPeriod(period)) return error("invalid_period", 400);
  const sales = await shopSales(userId, period);
  if (!sales) return error("no_shop", 404);
  const body: ShopSalesResponse = sales;
  return Response.json(body, { headers: noStore });
}
