import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminReview, adminReviews, isAdminReviewTab } from "@/lib/server/marketplace/admin-reviews";

export type AdminReviewsResponse = { reviews: AdminReview[] };

/** The latest reviews: `?tab=visible|hidden|blocked&text=1` (text: only those with words). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "visible";
  if (!isAdminReviewTab(tab)) return error("invalid_tab", 400);
  return Response.json({ reviews: await adminReviews(tab, params.get("text") === "1", (params.get("q") ?? "").slice(0, 80)) } satisfies AdminReviewsResponse, { headers: noStore });
}
