import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { announceMove } from "@/lib/server/marketplace/order-moved";
import { cancelOrder } from "@/lib/server/marketplace/orders";

import { ORDER_NUMBER } from "../[number]";

/** The signed-in buyer cancels one of their orders before it ships. Idempotent. */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const result = await cancelOrder({ userId, number }, userId);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "too_late") return error("too_late", 409, { current: result.current });
  // The shop hears about it, so it doesn’t send the order.
  if (!result.repeat) await announceMove(result.number, "cancelled", "buyer");
  return new Response(null, { status: 204 });
}
