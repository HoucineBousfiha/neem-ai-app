import { error } from "@/lib/server/http";
import { disputeReturn } from "@/lib/server/marketplace/returns";
import { isOrderToken, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

import { returnAnswer } from "../../../../orders/[number]/return";

/** A guest asks Neem to decide their return (by the order's token). */
export async function POST(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.orderLookup, async () => {
    const token = params.token ?? "";
    if (!isOrderToken(token)) return error("not_found", 404);
    return returnAnswer(await disputeReturn({ token }), "disputed");
  });
}
