import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { announceMove } from "@/lib/server/marketplace/order-moved";
import { moveShopOrder } from "@/lib/server/marketplace/seller-orders";
import { checkDecline, isOrderStatus } from "@/shared/marketplace";

import { ORDER_NUMBER } from "../../../orders/[number]";

/**
 * The shop moves one of its orders: `{ to, reason?, note? }`. A decline (`rejected`, `cancelled`)
 * needs a reason (`other` with a note). 409 `not_allowed` with the order's current status when it
 * can't move there from where it is (it moved meanwhile). The same move again succeeds.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!isOrderStatus(body?.to)) return error("invalid_status", 400);
  const decline = checkDecline(body.to, body.reason, body.note);
  if (!decline.ok) return error(decline.problem === "reason" ? "invalid_reason" : "invalid_note", 400);
  const result = await moveShopOrder(userId, number, body.to, { reason: decline.reason, note: decline.note });
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409, { current: result.current });
  // The buyer hears about it.
  if (!result.repeat) await announceMove(number, body.to, "shop");
  return new Response(null, { status: 204 });
}
