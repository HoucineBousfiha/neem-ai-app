import { error, jsonBody } from "@/lib/server/http";
import { requestReturn } from "@/lib/server/marketplace/returns";
import { isOrderToken, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

import { returnAnswer } from "../../../orders/[number]/return";

/** A guest asks for a return of their delivered order (by its token). Same body and answers as a member's. */
export async function POST(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.orderLookup, async () => {
    const token = params.token ?? "";
    if (!isOrderToken(token)) return error("not_found", 404);
    return returnAnswer(await requestReturn({ token }, await jsonBody(request)), "requested");
  });
}
