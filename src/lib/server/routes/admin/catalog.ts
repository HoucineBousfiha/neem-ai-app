import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminCatalogProduct, type AdminCategory, adminCatalog, isAdminCatalogTab } from "@/lib/server/marketplace/admin-catalog";

export type AdminCatalogResponse = { products: AdminCatalogProduct[]; categories: AdminCategory[] };

/** Catalog products: `?tab=published|hidden&q=` (q: name, brand or slug). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "published";
  if (!isAdminCatalogTab(tab)) return error("invalid_tab", 400);
  return Response.json((await adminCatalog(tab, (params.get("q") ?? "").slice(0, 80))) satisfies AdminCatalogResponse, { headers: noStore });
}
