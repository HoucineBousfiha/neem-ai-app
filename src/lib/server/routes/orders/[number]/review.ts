import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { saveReview } from "@/lib/server/marketplace/reviews";
import { isMarketLocale } from "@/shared/marketplace";

import { ORDER_NUMBER } from "../[number]";

/**
 * The signed-in buyer reviews a delivered order: `{ shopRating, items: [{ id, rating, text? }], locale }`.
 * Saving again changes it. 409 `closed` when it can't be reviewed (not delivered, or the window ended), `blocked` when an admin stopped them from writing reviews, `own_shop` when it is their own shop's.
 */
export async function PUT(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  const body = await jsonBody(request);
  const result = await saveReview({ userId, number }, body, isMarketLocale(body?.locale) ? body.locale : "en");
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "closed") return error("closed", 409);
  if (result.status === "blocked") return error("blocked", 409);
  if (result.status === "own_shop") return error("own_shop", 409);
  if (result.status === "invalid") return error(`invalid_${result.problem}`, 400);
  return new Response(null, { status: 204 });
}
