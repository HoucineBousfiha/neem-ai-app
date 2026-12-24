import { error } from "@/lib/server/http";
import { productReviews, type ProductReviews } from "@/lib/server/marketplace/reviews";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type ProductReviewsResponse = ProductReviews;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A product's rating and reviews, newest first; `?before=` (the last page's `next`) for more. */
export async function GET(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const slug = params.slug ?? "";
    if (!SLUG.test(slug)) return error("not_found", 404);
    const reviews = await productReviews(slug, new URL(request.url).searchParams.get("before"));
    if (!reviews) return error("not_found", 404);
    const body: ProductReviewsResponse = reviews;
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  });
}
