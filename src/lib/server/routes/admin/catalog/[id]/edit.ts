import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { activeCategoryIds, editCatalogProduct } from "@/lib/server/marketplace/admin-catalog";
import { checkCatalogEdit } from "@/shared/marketplace";

/**
 * Saves an admin's edit of a product's shared data (shared/marketplace/catalog-edit.ts). 400 with
 * the field at fault; 409 `name_taken` (with the other product's slug) when the brand already has
 * a product with that name: merge them instead.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const check = checkCatalogEdit(await jsonBody(request), await activeCategoryIds());
  if (!check.ok) return error(`invalid_${check.problem}`, 400);
  const result = await editCatalogProduct(access.adminId, id, check.edit);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "name_taken") return Response.json({ error: "name_taken", slug: result.slug }, { status: 409 });
  return Response.json({ ok: true });
}
