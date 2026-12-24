import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { announceReturn } from "@/lib/server/marketplace/order-moved";
import { requestReturn } from "@/lib/server/marketplace/returns";

import { ORDER_NUMBER } from "../[number]";

/**
 * The signed-in buyer asks for a return of a delivered order: `{ items: [{ orderItemId, quantity }],
 * reason, details? }`. 409 `closed` past the 7-day window (or not delivered); asking again succeeds.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  return returnAnswer(await requestReturn({ userId, number }, await jsonBody(request)), "requested");
}

/** The answer to a return move, shared by the buyer's, the guest's and the shop's routes. */
export async function returnAnswer(result: Awaited<ReturnType<typeof requestReturn>>, status: Parameters<typeof announceReturn>[1]) {
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "invalid") return error(`invalid_${result.problem}`, 400);
  if (result.status === "not_allowed") return error(result.current === null ? "closed" : "not_allowed", 409, { current: result.current });
  if (!result.repeat) await announceReturn(result.number, status);
  return new Response(null, { status: 204 });
}
