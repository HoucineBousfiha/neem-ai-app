import { error } from "@/lib/server/http";
import { keptPage } from "@/lib/server/kept-pages";
import { productReviews, type ProductReviews } from "@/lib/server/marketplace/reviews";

export type ProductReviewsResponse = ProductReviews;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A product's rating and reviews, newest first; `?before=` (the last page's `next`) for more. */
export async function GET(request: Request, params: Record<string, string>) {
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const before = new URL(request.url).searchParams.get("before");
  return keptPage(request, { key: `reviews:${slug}:${before ?? ""}`, read: (): Promise<ProductReviewsResponse | null> => productReviews(slug, before) });
}
