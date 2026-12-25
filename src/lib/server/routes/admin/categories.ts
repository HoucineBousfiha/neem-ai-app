import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminCategoryRow, adminCategories } from "@/lib/server/marketplace/admin-data";

export type AdminCategoriesResponse = { categories: AdminCategoryRow[] };

/** Every category, hidden ones included, in display order. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ categories: await adminCategories() } satisfies AdminCategoriesResponse, { headers: noStore });
}
