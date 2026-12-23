import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { memberOrders, type OrderSummary } from "@/lib/server/marketplace/orders";

export type OrdersResponse = { orders: OrderSummary[] };

/** The signed-in buyer's orders, newest first. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: OrdersResponse = { orders: await memberOrders(userId) };
  return Response.json(body, { headers: noStore });
}
