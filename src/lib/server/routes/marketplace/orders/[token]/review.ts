import { error, jsonBody } from "@/lib/server/http";
import { saveReview } from "@/lib/server/marketplace/reviews";
import { isOrderToken, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { isMarketLocale } from "@/shared/marketplace";

/** A guest reviews their delivered order (by its token). Same body and answers as a member's review. */
export async function PUT(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.orderLookup, async () => {
    const token = params.token ?? "";
    if (!isOrderToken(token)) return error("not_found", 404);
    const body = await jsonBody(request);
    const result = await saveReview({ token }, body, isMarketLocale(body?.locale) ? body.locale : "en");
    if (result.status === "not_found") return error("not_found", 404);
    if (result.status === "closed") return error("closed", 409);
    if (result.status === "blocked") return error("blocked", 409);
    if (result.status === "own_shop") return error("own_shop", 409);
    if (result.status === "invalid") return error(`invalid_${result.problem}`, 400);
    return new Response(null, { status: 204 });
  });
}
